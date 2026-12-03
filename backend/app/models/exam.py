# backend/app/models/exam.py
# Pydantic models cho Exams

from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime
from enum import Enum


class ExamStatus(str, Enum):
    DRAFT = "DRAFT"
    PUBLISHED = "PUBLISHED"


class ExamSchedule(BaseModel):
    """Lịch mở/đóng đề thi"""
    start_time: datetime
    end_time: datetime


class ExamSettings(BaseModel):
    """Cài đặt bài thi"""
    shuffle_questions: bool = False
    max_attempts: int = Field(default=3, ge=1, le=100)
    show_score_immediately: bool = True


class ExamStatsCache(BaseModel):
    """Cache thống kê điểm số của đề thi"""
    attempt_count: int = 0
    avg_score: float = 0.0
    highest_score: float = 0.0
    lowest_score: float = 0.0


class ExamQuestionItem(BaseModel):
    """Một câu hỏi trong đề thi"""
    question_id: str
    order: int
    points: float = 1.0
    topic: Optional[str] = None
    question_type: Optional[str] = None


class AutoGenerateConfig(BaseModel):
    """Cấu hình sinh đề tự động"""
    subject: str
    total_questions: int = Field(default=10, ge=1, le=100)
    difficulty_distribution: Optional[Dict[str, int]] = None
    topic_list: Optional[List[str]] = None
    points_per_question: float = 1.0


class ExamCreate(BaseModel):
    """Model tạo bài thi — đồng bộ 100% các trường với collection exams"""
    title: str = Field(..., min_length=1, description="Tên bài thi")
    subject: str = Field(..., min_length=1, description="Môn học")
    grade: int = Field(default=12, ge=1, le=12, description="Khối lớp")
    duration_minutes: int = Field(..., ge=5, le=180, description="Thời gian làm bài (phút)")
    total_points: float = Field(default=10.0, gt=0, le=100, description="Thang điểm tổng")
    schedule: Optional[ExamSchedule] = None
    settings: ExamSettings = Field(default_factory=ExamSettings)
    questions_list: Optional[List[ExamQuestionItem]] = None
    auto_generate: Optional[AutoGenerateConfig] = None
    status: ExamStatus = ExamStatus.PUBLISHED


class ExamUpdate(BaseModel):
    """Model cập nhật cấu hình bài thi"""
    title: Optional[str] = None
    grade: Optional[int] = Field(None, ge=1, le=12)
    duration_minutes: Optional[int] = Field(None, ge=5, le=180)
    schedule: Optional[ExamSchedule] = None
    settings: Optional[ExamSettings] = None
    status: Optional[ExamStatus] = None


class ExamResponse(BaseModel):
    """Model trả về bài thi"""
    id: str
    exam_code: Optional[str] = None
    title: str
    subject: str
    grade: int = 12
    duration_minutes: int
    total_points: float = 10.0
    schedule: Optional[Dict[str, Any]] = None
    settings: Optional[Dict[str, Any]] = None
    questions_list: List[Dict[str, Any]] = []
    question_count: Optional[int] = None
    stats_cache: Optional[ExamStatsCache] = None
    created_by: Optional[str] = None
    status: str = "DRAFT"
    created_at: Optional[datetime] = None
