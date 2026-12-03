# backend/app/models/user.py
# Pydantic models cho Users

from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from enum import Enum
from datetime import datetime


class UserRole(str, Enum):
    ADMIN = "ADMIN"
    TEACHER = "TEACHER"
    STUDENT = "STUDENT"


class UserStatus(str, Enum):
    ACTIVE = "ACTIVE"
    INACTIVE = "INACTIVE"


class UserProfile(BaseModel):
    """Thông tin bổ sung của user"""
    grade: Optional[int] = None
    class_name: Optional[str] = None
    school: Optional[str] = None


class UserRegister(BaseModel):
    """Model đăng ký tài khoản"""
    username: str = Field(..., min_length=3, max_length=50, description="Tên đăng nhập")
    email: EmailStr = Field(..., description="Email")
    password: str = Field(..., min_length=6, description="Mật khẩu")
    full_name: str = Field(..., min_length=2, description="Họ tên đầy đủ")
    role: UserRole = Field(default=UserRole.STUDENT, description="Vai trò")
    profile: Optional[UserProfile] = None


class UserLogin(BaseModel):
    """Model đăng nhập"""
    username: str = Field(..., description="Tên đăng nhập")
    password: str = Field(..., description="Mật khẩu")


class UserResponse(BaseModel):
    """Model trả về thông tin user (không có password)"""
    id: str
    username: str
    email: str
    full_name: str
    role: str
    profile: Optional[UserProfile] = None
    status: str = "ACTIVE"
    created_at: Optional[datetime] = None


class UserStatusUpdate(BaseModel):
    """Model cập nhật trạng thái user"""
    status: UserStatus

