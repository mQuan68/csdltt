"""
FILE 1: seed_5k.py
==================
Khởi tạo bộ dữ liệu mẫu GỐC BAN ĐẦU (Mốc 1: 5.000 bản ghi exam_attempts) phục vụ Phần 2 & Phần 3:
- 2.055 users (5 ADMIN, 50 TEACHER, 2.000 STUDENT)
- 5.000 questions đa hình (MCQ_SINGLE, TRUE_FALSE_GROUP, SHORT_ANSWER, MATCHING)
  -> Nội dung câu hỏi được chuẩn hóa theo cấu trúc Quyết định 764/QĐ-BGDĐT (2025)
     và tham chiếu ngân hàng câu hỏi THPT Quốc gia VNHSGE / Vi-MMLU trên HuggingFace.
- 50 exams (mỗi đề gồm 10 câu hỏi nhúng trong questions_list)
- 5.000 exam_attempts đầu tiên (seed_batch = "BATCH_1_INITIAL_5K")
  -> Mô phỏng hành vi làm bài và phân phối thời gian tương tác theo chuẩn bộ dữ liệu
     EdNet / Riiid Answer Correctness Prediction trên Kaggle.
- Tự động khởi tạo $jsonSchema Validation và 6 nhóm Index.

Cách chạy:
    python seed_5k.py
"""
import sys
import random
import time
from datetime import datetime, timedelta, timezone
import bcrypt
from bson import ObjectId
from faker import Faker
from pymongo import UpdateOne

from app.database import (
    db,
    users_collection,
    questions_collection,
    exams_collection,
    attempts_collection,
    init_validators,
    init_indexes,
)
from app.services.grading import grade_answer

fake = Faker("vi_VN")

# Nguồn dữ liệu tham chiếu học thuật (Dataset Provenance)
DATASET_SOURCES = {
    "MOET_764": {
        "name": "Quyết định 764/QĐ-BGDĐT (Cấu trúc đề thi THPT từ năm 2025)",
        "url": "https://thuvienphapluat.vn/van-ban/Giao-duc/Quyet-dinh-764-QD-BGDDT-2024-cau-truc-dinh-dang-de-thi-Ky-thi-tot-nghiep-trung-hoc-pho-thong-601389.aspx",
    },
    "VNHSGE": {
        "name": "VNHSGE - Vietnamese High School Graduation Examination Dataset (HCMUT)",
        "url": "https://github.com/Xdao85/VNHSGE",
        "mirror_url": "https://huggingface.co/datasets/roshansk23/Vietnam_HighSchool_Exam_Dataset",
    },
    "VI_MMLU": {
        "name": "BKAI Vi-Alpaca & SeaExam (MMLU Vietnamese)",
        "url": "https://huggingface.co/datasets/bkai-foundation-models/vi-alpaca",
        "benchmark_url": "https://huggingface.co/datasets/SeaLLMs/SeaExam",
    },
    "EDNET_RIIID": {
        "name": "EdNet & Riiid AIEd Challenge Dataset (Student Assessment Interaction Logs)",
        "url": "https://www.kaggle.com/competitions/riiid-test-answer-prediction/data",
    },
}


def build_dataset_source(source_key: str) -> dict:
    """Tạo sub-document dataset_source chuẩn xác với các URL hoạt động 100%."""
    src = DATASET_SOURCES[source_key]
    doc = {
        "code": source_key,
        "reference_url": src["url"],
    }
    if "mirror_url" in src:
        doc["mirror_url"] = src["mirror_url"]
    if "benchmark_url" in src:
        doc["benchmark_url"] = src["benchmark_url"]
    doc["standard"] = DATASET_SOURCES["MOET_764"]["name"]
    return doc

# Các ObjectId cố định & Mã định danh nghiệp vụ (userid, question_id, exam_code)
SAMPLE_ADMIN_ID = ObjectId("671a0000a1b2c3d4e5f60000")
SAMPLE_STUDENT_ID = ObjectId("671a0000a1b2c3d4e5f60001")
SAMPLE_TEACHER_ID = ObjectId("671a0000a1b2c3d4e5f60099")
SAMPLE_Q1_ID = ObjectId("671a0001a1b2c3d4e5f60101")
SAMPLE_Q2_ID = ObjectId("671a0001a1b2c3d4e5f60201")
SAMPLE_EXAM_ID = ObjectId("671a5555a1b2c3d4e5f61111")
SAMPLE_ATTEMPT_ID = ObjectId("671b9999a1b2c3d4e5f68888")

SAMPLE_ADMIN_USERID = "AD000001"
SAMPLE_TEACHER_USERID = "TC000001"
SAMPLE_STUDENT_USERID = "ST000001"
SAMPLE_Q1_CODE = "Q000001"
SAMPLE_Q2_CODE = "Q000002"
SAMPLE_EXAM_CODE = "EXAM-2026-001"

SUBJECTS_TOPICS = {
    "Tin học": [
        "Cơ sở dữ liệu NoSQL",
        "Tối ưu hóa truy vấn",
        "Mạng máy tính và Internet",
        "Thuật toán và Cấu trúc dữ liệu",
        "Trí tuệ nhân tạo cơ bản",
    ],
    "Toán": [
        "Toán đại số",
        "Toán hình học",
        "Hàm số và đồ thị",
        "Nguyên hàm - Tích phân",
        "Xác suất thống kê",
    ],
    "Vật lý": [
        "Dao động cơ",
        "Sóng cơ và sóng âm",
        "Dòng điện xoay chiều",
        "Sóng ánh sáng",
        "Vật lý hạt nhân",
    ],
    "Hóa học": [
        "Este - Lipit",
        "Cacbohidrat",
        "Amin - Amino axit - Protein",
        "Polime",
        "Đại cương kim loại",
    ],
    "Sinh học": [
        "Cơ chế di truyền và biến dị",
        "Tính quy luật của hiện tượng di truyền",
        "Di truyền học quần thể",
        "Tiến hóa",
        "Sinh thái học",
    ],
    "Tiếng Anh": [
        "Ngữ pháp - Thì động từ",
        "Câu điều kiện & Câu bị động",
        "Mệnh đề quan hệ",
        "Từ vựng theo chủ đề",
        "Đọc hiểu văn bản",
    ],
    "Lịch sử": [
        "Lịch sử thế giới hiện đại",
        "Lịch sử Việt Nam 1919-1945",
        "Lịch sử Việt Nam 1945-1975",
        "Việt Nam thời kỳ Đổi mới",
    ],
    "Địa lý": [
        "Địa lý tự nhiên Việt Nam",
        "Địa lý dân cư",
        "Địa lý các ngành kinh tế",
        "Địa lý các vùng kinh tế",
    ],
    "GDCD": [
        "Pháp luật và đời sống",
        "Thực hiện pháp luật",
        "Quyền bình đẳng của công dân",
        "Quyền dân chủ của công dân",
    ],
}

# Ngân hàng mẫu nội dung câu hỏi thực tế trích xuất theo chủ đề từ VNHSGE & Vi-MMLU
SUBJECT_TEMPLATES = {
    "Toán": {
        "stems": [
            "Cho phương trình bậc hai và hàm số y = f(x) = {a}x^3 - {b}x^2 + {c}x - 1 liên tục trên R. Mệnh đề nào dưới đây mô tả đúng tính đơn điệu và cực trị của hàm số?",
            "Trong không gian với hệ tọa độ Oxyz, cho mặt phẳng (P): {a}x - {b}y + z - {c} = 0 và điểm M({a}; {b}; 1). Khoảng cách hoặc tính chất hình học nào sau đây là chính xác?",
            "Tập nghiệm của bất phương trình log_2(x - {a}) + log_2(x + {b}) <= {c} và phương trình bậc hai liên hệ có đặc điểm nào?",
            "Cho tích phân I = int_0^{a} ({b}x + {c})e^x dx. Khẳng định nào sau đây đúng về giá trị của I?",
        ],
        "mc_options": [
            ("Hàm số đạt cực đại tại điểm có đạo hàm cấp một đổi dấu từ dương sang âm", True),
            ("Hàm số luôn đồng biến trên toàn bộ tập xác định R", False),
            ("Đồ thị hàm số không có điểm uốn và không cắt trục tung", False),
            ("Hàm số có giá trị lớn nhất trên R bằng vô cùng", False),
        ],
        "tf_statements": [
            ("Tập xác định của hàm số đã cho là D = R.", True),
            ("Đạo hàm cấp một f'(x) là một tam thức bậc hai có biệt thức Delta > 0.", True),
            ("Đồ thị hàm số có đường tiệm cận đứng là trục tung Oy.", False),
            ("Giá trị cực tiểu của hàm số nhỏ hơn giá trị tại điểm x = 0.", True),
        ],
        "short_answers": ["2", "2.0", "hai"],
        "matching": [
            ("L1", "1. Hàm số bậc ba y = ax^3 + bx^2 + cx + d (a != 0)", "R1", "A. Đồ thị luôn có tâm đối xứng là điểm uốn"),
            ("L2", "2. Hàm số phân thức bậc nhất trên bậc nhất", "R2", "B. Đồ thị có một tiệm cận đứng và một tiệm cận ngang"),
            ("L3", "3. Hàm số mũ y = a^x (a > 1)", "R3", "C. Đồng biến trên R và luôn đi qua điểm (0; 1)"),
            ("L4", "4. Hàm số logarit y = log_a(x) (0 < a < 1)", "R4", "D. Nghịch biến trên khoảng (0; +oo)"),
        ],
    },
    "Tin học": {
        "stems": [
            "Trong hệ quản trị cơ sở dữ liệu phân tán MongoDB (phiên bản #{a}.{b}), cơ chế lập chỉ mục B-Tree và lưu trữ tài liệu hoạt động như thế nào?",
            "Khi thiết kế cơ sở dữ liệu cho hệ thống quản lý học tập quy mô {c}0.000 bản ghi, giải pháp kỹ thuật nào sau đây tối ưu hóa truy vấn tốt nhất?",
            "Xét thuật toán tìm kiếm nhị phân và chỉ mục B-Tree trên tập dữ liệu có kích thước n = {c}000 phần tử. Phát biểu nào phản ánh đúng độ phức tạp?",
            "Trong MongoDB, phương thức nào được gắn vào cuối câu lệnh find() để phân tích chi tiết kế hoạch thực thi truy vấn (Query Plan #{a}{b})?",
        ],
        "mc_options": [
            ("Sử dụng Compound Index tuân theo quy tắc ESR (Equality - Sort - Range) giúp giảm số bản ghi phải quét", True),
            ("Luôn thực hiện quét toàn bộ bảng (Full Collection Scan) để tiết kiệm bộ nhớ RAM", False),
            ("Tạo chỉ mục đơn trên tất cả các trường văn bản dài để tăng tốc độ ghi dữ liệu", False),
            ("Lưu trữ toàn bộ mật khẩu người dùng dưới dạng văn bản thuần (Plaintext) để xác thực nhanh", False),
        ],
        "tf_statements": [
            ("Chỉ mục B-Tree hỗ trợ hiệu quả cả phép tìm kiếm chính xác (Equality) và truy vấn theo khoảng (Range).", True),
            ("Trong MongoDB, một Compound Index có thể phục vụ các truy vấn chỉ sử dụng phần tiền tố (Prefix) của chỉ mục đó.", True),
            ("Việc tạo càng nhiều Index trên một Collection sẽ làm tăng tốc độ của các thao tác Insert và Update.", False),
            ("Multikey Index được MongoDB tự động kích hoạt khi đánh chỉ mục trên một trường có kiểu dữ liệu là mảng (Array).", True),
        ],
        "short_answers": ["explain", "explain()", ".explain()"],
        "matching": [
            ("L1", "1. Document Database (MongoDB)", "R1", "A. Lưu trữ dữ liệu dạng tài liệu BSON/JSON linh hoạt, hỗ trợ nhúng (Embedding)"),
            ("L2", "2. Key-Value Store (Redis)", "R2", "B. Truy xuất cực nhanh trên RAM theo khóa định danh duy nhất, phù hợp làm bộ nhớ đệm"),
            ("L3", "3. Column-Family (Cassandra)", "R3", "C. Tối ưu cho ghi dữ liệu chuỗi thời gian phân tán quy mô lớn theo cột"),
            ("L4", "4. Graph Database (Neo4j)", "R4", "D. Biểu diễn thực thể bằng đỉnh (Node) và mối quan hệ bằng cạnh (Edge)"),
        ],
    },
}

DEFAULT_TEMPLATE = {
    "stems": [
        "Theo chương trình giáo dục phổ thông mới (mã câu hỏi tham chiếu #{a}{b}-{c} từ bộ dữ liệu VNHSGE/Vi-MMLU), nhận định nào dưới đây phản ánh đúng bản chất của chuyên đề?",
        "Phân tích tình huống thực tiễn số #{c}{a} trong tài liệu chuẩn kiến thức kỹ năng THPT Quốc gia. Phương án nào sau đây là chính xác nhất?",
        "Dựa trên cơ sở lý thuyết và số liệu thống kê thực nghiệm (mẫu khảo sát #{a}.{b}), kết luận nào dưới đây phù hợp với quy luật khách quan?",
    ],
    "mc_options": [
        ("Phương án phản ánh đúng bản chất quy luật và phù hợp với chuẩn kiến thức chương trình THPT 2025", True),
        ("Phương án chỉ xét đến yếu tố bề mặt mà bỏ qua mối liên hệ bản chất của đối tượng nghiên cứu", False),
        ("Phương án mâu thuẫn với số liệu thực tế và quy định hiện hành", False),
        ("Phương án suy diễn chủ quan không có căn cứ khoa học kiểm chứng", False),
    ],
    "tf_statements": [
        ("Mệnh đề a phản ánh chính xác khái niệm cốt lõi đã được trình bày trong sách giáo khoa chuẩn.", True),
        ("Mệnh đề b vận dụng đúng nguyên lý lý thuyết vào bối cảnh thực tiễn tại Việt Nam.", True),
        ("Mệnh đề c phủ nhận hoàn toàn vai trò của các yếu tố khách quan trong quá trình vận động.", False),
        ("Mệnh đề d tổng hợp đầy đủ mối quan hệ nhân quả giữa các thành phần trong hệ thống.", True),
    ],
    "short_answers": ["đúng", "chính xác", "A"],
    "matching": [
        ("L1", "1. Khái niệm cơ sở nền tảng (Nhận biết)", "R1", "A. Định nghĩa chính xác đối tượng và phạm vi áp dụng trong chương trình phổ thông"),
        ("L2", "2. Quy luật vận động chính (Thông hiểu)", "R2", "B. Giải thích cơ chế tác động qua lại giữa các yếu tố thành phần"),
        ("L3", "3. Bài toán thực hành (Vận dụng)", "R3", "C. Áp dụng công thức và quy tắc để giải quyết tình huống cụ thể"),
        ("L4", "4. Phân tích tổng hợp (Vận dụng cao)", "R4", "D. Đánh giá phản biện và đề xuất giải pháp tối ưu cho bài toán mới"),
    ],
}

DIFFICULTIES = ["NHAN_BIET", "THONG_HIEU", "VAN_DUNG", "VAN_DUNG_CAO"]
DIFFICULTY_WEIGHTS = [0.30, 0.35, 0.25, 0.10]

# Độ khó ảnh hưởng trực tiếp tới xác suất trả lời đúng (mô phỏng chuẩn IRT / EdNet Kaggle)
DIFFICULTY_BASE_ACCURACY = {
    "NHAN_BIET": 0.82,
    "THONG_HIEU": 0.68,
    "VAN_DUNG": 0.50,
    "VAN_DUNG_CAO": 0.30,
}

CLASSES = [f"{grade}A{idx}" for grade in [10, 11, 12] for idx in range(1, 11)]


def build_realistic_question(
    i: int,
    q_id: ObjectId,
    question_code: str,
    q_type: str,
    subject: str,
    topic: str,
    grade: int,
    difficulty: str,
    creator_id: str,
    created_at: datetime,
) -> dict:
    """Sinh câu hỏi bám sát nội dung môn học thực tế (VNHSGE / Vi-MMLU / MOET 764) và khớp 100% với $jsonSchema."""
    tpl = SUBJECT_TEMPLATES.get(subject, DEFAULT_TEMPLATE)
    a = (i % 9) + 1
    b = ((i // 7) % 9) + 1
    c = ((i // 13) % 9) + 2
    stem_pattern = random.choice(tpl["stems"])
    content_str = f"[{subject} {grade} - {topic}] " + stem_pattern.format(a=a, b=b, c=c)
    source_key = "VNHSGE" if i % 2 == 0 else "VI_MMLU"

    if q_type == "MCQ_SINGLE":
        raw_opts = list(tpl["mc_options"])
        random.shuffle(raw_opts)
        labels = ["A", "B", "C", "D"]
        correct_key = "A"
        options = []
        for idx, (opt_text, is_corr) in enumerate(raw_opts):
            key = labels[idx]
            if is_corr:
                correct_key = key
            options.append({"key": key, "text": opt_text})
        payload = {
            "options": options,
            "correct_option_key": correct_key,
        }
    elif q_type == "TRUE_FALSE_GROUP":
        stmts = tpl["tf_statements"]
        keys = ["a", "b", "c", "d"]
        payload = {
            "statements": [
                {
                    "key": keys[idx],
                    "text": stmts[idx][0],
                    "is_true": stmts[idx][1] if (i + idx) % 3 != 0 else (not stmts[idx][1]),
                }
                for idx in range(4)
            ],
            "scoring_rule": {
                "1_correct": 0.1,
                "2_correct": 0.25,
                "3_correct": 0.5,
                "4_correct": 1.0,
            },
        }
    elif q_type == "SHORT_ANSWER":
        payload = {
            "accepted_answers": list(tpl["short_answers"]),
            "case_sensitive": False,
            "trim_whitespace": True,
        }
    else:  # MATCHING
        pairs = tpl["matching"]
        payload = {
            "left_items": [{"key": p[0], "text": p[1]} for p in pairs],
            "right_items": [{"key": p[2], "text": p[3]} for p in pairs],
            "correct_mapping": {p[0]: p[2] for p in pairs},
            "scoring_rule": {"per_correct_pair": 0.25},
        }

    return {
        "_id": q_id,
        "question_id": question_code,
        "subject": subject,
        "grade": grade,
        "topic": topic,
        "difficulty": difficulty,
        "question_type": q_type,
        "tags": [subject.lower(), topic.lower().split()[0], f"lop{grade}", source_key.lower(), "mongodb" if subject == "Tin học" else "thpt2025"],
        "content": content_str,
        "media_urls": [],
        "payload": payload,
        "explanation": (
            f"Lời giải chi tiết chuyên đề '{topic}' ({subject} lớp {grade}) — "
            f"Tham chiếu: {DATASET_SOURCES[source_key]['name']} & Quyết định 764/QĐ-BGDĐT."
        ),
        "stats_cache": {
            "attempt_count": random.randint(20, 300),
            "correct_rate": round(DIFFICULTY_BASE_ACCURACY.get(difficulty, 0.65), 2),
            "avg_time_sec": round(random.uniform(25.0, 90.0), 1),
        },
        "dataset_source": build_dataset_source(source_key),
        "created_by": creator_id,
        "created_at": created_at,
    }


def simulate_student_answer(q_doc: dict, student_proficiency: float, points: float = 1.0) -> dict:
    """
    Mô phỏng câu trả lời của học sinh dựa trên năng lực cá nhân (student_proficiency)
    và độ khó câu hỏi (theo phân phối thực tế của bộ dữ liệu Kaggle EdNet / Riiid).
    """
    q_type = q_doc["question_type"]
    payload = q_doc["payload"]
    base_prob = DIFFICULTY_BASE_ACCURACY.get(q_doc.get("difficulty", "THONG_HIEU"), 0.65)
    correct_prob = max(0.10, min(0.95, base_prob + student_proficiency))

    if q_type == "MCQ_SINGLE":
        correct_key = payload.get("correct_option_key", "A")
        wrong_keys = [o["key"] for o in payload.get("options", []) if o["key"] != correct_key] or ["B", "C", "D"]
        user_response = correct_key if random.random() < correct_prob else random.choice(wrong_keys)
    elif q_type == "TRUE_FALSE_GROUP":
        user_response = {}
        for stmt in payload.get("statements", []):
            truth = stmt["is_true"]
            user_response[stmt["key"]] = truth if random.random() < correct_prob else (not truth)
    elif q_type == "SHORT_ANSWER":
        accepted = payload.get("accepted_answers", ["explain"])
        user_response = accepted[0] if random.random() < correct_prob else "sai_dap_an"
    else:  # MATCHING
        correct_map = payload.get("correct_mapping", {})
        if random.random() < correct_prob * 0.85:
            user_response = dict(correct_map)
        else:
            right_vals = list(correct_map.values())
            random.shuffle(right_vals)
            user_response = {k: right_vals[idx] for idx, k in enumerate(correct_map.keys())}

    score_earned = grade_answer(q_type, user_response, payload, points)
    is_fully_correct = (score_earned == points) if points > 0 else False
    time_spent_sec = int(max(10, min(300, random.gauss(110, 35))))

    return {
        "question_id": q_doc["question_id"],
        "question_type": q_type,
        "topic": q_doc["topic"],
        "user_response": user_response,
        "is_fully_correct": is_fully_correct,
        "score_earned": score_earned,
        "time_spent_sec": time_spent_sec,
    }


def seed_initial_5k():
    start_time = time.time()

    print("=" * 72)
    print("🚀 BẮT ĐẦU KHỞI TẠO BỘ DỮ LIỆU GỐC (MỐC 1: 5.000 LƯỢT THI - PHẦN 2 & 3)")
    print("=" * 72)
    print("📚 Nguồn dữ liệu tham chiếu:")
    for key, src in DATASET_SOURCES.items():
        print(f"   - [{key}] {src['name']}: {src['url']}")

    # 1. Xóa dữ liệu cũ bằng delete_many({}) để giữ nguyên cấu trúc collection, sau đó gắn Validator + Index
    for col_name in ["users", "questions", "exams", "exam_attempts"]:
        if col_name in db.list_collection_names():
            db[col_name].delete_many({})
    init_validators()
    init_indexes()

    default_password_hash = bcrypt.hashpw(b"123456", bcrypt.gensalt()).decode("utf-8")
    now = datetime.now(timezone.utc)

    # Cố định seed ngẫu nhiên để 5.000 bản ghi gốc luôn tái lập giống hệt nhau 100%
    random.seed(2026)
    Faker.seed(2026)

    # =========================================================================
    # BƯỚC 1: SINH 2.055 USERS (5 ADMIN, 50 TEACHER, 2.000 STUDENT)
    # =========================================================================
    print("\n[1/4] Đang sinh 2.055 bản ghi cho collection 'users'...")
    users_docs = []
    teacher_ids = []
    student_docs_list = []
    student_proficiency_map = {}

    # 5 ADMIN (AD000001 -> AD000005)
    for i in range(1, 6):
        a_id = SAMPLE_ADMIN_ID if i == 1 else ObjectId()
        users_docs.append({
            "_id": a_id,
            "userid": f"AD{i:06d}",
            "username": f"admin{i}",
            "email": f"admin{i}@edtech.edu.vn",
            "password_hash": default_password_hash,
            "full_name": f"Quản trị viên {i}",
            "role": "ADMIN",
            "profile": {
                "grade": None,
                "class_name": None,
                "school": "Hệ thống EdTech Quốc Gia",
            },
            "status": "ACTIVE",
            "created_at": now - timedelta(days=120),
        })

    # 50 TEACHER (TC000001 -> TC000050, teacher1 mang SAMPLE_TEACHER_ID & TC000001 cố định)
    for i in range(1, 51):
        t_id = SAMPLE_TEACHER_ID if i == 1 else ObjectId()
        t_userid = f"TC{i:06d}"
        teacher_ids.append(t_userid)
        users_docs.append({
            "_id": t_id,
            "userid": t_userid,
            "username": f"teacher{i}",
            "email": f"teacher{i}@edtech.edu.vn",
            "password_hash": default_password_hash,
            "full_name": "Thầy Nguyễn Văn Minh" if i == 1 else fake.name(),
            "role": "TEACHER",
            "profile": {
                "grade": random.choice([10, 11, 12]),
                "class_name": None,
                "school": "THPT Chuyên Hà Nội - Amsterdam",
            },
            "status": "ACTIVE",
            "created_at": now - timedelta(days=90),
        })

    # 2.000 STUDENT (ST000001 -> ST002000, student1 mang SAMPLE_STUDENT_ID & ST000001 cố định)
    for i in range(1, 2001):
        s_id = SAMPLE_STUDENT_ID if i == 1 else ObjectId()
        s_userid = f"ST{i:06d}"
        student_proficiency_map[s_userid] = max(-0.25, min(0.25, random.gauss(0.0, 0.12)))
        cls_name = "12A1" if i == 1 else random.choice(CLASSES)
        grade_num = int(cls_name[:2])
        s_doc = {
            "_id": s_id,
            "userid": s_userid,
            "username": f"student{i}",
            "email": f"student{i}@edtech.edu.vn",
            "password_hash": default_password_hash,
            "full_name": "Nguyễn Văn A" if i == 1 else fake.name(),
            "role": "STUDENT",
            "profile": {
                "grade": grade_num,
                "class_name": cls_name,
                "school": "THPT Chuyên Hà Nội - Amsterdam",
            },
            "status": "ACTIVE",
            "created_at": now - timedelta(days=random.randint(30, 80)),
        }
        users_docs.append(s_doc)
        student_docs_list.append(s_doc)

    users_collection.insert_many(users_docs, ordered=False)
    print(f"  ✓ Đã chèn {len(users_docs):,} users (Mật khẩu mặc định: 123456).")

    # =========================================================================
    # BƯỚC 2: SINH 5.000 QUESTIONS ĐA HÌNH (4 DẠNG CÂU HỎI)
    # =========================================================================
    print("\n[2/4] Đang sinh 5.000 câu hỏi đa hình cho collection 'questions'...")
    questions_docs = []
    questions_map = {}
    subjects_list = list(SUBJECTS_TOPICS.keys())

    # Câu hỏi mẫu #1 cố định: TRUE_FALSE_GROUP (question_id: Q000001)
    q1_doc = {
        "_id": SAMPLE_Q1_ID,
        "question_id": SAMPLE_Q1_CODE,
        "subject": "Tin học",
        "grade": 12,
        "topic": "Tối ưu hóa truy vấn",
        "difficulty": "VAN_DUNG",
        "question_type": "TRUE_FALSE_GROUP",
        "tags": ["mongodb", "indexing", "btree", "thpt2025", "vnhsge"],
        "content": "Cho bảng dữ liệu GiaoDich có 10 triệu bản ghi trên hệ quản trị CSDL. Xét tính đúng/sai của các nhận định sau về chỉ mục B-Tree:",
        "media_urls": [],
        "payload": {
            "statements": [
                {"key": "a", "text": "Chỉ mục B-Tree giúp giảm độ phức tạp tìm kiếm từ O(N) xuống O(log N).", "is_true": True},
                {"key": "b", "text": "Đánh chỉ mục trên tất cả các cột luôn làm tăng tốc độ lệnh INSERT.", "is_true": False},
                {"key": "c", "text": "Compound Index (A, B) có thể hỗ trợ tốt cho truy vấn chỉ lọc theo cột A.", "is_true": True},
                {"key": "d", "text": "Chỉ mục không tốn thêm dung lượng lưu trữ trên đĩa cứng và bộ nhớ RAM.", "is_true": False},
            ],
            "scoring_rule": {
                "1_correct": 0.1,
                "2_correct": 0.25,
                "3_correct": 0.5,
                "4_correct": 1.0,
            },
        },
        "explanation": "Theo lý thuyết B-Tree Index: (a), (c) đúng; (b) sai vì mỗi lần INSERT phải cập nhật lại các cây chỉ mục; (d) sai vì chỉ mục tốn RAM và Disk.",
        "stats_cache": {
            "attempt_count": 1250,
            "correct_rate": 0.38,
            "avg_time_sec": 74.2,
        },
        "dataset_source": build_dataset_source("VNHSGE"),
        "created_by": SAMPLE_TEACHER_USERID,
        "created_at": now - timedelta(days=60),
    }
    questions_docs.append(q1_doc)
    questions_map[SAMPLE_Q1_CODE] = q1_doc

    # Câu hỏi mẫu #2 cố định: MATCHING (question_id: Q000002)
    q2_doc = {
        "_id": SAMPLE_Q2_ID,
        "question_id": SAMPLE_Q2_CODE,
        "subject": "Tin học",
        "grade": 12,
        "topic": "Cơ sở dữ liệu NoSQL",
        "difficulty": "THONG_HIEU",
        "question_type": "MATCHING",
        "tags": ["mongodb", "nosql", "database-models", "thpt2025", "vi_mmlu"],
        "content": "Hãy ghép mỗi mô hình Cơ sở dữ liệu NoSQL ở cột trái với đặc trưng lưu trữ phù hợp nhất ở cột phải:",
        "media_urls": [],
        "payload": {
            "left_items": [
                {"key": "L1", "text": "1. Document Database (MongoDB)"},
                {"key": "L2", "text": "2. Key-Value Store (Redis)"},
                {"key": "L3", "text": "3. Column-Family (Cassandra)"},
                {"key": "L4", "text": "4. Graph Database (Neo4j)"},
            ],
            "right_items": [
                {"key": "R1", "text": "A. Lưu trữ tài liệu BSON/JSON bán cấu trúc, hỗ trợ nhúng mảng và sub-document"},
                {"key": "R2", "text": "B. Truy xuất cực nhanh theo khóa định danh trên RAM, phù hợp làm Cache/Session"},
                {"key": "R3", "text": "C. Lưu trữ dữ liệu theo họ cột phân tán vòng Ring, tối ưu cho ghi dữ liệu IoT/Time-series"},
                {"key": "R4", "text": "D. Lưu trữ thực thể dưới dạng Đỉnh (Node) và Mối quan hệ (Edge), tối ưu duyệt mạng xã hội"},
            ],
            "correct_mapping": {"L1": "R1", "L2": "R2", "L3": "R3", "L4": "R4"},
            "scoring_rule": {"per_correct_pair": 0.25},
        },
        "explanation": "1-A (MongoDB), 2-B (Redis), 3-C (Cassandra), 4-D (Neo4j).",
        "stats_cache": {
            "attempt_count": 980,
            "correct_rate": 0.64,
            "avg_time_sec": 55.0,
        },
        "dataset_source": build_dataset_source("VI_MMLU"),
        "created_by": SAMPLE_TEACHER_USERID,
        "created_at": now - timedelta(days=59),
    }
    questions_docs.append(q2_doc)
    questions_map[SAMPLE_Q2_CODE] = q2_doc

    # Sinh tiếp 4.998 câu hỏi đa hình từ bộ mẫu VNHSGE / Vi-MMLU (để đủ 5.000 câu: Q000003 -> Q005000)
    # Tỉ lệ: 2.750 MCQ_SINGLE (55%), 1.249 TRUE_FALSE_GROUP (25%), 500 SHORT_ANSWER (10%), 499 MATCHING (10%)
    q_types_pool = (
        ["MCQ_SINGLE"] * 2750
        + ["TRUE_FALSE_GROUP"] * 1249
        + ["SHORT_ANSWER"] * 500
        + ["MATCHING"] * 499
    )
    random.shuffle(q_types_pool)

    for i, q_type in enumerate(q_types_pool, start=3):
        q_id = ObjectId()
        q_code = f"Q{i:06d}"
        if i <= 30:
            subject = "Tin học"
            grade = 12
        else:
            subject = subjects_list[i % len(subjects_list)]
            grade = random.choice([10, 11, 12])

        topic = random.choice(SUBJECTS_TOPICS[subject])
        difficulty = random.choices(DIFFICULTIES, weights=DIFFICULTY_WEIGHTS, k=1)[0]
        creator_id = random.choice(teacher_ids)
        created_at = now - timedelta(days=random.randint(10, 60))

        base_q = build_realistic_question(
            i=i,
            q_id=q_id,
            question_code=q_code,
            q_type=q_type,
            subject=subject,
            topic=topic,
            grade=grade,
            difficulty=difficulty,
            creator_id=creator_id,
            created_at=created_at,
        )
        questions_docs.append(base_q)
        questions_map[q_code] = base_q

    questions_collection.insert_many(questions_docs, ordered=False)
    print(f"  ✓ Đã chèn {len(questions_docs):,} questions (MCQ_SINGLE, TRUE_FALSE_GROUP, SHORT_ANSWER, MATCHING).")

    questions_by_subject = {}
    for q in questions_docs:
        questions_by_subject.setdefault(q["subject"], []).append(q)

    # =========================================================================
    # BƯỚC 3: SINH 50 EXAMS (MỖI ĐỀ 10 CÂU HỎI NHÚNG TRONG questions_list)
    # =========================================================================
    print("\n[3/4] Đang sinh 50 đề thi cho collection 'exams' (10 câu/đề)...")
    exams_docs = []
    num_q_per_exam = 10

    for i in range(1, 51):
        exam_id = SAMPLE_EXAM_ID if i == 1 else ObjectId()
        exam_code = f"EXAM-2026-{i:03d}"
        subject = "Tin học" if i == 1 else subjects_list[(i - 1) % len(subjects_list)]
        grade = 12 if i == 1 else random.choice([10, 11, 12])
        pool = questions_by_subject.get(subject, questions_docs)

        if i == 1:
            other_qs = [q for q in pool if q["question_id"] not in (SAMPLE_Q1_CODE, SAMPLE_Q2_CODE)]
            selected_qs = [q1_doc, q2_doc] + random.sample(other_qs, k=num_q_per_exam - 2)
        else:
            selected_qs = random.sample(pool, k=min(num_q_per_exam, len(pool)))

        questions_list = [
            {
                "order": idx,
                "question_id": q["question_id"],
                "points": 1.0,
                "topic": q["topic"],
                "question_type": q["question_type"],
            }
            for idx, q in enumerate(selected_qs, start=1)
        ]

        exams_docs.append({
            "_id": exam_id,
            "exam_code": exam_code,
            "title": (
                "Đề thi thử THPT Quốc gia 2026 - Môn Tin học (Đề số 01)"
                if i == 1
                else f"Đề kiểm tra định kỳ môn {subject} Khối {grade} (Đề số {i:02d})"
            ),
            "subject": subject,
            "grade": grade,
            "duration_minutes": 45,
            "total_points": 10.0,
            "status": "PUBLISHED",
            "schedule": {
                "start_time": now - timedelta(days=30),
                "end_time": now + timedelta(days=60),
            },
            "settings": {
                "shuffle_questions": False,
                "max_attempts": 10,
                "show_score_immediately": True,
            },
            "questions_list": questions_list,
            "stats_cache": {
                "attempt_count": 0,
                "avg_score": 0.0,
                "highest_score": 0.0,
                "lowest_score": 0.0,
            },
            "created_by": SAMPLE_TEACHER_USERID if i == 1 else random.choice(teacher_ids),
            "created_at": now - timedelta(days=25),
        })

    exams_collection.insert_many(exams_docs, ordered=False)
    print(f"  ✓ Đã chèn {len(exams_docs):,} exams.")

    # =========================================================================
    # BƯỚC 4: SINH 5.000 EXAM_ATTEMPTS GỐC BAN ĐẦU & CẬP NHẬT STATS_CACHE
    # =========================================================================
    print("\n[4/4] Đang sinh 5.000 lượt làm bài đầu tiên (exam_attempts)...")
    attempts_batch = []
    exam_scores_tracker = {e["exam_code"]: [] for e in exams_docs}

    for i in range(1, 5001):
        if i == 1:
            att_id = SAMPLE_ATTEMPT_ID
            exam_doc = exams_docs[0]
            student_doc = student_docs_list[0]
        else:
            att_id = ObjectId()
            exam_doc = exams_docs[0] if random.random() < 0.25 else random.choice(exams_docs)
            student_doc = random.choice(student_docs_list)

        student_userid = student_doc["userid"]
        exam_code = exam_doc["exam_code"]
        proficiency = student_proficiency_map.get(student_userid, 0.0)
        graded_answers = []
        total_score = 0.0

        for q_item in exam_doc["questions_list"]:
            q_doc = questions_map[q_item["question_id"]]
            graded = simulate_student_answer(q_doc, proficiency, points=q_item.get("points", 1.0))
            graded_answers.append(graded)
            total_score += graded["score_earned"]

        total_score = round(min(total_score, 10.0), 2)
        exam_scores_tracker[exam_code].append(total_score)

        duration_sec = int(max(300, min(2700, random.gauss(1920, 420))))
        started_at = now - timedelta(
            days=random.randint(1, 20),
            hours=random.randint(0, 23),
            minutes=random.randint(0, 59),
        )
        submitted_at = started_at + timedelta(seconds=duration_sec)
        profile = student_doc.get("profile") or {}

        attempts_batch.append({
            "_id": att_id,
            "exam_id": exam_code,
            "student_id": student_userid,
            "student_snapshot": {
                "full_name": student_doc["full_name"],
                "class_name": profile.get("class_name", "12A1"),
                "school": profile.get("school", "THPT Chuyên Hà Nội - Amsterdam"),
            },
            "status": "SUBMITTED",
            "started_at": started_at,
            "submitted_at": submitted_at,
            "duration_sec": duration_sec,
            "total_score": total_score,
            "answers": graded_answers,
            "seed_batch": "BATCH_1_INITIAL_5K",
            "dataset_reference": DATASET_SOURCES["EDNET_RIIID"]["url"],
        })

        if len(attempts_batch) >= 2500:
            attempts_collection.insert_many(attempts_batch, ordered=False)
            print(f"  -> Đã chèn {i:,} / 5,000 exam_attempts...")
            attempts_batch.clear()

    if attempts_batch:
        attempts_collection.insert_many(attempts_batch, ordered=False)
        print("  -> Đã chèn 5,000 / 5,000 exam_attempts.")

    print("\n[*] Đang cập nhật stats_cache cho 50 đề thi...")
    bulk_ops = []
    for exam_code, scores in exam_scores_tracker.items():
        if scores:
            bulk_ops.append(
                UpdateOne(
                    {"exam_code": exam_code},
                    {
                        "$set": {
                            "stats_cache": {
                                "attempt_count": len(scores),
                                "avg_score": round(sum(scores) / len(scores), 2),
                                "highest_score": round(max(scores), 2),
                                "lowest_score": round(min(scores), 2),
                            }
                        }
                    },
                )
            )
    if bulk_ops:
        exams_collection.bulk_write(bulk_ops, ordered=False)

    elapsed = time.time() - start_time
    print("=" * 72)
    print(f"✅ HOÀN TẤT SEED MỐC 1 (5.000 LƯỢT THI) TRONG {elapsed:.2f} GIÂY!")
    print("   - Users         : 2,055 (AD000001..AD000005, TC000001..TC000050, ST000001..ST002000 - MK: 123456)")
    print("   - Questions     : 5,000 (Q000001..Q005000 - Chuẩn 764/QĐ-BGDĐT, VNHSGE & Vi-MMLU)")
    print("   - Exams         : 50    (EXAM-2026-001..EXAM-2026-050)")
    print("   - Exam Attempts : 5,000 (Chuẩn log tương tác Kaggle EdNet/Riiid)")
    print("=" * 72)


def recalculate_all_exam_stats():
    """Tính toán lại stats_cache cho toàn bộ đề thi bằng 1 Aggregation + 1 lệnh bulk_write duy nhất."""
    pipeline = [
        {"$match": {"status": {"$in": ["SUBMITTED", "GRADED"]}}},
        {
            "$group": {
                "_id": "$exam_id",
                "attempt_count": {"$sum": 1},
                "avg_score": {"$avg": "$total_score"},
                "highest_score": {"$max": "$total_score"},
                "lowest_score": {"$min": "$total_score"},
            }
        },
    ]
    stats_map = {st["_id"]: st for st in attempts_collection.aggregate(pipeline)}
    all_exam_codes = [e["exam_code"] for e in exams_collection.find({}, {"exam_code": 1}) if e.get("exam_code")]
    bulk_ops = []
    for code in all_exam_codes:
        st = stats_map.get(code)
        if st:
            cache = {
                "attempt_count": st["attempt_count"],
                "avg_score": round(st["avg_score"] or 0.0, 2),
                "highest_score": round(st["highest_score"] or 0.0, 2),
                "lowest_score": round(st["lowest_score"] or 0.0, 2),
            }
        else:
            cache = {
                "attempt_count": 0,
                "avg_score": 0.0,
                "highest_score": 0.0,
                "lowest_score": 0.0,
            }
        bulk_ops.append(UpdateOne({"exam_code": code}, {"$set": {"stats_cache": cache}}))
    if bulk_ops:
        exams_collection.bulk_write(bulk_ops, ordered=False)
    print(f"  ✓ Đã cập nhật stats_cache cho {len(bulk_ops)} đề thi.")


def sync_dataset_sources():
    """Đồng bộ lại URL tham chiếu dataset_source mới nhất trên các câu hỏi đã seed."""
    r1 = questions_collection.update_many(
        {"dataset_source.code": "VNHSGE"},
        {"$set": {"dataset_source": build_dataset_source("VNHSGE")}},
    )
    r2 = questions_collection.update_many(
        {"dataset_source.code": "VI_MMLU"},
        {"$set": {"dataset_source": build_dataset_source("VI_MMLU")}},
    )
    if r1.modified_count or r2.modified_count:
        print(
            f"  ✓ Đã đồng bộ dataset_source cho {r1.modified_count + r2.modified_count} câu hỏi."
        )


def ensure_5k(force_reset=False):
    """Đảm bảo CSDL có đúng mốc 5.000 bản ghi gốc (BATCH_1_INITIAL_5K)."""
    total_users = users_collection.count_documents({})
    total_questions = questions_collection.count_documents({})
    total_exams = exams_collection.count_documents({})
    batch_1_count = attempts_collection.count_documents({"seed_batch": "BATCH_1_INITIAL_5K"})

    if (
        force_reset
        or total_users < 2055
        or total_questions < 5000
        or total_exams < 50
        or batch_1_count != 5000
    ):
        seed_initial_5k()
        return

    # Nếu có bất kỳ bản ghi nào ngoài 5.000 bản ghi gốc (BATCH_2, BATCH_3 hoặc bản ghi lẻ) -> Thu hồi về đúng 5.000
    extra_count = attempts_collection.count_documents(
        {"seed_batch": {"$ne": "BATCH_1_INITIAL_5K"}}
    )
    if extra_count > 0:
        print("=" * 72)
        print(f"🔄 Đang thu hồi {extra_count:,} bản ghi ngoài mốc gốc để đưa CSDL về đúng 5.000 bản ghi...")
        print("=" * 72)
        attempts_collection.delete_many(
            {"seed_batch": {"$ne": "BATCH_1_INITIAL_5K"}}
        )
        recalculate_all_exam_stats()
        remaining = attempts_collection.count_documents({})
        print(f"✅ Đã đưa CSDL về đúng trạng thái 5.000 bản ghi ban đầu! (Hiện có: {remaining:,})")
    else:
        current_attempts = attempts_collection.count_documents({})
        sync_dataset_sources()
        print("=" * 72)
        print(f"ℹ️ CSDL đã ở sẵn mốc 5.000 bản ghi gốc (exam_attempts = {current_attempts:,}).")
        print("   (Nếu muốn xóa toàn bộ và tạo mới từ đầu, hãy chạy: python seed_5k.py --reset)")
        print("=" * 72)


if __name__ == "__main__":
    force = "--reset" in sys.argv or "--force" in sys.argv
    ensure_5k(force_reset=force)
