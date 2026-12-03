# backend/app/services/grading.py
# Service chấm điểm — hỗ trợ 4 loại câu hỏi đa hình (§3.5 nganhangdethi.md)

from typing import Any


def grade_mcq_single(user_response: Any, payload: dict, points: float) -> float:
    """Chấm điểm trắc nghiệm 1 đáp án đúng"""
    if user_response == payload.get("correct_option_key"):
        return points
    return 0.0


def grade_true_false_group(user_response: Any, payload: dict, points: float) -> float:
    """
    Chấm điểm Đúng/Sai nhóm.
    Điểm phụ thuộc vào số mệnh đề trả lời đúng theo scoring_rule.
    """
    if not isinstance(user_response, dict):
        return 0.0

    statements = payload.get("statements", [])
    scoring_rule = payload.get(
        "scoring_rule",
        {"1_correct": 0.1, "2_correct": 0.25, "3_correct": 0.5, "4_correct": 1.0},
    )

    correct_count = 0
    for stmt in statements:
        key = stmt.get("key")
        expected = stmt.get("is_true")
        answered = user_response.get(key)
        if answered == expected:
            correct_count += 1

    ratio = scoring_rule.get(f"{correct_count}_correct", 0.0)
    return round(points * ratio, 2)


def grade_short_answer(user_response: Any, payload: dict, points: float) -> float:
    """Chấm điểm trả lời ngắn — so khớp text"""
    if not isinstance(user_response, str):
        return 0.0

    answer = user_response
    if payload.get("trim_whitespace", True):
        answer = answer.strip()

    case_sensitive = payload.get("case_sensitive", False)
    if not case_sensitive:
        answer = answer.lower()

    accepted = payload.get("accepted_answers", [])
    normalized_accepted = []
    for a in accepted:
        a_val = a.strip() if payload.get("trim_whitespace", True) else a
        if not case_sensitive:
            a_val = a_val.lower()
        normalized_accepted.append(a_val)

    if answer in normalized_accepted:
        return points
    return 0.0


def grade_matching(user_response: Any, payload: dict, points: float) -> float:
    """Chấm điểm ghép nối — điểm tỷ lệ theo số cặp đúng"""
    if not isinstance(user_response, dict):
        return 0.0

    correct_mapping = payload.get("correct_mapping", {})
    if not correct_mapping:
        return 0.0

    correct_count = 0
    for key, value in correct_mapping.items():
        if user_response.get(key) == value:
            correct_count += 1

    score = points * correct_count / len(correct_mapping)
    return round(score, 2)


def grade_answer(
    question_type: str, user_response: Any, payload: dict, points: float
) -> float:
    """Hàm chấm điểm tổng — dispatch theo loại câu hỏi."""
    if user_response is None:
        return 0.0

    if question_type == "MCQ_SINGLE":
        return grade_mcq_single(user_response, payload, points)
    elif question_type == "TRUE_FALSE_GROUP":
        return grade_true_false_group(user_response, payload, points)
    elif question_type == "SHORT_ANSWER":
        return grade_short_answer(user_response, payload, points)
    elif question_type == "MATCHING":
        return grade_matching(user_response, payload, points)
    return 0.0

