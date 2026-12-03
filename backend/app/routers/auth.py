# backend/app/routers/auth.py
# Router xác thực: Đăng ký, Đăng nhập, Lấy thông tin user hiện tại
# Endpoints 1-3: POST /api/auth/register, POST /api/auth/login, GET /api/auth/me

from fastapi import APIRouter, HTTPException, status, Depends
from datetime import datetime, timezone
import bcrypt
import re

from app.database import users_collection, get_next_userid
from app.models.user import UserRegister, UserLogin, UserResponse
from app.middleware.auth import create_access_token, get_current_user

router = APIRouter(prefix="/api/auth", tags=["Auth"])


def _normalize_user_profile(role: str, raw_profile: dict) -> dict:
    """Chuẩn hóa sub-document profile giống 100% cấu trúc dữ liệu mẫu trong collection users."""
    cls_raw = str(raw_profile.get("class_name") or "").strip()
    school_raw = str(raw_profile.get("school") or "").strip()
    grade_val = raw_profile.get("grade")

    if role == "ADMIN":
        return {
            "grade": None,
            "class_name": None,
            "school": school_raw or "Hệ thống EdTech Quốc Gia",
        }

    if role == "TEACHER":
        return {
            "grade": int(grade_val) if isinstance(grade_val, int) and 1 <= grade_val <= 12 else 12,
            "class_name": None,
            "school": school_raw or "THPT Chuyên Hà Nội - Amsterdam",
        }

    # STUDENT: tự động suy ra khối lớp từ mã lớp (VD: 10A1 -> 10, 11A2 -> 11, 12A1 -> 12)
    class_name = cls_raw or "12A1"
    m = re.match(r"^(10|11|12)", class_name)
    if m:
        inferred_grade = int(m.group(1))
    elif isinstance(grade_val, int) and 1 <= grade_val <= 12:
        inferred_grade = grade_val
    else:
        inferred_grade = 12

    return {
        "grade": inferred_grade,
        "class_name": class_name,
        "school": school_raw or "THPT Chuyên Hà Nội - Amsterdam",
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register(user_data: UserRegister):
    """Đăng ký tài khoản mới."""
    try:
        username_clean = user_data.username.strip()
        email_clean = str(user_data.email).strip().lower()
        full_name_clean = user_data.full_name.strip()

        if users_collection.find_one({"username": username_clean}):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Username đã tồn tại",
            )

        if users_collection.find_one({"email": email_clean}):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Email đã được sử dụng",
            )

        password_hash = bcrypt.hashpw(
            user_data.password.encode("utf-8"), bcrypt.gensalt()
        ).decode("utf-8")

        role_val = user_data.role.value
        new_userid = get_next_userid(role_val)
        raw_prof = user_data.profile.model_dump() if user_data.profile else {}

        user_doc = {
            "userid": new_userid,
            "username": username_clean,
            "email": email_clean,
            "password_hash": password_hash,
            "full_name": full_name_clean,
            "role": role_val,
            "profile": _normalize_user_profile(role_val, raw_prof),
            "status": "ACTIVE",
            "created_at": datetime.now(timezone.utc),
        }

        users_collection.insert_one(user_doc)

        return {
            "user_id": new_userid,
            "message": "Đăng ký thành công",
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi server: {str(e)}",
        )


@router.post("/login")
async def login(login_data: UserLogin):
    """Đăng nhập bằng username, mã định danh (AD/TC/ST...) hoặc email — trả về JWT access token."""
    try:
        ident = login_data.username.strip()
        user = users_collection.find_one(
            {
                "$or": [
                    {"username": ident},
                    {"userid": ident.upper()},
                    {"email": ident.lower()},
                ]
            }
        )
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Sai tên đăng nhập hoặc mật khẩu",
            )

        if user.get("status") == "INACTIVE":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Tài khoản đã bị vô hiệu hóa",
            )

        if not bcrypt.checkpw(
            login_data.password.encode("utf-8"),
            user["password_hash"].encode("utf-8"),
        ):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Sai tên đăng nhập hoặc mật khẩu",
            )

        access_token = create_access_token(
            user_id=user.get("userid", str(user["_id"])),
            username=user["username"],
            role=user["role"],
        )

        return {"access_token": access_token, "token_type": "bearer"}

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi server: {str(e)}",
        )


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: dict = Depends(get_current_user)):
    """Lấy thông tin user hiện tại từ JWT token."""
    return UserResponse(
        id=current_user["id"],
        username=current_user["username"],
        email=current_user["email"],
        full_name=current_user["full_name"],
        role=current_user["role"],
        profile=current_user.get("profile"),
        status=current_user.get("status", "ACTIVE"),
        created_at=current_user.get("created_at"),
    )
