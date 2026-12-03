# backend/app/config.py
# Cấu hình ứng dụng — đọc biến môi trường từ file .env

import os
from dotenv import load_dotenv

load_dotenv()


class Settings:
    """Cấu hình ứng dụng"""
    MONGODB_URI: str = os.getenv("MONGODB_URI", "mongodb://localhost:27017")
    DATABASE_NAME: str = os.getenv("DATABASE_NAME", "edtech_assessment")
    JWT_SECRET_KEY: str = os.getenv(
        "JWT_SECRET_KEY", "edtech-assessment-group4-secret-key-2026"
    )
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
    JWT_EXPIRE_MINUTES: int = int(os.getenv("JWT_EXPIRE_MINUTES", "1440"))
    CORS_ORIGINS: list[str] = [
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:3000,http://127.0.0.1:3000,http://localhost:8000",
        ).split(",")
        if origin.strip()
    ]
    INIT_DB_ON_STARTUP: bool = (
        os.getenv(
            "INIT_DB_ON_STARTUP",
            "false" if os.getenv("VERCEL") else "true",
        ).lower()
        in ("1", "true", "yes")
    )


settings = Settings()

