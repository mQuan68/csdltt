# backend/app/middleware/auth.py
# Middleware xác thực JWT và kiểm tra quyền (role-based access control)

from fastapi import HTTPException, status, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import jwt
from datetime import datetime, timedelta, timezone
from bson import ObjectId

from app.config import settings
from app.database import users_collection

# Security scheme cho Swagger UI
security = HTTPBearer()


def create_access_token(user_id: str, username: str, role: str) -> str:
    """Tạo JWT access token"""
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.JWT_EXPIRE_MINUTES)
    payload = {
        "sub": user_id,
        "username": username,
        "role": role,
        "exp": expire,
        "iat": datetime.now(timezone.utc),
    }
    token = jwt.encode(
        payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM
    )
    return token


def decode_token(token: str) -> dict:
    """Giải mã JWT token"""
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token đã hết hạn",
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token không hợp lệ",
        )


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> dict:
    """
    Dependency: Lấy thông tin user hiện tại từ JWT token.
    Sử dụng trong các route cần xác thực.
    """
    token = credentials.credentials
    payload = decode_token(token)

    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token không chứa thông tin user",
        )

    try:
        user = users_collection.find_one({"userid": user_id})
        if not user and ObjectId.is_valid(user_id):
            user = users_collection.find_one({"_id": ObjectId(user_id)})
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User ID không hợp lệ",
        )

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User không tồn tại",
        )

    if user.get("status") == "INACTIVE":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản đã bị vô hiệu hóa",
        )

    resolved_id = user.get("userid", str(user["_id"]))
    return {
        "id": resolved_id,
        "userid": resolved_id,
        "username": user["username"],
        "email": user["email"],
        "full_name": user["full_name"],
        "role": user["role"],
        "profile": user.get("profile"),
        "status": user.get("status", "ACTIVE"),
        "created_at": user.get("created_at"),
    }


def require_role(*allowed_roles):
    """
    Dependency factory: Kiểm tra user có role được phép hay không.
    Sử dụng: Depends(require_role("ADMIN", "TEACHER"))
    """
    async def role_checker(current_user: dict = Depends(get_current_user)) -> dict:
        if current_user["role"] not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Chỉ {', '.join(allowed_roles)} mới có quyền truy cập",
            )
        return current_user

    return role_checker

