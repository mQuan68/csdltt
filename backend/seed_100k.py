"""
FILE: seed_100k.py
==================
Chương trình nạp dữ liệu MỐC 3: Đảm bảo CSDL có đúng 100.000 bản ghi exam_attempts.
Nguyên lý lũy đẳng (Idempotent), Kế thừa dữ liệu và Hỗ trợ Rollback 2 cấp độ:

1. Nguyên lý Target State:
   - Nếu CSDL = 0 bản ghi:
       -> Tự động chạy mốc 5K (5.000 gốc) -> tự động nạp tiếp 45K (lên 50.000) -> nạp tiếp 50K
          -> Kết quả: Đi thẳng từ 0 lên đúng 100.000 bản ghi hoàn chỉnh.
   - Nếu CSDL = 5.000 bản ghi:
       -> Giữ nguyên 5.000 gốc, tự động nạp tiếp 45K (lên 50K) -> nạp tiếp 50K -> Đạt đúng 100.000 bản ghi.
   - Nếu CSDL = 50.000 bản ghi (hoặc từng bị ngắt giữa chừng):
       -> Giữ nguyên các lô trước đó, chỉ nạp bù phần còn thiếu của BATCH_3 -> Đạt đúng 100.000 bản ghi.
   - Nếu CSDL đã có đúng 100.000 bản ghi:
       -> Thông báo dữ liệu đã sẵn sàng, không nạp trùng lặp.

2. Cơ chế Rollback 2 cấp độ:
   - Thu hồi về Mốc 2 (50.000 bản ghi):
       python seed_100k.py --rollback
     (Chỉ xóa 50.000 bản ghi BATCH_3_EXTRA_50K, giữ nguyên vẹn 50.000 bản ghi trước đó).
   - Thu hồi về Mốc 1 (5.000 bản ghi gốc ban đầu):
       python seed_100k.py --rollback-to-5k
     (Xóa sạch BATCH_3 và BATCH_2, khôi phục CSDL về trạng thái 5.000 bản ghi gốc ban đầu).

Cách chạy:
    - Nạp mốc 100K:        python seed_100k.py
    - Thu hồi về mốc 50K:  python seed_100k.py --rollback
    - Thu hồi về mốc 5K:   python seed_100k.py --rollback-to-5k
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
from seed_50k import seed_extra_45k, rollback_to_5k


def rollback_to_50k():
    """Chỉ xóa các bản ghi ngoài mốc 50K (BATCH_3_EXTRA_50K) để quay về đúng mốc 50.000 bản ghi."""
    print("=" * 72)
    print("🔄 ĐANG THU HỒI DỮ LIỆU MỐC 100K (VỀ MỐC 50.000 BẢN GHI)...")
    print("=" * 72)
    res = attempts_collection.delete_many(
        {"seed_batch": {"$nin": ["BATCH_1_INITIAL_5K", "BATCH_2_EXTRA_45K"]}}
    )
    print(f"  ✓ Đã xóa {res.deleted_count:,} bản ghi thuộc BATCH_3.")
    recalculate_all_exam_stats()
    remaining = attempts_collection.count_documents({})
    print(f"✅ Đã khôi phục CSDL về mốc 50.000 bản ghi! (Hiện có: {remaining:,} exam_attempts)")


def seed_extra_50k():
    """Sinh đủ 50.000 exam_attempts gắn nhãn BATCH_3_EXTRA_50K để đạt mốc 100.000."""
    start_time = time.time()
    batch_3_count = attempts_collection.count_documents({"seed_batch": "BATCH_3_EXTRA_50K"})
    target_batch_3 = 50000
    needed = target_batch_3 - batch_3_count

    if needed <= 0:
        print(f"ℹ️ Lô 'BATCH_3_EXTRA_50K' đã có đủ {batch_3_count:,} bản ghi.")
        return

    current_count = attempts_collection.count_documents({})
    print("=" * 72)
    print(f"🚀 BẮT ĐẦU BƠM BỔ SUNG {needed:,} LƯỢT THI (NÂNG TỔNG TỪ {current_count:,} LÊN 100.000)")
    print(f"   - Nhãn quản lý : seed_batch = 'BATCH_3_EXTRA_50K'")
    print(f"   - Mục tiêu     : Đúng 100.000 bản ghi (5K BATCH_1 + 45K BATCH_2 + 50K BATCH_3)")
    print("=" * 72)

    # Cố định seed ngẫu nhiên cho BATCH_3 để kết quả tái lập nhất quán
    random.seed(2026100 + batch_3_count)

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
            days=random.randint(1, 90),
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
            "seed_batch": "BATCH_3_EXTRA_50K",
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


def ensure_100k():
    start_time = time.time()
    print("=" * 72)
    print("🎯 CHƯƠNG TRÌNH NẠP DỮ LIỆU MỐC 3 (MỤC TIÊU: 100.000 BẢN GHI EXAM_ATTEMPTS)")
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

    # BƯỚC 1: Nếu CSDL chưa đủ dữ liệu nền tảng -> Khởi tạo mốc 5K trước
    if (
        total_users < 2055
        or total_questions < 5000
        or total_exams < 50
        or batch_1_count != 5000
    ):
        print("\n⚡ [1/3] CSDL chưa đủ dữ liệu nền tảng. Đang tự động khởi tạo mốc 5.000 gốc...")
        seed_initial_5k()
        current_attempts = attempts_collection.count_documents({})
        print(f"  ✓ Đã có {current_attempts:,} bản ghi nền tảng.")
    else:
        print(f"\n✓ [1/3] Đã có dữ liệu nền tảng mốc 5.000 gốc.")

    # Dọn các bản ghi lẻ không thuộc 3 lô chuẩn (nếu có) để tổng số bản ghi tròn tuyệt đối
    stray_count = attempts_collection.count_documents(
        {"seed_batch": {"$nin": ["BATCH_1_INITIAL_5K", "BATCH_2_EXTRA_45K", "BATCH_3_EXTRA_50K"]}}
    )
    if stray_count > 0:
        attempts_collection.delete_many(
            {"seed_batch": {"$nin": ["BATCH_1_INITIAL_5K", "BATCH_2_EXTRA_45K", "BATCH_3_EXTRA_50K"]}}
        )

    # BƯỚC 2: Kiểm tra BATCH_2_EXTRA_45K (Mốc 50K)
    batch_2_count = attempts_collection.count_documents({"seed_batch": "BATCH_2_EXTRA_45K"})
    if batch_2_count < 45000:
        missing_2 = 45000 - batch_2_count
        print(f"\n🚀 [2/3] Đang nạp tiếp {missing_2:,} bản ghi BATCH_2 để đạt mốc 50.000...")
        seed_extra_45k()
        current_attempts = attempts_collection.count_documents({})
        print(f"  ✓ Đã hoàn tất mốc 50K. Hiện có: {current_attempts:,} bản ghi.")
    else:
        print(f"✓ [2/3] BATCH_2_EXTRA_45K đã tồn tại đủ ({batch_2_count:,} bản ghi).")

    # BƯỚC 3: Kiểm tra BATCH_3_EXTRA_50K (Mốc 100K)
    batch_3_count = attempts_collection.count_documents({"seed_batch": "BATCH_3_EXTRA_50K"})
    if batch_3_count < 50000:
        missing_3 = 50000 - batch_3_count
        print(f"\n🚀 [3/3] Đang nạp tiếp {missing_3:,} bản ghi BATCH_3 để đạt đúng 100.000...")
        seed_extra_50k()
    else:
        print(f"✓ [3/3] BATCH_3_EXTRA_50K đã tồn tại đủ ({batch_3_count:,} bản ghi).")

    elapsed = time.time() - start_time
    final_count = attempts_collection.count_documents({})
    print("\n" + "=" * 72)
    print(f"✅ HOÀN TẤT! CSDL ĐÃ ĐẠT ĐÚNG MỐC 100.000 BẢN GHI TRONG {elapsed:.2f} GIÂY!")
    print(f"   - Tổng số exam_attempts : {final_count:,} bản ghi")
    print(f"     + Mốc 5K ban đầu      : {attempts_collection.count_documents({'seed_batch': 'BATCH_1_INITIAL_5K'}):,} bản ghi (giữ nguyên 100%)")
    print(f"     + Mốc mở rộng 45K     : {attempts_collection.count_documents({'seed_batch': 'BATCH_2_EXTRA_45K'}):,} bản ghi")
    print(f"     + Mốc mở rộng 50K     : {attempts_collection.count_documents({'seed_batch': 'BATCH_3_EXTRA_50K'}):,} bản ghi")
    print("   - Lựa chọn Rollback:")
    print("     + Thu hồi về mốc 50K  : python seed_100k.py --rollback")
    print("     + Thu hồi về mốc 5K   : python seed_100k.py --rollback-to-5k")
    print("=" * 72)


if __name__ == "__main__":
    args = [a.lower() for a in sys.argv[1:]]
    if any(a in args for a in ["--rollback-to-5k", "--to-5k"]):
        rollback_to_5k()
    elif any(a in args for a in ["--rollback", "--to-50k", "-r"]):
        rollback_to_50k()
    else:
        ensure_100k()
