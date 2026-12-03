# backend/app/models/question.py
# Pydantic models cho Questions — hỗ trợ 4 loại câu hỏi (polymorphic payload)

from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from enum import Enum
from datetime import datetime


class Difficulty(str, Enum):
    NHAN_BIET = "NHAN_BIET"
    THONG_HIEU = "THONG_HIEU"
    VAN_DUNG = "VAN_DUNG"
    VAN_DUNG_CAO = "VAN_DUNG_CAO"


class QuestionType(str, Enum):
    MCQ_SINGLE = "MCQ_SINGLE"
    TRUE_FALSE_GROUP = "TRUE_FALSE_GROUP"
    SHORT_ANSWER = "SHORT_ANSWER"
    MATCHING = "MATCHING"


class MCQOption(BaseModel):
    """Một lựa chọn trong câu trắc nghiệm"""
    key: str = Field(..., min_length=1, description="Ký hiệu: A, B, C, D")
    text: str = Field(..., min_length=1, description="Nội dung lựa chọn")


class MCQPayload(BaseModel):
    """Payload cho câu trắc nghiệm 1 đáp án"""
    options: List[MCQOption] = Field(..., min_length=2)
    correct_option_key: str = Field(..., min_length=1)


class TFStatement(BaseModel):
    """Một mệnh đề đúng/sai"""
    key: str = Field(..., min_length=1)
    text: str = Field(..., min_length=1)
    is_true: bool


class TFScoringRule(BaseModel):
    """Quy tắc chấm điểm True/False theo số câu đúng"""
    model_config = {"extra": "allow"}


class TrueFalsePayload(BaseModel):
    """Payload cho câu đúng/sai nhóm"""
    statements: List[TFStatement] = Field(..., min_length=2)
    scoring_rule: Dict[str, float] = Field(
        default_factory=lambda: {
            "1_correct": 0.1,
            "2_correct": 0.25,
            "3_correct": 0.5,
            "4_correct": 1.0,
        }
    )


class ShortAnswerPayload(BaseModel):
    """Payload cho câu trả lời ngắn"""
    accepted_answers: List[str] = Field(..., min_length=1)
    case_sensitive: bool = False
    trim_whitespace: bool = True


class MatchingItem(BaseModel):
    """Một item trong cột ghép nối"""
    key: str = Field(..., min_length=1)
    text: str = Field(..., min_length=1)


class MatchingPayload(BaseModel):
    """Payload cho câu ghép nối"""
    left_items: List[MatchingItem] = Field(..., min_length=2)
    right_items: List[MatchingItem] = Field(..., min_length=2)
    correct_mapping: Dict[str, str]
    scoring_rule: Dict[str, float] = Field(
        default_factory=lambda: {"per_correct_pair": 0.25}
    )


class StatsCache(BaseModel):
    """Cache thống kê cho câu hỏi"""
    attempt_count: int = 0
    correct_rate: float = 0.0
    avg_time_sec: float = 0.0


class DatasetSource(BaseModel):
    """Nguồn gốc dữ liệu tham chiếu học thuật"""
    code: str = "MOET_764"
    reference_url: str = (
        "https://thuvienphapluat.vn/van-ban/Giao-duc/"
        "Quyet-dinh-764-QD-BGDDT-2024-cau-truc-dinh-dang-de-thi-Ky-thi-tot-nghiep-trung-hoc-pho-thong-601389.aspx"
    )
    mirror_url: Optional[str] = None
    benchmark_url: Optional[str] = None
    standard: str = "Quyết định 764/QĐ-BGDĐT (Cấu trúc đề thi THPT từ năm 2025)"


def validate_question_payload(
    question_type: str, payload: Dict[str, Any]
) -> Dict[str, Any]:
    """Kiểm tra chặt chẽ và chuẩn hóa payload đa hình theo từng loại câu hỏi."""
    if not isinstance(payload, dict):
        raise ValueError("payload phải là đối tượng JSON hợp lệ")

    if question_type == QuestionType.MCQ_SINGLE.value:
        cleaned_opts = [
            {
                "key": str(o.get("key", "")).strip(),
                "text": str(o.get("text", "")).strip(),
            }
            for o in (payload.get("options") or [])
            if isinstance(o, dict)
        ]
        parsed = MCQPayload(
            options=cleaned_opts,
            correct_option_key=str(payload.get("correct_option_key", "")).strip(),
        )
        valid_keys = {opt.key for opt in parsed.options}
        if parsed.correct_option_key not in valid_keys:
            raise ValueError(
                f"correct_option_key '{parsed.correct_option_key}' không nằm trong danh sách phương án {sorted(valid_keys)}"
            )
        return parsed.model_dump()

    if question_type == QuestionType.TRUE_FALSE_GROUP.value:
        cleaned_stmts = [
            {
                "key": str(s.get("key", "")).strip(),
                "text": str(s.get("text", "")).strip(),
                "is_true": bool(s.get("is_true", False)),
            }
            for s in (payload.get("statements") or [])
            if isinstance(s, dict)
        ]
        scoring = payload.get("scoring_rule") or {
            "1_correct": 0.1,
            "2_correct": 0.25,
            "3_correct": 0.5,
            "4_correct": 1.0,
        }
        parsed = TrueFalsePayload(statements=cleaned_stmts, scoring_rule=scoring)
        return parsed.model_dump()

    if question_type == QuestionType.SHORT_ANSWER.value:
        raw_ans = payload.get("accepted_answers") or []
        cleaned_ans = [str(a).strip() for a in raw_ans if str(a).strip()]
        if not cleaned_ans:
            raise ValueError("Phải có ít nhất 1 đáp án chấp nhận không rỗng")
        parsed = ShortAnswerPayload(
            accepted_answers=cleaned_ans,
            case_sensitive=bool(payload.get("case_sensitive", False)),
            trim_whitespace=bool(payload.get("trim_whitespace", True)),
        )
        return parsed.model_dump()

    if question_type == QuestionType.MATCHING.value:
        cleaned_left = [
            {
                "key": str(item.get("key", "")).strip(),
                "text": str(item.get("text", "")).strip(),
            }
            for item in (payload.get("left_items") or [])
            if isinstance(item, dict)
        ]
        cleaned_right = [
            {
                "key": str(item.get("key", "")).strip(),
                "text": str(item.get("text", "")).strip(),
            }
            for item in (payload.get("right_items") or [])
            if isinstance(item, dict)
        ]
        raw_map = payload.get("correct_mapping") or {}
        cleaned_map = {
            str(k).strip(): str(v).strip()
            for k, v in raw_map.items()
            if str(k).strip() and str(v).strip()
        }
        per_pair = round(1.0 / max(1, len(cleaned_left)), 2)
        scoring = payload.get("scoring_rule") or {"per_correct_pair": per_pair}
        parsed = MatchingPayload(
            left_items=cleaned_left,
            right_items=cleaned_right,
            correct_mapping=cleaned_map,
            scoring_rule=scoring,
        )
        left_keys = {i.key for i in parsed.left_items}
        right_keys = {i.key for i in parsed.right_items}
        for lk in left_keys:
            rk = parsed.correct_mapping.get(lk)
            if not rk or rk not in right_keys:
                raise ValueError(
                    f"Cặp ghép nối cho '{lk}' chưa hợp lệ hoặc không thuộc cột B"
                )
        return parsed.model_dump()

    raise ValueError(f"Loại câu hỏi không hợp lệ: {question_type}")


class QuestionCreate(BaseModel):
    """Model tạo câu hỏi mới"""
    subject: str = Field(..., min_length=1, description="Môn học")
    grade: int = Field(..., ge=1, le=12, description="Khối lớp")
    topic: str = Field(..., min_length=1, description="Chủ đề")
    difficulty: Difficulty
    question_type: QuestionType
    tags: List[str] = Field(default_factory=list, description="Tags phân loại")
    content: str = Field(..., min_length=1, description="Nội dung câu hỏi")
    media_urls: List[str] = Field(default_factory=list, description="URL hình ảnh/media")
    payload: Dict[str, Any] = Field(..., description="Dữ liệu đáp án theo loại câu hỏi")
    explanation: Optional[str] = Field(None, description="Giải thích đáp án")
    dataset_source: Optional[DatasetSource] = Field(
        None, description="Nguồn tham chiếu học thuật"
    )


class QuestionUpdate(BaseModel):
    """Model cập nhật câu hỏi (partial update)"""
    subject: Optional[str] = None
    grade: Optional[int] = Field(None, ge=1, le=12)
    topic: Optional[str] = None
    difficulty: Optional[Difficulty] = None
    question_type: Optional[QuestionType] = None
    tags: Optional[List[str]] = None
    content: Optional[str] = None
    media_urls: Optional[List[str]] = None
    payload: Optional[Dict[str, Any]] = None
    explanation: Optional[str] = None
    dataset_source: Optional[DatasetSource] = None


class QuestionResponse(BaseModel):
    """Model trả về câu hỏi"""
    id: str
    subject: str
    grade: int
    topic: str
    difficulty: str
    question_type: str
    tags: List[str] = []
    content: str
    media_urls: List[str] = []
    payload: Dict[str, Any] = {}
    explanation: Optional[str] = None
    stats_cache: Optional[StatsCache] = None
    dataset_source: Optional[Dict[str, Any]] = None
    created_by: Optional[str] = None
    created_at: Optional[datetime] = None
