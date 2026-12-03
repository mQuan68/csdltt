# backend/app/routers/questions.py
# Router CRUD câu hỏi + thống kê theo topic (Pipeline 5)
# Endpoints 4-9

from fastapi import APIRouter, HTTPException, status, Depends, Query
from pydantic import ValidationError
from bson import ObjectId
from datetime import datetime, timezone
from typing import Optional
import math

from app.database import questions_collection, exams_collection, get_next_question_id
from app.models.question import (
    QuestionCreate,
    QuestionUpdate,
    DatasetSource,
    validate_question_payload,
)
from app.middleware.auth import get_current_user, require_role

router = APIRouter(prefix="/api/questions", tags=["Questions"])


def _question_query(question_id: str) -> dict:
    """Tìm câu hỏi theo question_id (Q000001) hoặc _id (ObjectId)"""
    if ObjectId.is_valid(question_id):
        return {"$or": [{"question_id": question_id}, {"_id": ObjectId(question_id)}]}
    return {"question_id": question_id}


def _normalize_tags(raw_tags: list[str], subject: str, topic: str, grade: int) -> list[str]:
    """Chuẩn hóa danh sách tags; nếu để trống thì sinh bộ tags chuẩn giống dữ liệu seed."""
    cleaned: list[str] = []
    for t in raw_tags or []:
        val = str(t).strip().lower()
        if val and val not in cleaned:
            cleaned.append(val)
    if cleaned:
        return cleaned

    defaults = [
        subject.strip().lower(),
        (topic.strip().lower().split()[0] if topic.strip() else "chuyende"),
        f"lop{grade}",
        "mongodb" if subject.strip() == "Tin học" else "thpt2025",
    ]
    dedup: list[str] = []
    for d in defaults:
        if d and d not in dedup:
            dedup.append(d)
    return dedup


def _normalize_media_urls(raw_urls: Optional[list[str]]) -> list[str]:
    """Chuẩn hóa và kiểm tra an toàn danh sách URL / Data-URI hình ảnh minh họa."""
    if not raw_urls:
        return []
    cleaned: list[str] = []
    allowed_prefixes = ("https://", "http://", "data:image/", "/")
    for u in raw_urls:
        val = str(u or "").strip()
        if not val:
            continue
        if not val.startswith(allowed_prefixes):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="URL hình ảnh minh họa phải bắt đầu bằng https://, http://, / hoặc data:image/",
            )
        if len(val) > 500_000:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Kích thước mỗi ảnh nhúng không được vượt quá 500KB",
            )
        if val not in cleaned:
            cleaned.append(val)
    return cleaned


def serialize_question(doc: dict) -> dict:
    """Chuyển document MongoDB thành dict response"""
    q_code = doc.get("question_id", str(doc["_id"]))
    return {
        "id": q_code,
        "question_id": q_code,
        "subject": doc.get("subject", ""),
        "grade": doc.get("grade", 12),
        "topic": doc.get("topic", ""),
        "difficulty": doc.get("difficulty", ""),
        "question_type": doc.get("question_type", ""),
        "tags": doc.get("tags", []),
        "content": doc.get("content", ""),
        "media_urls": doc.get("media_urls", []),
        "payload": doc.get("payload", {}),
        "explanation": doc.get("explanation") or "",
        "stats_cache": doc.get("stats_cache") or {
            "attempt_count": 0,
            "correct_rate": 0.0,
            "avg_time_sec": 0.0,
        },
        "dataset_source": doc.get("dataset_source"),
        "created_by": str(doc["created_by"]) if doc.get("created_by") else None,
        "created_at": doc.get("created_at"),
    }


# ---- Endpoint 4: Tạo câu hỏi ----
@router.post("", status_code=status.HTTP_201_CREATED)
async def create_question(
    question: QuestionCreate,
    current_user: dict = Depends(require_role("ADMIN", "TEACHER")),
):
    """Tạo câu hỏi mới (chỉ TEACHER/ADMIN) — đồng bộ 100% cấu trúc với collection questions."""
    try:
        content_clean = question.content.strip()
        subject_clean = question.subject.strip()
        topic_clean = question.topic.strip()
        if not content_clean:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Nội dung câu hỏi không được để trống",
            )

        try:
            validated_payload = validate_question_payload(
                question.question_type.value, question.payload
            )
        except (ValidationError, ValueError) as ve:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Cấu trúc đáp án không hợp lệ: {str(ve)}",
            )

        explanation_clean = (question.explanation or "").strip()
        if not explanation_clean:
            explanation_clean = (
                f"Lời giải chi tiết chuyên đề '{topic_clean}' ({subject_clean} lớp {question.grade}) — "
                "Tham chiếu: Quyết định 764/QĐ-BGDĐT (Cấu trúc đề thi THPT từ năm 2025)."
            )

        ds_obj = question.dataset_source or DatasetSource()
        dataset_source_doc = ds_obj.model_dump(exclude_none=True)

        new_q_code = get_next_question_id()
        doc = {
            "question_id": new_q_code,
            "subject": subject_clean,
            "grade": question.grade,
            "topic": topic_clean,
            "difficulty": question.difficulty.value,
            "question_type": question.question_type.value,
            "tags": _normalize_tags(
                question.tags, subject_clean, topic_clean, question.grade
            ),
            "content": content_clean,
            "media_urls": _normalize_media_urls(question.media_urls),
            "payload": validated_payload,
            "explanation": explanation_clean,
            "stats_cache": {
                "attempt_count": 0,
                "correct_rate": 0.0,
                "avg_time_sec": 0.0,
            },
            "dataset_source": dataset_source_doc,
            "created_by": current_user["id"],
            "created_at": datetime.now(timezone.utc),
        }

        questions_collection.insert_one(doc)
        return {"question_id": new_q_code}

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi tạo câu hỏi: {str(e)}",
        )


# ---- Endpoint 5: Danh sách câu hỏi (có filter + phân trang + sắp xếp server-side) ----
@router.get("")
async def list_questions(
    subject: Optional[str] = Query(None, description="Lọc theo môn học"),
    grade: Optional[int] = Query(None, ge=1, le=12, description="Lọc theo khối lớp"),
    topic: Optional[str] = Query(None, description="Lọc theo chủ đề"),
    difficulty: Optional[str] = Query(None, description="Lọc theo độ khó"),
    question_type: Optional[str] = Query(None, description="Lọc theo loại"),
    tags: Optional[str] = Query(
        None, description="Lọc theo tags (phân cách bởi dấu phẩy)"
    ),
    search: Optional[str] = Query(None, description="Tìm kiếm trong nội dung"),
    sort_order: str = Query("asc", description="Thứ tự mã câu hỏi: asc | desc"),
    page: int = Query(1, ge=1, description="Trang hiện tại"),
    limit: int = Query(20, ge=1, le=100, description="Số item mỗi trang"),
    current_user: dict = Depends(get_current_user),
):
    """Lấy danh sách câu hỏi với filter kết hợp và phân trang"""
    try:
        query = {}
        if subject:
            query["subject"] = subject
        if grade is not None:
            query["grade"] = grade
        if topic:
            query["topic"] = topic
        if difficulty:
            query["difficulty"] = difficulty
        if question_type:
            query["question_type"] = question_type
        if tags:
            tag_list = [t.strip().lower() for t in tags.split(",") if t.strip()]
            if tag_list:
                query["tags"] = {"$in": tag_list}
        if search:
            search_str = search.strip()
            if search_str.startswith("text:"):
                text_kw = search_str[5:].strip()
                if text_kw:
                    query["$text"] = {"$search": text_kw}
            else:
                query["$or"] = [
                    {"content": {"$regex": search_str, "$options": "i"}},
                    {"explanation": {"$regex": search_str, "$options": "i"}},
                    {"question_id": {"$regex": search_str, "$options": "i"}},
                ]

        total = questions_collection.count_documents(query)
        pages = math.ceil(total / limit) if total > 0 else 1

        sort_dir = -1 if str(sort_order).lower() == "desc" else 1
        skip = (page - 1) * limit
        cursor = (
            questions_collection.find(query)
            .sort("question_id", sort_dir)
            .skip(skip)
            .limit(limit)
        )

        items = [serialize_question(doc) for doc in cursor]

        return {
            "items": items,
            "total": total,
            "page": page,
            "pages": pages,
        }

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi lấy danh sách câu hỏi: {str(e)}",
        )


# ---- Endpoint 9: Thống kê câu hỏi theo chủ đề (Pipeline 5) ----
@router.get("/stats/by-topic")
async def question_stats_by_topic(
    subject: Optional[str] = Query(None, description="Lọc theo môn học"),
    current_user: dict = Depends(require_role("ADMIN", "TEACHER")),
):
    """
    Endpoint 9 — Pipeline 5 (§2.3.2 nganhangdethi.md):
    Thống kê số lượng câu hỏi theo chuyên đề và mức độ khó.
    """
    try:
        match_stage = {"subject": subject} if subject else {}

        pipeline = [
            {"$match": match_stage},
            {
                "$group": {
                    "_id": {
                        "subject": "$subject",
                        "topic": "$topic",
                        "difficulty": "$difficulty",
                    },
                    "question_count": {"$sum": 1},
                    "total_questions": {"$sum": 1},
                    "question_types": {"$addToSet": "$question_type"},
                    "avg_correct_rate": {"$avg": "$stats_cache.correct_rate"},
                }
            },
            {
                "$project": {
                    "_id": 0,
                    "subject": "$_id.subject",
                    "topic": "$_id.topic",
                    "difficulty": "$_id.difficulty",
                    "question_count": 1,
                    "total_questions": 1,
                    "question_types": 1,
                    "avg_correct_rate": {"$round": ["$avg_correct_rate", 3]},
                }
            },
            {"$sort": {"topic": 1, "question_count": -1}},
        ]

        results = list(questions_collection.aggregate(pipeline))
        return {"data": results}

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi thống kê: {str(e)}",
        )


# ---- Endpoint 6: Chi tiết câu hỏi ----
@router.get("/{question_id}")
async def get_question(
    question_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Lấy chi tiết 1 câu hỏi"""
    try:
        doc = questions_collection.find_one(_question_query(question_id))
        if not doc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy câu hỏi",
            )
        return serialize_question(doc)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"ID không hợp lệ: {str(e)}",
        )


# ---- Endpoint 7: Cập nhật câu hỏi ----
@router.put("/{question_id}")
async def update_question(
    question_id: str,
    update_data: QuestionUpdate,
    current_user: dict = Depends(require_role("ADMIN", "TEACHER")),
):
    """Cập nhật câu hỏi (partial update) và đồng bộ thông tin nhúng trong exams.questions_list"""
    try:
        existing = questions_collection.find_one(_question_query(question_id))
        if not existing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy câu hỏi",
            )

        raw_dump = update_data.model_dump(exclude_unset=True)
        update_dict = {k: v for k, v in raw_dump.items() if v is not None}
        if not update_dict:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Không có dữ liệu cập nhật",
            )

        if "difficulty" in update_dict and hasattr(
            update_dict["difficulty"], "value"
        ):
            update_dict["difficulty"] = update_dict["difficulty"].value
        if "question_type" in update_dict and hasattr(
            update_dict["question_type"], "value"
        ):
            update_dict["question_type"] = update_dict["question_type"].value

        if "content" in update_dict:
            update_dict["content"] = str(update_dict["content"]).strip()
            if not update_dict["content"]:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Nội dung câu hỏi không được để trống",
                )

        if "explanation" in update_dict:
            update_dict["explanation"] = str(update_dict["explanation"]).strip()

        if "media_urls" in update_dict:
            update_dict["media_urls"] = _normalize_media_urls(
                update_dict["media_urls"]
            )

        if "tags" in update_dict:
            subj_val = update_dict.get("subject", existing.get("subject", ""))
            topic_val = update_dict.get("topic", existing.get("topic", ""))
            grade_val = update_dict.get("grade", existing.get("grade", 12))
            update_dict["tags"] = _normalize_tags(
                update_dict["tags"], subj_val, topic_val, grade_val
            )

        target_qtype = update_dict.get(
            "question_type", existing.get("question_type", "")
        )
        if "payload" in update_dict or "question_type" in update_dict:
            target_payload = update_dict.get("payload", existing.get("payload", {}))
            try:
                update_dict["payload"] = validate_question_payload(
                    target_qtype, target_payload
                )
            except (ValidationError, ValueError) as ve:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Cấu trúc đáp án không hợp lệ: {str(ve)}",
                )

        result = questions_collection.update_one(
            {"_id": existing["_id"]},
            {"$set": update_dict},
        )

        # Đồng bộ trường tóm tắt nhúng trong exams.questions_list (Hybrid Pattern)
        resolved_qid = existing.get("question_id", str(existing["_id"]))
        embedded_updates = {}
        if "topic" in update_dict:
            embedded_updates["questions_list.$[elem].topic"] = update_dict["topic"]
        if "question_type" in update_dict:
            embedded_updates["questions_list.$[elem].question_type"] = update_dict[
                "question_type"
            ]
        if embedded_updates:
            exams_collection.update_many(
                {"questions_list.question_id": resolved_qid},
                {"$set": embedded_updates},
                array_filters=[{"elem.question_id": resolved_qid}],
            )

        return {"modified_count": result.modified_count}

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Lỗi cập nhật: {str(e)}",
        )


# ---- Endpoint 8: Xóa câu hỏi ----
@router.delete("/{question_id}")
async def delete_question(
    question_id: str,
    current_user: dict = Depends(require_role("ADMIN", "TEACHER")),
):
    """Xóa câu hỏi (chặn xóa nếu câu hỏi đang nằm trong đề thi hiện hành)"""
    try:
        existing = questions_collection.find_one(_question_query(question_id))
        if not existing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy câu hỏi",
            )

        resolved_qid = existing.get("question_id", str(existing["_id"]))
        in_use_exam = exams_collection.find_one(
            {"questions_list.question_id": resolved_qid},
            {"exam_code": 1, "title": 1},
        )
        if in_use_exam:
            exam_code = in_use_exam.get("exam_code", str(in_use_exam["_id"]))
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Không thể xóa câu hỏi {resolved_qid} vì đang được sử dụng trong đề thi {exam_code}",
            )

        result = questions_collection.delete_one({"_id": existing["_id"]})
        return {"deleted_count": result.deleted_count}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Lỗi xóa: {str(e)}",
        )
