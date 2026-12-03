# backend/app/routers/analytics.py
# Router phân tích dữ liệu: 3 Aggregation Pipelines (§2.3.2 nganhangdethi.md)
# Endpoints 18-20

from fastapi import APIRouter, HTTPException, status, Depends, Query
from bson import ObjectId
from collections import Counter
import re

from app.database import (
    attempts_collection,
    users_collection,
    exams_collection,
    questions_collection,
)
from app.middleware.auth import get_current_user, require_role
from app.routers.questions import _question_query, serialize_question

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


def _resolve_exam_code(exam_id: str) -> str:
    """Chuyển đổi _id ObjectId sang exam_code nếu cần, hoặc trả về trực tiếp exam_code"""
    if ObjectId.is_valid(exam_id):
        exam = exams_collection.find_one({"_id": ObjectId(exam_id)})
        if exam and exam.get("exam_code"):
            return exam["exam_code"]
    return exam_id


# ---- Endpoint 18: Phổ điểm (Score Distribution — Pipeline 1) ----
@router.get("/score-distribution/{exam_id}")
async def score_distribution(
    exam_id: str,
    current_user: dict = Depends(require_role("ADMIN", "TEACHER")),
):
    """
    Pipeline 1: Phổ điểm bài thi — dùng $bucket để nhóm theo khoảng điểm.
    """
    try:
        target_exam_id = _resolve_exam_code(exam_id)
        pipeline = [
            {
                "$match": {
                    "exam_id": target_exam_id,
                    "status": {"$in": ["SUBMITTED", "GRADED"]},
                }
            },
            {
                "$bucket": {
                    "groupBy": "$total_score",
                    "boundaries": [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 100],
                    "default": "other",
                    "output": {
                        "count": {"$sum": 1},
                        "student_count": {"$sum": 1},
                        "avg_duration_sec": {"$avg": "$duration_sec"},
                        "students": {
                            "$push": {
                                "student_id": {"$toString": "$student_id"},
                                "full_name": "$student_snapshot.full_name",
                                "score": "$total_score",
                            }
                        },
                    },
                }
            },
            {
                "$project": {
                    "_id": 0,
                    "range_start": "$_id",
                    "count": 1,
                    "student_count": 1,
                    "avg_duration_sec": {"$round": ["$avg_duration_sec", 1]},
                    "students": {"$slice": ["$students", 20]},
                }
            },
            {"$sort": {"range_start": 1}},
        ]

        results = list(attempts_collection.aggregate(pipeline))

        stats_pipeline = [
            {
                "$match": {
                    "exam_id": target_exam_id,
                    "status": {"$in": ["SUBMITTED", "GRADED"]},
                }
            },
            {
                "$group": {
                    "_id": None,
                    "total_students": {"$sum": 1},
                    "avg_score": {"$avg": "$total_score"},
                    "min_score": {"$min": "$total_score"},
                    "max_score": {"$max": "$total_score"},
                    "std_dev": {"$stdDevPop": "$total_score"},
                }
            },
        ]
        stats = list(attempts_collection.aggregate(stats_pipeline))
        summary = stats[0] if stats else {}
        if summary:
            summary.pop("_id", None)
            for key in ["avg_score", "std_dev"]:
                if key in summary and summary[key] is not None:
                    summary[key] = round(summary[key], 2)

        return {
            "exam_id": exam_id,
            "distribution": results,
            "summary": summary,
        }

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi phân tích phổ điểm: {str(e)}",
        )


# ---- Endpoint 19: Item Analysis (Phân tích từng câu hỏi — Pipeline 2) ----
@router.get("/item-analysis/{exam_id}")
async def item_analysis(
    exam_id: str,
    limit: int = Query(50, ge=1, le=100, description="Số câu hỏi phân tích"),
    current_user: dict = Depends(require_role("ADMIN", "TEACHER")),
):
    """
    Pipeline 2: Phân tích từng câu hỏi trong bài thi ($unwind + $group + $lookup).
    """
    try:
        target_exam_id = _resolve_exam_code(exam_id)
        pipeline = [
            {
                "$match": {
                    "exam_id": target_exam_id,
                    "status": {"$in": ["SUBMITTED", "GRADED"]},
                }
            },
            {"$unwind": "$answers"},
            {
                "$group": {
                    "_id": "$answers.question_id",
                    "question_type": {"$first": "$answers.question_type"},
                    "topic": {"$first": "$answers.topic"},
                    "total_attempts": {"$sum": 1},
                    "correct_count": {
                        "$sum": {
                            "$cond": [
                                {"$eq": ["$answers.is_fully_correct", True]},
                                1,
                                0,
                            ]
                        }
                    },
                    "total_score_earned": {"$sum": "$answers.score_earned"},
                    "avg_time_sec": {"$avg": "$answers.time_spent_sec"},
                }
            },
            {
                "$addFields": {
                    "correct_rate": {
                        "$round": [
                            {"$divide": ["$correct_count", "$total_attempts"]},
                            4,
                        ]
                    },
                    "correct_ratio": {
                        "$round": [
                            {"$divide": ["$correct_count", "$total_attempts"]},
                            3,
                        ]
                    },
                    "avg_time_sec": {"$round": ["$avg_time_sec", 1]},
                }
            },
            {"$sort": {"correct_rate": 1}},
            {"$limit": limit},
            {
                "$lookup": {
                    "from": "questions",
                    "localField": "_id",
                    "foreignField": "question_id",
                    "as": "question_info",
                }
            },
            {
                "$unwind": {
                    "path": "$question_info",
                    "preserveNullAndEmptyArrays": True,
                }
            },
            {
                "$project": {
                    "_id": 0,
                    "question_id": {"$toString": "$_id"},
                    "content": "$question_info.content",
                    "question_content": "$question_info.content",
                    "subject": "$question_info.subject",
                    "grade": "$question_info.grade",
                    "question_type": 1,
                    "topic": 1,
                    "difficulty": "$question_info.difficulty",
                    "declared_difficulty": "$question_info.difficulty",
                    "media_urls": "$question_info.media_urls",
                    "payload": "$question_info.payload",
                    "explanation": "$question_info.explanation",
                    "tags": "$question_info.tags",
                    "dataset_source": "$question_info.dataset_source",
                    "total_attempts": 1,
                    "correct_count": 1,
                    "correct_rate": 1,
                    "correct_ratio": 1,
                    "avg_time_sec": 1,
                }
            },
        ]

        results = list(attempts_collection.aggregate(pipeline))
        return {
            "exam_id": exam_id,
            "items": results,
            "total": len(results),
        }

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi phân tích item: {str(e)}",
        )


def _is_empty_response(resp) -> bool:
    if resp is None:
        return True
    if isinstance(resp, str):
        return resp.strip() == ""
    if isinstance(resp, dict):
        return not any(
            v is not None and str(v).strip() != "" for v in resp.values()
        )
    return False


# ---- Endpoint 19b: Chi tiết câu hỏi & Phân tích phương án nhiễu (Distractor Analysis) ----
@router.get("/item-detail/{exam_id}/{question_id}")
async def item_distractor_detail(
    exam_id: str,
    question_id: str,
    current_user: dict = Depends(require_role("ADMIN", "TEACHER")),
):
    """
    Phân tích chi tiết câu hỏi và tỷ lệ lựa chọn từng phương án / mệnh đề / cặp ghép
    từ các bài nộp thực tế của một đề thi cụ thể.
    """
    try:
        target_exam_id = _resolve_exam_code(exam_id)
        q_doc = questions_collection.find_one(_question_query(question_id))
        if not q_doc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy câu hỏi trong ngân hàng",
            )

        serialized_q = serialize_question(q_doc)
        resolved_qid = serialized_q["id"]
        q_type = serialized_q["question_type"]
        payload = serialized_q.get("payload") or {}

        pipeline = [
            {
                "$match": {
                    "exam_id": target_exam_id,
                    "status": {"$in": ["SUBMITTED", "GRADED"]},
                    "answers.question_id": resolved_qid,
                }
            },
            {"$unwind": "$answers"},
            {"$match": {"answers.question_id": resolved_qid}},
            {
                "$project": {
                    "_id": 0,
                    "user_response": "$answers.user_response",
                    "is_fully_correct": "$answers.is_fully_correct",
                    "score_earned": "$answers.score_earned",
                    "time_spent_sec": "$answers.time_spent_sec",
                }
            },
        ]
        rows = list(attempts_collection.aggregate(pipeline))

        total_attempts = len(rows)
        correct_count = sum(1 for r in rows if r.get("is_fully_correct") is True)
        unanswered_count = sum(
            1 for r in rows if _is_empty_response(r.get("user_response"))
        )
        partial_count = sum(
            1
            for r in rows
            if not r.get("is_fully_correct")
            and float(r.get("score_earned") or 0) > 0
        )
        wrong_count = max(
            0, total_attempts - correct_count - partial_count - unanswered_count
        )
        avg_time_sec = (
            round(
                sum(float(r.get("time_spent_sec") or 0) for r in rows)
                / total_attempts,
                1,
            )
            if total_attempts > 0
            else 0.0
        )
        correct_rate = (
            round(correct_count / total_attempts, 4) if total_attempts > 0 else 0.0
        )

        breakdown: dict = {"type": q_type}

        if q_type == "MCQ_SINGLE":
            correct_key = str(payload.get("correct_option_key", ""))
            counts = Counter()
            for r in rows:
                ur = r.get("user_response")
                if isinstance(ur, str) and ur.strip():
                    counts[ur.strip()] += 1
            options_stats = []
            for opt in payload.get("options", []):
                k = str(opt.get("key", ""))
                cnt = counts.get(k, 0)
                pct = round(cnt / total_attempts * 100, 1) if total_attempts > 0 else 0.0
                options_stats.append(
                    {
                        "key": k,
                        "text": opt.get("text", ""),
                        "is_correct": k == correct_key,
                        "selected_count": cnt,
                        "selected_pct": pct,
                    }
                )
            breakdown["options"] = options_stats
            breakdown["unanswered_pct"] = (
                round(unanswered_count / total_attempts * 100, 1)
                if total_attempts > 0
                else 0.0
            )

        elif q_type == "TRUE_FALSE_GROUP":
            stmts = payload.get("statements", [])
            stmt_stats = []
            correct_sub_counts = Counter()

            for r in rows:
                ur = r.get("user_response")
                ur_dict = ur if isinstance(ur, dict) else {}
                matched_here = 0
                for st in stmts:
                    sk = str(st.get("key", ""))
                    expected = bool(st.get("is_true"))
                    if sk in ur_dict and ur_dict[sk] is not None and bool(ur_dict[sk]) == expected:
                        matched_here += 1
                correct_sub_counts[matched_here] += 1

            for st in stmts:
                sk = str(st.get("key", ""))
                expected = bool(st.get("is_true"))
                true_cnt = 0
                false_cnt = 0
                blank_cnt = 0
                for r in rows:
                    ur = r.get("user_response")
                    ur_dict = ur if isinstance(ur, dict) else {}
                    if sk not in ur_dict or ur_dict[sk] is None:
                        blank_cnt += 1
                    elif bool(ur_dict[sk]) is True:
                        true_cnt += 1
                    else:
                        false_cnt += 1
                right_cnt = true_cnt if expected else false_cnt
                stmt_stats.append(
                    {
                        "key": sk,
                        "text": st.get("text", ""),
                        "is_true": expected,
                        "chose_true_count": true_cnt,
                        "chose_false_count": false_cnt,
                        "blank_count": blank_cnt,
                        "correct_count": right_cnt,
                        "correct_pct": (
                            round(right_cnt / total_attempts * 100, 1)
                            if total_attempts > 0
                            else 0.0
                        ),
                    }
                )
            breakdown["statements"] = stmt_stats
            breakdown["correct_count_distribution"] = {
                str(i): correct_sub_counts.get(i, 0) for i in range(len(stmts) + 1)
            }

        elif q_type == "MATCHING":
            cmap = payload.get("correct_mapping") or {}
            right_lookup = {
                str(ri.get("key", "")): ri.get("text", "")
                for ri in payload.get("right_items", [])
            }
            pair_stats = []
            for left in payload.get("left_items", []):
                lk = str(left.get("key", ""))
                expected_rk = str(cmap.get(lk, ""))
                right_cnt = 0
                wrong_choices = Counter()
                for r in rows:
                    ur = r.get("user_response")
                    ur_dict = ur if isinstance(ur, dict) else {}
                    picked = str(ur_dict.get(lk, "")).strip()
                    if picked == expected_rk and expected_rk:
                        right_cnt += 1
                    elif picked:
                        wrong_choices[picked] += 1
                top_wrong = wrong_choices.most_common(1)
                pair_stats.append(
                    {
                        "left_key": lk,
                        "left_text": left.get("text", ""),
                        "expected_right_key": expected_rk,
                        "expected_right_text": right_lookup.get(expected_rk, ""),
                        "correct_count": right_cnt,
                        "correct_pct": (
                            round(right_cnt / total_attempts * 100, 1)
                            if total_attempts > 0
                            else 0.0
                        ),
                        "top_wrong_key": top_wrong[0][0] if top_wrong else None,
                        "top_wrong_count": top_wrong[0][1] if top_wrong else 0,
                    }
                )
            breakdown["pairs"] = pair_stats

        elif q_type == "SHORT_ANSWER":
            accepted = [str(a) for a in (payload.get("accepted_answers") or [])]
            case_sensitive = bool(payload.get("case_sensitive", False))
            norm_accepted = {
                (a.strip() if case_sensitive else a.strip().lower())
                for a in accepted
                if str(a).strip()
            }
            wrong_counter = Counter()
            for r in rows:
                ur = r.get("user_response")
                if isinstance(ur, str) and ur.strip():
                    clean_ans = ur.strip()
                    cmp_ans = clean_ans if case_sensitive else clean_ans.lower()
                    if cmp_ans not in norm_accepted:
                        wrong_counter[clean_ans] += 1
            breakdown["accepted_answers"] = accepted
            breakdown["top_wrong_answers"] = [
                {"answer": ans, "count": cnt}
                for ans, cnt in wrong_counter.most_common(5)
            ]

        return {
            "exam_id": target_exam_id,
            "question": serialized_q,
            "summary": {
                "total_attempts": total_attempts,
                "correct_count": correct_count,
                "partial_count": partial_count,
                "wrong_count": wrong_count,
                "unanswered_count": unanswered_count,
                "correct_rate": correct_rate,
                "avg_time_sec": avg_time_sec,
            },
            "breakdown": breakdown,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi phân tích chi tiết câu hỏi: {str(e)}",
        )


# ---- Endpoint 20: Student Profile (Hồ sơ học tập theo chuyên đề — Pipeline 3) ----
@router.get("/student-profile/{student_id}")
async def student_profile(
    student_id: str,
    current_user: dict = Depends(get_current_user),
):
    """
    Pipeline 3: Hồ sơ năng lực theo chuyên đề của học sinh.
    Cho phép TEACHER/ADMIN xem mọi học sinh, STUDENT xem của chính mình.
    """
    try:
        if (
            current_user["role"] == "STUDENT"
            and current_user["id"] != student_id
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bạn chỉ có thể xem hồ sơ năng lực của chính mình",
            )

        student = users_collection.find_one({"userid": student_id})
        if not student and ObjectId.is_valid(student_id):
            student = users_collection.find_one({"_id": ObjectId(student_id)})
        if not student:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy học sinh",
            )

        target_student_id = student.get("userid", str(student["_id"]))

        pipeline = [
            {
                "$match": {
                    "student_id": target_student_id,
                    "status": {"$in": ["SUBMITTED", "GRADED"]},
                }
            },
            {"$unwind": "$answers"},
            {
                "$group": {
                    "_id": "$answers.topic",
                    "questions_answered": {"$sum": 1},
                    "total_questions": {"$sum": 1},
                    "correct_answers": {
                        "$sum": {
                            "$cond": [
                                {"$eq": ["$answers.is_fully_correct", True]},
                                1,
                                0,
                            ]
                        }
                    },
                    "correct_count": {
                        "$sum": {
                            "$cond": [
                                {"$eq": ["$answers.is_fully_correct", True]},
                                1,
                                0,
                            ]
                        }
                    },
                    "total_score": {"$sum": "$answers.score_earned"},
                    "avg_time_sec": {"$avg": "$answers.time_spent_sec"},
                }
            },
            {
                "$project": {
                    "_id": 0,
                    "topic": "$_id",
                    "questions_answered": 1,
                    "total_questions": 1,
                    "correct_answers": 1,
                    "correct_count": 1,
                    "correct_rate": {
                        "$round": [
                            {"$divide": ["$correct_count", "$total_questions"]},
                            4,
                        ]
                    },
                    "accuracy_percent": {
                        "$round": [
                            {
                                "$multiply": [
                                    {
                                        "$divide": [
                                            "$correct_answers",
                                            "$questions_answered",
                                        ]
                                    },
                                    100,
                                ]
                            },
                            1,
                        ]
                    },
                    "total_score": {"$round": ["$total_score", 2]},
                    "avg_time_sec": {"$round": ["$avg_time_sec", 1]},
                }
            },
            {"$sort": {"accuracy_percent": 1}},
        ]

        results = list(attempts_collection.aggregate(pipeline))

        overall_pipeline = [
            {
                "$match": {
                    "student_id": target_student_id,
                    "status": {"$in": ["SUBMITTED", "GRADED"]},
                }
            },
            {
                "$group": {
                    "_id": None,
                    "total_exams": {"$sum": 1},
                    "avg_score": {"$avg": "$total_score"},
                    "total_duration_sec": {"$sum": "$duration_sec"},
                }
            },
        ]
        overall = list(attempts_collection.aggregate(overall_pipeline))
        overall_stats = overall[0] if overall else {}
        if overall_stats:
            overall_stats.pop("_id", None)
            if overall_stats.get("avg_score") is not None:
                overall_stats["avg_score"] = round(
                    overall_stats["avg_score"], 2
                )

        return {
            "student_id": student_id,
            "full_name": student.get("full_name", ""),
            "profile": student.get("profile", {}),
            "overall": overall_stats,
            "by_topic": results,
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi phân tích hồ sơ: {str(e)}",
        )


# ---- Endpoint 20b: Tìm kiếm học sinh theo Tên / Mã / Lớp (Chỉ đọc từ collection users) ----
@router.get("/students/search")
async def search_students(
    q: str = Query("", description="Từ khóa tên hoặc mã học sinh"),
    class_name: str = Query("", description="Lọc theo lớp"),
    limit: int = Query(30, ge=1, le=100),
    current_user: dict = Depends(require_role("ADMIN", "TEACHER")),
):
    """Tra cứu nhanh học sinh theo tên hoặc lớp từ dữ liệu có sẵn trong MongoDB"""
    try:
        query: dict = {"role": "STUDENT"}
        if class_name.strip():
            query["profile.class_name"] = class_name.strip()

        kw = q.strip()
        if kw:
            escaped = re.escape(kw)
            query["$or"] = [
                {"userid": {"$regex": escaped, "$options": "i"}},
                {"full_name": {"$regex": escaped, "$options": "i"}},
            ]

        cursor = (
            users_collection.find(
                query,
                {"userid": 1, "full_name": 1, "profile": 1, "email": 1},
            )
            .sort("userid", 1)
            .limit(limit)
        )

        items = [
            {
                "student_id": doc.get("userid", str(doc["_id"])),
                "full_name": doc.get("full_name", ""),
                "class_name": (doc.get("profile") or {}).get("class_name", ""),
                "school": (doc.get("profile") or {}).get("school", ""),
            }
            for doc in cursor
        ]

        classes = sorted(
            c
            for c in users_collection.distinct(
                "profile.class_name", {"role": "STUDENT"}
            )
            if isinstance(c, str) and c.strip()
        )

        return {"items": items, "classes": classes}
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi tìm kiếm học sinh: {str(e)}",
        )


# ---- Endpoint 20c: Danh sách bài nộp & bảng điểm theo đề thi (Chỉ đọc, tận dụng idx_attempts_exam_status_score) ----
@router.get("/exam-attempts/{exam_id}")
async def list_exam_attempts(
    exam_id: str,
    search: str = Query("", description="Tìm theo tên, mã HS hoặc lớp"),
    unique_students: bool = Query(
        False,
        description="Nếu True, gộp theo học sinh và lấy lượt điểm cao nhất của mỗi học sinh",
    ),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=500),
    current_user: dict = Depends(require_role("ADMIN", "TEACHER")),
):
    """Bảng điểm học sinh đã nộp bài theo đề thi (tận dụng Compound Index idx_attempts_exam_status_score)"""
    try:
        target_exam_id = _resolve_exam_code(exam_id)
        query: dict = {
            "exam_id": target_exam_id,
            "status": {"$in": ["SUBMITTED", "GRADED"]},
        }

        kw = search.strip()
        if kw:
            escaped = re.escape(kw)
            query["$or"] = [
                {"student_id": {"$regex": escaped, "$options": "i"}},
                {"student_snapshot.full_name": {"$regex": escaped, "$options": "i"}},
                {"student_snapshot.class_name": {"$regex": escaped, "$options": "i"}},
            ]

        skip = (page - 1) * limit

        if unique_students:
            count_res = list(
                attempts_collection.aggregate(
                    [
                        {"$match": query},
                        {"$group": {"_id": "$student_id"}},
                        {"$count": "total"},
                    ]
                )
            )
            total = count_res[0]["total"] if count_res else 0
            grouped_docs = list(
                attempts_collection.aggregate(
                    [
                        {"$match": query},
                        {"$sort": {"total_score": -1, "duration_sec": 1}},
                        {
                            "$group": {
                                "_id": "$student_id",
                                "attempt_id": {"$first": "$_id"},
                                "student_snapshot": {"$first": "$student_snapshot"},
                                "total_score": {"$first": "$total_score"},
                                "duration_sec": {"$first": "$duration_sec"},
                                "submitted_at": {"$first": "$submitted_at"},
                                "started_at": {"$first": "$started_at"},
                                "attempt_count": {"$sum": 1},
                            }
                        },
                        {"$sort": {"total_score": -1, "duration_sec": 1}},
                        {"$skip": skip},
                        {"$limit": limit},
                    ]
                )
            )
            items = []
            for doc in grouped_docs:
                snap = doc.get("student_snapshot") or {}
                sid = (
                    str(doc["_id"])
                    if isinstance(doc.get("_id"), ObjectId)
                    else str(doc.get("_id") or "")
                )
                items.append(
                    {
                        "id": str(doc["attempt_id"]),
                        "student_id": sid,
                        "full_name": snap.get("full_name") or sid,
                        "class_name": snap.get("class_name") or "",
                        "total_score": doc.get("total_score", 0),
                        "duration_sec": doc.get("duration_sec", 0),
                        "submitted_at": doc.get("submitted_at")
                        or doc.get("started_at"),
                        "attempt_count": doc.get("attempt_count", 1),
                    }
                )
            pages = max(1, (total + limit - 1) // limit)
            return {
                "exam_id": target_exam_id,
                "items": items,
                "total": total,
                "page": page,
                "pages": pages,
            }

        total = attempts_collection.count_documents(query)
        cursor = (
            attempts_collection.find(
                query,
                {
                    "exam_id": 1,
                    "student_id": 1,
                    "student_snapshot": 1,
                    "total_score": 1,
                    "duration_sec": 1,
                    "submitted_at": 1,
                    "started_at": 1,
                },
            )
            .sort([("total_score", -1), ("duration_sec", 1)])
            .skip(skip)
            .limit(limit)
        )

        items = []
        for doc in cursor:
            snap = doc.get("student_snapshot") or {}
            sid = (
                str(doc["student_id"])
                if isinstance(doc.get("student_id"), ObjectId)
                else doc.get("student_id", "")
            )
            items.append(
                {
                    "id": str(doc["_id"]),
                    "student_id": sid,
                    "full_name": snap.get("full_name") or sid,
                    "class_name": snap.get("class_name") or "",
                    "total_score": doc.get("total_score", 0),
                    "duration_sec": doc.get("duration_sec", 0),
                    "submitted_at": doc.get("submitted_at") or doc.get("started_at"),
                    "attempt_count": 1,
                }
            )

        pages = max(1, (total + limit - 1) // limit)
        return {
            "exam_id": target_exam_id,
            "items": items,
            "total": total,
            "page": page,
            "pages": pages,
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi lấy danh sách bài nộp: {str(e)}",
        )

