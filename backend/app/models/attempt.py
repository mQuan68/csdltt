# backend/app/models/attempt.py
# Pydantic models cho Exam Attempts

from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime
from enum import Enum


class AttemptStatus(str, Enum):
    IN_PROGRESS = "IN_PROGRESS"
    SUBMITTED = "SUBMITTED"
    GRADED = "GRADED"


class AnswerSubmit(BaseModel):
    """Model nộp câu trả lời từng câu"""
    question_id: str = Field(..., description="ID câu hỏi")
    user_response: Any = Field(..., description="Câu trả lời của học sinh")
    time_spent_sec: int = Field(default=0, ge=0, description="Thời gian làm (giây)")


class AttemptResponse(BaseModel):
    """Model trả về attempt"""
    id: str
    exam_id: str
    student_id: str
    student_snapshot: Optional[Dict[str, Any]] = None
    status: str
    started_at: Optional[datetime] = None
    submitted_at: Optional[datetime] = None
    duration_sec: Optional[int] = None
    total_score: Optional[float] = None
    answers: List[Dict[str, Any]] = []


class SubmitResult(BaseModel):
    """Kết quả sau khi nộp bài"""
    total_score: float
    max_score: float
    show_score_immediately: bool = True
    answers_detail: List[Dict[str, Any]]

