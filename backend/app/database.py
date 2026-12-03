# backend/app/database.py
# Kết nối PyMongo tới MongoDB, khởi tạo JSON Schema Validation và 6 nhóm Index

from pymongo import MongoClient
from pymongo.errors import CollectionInvalid
from app.config import settings

# Tạo client kết nối MongoDB
client = MongoClient(
    settings.MONGODB_URI,
    serverSelectionTimeoutMS=5000,
    connectTimeoutMS=5000,
)

# Lấy database
db = client[settings.DATABASE_NAME]

# 4 Collections chính của hệ thống
users_collection = db["users"]
questions_collection = db["questions"]
exams_collection = db["exams"]
attempts_collection = db["exam_attempts"]

# ==================== JSON SCHEMA VALIDATORS (§2.1) ====================

QUESTIONS_VALIDATOR = {
    "$jsonSchema": {
        "bsonType": "object",
        "required": [
            "subject",
            "question_type",
            "difficulty",
            "content",
            "payload",
            "created_by",
        ],
        "properties": {
            "question_type": {
                "enum": [
                    "MCQ_SINGLE",
                    "TRUE_FALSE_GROUP",
                    "SHORT_ANSWER",
                    "MATCHING",
                ],
                "description": "Loại câu hỏi phải thuộc danh sách cho phép",
            },
            "difficulty": {
                "enum": [
                    "NHAN_BIET",
                    "THONG_HIEU",
                    "VAN_DUNG",
                    "VAN_DUNG_CAO",
                ],
                "description": "Mức độ khó theo thang phân loại Bloom",
            },
            "subject": {
                "bsonType": "string",
                "description": "Tên môn học bắt buộc là chuỗi ký tự",
            },
        },
    }
}

ATTEMPTS_VALIDATOR = {
    "$jsonSchema": {
        "bsonType": "object",
        "required": ["exam_id", "student_id", "status", "started_at"],
        "properties": {
            "status": {
                "enum": ["IN_PROGRESS", "SUBMITTED", "GRADED"],
                "description": "Trạng thái bài thi phải thuộc danh sách cho phép",
            },
            "total_score": {
                "bsonType": ["double", "int", "null"],
                "minimum": 0,
                "maximum": 10,
                "description": "Điểm tổng kết phải nằm trong khoảng từ 0 đến 10",
            },
        },
    }
}


def init_validators():
    """
    Tạo 4 collections và áp dụng JSON Schema Validation (§2.1 nganhangdethi.md).
    Nếu collection đã tồn tại thì dùng collMod để cập nhật validator mà không mất dữ liệu.
    """
    existing = set(db.list_collection_names())

    for coll_name in ["users", "exams"]:
        if coll_name not in existing:
            try:
                db.create_collection(coll_name)
            except CollectionInvalid:
                pass

    # Collection questions kèm validator
    if "questions" not in existing:
        try:
            db.create_collection("questions", validator=QUESTIONS_VALIDATOR)
        except CollectionInvalid:
            pass
    else:
        db.command("collMod", "questions", validator=QUESTIONS_VALIDATOR)

    # Collection exam_attempts kèm validator
    if "exam_attempts" not in existing:
        try:
            db.create_collection("exam_attempts", validator=ATTEMPTS_VALIDATOR)
        except CollectionInvalid:
            pass
    else:
        db.command("collMod", "exam_attempts", validator=ATTEMPTS_VALIDATOR)


def init_indexes():
    """Tạo 6 nhóm indexes cho các collections theo §1.8 nganhangdethi.md"""
    # Nhóm 1: Compound Index phục vụ Bảng xếp hạng và lọc điểm thi (exam_attempts)
    attempts_collection.create_index(
        [("exam_id", 1), ("status", 1), ("total_score", -1)],
        name="idx_attempts_exam_status_score",
    )

    # Nhóm 2: Compound Index phục vụ tra cứu lịch sử thi của học sinh (exam_attempts)
    attempts_collection.create_index(
        [("student_id", 1), ("submitted_at", -1)],
        name="idx_attempts_student_submitted",
    )

    # Nhóm 3: Multikey Index phục vụ phân tích chất lượng câu hỏi trên mảng nhúng (exam_attempts)
    attempts_collection.create_index(
        [("answers.question_id", 1)],
        name="idx_attempts_answers_question_id",
    )

    # Nhóm 4: Compound Index phục vụ lọc câu hỏi theo ma trận đề (questions)
    questions_collection.create_index(
        [("subject", 1), ("topic", 1), ("difficulty", 1), ("question_type", 1)],
        name="idx_questions_matrix",
    )

    # Nhóm 5: Multikey Index & Text Index phục vụ tìm kiếm theo thẻ và nội dung (questions)
    questions_collection.create_index([("tags", 1)], name="idx_questions_tags")
    questions_collection.create_index(
        [("content", "text"), ("explanation", "text")],
        name="idx_questions_fulltext",
    )

    # Nhóm 6: Unique Index cho định danh nghiệp vụ (users, questions, exams)
    users_collection.create_index("userid", unique=True, name="idx_users_userid")
    users_collection.create_index("username", unique=True, name="idx_users_username")
    users_collection.create_index("email", unique=True, name="idx_users_email")
    users_collection.create_index("role", name="idx_users_role")

    questions_collection.create_index(
        "question_id", unique=True, name="idx_questions_question_id"
    )

    # Indexes cho đề thi (exams)
    exams_collection.create_index(
        "exam_code", unique=True, name="idx_exams_exam_code"
    )
    exams_collection.create_index("status", name="idx_exams_status")
    exams_collection.create_index("created_by", name="idx_exams_created_by")


def get_next_userid(role: str) -> str:
    """Sinh mã userid 6 chữ số tiếp theo theo role (AD000001, TC000001, ST000001)"""
    prefix_map = {"ADMIN": "AD", "TEACHER": "TC", "STUDENT": "ST"}
    prefix = prefix_map.get(role, "ST")
    last_user = users_collection.find_one(
        {"userid": {"$regex": f"^{prefix}[0-9]+$"}},
        sort=[("userid", -1)],
    )
    if last_user and last_user.get("userid"):
        try:
            next_num = int(last_user["userid"][len(prefix) :]) + 1
        except ValueError:
            next_num = users_collection.count_documents({"role": role}) + 1
    else:
        next_num = 1
    return f"{prefix}{next_num:06d}"


def get_next_question_id() -> str:
    """Sinh mã question_id 6 chữ số tiếp theo (Q000001, Q000002...)"""
    last_q = questions_collection.find_one(
        {"question_id": {"$regex": "^Q[0-9]+$"}},
        sort=[("question_id", -1)],
    )
    if last_q and last_q.get("question_id"):
        try:
            next_num = int(last_q["question_id"][1:]) + 1
        except ValueError:
            next_num = questions_collection.count_documents({}) + 1
    else:
        next_num = 1
    return f"Q{next_num:06d}"


def get_next_exam_code() -> str:
    """Sinh mã exam_code tiếp theo (EXAM-2026-001, EXAM-2026-002...)"""
    last_exam = exams_collection.find_one(
        {"exam_code": {"$regex": "^EXAM-2026-[0-9]+$"}},
        sort=[("exam_code", -1)],
    )
    if last_exam and last_exam.get("exam_code"):
        try:
            next_num = int(last_exam["exam_code"].split("-")[-1]) + 1
        except ValueError:
            next_num = exams_collection.count_documents({}) + 1
    else:
        next_num = 1
    return f"EXAM-2026-{next_num:03d}"


def ping_db() -> bool:
    """Kiểm tra kết nối MongoDB"""
    try:
        client.admin.command("ping")
        return True
    except Exception:
        return False

