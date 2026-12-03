# backend/app/main.py
# Ứng dụng FastAPI chính — CORS, include routers, startup events

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import init_validators, init_indexes, ping_db
from app.routers import auth, questions, exams, attempts, analytics, admin, demo


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Khởi tạo khi server start"""
    if settings.INIT_DB_ON_STARTUP:
        if ping_db():
            print("✅ Kết nối MongoDB thành công!")
            init_validators()
            print("✅ Đã thiết lập JSON Schema Validators")
            init_indexes()
            print("✅ Đã tạo 6 nhóm Database Indexes")
        else:
            print("❌ Không thể kết nối MongoDB! Kiểm tra lại MONGODB_URI trong file .env.")
    yield


app = FastAPI(
    title="Hệ thống ngân hàng câu hỏi đa năng và tổ chức thi trực tuyến - API",
    description="Hệ thống ngân hàng câu hỏi đa năng và tổ chức thi trực tuyến trên MongoDB (Nhóm 4)",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# Cấu hình CORS cho Frontend Next.js & Vercel deployments
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include tất cả routers (23 API endpoints)
app.include_router(auth.router)
app.include_router(questions.router)
app.include_router(exams.router)
app.include_router(attempts.router)
app.include_router(analytics.router)
app.include_router(admin.router)
app.include_router(demo.router)


@app.get("/", tags=["Root"])
async def root():
    """Health check endpoint"""
    return {
        "message": "EdTech Assessment Platform API",
        "version": "1.0.0",
        "docs": "/docs",
        "status": "running",
    }


@app.get("/health", tags=["Root"])
async def health_check():
    """Kiểm tra sức khỏe hệ thống"""
    mongo_ok = ping_db()
    return {
        "status": "healthy" if mongo_ok else "unhealthy",
        "database": "connected" if mongo_ok else "disconnected",
    }

