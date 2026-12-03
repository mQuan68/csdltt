# EdTech Assessment Platform

> Hệ thống ngân hàng câu hỏi đa năng và tổ chức thi trực tuyến - Bài tập cuối kỳ môn Cơ sở dữ liệu tiên tiến (Nhóm 4)

Ứng dụng web full-stack phục vụ quản lý câu hỏi, tổ chức thi, và phân tích năng lực học sinh theo thời gian thực. Hệ thống được xây dựng trên nền tảng **FastAPI + MongoDB + Next.js 14**, khai thác tối đa các tính năng NoSQL gồm JSON Schema Validation, 6 nhóm Compound Index, và 5 Aggregation Pipeline phân tích dữ liệu giáo dục quy mô 5.000+ lượt thi.

---

## Mục lục

- [Tính năng nổi bật](#tính-năng-nổi-bật)
- [Kiến trúc hệ thống](#kiến-trúc-hệ-thống)
- [Yêu cầu hệ thống](#yêu-cầu-hệ-thống)
- [Cài đặt & Khởi chạy](#cài-đặt--khởi-chạy)
  - [1. Clone repository](#1-clone-repository)
  - [2. Backend (FastAPI)](#2-backend-fastapi)
  - [3. Frontend (Next.js)](#3-frontend-nextjs)
  - [4. Seed dữ liệu mẫu](#4-seed-dữ-liệu-mẫu)
- [Tài khoản mặc định](#tài-khoản-mặc-định)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [API Reference](#api-reference)
- [Database Schema](#database-schema)
- [Công nghệ sử dụng](#công-nghệ-sử-dụng)

---

## Tính năng nổi bật

### Phân hệ học sinh
| Tính năng | Mô tả |
|-----------|-------|
| **Làm bài thi** | Phòng thi tập trung (Focus Mode), ẩn sidebar, bộ đếm giờ trực tiếp |
| **Cắm cờ xem lại** | Đánh dấu câu phân vân trong khi thi, bộ lọc "Xem lại (X)" |
| **Hồ sơ năng lực** | Biểu đồ radar theo chuyên đề, bảng chi tiết tỷ lệ đúng/sai từng môn |
| **Lịch sử làm bài** | Xem lại đáp án và điểm số toàn bộ các lần thi |

### Phân hệ giáo viên
| Tính năng | Mô tả |
|-----------|-------|
| **Ngân hàng câu hỏi** | CRUD 4 loại câu hỏi: trắc nghiệm, đúng/sai nhóm, tự luận ngắn, ghép nối |
| **Quản lý đề thi** | Tạo đề, lọc theo môn, phân trang, chỉnh sửa cấu hình ngay trong modal |
| **Phân tích đề thi** | Phổ điểm, bảng xếp hạng thí sinh, thống kê câu hỏi hay sai |
| **Hồ sơ học sinh** | Tìm kiếm theo tên/mã/lớp với gợi ý tự động, biểu đồ năng lực |

### Phân hệ quản trị viên
| Tính năng | Mô tả |
|-----------|-------|
| **Quản lý người dùng** | CRUD tài khoản, phân quyền 3 cấp (admin / giáo viên / học sinh) |
| **Kiểm tra Schema** | Xem cấu trúc JSON Schema Validator đang áp dụng trên MongoDB |

---

## Kiến trúc hệ thống

```
┌─────────────────────────────┐       ┌────────────────────────────────┐
│   Frontend — Next.js 14     │       │   Backend — FastAPI             │
│   localhost:3000            │──────▶│   localhost:8000               │
│                             │  HTTP │                                │
│  • App Router + TypeScript  │       │  • 23 REST API Endpoints       │
│  • Tailwind CSS             │       │  • JWT Authentication          │
│  • Recharts (biểu đồ)       │       │  • 5 Aggregation Pipelines     │
│  • DnD Kit (ghép nối)       │       │  • JSON Schema Validation      │
└─────────────────────────────┘       └────────────────┬───────────────┘
                                                       │ PyMongo
                                      ┌────────────────▼───────────────┐
                                      │   MongoDB Atlas (Cloud)         │
                                      │   edtech_assessment            │
                                      │                                │
                                      │  • users          (2.055 docs) │
                                      │  • questions      (5.000 docs) │
                                      │  • exams          (50 docs)    │
                                      │  • exam_attempts  (5.000 docs) │
                                      └────────────────────────────────┘
```

---

## Yêu cầu hệ thống

| Thành phần | Phiên bản tối thiểu |
|-----------|---------------------|
| Python | 3.11+ |
| Node.js | 18.17+ |
| npm | 9+ |
| MongoDB | Atlas (cloud) hoặc local 6.0+ |

> **Lưu ý:** Dự án đang được cấu hình sẵn kết nối MongoDB Atlas. Nếu muốn chạy local, thay `MONGODB_URI` trong file `.env` bằng `mongodb://localhost:27017`.

---

## Cài đặt & Khởi chạy

### 1. Clone repository

```bash
git clone https://github.com/mQuan68/csdltt.git
cd csdltt
```

---

### 2. Backend (FastAPI)

```bash
cd backend
```

**Tạo môi trường ảo và cài dependencies:**

```bash
# Windows
python -m venv .venv
.venv\Scripts\activate

# macOS / Linux
python3 -m venv .venv
source .venv/bin/activate
```

```bash
pip install -r requirements.txt
```

**Cấu hình môi trường:**

Tạo file `.env` trong thư mục `backend/` (hoặc sử dụng file có sẵn):

```env
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/
DATABASE_NAME=edtech_assessment
JWT_SECRET_KEY=your-secret-key-here
JWT_ALGORITHM=HS256
JWT_EXPIRE_MINUTES=1440
```

**Khởi chạy server:**

```bash
python run.py
```

> Server FastAPI khởi động tại **http://localhost:8000**
> Swagger UI (API Docs): **http://localhost:8000/docs**
> Health check: **http://localhost:8000/health**

---

### 3. Frontend (Next.js)

Mở terminal mới (giữ backend đang chạy):

```bash
cd frontend
```

```bash
npm install
```

```bash
npm run dev
```

> Ứng dụng frontend khởi động tại **http://localhost:3000**

---

### 4. Seed dữ liệu mẫu (3 Mốc quy mô thực nghiệm & Cơ chế Rollback)

Hệ thống cung cấp **3 script độc lập, thông minh và có tính lũy đẳng (Idempotent)** tương ứng với 3 mốc dữ liệu thử nghiệm trong bài tập lớn:

| Quy mô | File thực thi | Lệnh nạp dữ liệu | Lệnh Rollback (Thu hồi) | Ghi chú kế thừa |
|---|---|---|---|---|
| **Mốc 1 (5.000)** | `seed_5k.py` | `python seed_5k.py` | `python seed_5k.py --reset` | Khởi tạo nền tảng users, questions, exams & 5.000 attempts gốc |
| **Mốc 2 (50.000)** | `seed_50k.py` | `python seed_50k.py` | `python seed_50k.py --rollback` | Từ 0 $\rightarrow$ ra 50K; từ 5K $\rightarrow$ nạp thêm 45K (giữ nguyên 5K đầu) |
| **Mốc 3 (100.000)** | `seed_100k.py` | `python seed_100k.py` | `python seed_100k.py --rollback` (về 50K)<br>`python seed_100k.py --rollback-to-5k` (về 5K) | Từ 0 $\rightarrow$ ra 100K; từ 50K $\rightarrow$ nạp thêm 50K (kế thừa trọn vẹn) |

> Hoặc sử dụng script điều phối duy nhất: `python seed_data.py [5k|50k|100k]`.

Script ở mốc 5.000 gốc sẽ tự động tạo:
- **2.055 tài khoản** (5 Admin, 50 Giáo viên, 2.000 Học sinh)
- **5.000 câu hỏi** đa dạng (MCQ, Đúng/Sai nhóm, Tự luận ngắn, Ghép nối) trên 9 môn thi trắc nghiệm và 42 chuyên đề
- **50 đề thi** (mỗi đề 10 câu, thời gian 45 phút)
- **5.000 lượt thi gốc** (gắn nhãn `seed_batch: "BATCH_1_INITIAL_5K"`, mô phỏng hành vi học sinh thực tế theo dữ liệu Kaggle EdNet / Riiid)

---

## Tài khoản mặc định

Sau khi seed xong, có thể đăng nhập bằng các tài khoản sau:

| Vai trò | Username | Mật khẩu | Mã ID |
|---------|----------|-----------|-------|
| **Admin** | `admin1` | `123456` | AD000001 |
| **Giáo viên** | `teacher1` | `123456` | TC000001 |
| **Học sinh** | `student1` | `123456` | ST000001 |

---

## Cấu trúc thư mục

```
Final_project/
├── backend/
│   ├── app/
│   │   ├── middleware/
│   │   │   └── auth.py          # JWT middleware
│   │   ├── models/              # Pydantic request/response schemas
│   │   │   ├── attempt.py
│   │   │   ├── exam.py
│   │   │   ├── question.py
│   │   │   └── user.py
│   │   ├── routers/             # API endpoints (23 routes)
│   │   │   ├── admin.py
│   │   │   ├── analytics.py     # Các Aggregation Pipelines thống kê
│   │   │   ├── attempts.py      # Làm bài & nộp bài
│   │   │   ├── auth.py          # Đăng ký / Đăng nhập
│   │   │   ├── demo.py          # Kiểm thử $jsonSchema Validation (mã 121)
│   │   │   ├── exams.py
│   │   │   └── questions.py
│   │   ├── services/
│   │   │   └── grading.py       # Chấm điểm tự động
│   │   ├── config.py
│   │   ├── database.py          # Kết nối MongoDB + JSON Schema + Indexes
│   │   └── main.py              # FastAPI app entry point
│   ├── .env                     # Biến môi trường (không commit lên git thật)
│   ├── requirements.txt
│   ├── run.py                   # Khởi chạy uvicorn
│   ├── seed_5k.py               # [Mốc 1] Script nạp/thu hồi mốc 5.000 bản ghi
│   ├── seed_50k.py              # [Mốc 2] Script nạp/thu hồi mốc 50.000 bản ghi
│   ├── seed_100k.py             # [Mốc 3] Script nạp/thu hồi mốc 100.000 bản ghi
│   └── seed_data.py             # Script điều phối chung (5k, 50k, 100k)
│
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── admin/           # Trang quản trị viên
│   │   │   ├── login/           # Đăng nhập
│   │   │   ├── register/        # Đăng ký
│   │   │   ├── student/
│   │   │   │   ├── exams/       # Danh sách đề thi
│   │   │   │   ├── results/     # Lịch sử & Hồ sơ năng lực
│   │   │   │   └── take-exam/   # Phòng thi (Focus Mode)
│   │   │   └── teacher/
│   │   │       ├── analytics/   # Phân tích đề thi & Hồ sơ học sinh
│   │   │       ├── exams/       # Quản lý đề thi
│   │   │       └── questions/   # Ngân hàng câu hỏi
│   │   ├── components/
│   │   │   ├── charts/          # Recharts: Radar, Phổ điểm
│   │   │   └── questions/       # Form render từng loại câu hỏi
│   │   ├── contexts/            # AuthContext, ToastContext
│   │   └── lib/
│   │       ├── api.ts           # Toàn bộ HTTP client calls
│   │       └── types.ts         # TypeScript interfaces
│   ├── package.json
│   └── tailwind.config.ts
│
├── .gitignore
└── README.md
```

---

## API Reference

Backend cung cấp **23 REST API endpoints** được nhóm theo domain. Xem đầy đủ tại **http://localhost:8000/docs** sau khi khởi chạy server.

| Nhóm | Prefix | Mô tả |
|------|--------|-------|
| Auth | `/api/auth` | Đăng ký, đăng nhập, thông tin user hiện tại |
| Questions | `/api/questions` | CRUD câu hỏi, lọc theo môn/độ khó/loại |
| Exams | `/api/exams` | CRUD đề thi, cập nhật cấu hình |
| Attempts | `/api/attempts` | Bắt đầu thi, lưu tiến độ, nộp bài, chấm điểm |
| Analytics | `/api/analytics` | Phổ điểm, phân tích câu hỏi khó, hồ sơ năng lực, tìm kiếm học sinh, bảng điểm |
| Admin | `/api/admin` | Quản lý người dùng, thống kê hệ thống & chỉ mục |
| Demo | `/api/demo` | Kiểm thử trực tiếp bộ quy tắc `$jsonSchema` của MongoDB |

---

## Database Schema

MongoDB `edtech_assessment` gồm 4 collections với JSON Schema Validation:

| Collection | Documents | Mô tả |
|-----------|-----------|-------|
| `users` | 2.055 | Tài khoản 3 vai trò: ADMIN / TEACHER / STUDENT |
| `questions` | 5.000 | Câu hỏi đa hình: MCQ_SINGLE, TRUE_FALSE_GROUP, SHORT_ANSWER, MATCHING |
| `exams` | 50 | Đề thi kèm danh sách câu hỏi nhúng (embedded) |
| `exam_attempts` | 5.000 | Lượt làm bài (hỗ trợ mở rộng 50.000 / 100.000 bản ghi khi đo hiệu năng) |

**6 nhóm chỉ mục (14 chỉ mục tùy chỉnh)** được khởi tạo tự động trong `database.py` khi server khởi động:
- `idx_attempts_exam_status_score` — Compound Index `{ exam_id: 1, status: 1, total_score: -1 }` xếp hạng thí sinh theo đề thi
- `idx_attempts_student_submitted` — Compound Index `{ student_id: 1, submitted_at: -1 }` tra cứu lịch sử thi cá nhân
- `idx_attempts_answers_question_id` — Multikey Index `{ "answers.question_id": 1 }` phân tích câu hỏi trên mảng nhúng
- `idx_questions_matrix` — Compound Index `{ subject: 1, topic: 1, difficulty: 1, question_type: 1 }` lọc ngân hàng câu hỏi
- `idx_questions_tags` & `idx_questions_fulltext` — Multikey Index mảng `tags` và Text Index tìm kiếm toàn văn
- Nhóm Unique & Single Field Indexes trên `userid`, `username`, `email`, `role`, `question_id`, `exam_code`, `status`, `created_by`

---

## Công nghệ sử dụng

**Backend**
- [FastAPI](https://fastapi.tiangolo.com/) — Python web framework hiệu năng cao
- [PyMongo](https://pymongo.readthedocs.io/) — MongoDB driver chính thức cho Python
- [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) — Cloud database (NoSQL)
- [PyJWT](https://pyjwt.readthedocs.io/) + [bcrypt](https://pypi.org/project/bcrypt/) — Xác thực JWT & mã hóa mật khẩu
- [Pydantic v2](https://docs.pydantic.dev/) — Validation & serialization dữ liệu

**Frontend**
- [Next.js 14](https://nextjs.org/) (App Router) — React framework full-stack
- [TypeScript](https://www.typescriptlang.org/) — Type-safe JavaScript
- [Tailwind CSS](https://tailwindcss.com/) — Utility-first CSS framework
- [Recharts](https://recharts.org/) — Biểu đồ radar, phổ điểm
- [DnD Kit](https://dndkit.com/) — Drag & drop (câu hỏi ghép nối)
- [Lucide React](https://lucide.dev/) — Icon library

---

## Dữ liệu tham chiếu học thuật

Nội dung câu hỏi và hành vi thi được xây dựng tham chiếu từ:
- **[Quyết định 764/QĐ-BGDĐT (2024)](https://thuvienphapluat.vn/van-ban/Giao-duc/Quyet-dinh-764-QD-BGDDT-2024-cau-truc-dinh-dang-de-thi-Ky-thi-tot-nghiep-trung-hoc-pho-thong-601389.aspx)** — Cấu trúc định dạng đề thi Kỳ thi tốt nghiệp THPT từ năm 2025 (Bộ Giáo dục và Đào tạo).
- **[VNHSGE (GitHub)](https://github.com/Xdao85/VNHSGE)** — Vietnamese High School Graduation Examination Dataset (HCMUT) / Bản mirror [HuggingFace](https://huggingface.co/datasets/roshansk23/Vietnam_HighSchool_Exam_Dataset).
- **[SeaExam / MMLU Vietnamese](https://huggingface.co/datasets/SeaLLMs/SeaExam)** — Benchmark câu hỏi trắc nghiệm phổ thông & học thuật tiếng Việt / Tham khảo thêm [BKAI vi-alpaca](https://huggingface.co/datasets/bkai-foundation-models/vi-alpaca).
- **[EdNet & Riiid](https://www.kaggle.com/competitions/riiid-test-answer-prediction/data)** — Student Assessment Interaction Logs (Kaggle).

---

> **Nhóm 4** · Học phần Cơ sở dữ liệu tiên tiến · Năm 2026
