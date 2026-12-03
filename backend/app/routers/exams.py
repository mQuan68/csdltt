# backend/app/routers/exams.py
# Router quản lý bài thi: CRUD + sinh đề tự động (Pipeline 4)
# Endpoints 10-12

from fastapi import APIRouter, HTTPException, status, Depends, Query
from bson import ObjectId
from datetime import datetime, timedelta, timezone
from typing import Optional

from app.database import exams_collection, questions_collection, get_next_exam_code
from app.models.exam import ExamCreate, ExamUpdate, ExamSchedule
from app.middleware.auth import get_current_user, require_role

router = APIRouter(prefix="/api/exams", tags=["Exams"])


def _exam_query(exam_id: str) -> dict:
    """Tìm đề thi theo exam_code (EXAM-2026-001) hoặc _id (ObjectId)"""
    if ObjectId.is_valid(exam_id):
        return {"$or": [{"exam_code": exam_id}, {"_id": ObjectId(exam_id)}]}
    return {"exam_code": exam_id}


def _distribute_points(count: int, total_points: float = 10.0) -> list[float]:
    """Phân bổ điểm cho từng câu sao cho tổng điểm khớp chính xác với thang điểm (10.0)."""
    if count <= 0:
        return []
    base = round(total_points / count, 2)
    pts = [base] * count
    pts[-1] = round(total_points - base * (count - 1), 2)
    return pts


def _normalize_schedule(
    schedule: Optional[ExamSchedule], now_utc: datetime
) -> dict:
    """Đảm bảo schedule luôn là sub-document {start_time, end_time} chuẩn UTC ISODate."""
    if schedule is not None:
        st = schedule.start_time
        et = schedule.end_time
        if st.tzinfo is None:
            st = st.replace(tzinfo=timezone.utc)
        else:
            st = st.astimezone(timezone.utc)
        if et.tzinfo is None:
            et = et.replace(tzinfo=timezone.utc)
        else:
            et = et.astimezone(timezone.utc)
        if et <= st:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Thời gian đóng đề (end_time) phải lớn hơn thời gian mở đề (start_time)",
            )
        return {"start_time": st, "end_time": et}

    return {
        "start_time": now_utc,
        "end_time": now_utc + timedelta(days=60),
    }


def serialize_exam(doc: dict) -> dict:
    """Chuyển document MongoDB thành dict response đầy đủ các trường."""
    questions_list = doc.get("questions_list", [])
    serialized_questions = []
    for q in questions_list:
        sq = dict(q)
        if "question_id" in sq and isinstance(sq["question_id"], ObjectId):
            sq["question_id"] = str(sq["question_id"])
        serialized_questions.append(sq)

    exam_code = doc.get("exam_code", str(doc["_id"]))
    computed_total = round(sum(q.get("points", 1.0) for q in questions_list), 2)
    return {
        "id": exam_code,
        "exam_code": exam_code,
        "title": doc.get("title", ""),
        "subject": doc.get("subject", ""),
        "grade": doc.get("grade", 12),
        "duration_minutes": doc.get("duration_minutes", 45),
        "total_points": doc.get("total_points", computed_total or 10.0),
        "status": doc.get("status", "DRAFT"),
        "schedule": doc.get("schedule"),
        "settings": doc.get("settings") or {
            "shuffle_questions": False,
            "max_attempts": 1,
            "show_score_immediately": True,
        },
        "questions_list": serialized_questions,
        "question_count": len(questions_list),
        "stats_cache": doc.get("stats_cache") or {
            "attempt_count": 0,
            "avg_score": 0.0,
            "highest_score": 0.0,
            "lowest_score": 0.0,
        },
        "created_by": str(doc["created_by"]) if doc.get("created_by") else None,
        "created_at": doc.get("created_at"),
    }


def strip_answers_from_payload(payload: dict, question_type: str) -> dict:
    """
    Xóa đáp án đúng khỏi payload — dùng khi trả bài cho Student.
    Student chỉ thấy câu hỏi, không thấy đáp án.
    """
    stripped = dict(payload)
    if question_type == "MCQ_SINGLE":
        stripped.pop("correct_option_key", None)
    elif question_type == "TRUE_FALSE_GROUP":
        if "statements" in stripped:
            stripped["statements"] = [
                {"key": s["key"], "text": s["text"]}
                for s in stripped["statements"]
            ]
    elif question_type == "SHORT_ANSWER":
        stripped.pop("accepted_answers", None)
    elif question_type == "MATCHING":
        stripped.pop("correct_mapping", None)
    return stripped


# ---- Endpoint 10: Tạo bài thi ----
@router.post("", status_code=status.HTTP_201_CREATED)
async def create_exam(
    exam_data: ExamCreate,
    current_user: dict = Depends(require_role("ADMIN", "TEACHER")),
):
    """
    Tạo bài thi mới — đồng bộ 100% schema với dữ liệu mẫu (grade, total_points, schedule, settings, questions_list, stats_cache).
    Hỗ trợ 2 cách:
    1. Truyền trực tiếp questions_list
    2. Dùng auto_generate (Pipeline 4: $facet + $sample) để sinh đề tự động
    """
    try:
        title_clean = exam_data.title.strip()
        if not title_clean:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Tên bài thi không được để trống",
            )

        now_utc = datetime.now(timezone.utc)
        schedule_doc = _normalize_schedule(exam_data.schedule, now_utc)
        target_total_points = round(float(exam_data.total_points or 10.0), 2)
        questions_list = []

        if exam_data.auto_generate:
            config = exam_data.auto_generate
            query = {"subject": config.subject}

            if config.topic_list:
                query["topic"] = {"$in": config.topic_list}

            total_available = questions_collection.count_documents(query)
            if total_available < config.total_questions:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Ngân hàng môn '{config.subject}' hiện có {total_available} câu phù hợp, cần tối thiểu {config.total_questions} câu",
                )

            selected = []
            # Sử dụng MongoDB Aggregation Pipeline 4 ($match + $facet + $sample) trực tiếp trên CSDL
            if config.difficulty_distribution:
                facet_stage = {}
                for diff, count in config.difficulty_distribution.items():
                    if count and count > 0:
                        facet_stage[diff] = [
                            {"$match": {"difficulty": diff}},
                            {"$sample": {"size": int(count)}},
                        ]

                if facet_stage:
                    facet_results = list(
                        questions_collection.aggregate(
                            [{"$match": query}, {"$facet": facet_stage}]
                        )
                    )
                    if facet_results:
                        for diff_docs in facet_results[0].values():
                            selected.extend(diff_docs)

                # Nếu một mức độ khó không đủ số câu yêu cầu, bốc bù bằng $sample từ các câu còn lại
                if len(selected) < config.total_questions:
                    needed = config.total_questions - len(selected)
                    selected_ids = [q["_id"] for q in selected]
                    topup_query = dict(query)
                    if selected_ids:
                        topup_query["_id"] = {"$nin": selected_ids}
                    topup_docs = list(
                        questions_collection.aggregate(
                            [
                                {"$match": topup_query},
                                {"$sample": {"size": needed}},
                            ]
                        )
                    )
                    selected.extend(topup_docs)
            else:
                selected = list(
                    questions_collection.aggregate(
                        [
                            {"$match": query},
                            {"$sample": {"size": config.total_questions}},
                        ]
                    )
                )

            pts_list = _distribute_points(len(selected), target_total_points)
            for i, q in enumerate(selected):
                questions_list.append(
                    {
                        "order": i + 1,
                        "question_id": q.get("question_id", str(q["_id"])),
                        "points": pts_list[i],
                        "topic": q.get("topic", ""),
                        "question_type": q.get("question_type", ""),
                    }
                )

        elif exam_data.questions_list:
            # Kiểm tra từng câu hỏi trong CSDL và điền đầy đủ topic, question_type
            raw_qids = [str(item.question_id).strip() for item in exam_data.questions_list]
            db_docs = list(
                questions_collection.find(
                    {"question_id": {"$in": raw_qids}},
                    {"question_id": 1, "topic": 1, "question_type": 1},
                )
            )
            doc_map = {d["question_id"]: d for d in db_docs if d.get("question_id")}

            # Hỗ trợ tra cứu dự phòng nếu truyền ObjectId
            for qid in raw_qids:
                if qid not in doc_map and ObjectId.is_valid(qid):
                    found = questions_collection.find_one(
                        {"_id": ObjectId(qid)},
                        {"question_id": 1, "topic": 1, "question_type": 1},
                    )
                    if found:
                        doc_map[qid] = found

            missing_qids = [qid for qid in raw_qids if qid not in doc_map]
            if missing_qids:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Không tìm thấy câu hỏi trong ngân hàng: {', '.join(missing_qids[:5])}",
                )

            pts_list = _distribute_points(
                len(exam_data.questions_list), target_total_points
            )
            for idx, item in enumerate(exam_data.questions_list):
                q_doc = doc_map[str(item.question_id).strip()]
                canonical_qid = q_doc.get("question_id", str(q_doc["_id"]))
                questions_list.append(
                    {
                        "order": idx + 1,
                        "question_id": canonical_qid,
                        "points": pts_list[idx],
                        "topic": q_doc.get("topic") or item.topic or "",
                        "question_type": q_doc.get("question_type")
                        or item.question_type
                        or "",
                    }
                )
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Phải cung cấp questions_list hoặc auto_generate",
            )

        new_exam_code = get_next_exam_code()
        # Giữ đúng thứ tự trường của collection exams như dữ liệu chuẩn
        exam_doc = {
            "exam_code": new_exam_code,
            "title": title_clean,
            "subject": exam_data.subject.strip(),
            "grade": exam_data.grade,
            "duration_minutes": exam_data.duration_minutes,
            "total_points": target_total_points,
            "status": exam_data.status.value,
            "schedule": schedule_doc,
            "settings": exam_data.settings.model_dump(),
            "questions_list": questions_list,
            "stats_cache": {
                "attempt_count": 0,
                "avg_score": 0.0,
                "highest_score": 0.0,
                "lowest_score": 0.0,
            },
            "created_by": current_user["id"],
            "created_at": now_utc,
        }

        exams_collection.insert_one(exam_doc)
        return {"exam_id": new_exam_code, "exam_code": new_exam_code}

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi tạo bài thi: {str(e)}",
        )


# ---- Endpoint 11: Danh sách bài thi ----
@router.get("")
async def list_exams(
    status_filter: Optional[str] = Query(
        None, alias="status", description="Lọc theo trạng thái"
    ),
    current_user: dict = Depends(get_current_user),
):
    """Lấy danh sách bài thi"""
    try:
        query = {}
        if status_filter:
            query["status"] = status_filter
        elif current_user["role"] == "STUDENT":
            query["status"] = "PUBLISHED"

        cursor = exams_collection.find(query).sort("exam_code", 1)
        exams = [serialize_exam(doc) for doc in cursor]
        return {"items": exams, "total": len(exams)}

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi lấy danh sách: {str(e)}",
        )


# ---- Endpoint 12: Chi tiết bài thi ----
@router.get("/{exam_id}")
async def get_exam(
    exam_id: str,
    current_user: dict = Depends(get_current_user),
):
    """
    Lấy chi tiết bài thi.
    Với Student, fetch câu hỏi từ DB và STRIP đáp án đúng khỏi payload.
    """
    try:
        exam = exams_collection.find_one(_exam_query(exam_id))
        if not exam:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy bài thi",
            )

        result = serialize_exam(exam)
        is_student = current_user["role"] == "STUDENT"

        enriched_questions = []
        for q_item in result["questions_list"]:
            q_id = str(q_item["question_id"])
            q_filter = (
                {"$or": [{"question_id": q_id}, {"_id": ObjectId(q_id)}]}
                if ObjectId.is_valid(q_id)
                else {"question_id": q_id}
            )
            question_doc = questions_collection.find_one(q_filter)
            if question_doc:
                q_type = question_doc.get("question_type", "")
                qid_str = question_doc.get("question_id", str(question_doc["_id"]))
                raw_payload = question_doc.get("payload", {})
                enriched_item = {
                    "id": qid_str,
                    "question_id": qid_str,
                    "order": q_item.get("order", 0),
                    "points": q_item.get("points", 1.0),
                    "subject": question_doc.get("subject", ""),
                    "grade": question_doc.get("grade", 12),
                    "topic": question_doc.get("topic", ""),
                    "difficulty": question_doc.get("difficulty", ""),
                    "content": question_doc.get("content", ""),
                    "question_type": q_type,
                    "media_urls": question_doc.get("media_urls", []),
                    "payload": (
                        strip_answers_from_payload(raw_payload, q_type)
                        if is_student
                        else raw_payload
                    ),
                }
                if not is_student:
                    enriched_item["explanation"] = question_doc.get("explanation") or ""
                enriched_questions.append(enriched_item)
            else:
                enriched_questions.append(q_item)

        result["questions_list"] = enriched_questions
        return result

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Lỗi: {str(e)}",
        )


# ---- Endpoint 12a: Cập nhật cấu hình đề thi ----
@router.put("/{exam_id}")
async def update_exam(
    exam_id: str,
    exam_data: ExamUpdate,
    current_user: dict = Depends(require_role("ADMIN", "TEACHER")),
):
    """Cập nhật các trường cấu hình của bài thi (title, grade, duration_minutes, schedule, settings, status)"""
    exam = exams_collection.find_one(_exam_query(exam_id))
    if not exam:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy bài thi",
        )

    update_fields: dict = {}
    if exam_data.title is not None and exam_data.title.strip():
        update_fields["title"] = exam_data.title.strip()
    if exam_data.grade is not None:
        update_fields["grade"] = exam_data.grade
    if exam_data.duration_minutes is not None:
        update_fields["duration_minutes"] = exam_data.duration_minutes
    if exam_data.status is not None:
        update_fields["status"] = exam_data.status.value
    if exam_data.schedule is not None:
        update_fields["schedule"] = _normalize_schedule(
            exam_data.schedule, datetime.now(timezone.utc)
        )
    if exam_data.settings is not None:
        update_fields["settings"] = exam_data.settings.model_dump()

    if update_fields:
        exams_collection.update_one(
            {"_id": exam["_id"]},
            {"$set": update_fields},
        )

    updated = exams_collection.find_one({"_id": exam["_id"]})
    return serialize_exam(updated)


# ---- Endpoint 12b: Cập nhật trạng thái đề thi (DRAFT <-> PUBLISHED) ----
@router.patch("/{exam_id}/status")
async def update_exam_status(
    exam_id: str,
    status_body: dict,
    current_user: dict = Depends(require_role("ADMIN", "TEACHER")),
):
    """Đổi trạng thái bài thi giữa DRAFT và PUBLISHED"""
    new_status = status_body.get("status", "")
    if new_status not in ("DRAFT", "PUBLISHED"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Trạng thái phải là DRAFT hoặc PUBLISHED",
        )
    result = exams_collection.update_one(
        _exam_query(exam_id),
        {"$set": {"status": new_status}},
    )
    if result.matched_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy bài thi",
        )
    return {
        "exam_id": exam_id,
        "status": new_status,
        "modified_count": result.modified_count,
    }


# ---- Endpoint 12c: Xóa đề thi ----
@router.delete("/{exam_id}")
async def delete_exam(
    exam_id: str,
    current_user: dict = Depends(require_role("ADMIN", "TEACHER")),
):
    """Xóa bài thi"""
    result = exams_collection.delete_one(_exam_query(exam_id))
    if result.deleted_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy bài thi",
        )
    return {"deleted_count": result.deleted_count}
