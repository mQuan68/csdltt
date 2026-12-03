# backend/app/routers/admin.py
# Router quản trị: Quản lý users
# Endpoints 21-22

from fastapi import APIRouter, HTTPException, status, Depends, Query
from bson import ObjectId
from typing import Optional

from app.database import (
    users_collection,
    questions_collection,
    exams_collection,
    attempts_collection,
)
from app.models.user import UserStatusUpdate, UserRole
from app.middleware.auth import require_role

router = APIRouter(prefix="/api/admin", tags=["Admin"])


def serialize_user(doc: dict) -> dict:
    """Chuyển user document thành dict response (loại bỏ password_hash)"""
    uid = doc.get("userid", str(doc["_id"]))
    return {
        "id": uid,
        "userid": uid,
        "username": doc.get("username", ""),
        "email": doc.get("email", ""),
        "full_name": doc.get("full_name", ""),
        "role": doc.get("role", ""),
        "profile": doc.get("profile", {}),
        "status": doc.get("status", "ACTIVE"),
        "created_at": doc.get("created_at"),
    }


# ---- Endpoint 21a: Thống kê tổng quan hệ thống & Indexes ----
@router.get("/stats")
async def system_stats(
    current_user: dict = Depends(require_role("ADMIN", "TEACHER")),
):
    """Lấy thống kê tổng quan 4 collections và danh sách 6 nhóm Index"""
    try:
        total_users = users_collection.count_documents({})
        users_by_role = {
            r["_id"]: r["count"]
            for r in users_collection.aggregate(
                [{"$group": {"_id": "$role", "count": {"$sum": 1}}}]
            )
        }

        total_questions = questions_collection.count_documents({})
        questions_by_type = {
            r["_id"]: r["count"]
            for r in questions_collection.aggregate(
                [{"$group": {"_id": "$question_type", "count": {"$sum": 1}}}]
            )
        }

        total_exams = exams_collection.count_documents({})
        published_exams = exams_collection.count_documents({"status": "PUBLISHED"})

        total_attempts = attempts_collection.count_documents({})
        submitted_attempts = attempts_collection.count_documents(
            {"status": {"$in": ["SUBMITTED", "GRADED"]}}
        )

        # Lấy thông tin Indexes thực tế từ MongoDB
        collections_map = {
            "users": users_collection,
            "questions": questions_collection,
            "exams": exams_collection,
            "exam_attempts": attempts_collection,
        }
        indexes_summary = []
        for coll_name, coll_obj in collections_map.items():
            idx_info = coll_obj.index_information()
            for idx_name, idx_meta in idx_info.items():
                if idx_name == "_id_":
                    continue
                indexes_summary.append(
                    {
                        "collection": coll_name,
                        "name": idx_name,
                        "keys": [f"{k}:{v}" for k, v in idx_meta.get("key", [])],
                        "unique": idx_meta.get("unique", False),
                    }
                )

        return {
            "collections": {
                "users": {"total": total_users, "by_role": users_by_role},
                "questions": {"total": total_questions, "by_type": questions_by_type},
                "exams": {"total": total_exams, "published": published_exams},
                "exam_attempts": {
                    "total": total_attempts,
                    "submitted": submitted_attempts,
                },
            },
            "indexes": indexes_summary,
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi lấy thống kê hệ thống: {str(e)}",
        )


# ---- Endpoint 21: Danh sách users ----
@router.get("/users")
async def list_users(
    role: Optional[str] = Query(None, description="Lọc theo role"),
    user_status: Optional[str] = Query(
        None, alias="status", description="Lọc theo trạng thái"
    ),
    current_user: dict = Depends(require_role("ADMIN")),
):
    """Lấy danh sách tất cả users (chỉ ADMIN)"""
    try:
        query = {}
        if role:
            query["role"] = role
        if user_status:
            query["status"] = user_status

        cursor = users_collection.find(query).sort("userid", 1)
        users = [serialize_user(doc) for doc in cursor]

        return {"items": users, "total": len(users)}

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi lấy danh sách users: {str(e)}",
        )


# ---- Endpoint 22: Cập nhật trạng thái user ----
@router.put("/users/{user_id}/status")
async def update_user_status(
    user_id: str,
    status_data: UserStatusUpdate,
    current_user: dict = Depends(require_role("ADMIN")),
):
    """Vô hiệu hóa / kích hoạt tài khoản (chỉ ADMIN)"""
    try:
        if user_id == current_user["id"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Không thể thay đổi trạng thái của chính mình",
            )

        user_query = (
            {"$or": [{"userid": user_id}, {"_id": ObjectId(user_id)}]}
            if ObjectId.is_valid(user_id)
            else {"userid": user_id}
        )
        result = users_collection.update_one(
            user_query,
            {"$set": {"status": status_data.status.value}},
        )

        if result.matched_count == 0:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy user",
            )

        return {
            "message": f"Đã cập nhật trạng thái thành {status_data.status.value}",
            "modified_count": result.modified_count,
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Lỗi cập nhật: {str(e)}",
        )

