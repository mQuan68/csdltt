"""
FILE: seed_50k.py
=================
Chương trình nạp dữ liệu MỐC 2: Đảm bảo CSDL có đúng 50.000 bản ghi exam_attempts.
Nguyên lý lũy đẳng (Idempotent), Kế thừa dữ liệu và Hỗ trợ Rollback hoàn chỉnh:

1. Nguyên lý Target State:
   - Nếu CSDL = 0 bản ghi (hoặc thiếu dữ liệu nền tảng):
       -> Tự động khởi tạo 5.000 bản ghi gốc trước (users, questions, exams, validator, index),
          sau đó nạp tiếp 45.000 bản ghi -> Kết quả: Đạt đúng 50.000 bản ghi.
   - Nếu CSDL = 5.000 bản ghi (hoặc từng bị ngắt giữa chừng khi nạp 45K):
       -> Giữ nguyên 5.000 gốc, chỉ nạp bù phần còn thiếu của BATCH_2 -> Kết quả: Đạt đúng 50.000 bản ghi.
   - Nếu CSDL = 100.000 bản ghi (do trước đó đã chạy mốc 100K):
       -> Tự động thu hồi phần 50.000 bản ghi dư (BATCH_3) -> Kết quả: Quay về đúng 50.000 bản ghi.
   - Nếu CSDL đã có đúng 50.000 bản ghi:
       -> Thông báo dữ liệu đã sẵn sàng, không nạp trùng lặp.

2. Cơ chế Rollback (Thu hồi dữ liệu):
   - Mọi bản ghi bổ sung của mốc 50K đều được gắn nhãn: seed_batch = "BATCH_2_EXTRA_45K".
   - Thu hồi chủ động về mốc 5.000 gốc bất cứ lúc nào:
       python seed_50k.py --rollback
     (Lệnh sẽ xóa sạch BATCH_2 và BATCH_3, giữ nguyên 100% 5.000 bản ghi gốc ban đầu cùng users, questions, exams).

Cách chạy:
    - Nạp mốc 50K:    python seed_50k.py
    - Thu hồi về 5K:  python seed_50k.py --rollback
"""
import sys
import random
import time
from datetime import datetime, timedelta, timezone
from bson import ObjectId

from app.database import (
    users_collection,
    questions_collection,
    exams_collection,
    attempts_collection,
)
from seed_5k import (
    seed_initial_5k,
    simulate_student_answer,
    recalculate_all_exam_stats,
    DATASET_SOURCES,
)


def rollback_to_5k():
    """Thu hồi toàn bộ dữ liệu mở rộng (ngoài BATCH_1_INITIAL_5K) để quay về đúng 5.000 bản ghi gốc."""
    print("=" * 72)
    print("🔄 ĐANG THU HỒI DỮ LIỆU MỞ RỘNG (VỀ MỐC 5.000 BẢN GHI GỐC)...")
    print("=" * 72)
    res = attempts_collection.delete_many(
        {"seed_batch": {"$ne": "BATCH_1_INITIAL_5K"}}
    )
    print(f"  ✓ Đã xóa {res.deleted_count:,} bản ghi mở rộng.")
    recalculate_all_exam_stats()
    remaining = attempts_collection.count_documents({})
    print(f"✅ Đã khôi phục CSDL về mốc 5.000 bản ghi gốc ban đầu! (Hiện có: {remaining:,} exam_attempts)")


def seed_extra_45k():
    """Sinh đủ 45.000 exam_attempts gắn nhãn BATCH_2_EXTRA_45K để nâng tổng từ 5.000 lên đúng 50.000."""
    start_time = time.time()
    batch_2_count = attempts_collection.count_documents({"seed_batch": "BATCH_2_EXTRA_45K"})
    target_batch_2 = 45000
    needed = target_batch_2 - batch_2_count

    if needed <= 0:
        print(f"ℹ️ Lô 'BATCH_2_EXTRA_45K' đã có đủ {batch_2_count:,} bản ghi.")
        return

    current_count = attempts_collection.count_documents({})
    print("=" * 72)
    print(f"🚀 BẮT ĐẦU BƠM BỔ SUNG {needed:,} LƯỢT THI (NÂNG TỔNG TỪ {current_count:,} LÊN 50.000)")
    print(f"   - Nhãn quản lý : seed_batch = 'BATCH_2_EXTRA_45K'")
    print(f"   - Mục tiêu     : Đúng 50.000 bản ghi (5.000 BATCH_1 + 45.000 BATCH_2)")
    print("=" * 72)

    # Cố định seed ngẫu nhiên cho BATCH_2 để kết quả tái lập nhất quán
    random.seed(202650 + batch_2_count)

    print("[1/3] Đang tải bộ nhớ đệm (Users, Questions, Exams) vào RAM...")
    student_docs_list = list(
        users_collection.find(
            {"role": "STUDENT"},
            {"_id": 1, "userid": 1, "full_name": 1, "profile": 1},
        )
    )
    student_proficiency_map = {
        s["userid"]: max(-0.25, min(0.25, random.gauss(0.0, 0.12)))
        for s in student_docs_list
    }
    questions_map = {q["question_id"]: q for q in questions_collection.find({})}
    exams_docs = list(exams_collection.find({}))

    print(
        f"  ✓ Đã nạp RAM: {len(student_docs_list):,} học sinh, "
        f"{len(questions_map):,} câu hỏi, {len(exams_docs):,} đề thi."
    )

    print(f"\n[2/3] Đang sinh và chèn {needed:,} exam_attempts theo lô (batch = 2.500)...")
    now = datetime.now(timezone.utc)
    batch_size = 2500
    attempts_batch = []
    inserted_so_far = 0

    for i in range(1, needed + 1):
        exam_doc = exams_docs[0] if random.random() < 0.20 else random.choice(exams_docs)
        student_doc = random.choice(student_docs_list)
        student_userid = student_doc["userid"]
        exam_code = exam_doc["exam_code"]
        proficiency = student_proficiency_map.get(student_userid, 0.0)

        graded_answers = []
        total_score = 0.0

        for q_item in exam_doc["questions_list"]:
            q_doc = questions_map.get(q_item["question_id"])
            if not q_doc:
                continue
            graded = simulate_student_answer(q_doc, proficiency, points=q_item.get("points", 1.0))
            graded_answers.append(graded)
            total_score += graded["score_earned"]

        total_score = round(min(total_score, 10.0), 2)
        duration_sec = int(max(300, min(2700, random.gauss(1920, 420))))
        started_at = now - timedelta(
            days=random.randint(1, 60),
            hours=random.randint(0, 23),
            minutes=random.randint(0, 59),
        )
        submitted_at = started_at + timedelta(seconds=duration_sec)
        profile = student_doc.get("profile") or {}

        attempts_batch.append({
            "_id": ObjectId(),
            "exam_id": exam_code,
            "student_id": student_userid,
            "student_snapshot": {
                "full_name": student_doc.get("full_name", ""),
                "class_name": profile.get("class_name", "12A1"),
                "school": profile.get("school", "THPT Chuyên Hà Nội - Amsterdam"),
            },
            "status": "SUBMITTED",
            "started_at": started_at,
            "submitted_at": submitted_at,
            "duration_sec": duration_sec,
            "total_score": total_score,
            "answers": graded_answers,
            "seed_batch": "BATCH_2_EXTRA_45K",
            "dataset_reference": DATASET_SOURCES["EDNET_RIIID"]["url"],
        })

        if len(attempts_batch) >= batch_size:
            attempts_collection.insert_many(attempts_batch, ordered=False)
            inserted_so_far += len(attempts_batch)
            print(f"  -> Đã chèn {inserted_so_far:,} / {needed:,} exam_attempts...")
            attempts_batch.clear()

    if attempts_batch:
        attempts_collection.insert_many(attempts_batch, ordered=False)
        inserted_so_far += len(attempts_batch)
        print(f"  -> Đã chèn {inserted_so_far:,} / {needed:,} exam_attempts.")

    print("\n[3/3] Đồng bộ lại stats_cache trên 50 đề thi...")
    recalculate_all_exam_stats()

    elapsed = time.time() - start_time
    print(f"  ✓ Đã nạp thành công {inserted_so_far:,} bản ghi trong {elapsed:.2f} giây.")


def ensure_50k():
    start_time = time.time()
    print("=" * 72)
    print("🎯 CHƯƠNG TRÌNH NẠP DỮ LIỆU MỐC 2 (MỤC TIÊU: 50.000 BẢN GHI EXAM_ATTEMPTS)")
    print("=" * 72)

    total_users = users_collection.count_documents({})
    total_questions = questions_collection.count_documents({})
    total_exams = exams_collection.count_documents({})
    current_attempts = attempts_collection.count_documents({})
    batch_1_count = attempts_collection.count_documents({"seed_batch": "BATCH_1_INITIAL_5K"})

    print(f"[*] Trạng thái CSDL hiện tại:")
    print(f"    - Users         : {total_users:,}")
    print(f"    - Questions     : {total_questions:,}")
    print(f"    - Exams         : {total_exams:,}")
    print(f"    - Exam Attempts : {current_attempts:,}")

    # BƯỚC 1: Nếu CSDL chưa có đủ dữ liệu nền tảng (users, questions, exams hoặc 5.000 attempts BATCH_1)
    # -> Khởi tạo mốc 5K gốc trước
    if (
        total_users < 2055
        or total_questions < 5000
        or total_exams < 50
        or batch_1_count != 5000
    ):
        print("\n⚡ CSDL chưa đủ dữ liệu nền tảng. Đang tự động khởi tạo mốc 5.000 gốc trước...")
        seed_initial_5k()
        current_attempts = attempts_collection.count_documents({})
        print(f"  ✓ Đã có {current_attempts:,} bản ghi nền tảng.")

    # BƯỚC 2: Nếu CSDL đang có các bản ghi ngoài BATCH_1 và BATCH_2 (ví dụ BATCH_3 của mốc 100K hoặc bản ghi nháp)
    # -> Tự động thu hồi để chuẩn hóa về mốc 50.000 bản ghi
    extra_outside_50k = attempts_collection.count_documents(
        {"seed_batch": {"$nin": ["BATCH_1_INITIAL_5K", "BATCH_2_EXTRA_45K"]}}
    )
    if extra_outside_50k > 0:
        print(f"\n🔄 Phát hiện {extra_outside_50k:,} bản ghi ngoài phạm vi mốc 50K (BATCH_3 / bản ghi lẻ).")
        print("   Đang thu hồi để chuẩn hóa CSDL về đúng mốc 50.000 bản ghi...")
        attempts_collection.delete_many(
            {"seed_batch": {"$nin": ["BATCH_1_INITIAL_5K", "BATCH_2_EXTRA_45K"]}}
        )
        recalculate_all_exam_stats()
        current_attempts = attempts_collection.count_documents({})
        print(f"  ✓ Đã thu hồi xong. Hiện có: {current_attempts:,} bản ghi.")

    # BƯỚC 3: Kiểm tra số lượng BATCH_2_EXTRA_45K -> Nếu < 45.000 thì nạp bù cho đủ đúng 45.000
    batch_2_count = attempts_collection.count_documents({"seed_batch": "BATCH_2_EXTRA_45K"})
    if batch_2_count < 45000:
        missing = 45000 - batch_2_count
        print(f"\n🚀 Đang nạp tiếp {missing:,} bản ghi BATCH_2 để đạt đúng 50.000 bản ghi...")
        seed_extra_45k()
    else:
        print(f"\nℹ️ BATCH_2_EXTRA_45K đã tồn tại đủ trong CSDL ({batch_2_count:,} bản ghi).")

    elapsed = time.time() - start_time
    final_count = attempts_collection.count_documents({})
    print("\n" + "=" * 72)
    print(f"✅ HOÀN TẤT! CSDL ĐÃ ĐẠT ĐÚNG MỐC 50.000 BẢN GHI TRONG {elapsed:.2f} GIÂY!")
    print(f"   - Tổng số exam_attempts : {final_count:,} bản ghi")
    print(f"     + Mốc 5K ban đầu      : {attempts_collection.count_documents({'seed_batch': 'BATCH_1_INITIAL_5K'}):,} bản ghi (giữ nguyên 100%)")
    print(f"     + Mốc mở rộng 45K     : {attempts_collection.count_documents({'seed_batch': 'BATCH_2_EXTRA_45K'}):,} bản ghi")
    print(f"   (Để thu hồi về mốc 5.000 gốc ban đầu: python seed_50k.py --rollback)")
    print("=" * 72)


if __name__ == "__main__":
    args = [a.lower() for a in sys.argv[1:]]
    if any(a in args for a in ["--rollback", "--rollback-to-5k", "-r"]):
        rollback_to_5k()
    else:
        ensure_50k()
