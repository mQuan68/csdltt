# backend/app/routers/attempts.py
# Router quản lý bài làm: start, answer, submit, history
# Endpoints 13-17

from fastapi import APIRouter, HTTPException, status, Depends
from bson import ObjectId
from datetime import datetime, timezone
import random

from app.database import attempts_collection, exams_collection, questions_collection
from app.models.attempt import AnswerSubmit
from app.middleware.auth import get_current_user, require_role
from app.services.grading import grade_answer
from app.routers.exams import strip_answers_from_payload, _exam_query
from app.routers.questions import _question_query

router = APIRouter(tags=["Attempts"])


def _sync_exam_stats_cache(exam_code: str) -> None:
    """Đồng bộ tức thời stats_cache của đề thi trong collection exams sau mỗi lần nộp bài."""
    stats = list(
        attempts_collection.aggregate(
            [
                {
                    "$match": {
                        "exam_id": exam_code,
                        "status": {"$in": ["SUBMITTED", "GRADED"]},
                    }
                },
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
        )
    )
    if stats:
        st = stats[0]
        cache = {
            "attempt_count": int(st.get("attempt_count", 0)),
            "avg_score": round(float(st.get("avg_score") or 0.0), 2),
            "highest_score": round(float(st.get("highest_score") or 0.0), 2),
            "lowest_score": round(float(st.get("lowest_score") or 0.0), 2),
        }
    else:
        cache = {
            "attempt_count": 0,
            "avg_score": 0.0,
            "highest_score": 0.0,
            "lowest_score": 0.0,
        }
    exams_collection.update_one(_exam_query(exam_code), {"$set": {"stats_cache": cache}})


def serialize_attempt(doc: dict) -> dict:
    """Chuyển attempt document thành dict response"""
    answers = []
    for a in doc.get("answers", []):
        sa = dict(a)
        if "question_id" in sa and isinstance(sa["question_id"], ObjectId):
            sa["question_id"] = str(sa["question_id"])
        answers.append(sa)

    return {
        "id": str(doc["_id"]),
        "exam_id": (
            str(doc["exam_id"])
            if isinstance(doc.get("exam_id"), ObjectId)
            else doc.get("exam_id", "")
        ),
        "student_id": (
            str(doc["student_id"])
            if isinstance(doc.get("student_id"), ObjectId)
            else doc.get("student_id", "")
        ),
        "student_snapshot": doc.get("student_snapshot"),
        "status": doc.get("status", ""),
        "started_at": doc.get("started_at"),
        "submitted_at": doc.get("submitted_at"),
        "duration_sec": doc.get("duration_sec"),
        "total_score": doc.get("total_score"),
        "max_score": 10.0,
        "answers": answers,
    }


# ---- Endpoint 13: Bắt đầu làm bài (Hỗ trợ khôi phục phiên thi IN_PROGRESS khi F5) ----
@router.post("/api/exams/{exam_id}/start", status_code=status.HTTP_201_CREATED)
async def start_attempt(
    exam_id: str,
    current_user: dict = Depends(require_role("STUDENT")),
):
    """
    Tạo exam_attempt mới với status=IN_PROGRESS, hoặc khôi phục phiên thi đang IN_PROGRESS.
    Kiểm tra lịch mở/đóng đề (schedule) và giới hạn số lần thi (settings.max_attempts).
    Trả về questions với payload đã strip đáp án.
    """
    try:
        exam = exams_collection.find_one(_exam_query(exam_id))
        if not exam:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy bài thi",
            )

        if exam.get("status") != "PUBLISHED":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Bài thi chưa được công bố",
            )

        now_utc = datetime.now(timezone.utc)
        schedule = exam.get("schedule")
        if isinstance(schedule, dict):
            start_time = schedule.get("start_time")
            end_time = schedule.get("end_time")
            if isinstance(start_time, datetime):
                st_utc = (
                    start_time.replace(tzinfo=timezone.utc)
                    if start_time.tzinfo is None
                    else start_time.astimezone(timezone.utc)
                )
                if now_utc < st_utc:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Đề thi chưa đến thời gian mở",
                    )
            if isinstance(end_time, datetime):
                et_utc = (
                    end_time.replace(tzinfo=timezone.utc)
                    if end_time.tzinfo is None
                    else end_time.astimezone(timezone.utc)
                )
                if now_utc > et_utc:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Đề thi đã kết thúc thời gian làm bài",
                    )

        resolved_exam_id = exam.get("exam_code", str(exam["_id"]))
        resolved_student_id = current_user["id"]
        settings = exam.get("settings") or {}
        show_score_immediately = bool(settings.get("show_score_immediately", True))

        # 1. Kiểm tra nếu học sinh đang có phiên làm bài IN_PROGRESS (ví dụ vừa F5 hoặc rớt mạng)
        duration_minutes = exam.get("duration_minutes", 45)
        duration_sec = duration_minutes * 60

        in_progress_attempt = attempts_collection.find_one(
            {
                "exam_id": resolved_exam_id,
                "student_id": resolved_student_id,
                "status": "IN_PROGRESS",
            }
        )
        if in_progress_attempt:
            points_map = {
                str(q.get("question_id", "")): q.get("points", 1.0)
                for q in exam.get("questions_list", [])
            }
            questions_for_student = []
            saved_answers = {}
            for idx, ans in enumerate(in_progress_attempt.get("answers", [])):
                q_id = str(ans.get("question_id", ""))
                question_doc = questions_collection.find_one(_question_query(q_id))
                if not question_doc:
                    continue
                q_type = question_doc.get("question_type", "")
                qid_str = question_doc.get("question_id", str(question_doc["_id"]))
                if ans.get("user_response") is not None:
                    saved_answers[qid_str] = ans.get("user_response")

                questions_for_student.append(
                    {
                        "id": qid_str,
                        "question_id": qid_str,
                        "order": idx + 1,
                        "points": points_map.get(qid_str, 1.0),
                        "subject": question_doc.get("subject", ""),
                        "grade": question_doc.get("grade", 12),
                        "topic": question_doc.get("topic", ""),
                        "difficulty": question_doc.get("difficulty", ""),
                        "content": question_doc.get("content", ""),
                        "question_type": q_type,
                        "media_urls": question_doc.get("media_urls", []),
                        "payload": strip_answers_from_payload(
                            question_doc.get("payload", {}), q_type
                        ),
                    }
                )

            started_at = in_progress_attempt.get("started_at") or now_utc
            if started_at.tzinfo is None:
                started_at = started_at.replace(tzinfo=timezone.utc)

            elapsed_sec = int((now_utc - started_at).total_seconds())
            # Nếu phiên IN_PROGRESS cũ trong dữ liệu mẫu đã quá thời gian làm bài, cấp lại thời gian mới
            if elapsed_sec >= duration_sec or elapsed_sec < 0:
                started_at = now_utc
                elapsed_sec = 0
                attempts_collection.update_one(
                    {"_id": in_progress_attempt["_id"]},
                    {"$set": {"started_at": now_utc}},
                )

            remaining_seconds = max(60, duration_sec - elapsed_sec)
            is_real_resume = len(saved_answers) > 0 or elapsed_sec > 5

            return {
                "attempt_id": str(in_progress_attempt["_id"]),
                "exam_title": exam.get("title", ""),
                "duration_minutes": duration_minutes,
                "remaining_seconds": remaining_seconds,
                "started_at": started_at.isoformat(),
                "resumed": is_real_resume,
                "show_score_immediately": show_score_immediately,
                "saved_answers": saved_answers,
                "questions": questions_for_student,
            }

        # 2. Chỉ tính các lượt đã nộp (SUBMITTED / GRADED) vào giới hạn max_attempts
        max_attempts = settings.get("max_attempts", 1)
        completed_count = attempts_collection.count_documents(
            {
                "exam_id": resolved_exam_id,
                "student_id": resolved_student_id,
                "status": {"$in": ["SUBMITTED", "GRADED"]},
            }
        )
        if completed_count >= max_attempts:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Đã đạt số lần thi tối đa ({max_attempts} lần)",
            )

        answers = []
        questions_for_student = []
        questions_list = list(exam.get("questions_list", []))

        if settings.get("shuffle_questions", False):
            random.shuffle(questions_list)

        for q_item in questions_list:
            q_id = str(q_item.get("question_id", ""))
            question_doc = questions_collection.find_one(_question_query(q_id))
            if not question_doc:
                continue

            q_type = question_doc.get("question_type", "")
            topic = question_doc.get("topic", q_item.get("topic", ""))
            qid_str = question_doc.get("question_id", str(question_doc["_id"]))

            answers.append(
                {
                    "question_id": qid_str,
                    "question_type": q_type,
                    "topic": topic,
                    "user_response": None,
                    "is_fully_correct": False,
                    "score_earned": 0.0,
                    "time_spent_sec": 0,
                }
            )

            questions_for_student.append(
                {
                    "id": qid_str,
                    "question_id": qid_str,
                    "order": q_item.get("order", 0),
                    "points": q_item.get("points", 1.0),
                    "subject": question_doc.get("subject", ""),
                    "grade": question_doc.get("grade", 12),
                    "topic": topic,
                    "difficulty": question_doc.get("difficulty", ""),
                    "content": question_doc.get("content", ""),
                    "question_type": q_type,
                    "media_urls": question_doc.get("media_urls", []),
                    "payload": strip_answers_from_payload(
                        question_doc.get("payload", {}), q_type
                    ),
                }
            )

        profile = current_user.get("profile") or {}
        student_snapshot = {
            "full_name": current_user.get("full_name", ""),
            "class_name": profile.get("class_name") or "",
            "school": profile.get("school") or "",
        }

        attempt_doc = {
            "exam_id": resolved_exam_id,
            "student_id": resolved_student_id,
            "student_snapshot": student_snapshot,
            "status": "IN_PROGRESS",
            "started_at": now_utc,
            "submitted_at": None,
            "duration_sec": None,
            "total_score": 0.0,
            "answers": answers,
        }

        result = attempts_collection.insert_one(attempt_doc)

        return {
            "attempt_id": str(result.inserted_id),
            "exam_title": exam.get("title", ""),
            "duration_minutes": duration_minutes,
            "remaining_seconds": duration_sec,
            "started_at": now_utc.isoformat(),
            "resumed": False,
            "show_score_immediately": show_score_immediately,
            "saved_answers": {},
            "questions": questions_for_student,
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi bắt đầu bài thi: {str(e)}",
        )


# ---- Endpoint 14: Trả lời từng câu ----
@router.put("/api/attempts/{attempt_id}/answer")
async def submit_answer(
    attempt_id: str,
    answer_data: AnswerSubmit,
    current_user: dict = Depends(require_role("STUDENT")),
):
    """
    Cập nhật câu trả lời cho 1 câu hỏi bằng positional operator $.
    """
    try:
        attempt = attempts_collection.find_one({"_id": ObjectId(attempt_id)})
        if not attempt:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy bài làm",
            )

        if str(attempt["student_id"]) != current_user["id"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Không có quyền cập nhật bài làm này",
            )

        if attempt["status"] != "IN_PROGRESS":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Bài thi đã nộp, không thể thay đổi",
            )

        result = attempts_collection.update_one(
            {
                "_id": ObjectId(attempt_id),
                "answers.question_id": answer_data.question_id,
            },
            {
                "$set": {
                    "answers.$.user_response": answer_data.user_response,
                    "answers.$.time_spent_sec": answer_data.time_spent_sec,
                }
            },
        )

        if result.matched_count == 0:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy câu hỏi trong bài làm",
            )

        return {"success": True}

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi cập nhật câu trả lời: {str(e)}",
        )


# ---- Endpoint 15: Nộp bài ----
@router.post("/api/attempts/{attempt_id}/submit")
async def submit_attempt(
    attempt_id: str,
    current_user: dict = Depends(require_role("STUDENT")),
):
    """
    Nộp bài thi — Backend chấm TẤT CẢ câu trả lời.
    Tính total_score, set status=SUBMITTED, đồng thời cập nhật đồng bộ stats_cache cho questions và exams.
    """
    try:
        attempt = attempts_collection.find_one({"_id": ObjectId(attempt_id)})
        if not attempt:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy bài làm",
            )

        if str(attempt["student_id"]) != current_user["id"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Không có quyền nộp bài này",
            )

        if attempt["status"] != "IN_PROGRESS":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Bài thi đã được nộp trước đó",
            )

        exam = exams_collection.find_one(_exam_query(str(attempt["exam_id"])))
        if not exam:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy bài thi gốc",
            )

        resolved_exam_code = exam.get("exam_code", str(exam["_id"]))
        show_score_immediately = bool(
            (exam.get("settings") or {}).get("show_score_immediately", True)
        )

        raw_points_map = {}
        for q_item in exam.get("questions_list", []):
            qid = str(q_item["question_id"])
            raw_points_map[qid] = float(q_item.get("points", 1.0))

        raw_max_score = sum(raw_points_map.values())
        scale_factor = (10.0 / raw_max_score) if raw_max_score > 0 else 1.0

        total_score = 0.0
        answers_detail = []
        updated_answers = []

        for ans in attempt.get("answers", []):
            q_id = ans["question_id"]
            q_id_str = str(q_id) if isinstance(q_id, ObjectId) else q_id
            q_type = ans.get("question_type", "")
            user_response = ans.get("user_response")

            question = questions_collection.find_one(_question_query(q_id_str))
            if not question:
                continue

            payload = question.get("payload", {})
            raw_pts = raw_points_map.get(q_id_str, 1.0)
            scaled_points = round(raw_pts * scale_factor, 4)

            score_earned = grade_answer(q_type, user_response, payload, scaled_points)
            is_correct = (
                abs(score_earned - round(scaled_points, 2)) < 1e-6
                if scaled_points > 0
                else False
            )
            total_score += score_earned

            updated_answer = dict(ans)
            updated_answer["is_fully_correct"] = is_correct
            updated_answer["score_earned"] = score_earned
            updated_answers.append(updated_answer)

            correct_answer = None
            if q_type == "MCQ_SINGLE":
                correct_answer = payload.get("correct_option_key")
            elif q_type == "TRUE_FALSE_GROUP":
                correct_answer = {
                    s["key"]: s["is_true"]
                    for s in payload.get("statements", [])
                }
            elif q_type == "SHORT_ANSWER":
                correct_answer = payload.get("accepted_answers", [])
            elif q_type == "MATCHING":
                correct_answer = payload.get("correct_mapping", {})

            answers_detail.append(
                {
                    "question_id": q_id_str,
                    "question_type": q_type,
                    "user_response": user_response,
                    "correct_answer": correct_answer,
                    "is_correct": is_correct,
                    "score_earned": score_earned,
                    "explanation": question.get("explanation") or "",
                    "media_urls": question.get("media_urls", []),
                }
            )

            # Cập nhật đồng bộ stats_cache của câu hỏi (attempt_count, correct_rate, avg_time_sec)
            prev_cache = question.get("stats_cache") or {}
            prev_count = int(prev_cache.get("attempt_count") or 0)
            prev_rate = float(prev_cache.get("correct_rate") or 0.0)
            prev_time = float(prev_cache.get("avg_time_sec") or 0.0)
            ans_time = float(ans.get("time_spent_sec") or 0.0)

            new_count = prev_count + 1
            new_rate = round(
                ((prev_rate * prev_count) + (1.0 if is_correct else 0.0)) / new_count,
                2,
            )
            new_time = round(((prev_time * prev_count) + ans_time) / new_count, 1)

            questions_collection.update_one(
                {"_id": question["_id"]},
                {
                    "$set": {
                        "stats_cache": {
                            "attempt_count": new_count,
                            "correct_rate": new_rate,
                            "avg_time_sec": new_time,
                        }
                    }
                },
            )

        started_at = attempt.get("started_at", datetime.now(timezone.utc))
        if started_at.tzinfo is None:
            started_at = started_at.replace(tzinfo=timezone.utc)
        submitted_at = datetime.now(timezone.utc)
        duration_sec = max(1, int((submitted_at - started_at).total_seconds()))

        normalized_score = min(10.0, max(0.0, round(total_score, 2)))

        attempts_collection.update_one(
            {"_id": ObjectId(attempt_id)},
            {
                "$set": {
                    "status": "SUBMITTED",
                    "submitted_at": submitted_at,
                    "duration_sec": duration_sec,
                    "total_score": normalized_score,
                    "answers": updated_answers,
                }
            },
        )

        # Đồng bộ stats_cache trên đề thi ngay sau khi lưu lượt thi
        _sync_exam_stats_cache(resolved_exam_code)

        return {
            "total_score": normalized_score,
            "max_score": 10.0,
            "show_score_immediately": show_score_immediately,
            "answers_detail": answers_detail if show_score_immediately else [],
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi nộp bài: {str(e)}",
        )


def _can_student_view_score(exam_doc: dict | None, now_utc: datetime) -> bool:
    """
    Kiểm tra học sinh đã được phép xem điểm và đáp án chi tiết chưa:
    - Nếu settings.show_score_immediately == True (mặc định): Cho phép ngay sau khi nộp.
    - Nếu False: Chỉ cho phép sau khi thời gian đóng đề (schedule.end_time) đã qua.
    """
    if not exam_doc:
        return True
    settings = exam_doc.get("settings") or {}
    if bool(settings.get("show_score_immediately", True)):
        return True
    schedule = exam_doc.get("schedule")
    if isinstance(schedule, dict) and isinstance(schedule.get("end_time"), datetime):
        et = schedule["end_time"]
        et_utc = (
            et.replace(tzinfo=timezone.utc)
            if et.tzinfo is None
            else et.astimezone(timezone.utc)
        )
        return now_utc > et_utc
    return False


# ---- Endpoint 16: Chi tiết attempt ----
@router.get("/api/attempts/{attempt_id}")
async def get_attempt(
    attempt_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Lấy chi tiết bài làm"""
    try:
        attempt = attempts_collection.find_one({"_id": ObjectId(attempt_id)})
        if not attempt:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy bài làm",
            )

        is_student = current_user["role"] == "STUDENT"
        if is_student and str(attempt["student_id"]) != current_user["id"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Không có quyền xem bài làm này",
            )

        serialized = serialize_attempt(attempt)
        exam_doc = exams_collection.find_one(_exam_query(str(attempt.get("exam_id", ""))))
        can_view_score = (
            True
            if not is_student
            else _can_student_view_score(exam_doc, datetime.now(timezone.utc))
        )
        serialized["score_hidden"] = not can_view_score

        if not can_view_score and attempt.get("status") in ("SUBMITTED", "GRADED"):
            serialized["total_score"] = None
            masked_answers = []
            for ans in serialized.get("answers", []):
                ans_copy = dict(ans)
                ans_copy.pop("is_fully_correct", None)
                ans_copy.pop("score_earned", None)
                masked_answers.append(ans_copy)
            serialized["answers"] = masked_answers
            return serialized

        # Nếu bài thi đã nộp và được phép xem kết quả, bổ sung nội dung câu hỏi, đáp án đúng & lời giải
        if attempt.get("status") in ("SUBMITTED", "GRADED"):
            enriched_answers = []
            for ans in serialized.get("answers", []):
                q_id = str(ans.get("question_id", ""))
                q_doc = questions_collection.find_one(_question_query(q_id))
                ans_copy = dict(ans)
                if q_doc:
                    q_type = q_doc.get("question_type", ans.get("question_type", ""))
                    payload = q_doc.get("payload", {})
                    correct_answer = None
                    if q_type == "MCQ_SINGLE":
                        correct_answer = payload.get("correct_option_key")
                    elif q_type == "TRUE_FALSE_GROUP":
                        correct_answer = {
                            s["key"]: s["is_true"]
                            for s in payload.get("statements", [])
                        }
                    elif q_type == "SHORT_ANSWER":
                        correct_answer = payload.get("accepted_answers", [])
                    elif q_type == "MATCHING":
                        correct_answer = payload.get("correct_mapping", {})

                    ans_copy["content"] = q_doc.get("content", "")
                    ans_copy["media_urls"] = q_doc.get("media_urls", [])
                    ans_copy["difficulty"] = q_doc.get("difficulty", "")
                    ans_copy["subject"] = q_doc.get("subject", "")
                    ans_copy["explanation"] = q_doc.get("explanation") or ""
                    ans_copy["payload"] = strip_answers_from_payload(payload, q_type)
                    ans_copy["correct_answer"] = correct_answer
                enriched_answers.append(ans_copy)
            serialized["answers"] = enriched_answers

        return serialized

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Lỗi: {str(e)}",
        )


# ---- Endpoint 17: Lịch sử bài làm của student ----
@router.get("/api/my-attempts")
async def my_attempts(
    current_user: dict = Depends(require_role("STUDENT")),
):
    """Lấy danh sách bài làm của student hiện tại (tôn trọng cờ show_score_immediately)"""
    try:
        cursor = attempts_collection.find(
            {"student_id": current_user["id"]}
        ).sort("started_at", -1)

        raw_docs = list(cursor)
        exam_codes = list(
            {
                str(d["exam_id"])
                for d in raw_docs
                if d.get("exam_id") is not None
            }
        )
        exam_map = {}
        if exam_codes:
            for ex in exams_collection.find({"exam_code": {"$in": exam_codes}}):
                if ex.get("exam_code"):
                    exam_map[ex["exam_code"]] = ex

        now_utc = datetime.now(timezone.utc)
        items = []
        for doc in raw_docs:
            ser = serialize_attempt(doc)
            ex_doc = exam_map.get(ser["exam_id"])
            can_view = _can_student_view_score(ex_doc, now_utc)
            ser["score_hidden"] = not can_view
            if not can_view and ser.get("status") in ("SUBMITTED", "GRADED"):
                ser["total_score"] = None
                ser["answers"] = []
            items.append(ser)

        return {"items": items, "total": len(items)}

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi: {str(e)}",
        )
