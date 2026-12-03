# backend/app/routers/demo.py
# Endpoint 23: Test validation — demo MongoDB $jsonSchema & Pydantic validation error

from datetime import datetime, timezone
from typing import Optional, Dict, Any
from bson import ObjectId
from fastapi import APIRouter, HTTPException, status, Body
from pymongo.errors import WriteError

from app.database import attempts_collection, questions_collection

router = APIRouter(prefix="/api/demo", tags=["Demo"])


def _sanitize_bson(value: Any) -> Any:
    """Chuyển đổi đệ quy ObjectId / datetime sang chuỗi để trả về JSON an toàn."""
    if isinstance(value, (ObjectId, datetime)):
        return str(value)
    if isinstance(value, dict):
        return {k: _sanitize_bson(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_sanitize_bson(item) for item in value]
    return value


SCENARIOS = {
    "attempt_score_over_10": {
        "collection": "exam_attempts",
        "title": "Vi phạm miền giá trị điểm số & trạng thái (exam_attempts)",
        "description": "Cố tình chèn lượt thi có total_score = 15.0 (vượt quá maximum: 10) và status = 'INVALID_STATUS' (ngoài enum cho phép).",
        "doc": {
            "exam_id": "EXAM-2026-001",
            "student_id": "ST000001",
            "status": "INVALID_STATUS",
            "started_at": datetime.now(timezone.utc),
            "total_score": 15.0,
        },
    },
    "question_invalid_enum": {
        "collection": "questions",
        "title": "Vi phạm loại câu hỏi & độ khó Bloom (questions)",
        "description": "Cố tình chèn câu hỏi có question_type = 'ESSAY_LONG' và difficulty = 'EXTREME' không nằm trong danh mục chuẩn THPT 2025.",
        "doc": {
            "question_id": "Q999999",
            "subject": "Tin học",
            "question_type": "ESSAY_LONG",
            "difficulty": "EXTREME",
            "content": "Câu hỏi thử nghiệm vi phạm enum",
            "payload": {},
            "created_by": "TC000001",
        },
    },
    "question_missing_required": {
        "collection": "questions",
        "title": "Thiếu các trường bắt buộc trong Schema (questions)",
        "description": "Cố tình chèn câu hỏi chỉ có subject mà bỏ trống content, payload, question_type, difficulty, created_by.",
        "doc": {
            "subject": "Toán",
        },
    },
    "valid_document_pass": {
        "collection": "exam_attempts",
        "title": "Bản ghi hợp lệ vượt qua $jsonSchema (Đối chứng)",
        "description": "Chèn thử 1 bản ghi exam_attempts tuân thủ đúng quy tắc (total_score = 8.5, status = 'SUBMITTED') rồi tự động thu hồi.",
        "doc": {
            "exam_id": "EXAM-2026-001",
            "student_id": "ST000001",
            "status": "SUBMITTED",
            "started_at": datetime.now(timezone.utc),
            "total_score": 8.5,
        },
    },
}


@router.post("/test-validation")
async def test_validation(
    body: Optional[Dict[str, Any]] = Body(
        default=None,
        description=(
            "Gửi bản ghi sai quy tắc hoặc truyền {'scenario': 'attempt_score_over_10' | 'question_invalid_enum' | 'question_missing_required' | 'valid_document_pass'} "
            "nhằm kiểm chứng JSON Schema Validation của MongoDB."
        ),
    )
):
    """
    Endpoint 23: Minh họa xử lý dữ liệu không hợp lệ bằng MongoDB $jsonSchema Validator.
    Khi gọi API này với dữ liệu vi phạm, MongoDB sẽ chặn thao tác insert và trả về lỗi WriteError (code 121: Document failed validation).
    """
    scenario_key = (body or {}).get("scenario")
    if scenario_key and scenario_key in SCENARIOS:
        preset = SCENARIOS[scenario_key]
        target_coll_name = preset["collection"]
        test_doc = dict(preset["doc"])
        if "started_at" in test_doc:
            test_doc["started_at"] = datetime.now(timezone.utc)
    elif body and "collection" in body and "doc" in body:
        target_coll_name = body["collection"]
        test_doc = dict(body["doc"])
    else:
        target_coll_name = "exam_attempts"
        test_doc = body or {
            "exam_id": "EXAM-2026-001",
            "student_id": "ST000001",
            "status": "INVALID_STATUS",
            "started_at": datetime.now(timezone.utc),
            "total_score": 15.0,  # Vi phạm quy tắc maximum: 10 trong $jsonSchema
        }

    target_coll = (
        questions_collection
        if target_coll_name == "questions"
        else attempts_collection
    )

    try:
        result = target_coll.insert_one(test_doc)
        # Nếu bản ghi hợp lệ thì xóa ngay bản ghi test và thông báo hợp lệ
        target_coll.delete_one({"_id": result.inserted_id})
        return {
            "valid": True,
            "collection": target_coll_name,
            "message": f"Bản ghi hợp lệ — đã vượt qua bộ lọc $jsonSchema của collection '{target_coll_name}'!",
            "tested_payload": _sanitize_bson({k: v for k, v in test_doc.items() if k != "_id"}),
        }
    except WriteError as we:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "message": f"[MongoDB $jsonSchema Validation Error - Code {we.code}] Dữ liệu bị từ chối ngay tại tầng CSDL trên collection '{target_coll_name}'.",
                "code": we.code,
                "collection": target_coll_name,
                "tested_payload": _sanitize_bson({k: v for k, v in test_doc.items() if k != "_id"}),
                "mongo_error": _sanitize_bson(we.details),
            },
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Dữ liệu không hợp lệ: {str(e)}",
        )

