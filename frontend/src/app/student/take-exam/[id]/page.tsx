// frontend/src/app/student/take-exam/[id]/page.tsx
"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import { useToast } from "@/contexts/ToastContext";
import QuestionRenderer from "@/components/questions/QuestionRenderer";
import ConfirmModal from "@/components/ConfirmModal";
import type {
  Question,
  SubmitResult,
  AnswerDetail,
} from "@/lib/types";
import {
  Clock,
  CheckCircle2,
  Send,
  Award,
  Loader2,
  Flag,
  LogOut,
  ArrowLeft,
  LayoutGrid,
  X,
} from "lucide-react";

function isAnsweredValue(val: unknown): boolean {
  if (val === null || val === undefined) return false;
  if (typeof val === "string") return val.trim().length > 0;
  if (typeof val === "object") {
    return Object.values(val as Record<string, unknown>).some(
      (v) => v !== null && v !== undefined && String(v).trim() !== ""
    );
  }
  return true;
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function TakeExamPage() {
  const params = useParams();
  const router = useRouter();
  const { showToast } = useToast();
  const examId = String(params.id || "");

  const [loading, setLoading] = useState(true);
  const [attemptId, setAttemptId] = useState("");
  const [examTitle, setExamTitle] = useState("");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [flaggedMap, setFlaggedMap] = useState<Record<string, boolean>>({});
  const [onlyShowFlagged, setOnlyShowFlagged] = useState(false);
  const [onlyShowWrongReview, setOnlyShowWrongReview] = useState(false);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [remainingSec, setRemainingSec] = useState<number>(2700);

  // Trạng thái lưu tự động, tạm thoát & nộp bài
  const [savingStatus, setSavingStatus] = useState<"idle" | "saving" | "saved">(
    "idle"
  );
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<SubmitResult | null>(null);

  const lastTickRef = useRef<number>(Date.now());
  const questionTimeMapRef = useRef<Record<string, number>>({});
  const autoSubmittedRef = useRef<boolean>(false);

  // 1. Khởi tạo hoặc khôi phục lượt làm bài
  useEffect(() => {
    if (!examId) return;
    let cancelled = false;

    const initExam = async () => {
      setLoading(true);
      try {
        const res = await api.startExam(examId);
        if (cancelled) return;

        setAttemptId(res.attempt_id);
        setExamTitle(res.exam_title || `Đề thi ${examId}`);
        setQuestions(res.questions || []);

        const storageKey = `edtech_attempt_${res.attempt_id}`;
        const flagsKey = `edtech_flags_${res.attempt_id}`;
        let cachedAnswers: Record<string, unknown> = {};
        let cachedFlags: Record<string, boolean> = {};
        if (typeof window !== "undefined") {
          try {
            const raw = sessionStorage.getItem(storageKey);
            if (raw) cachedAnswers = JSON.parse(raw);
            const rawFlags = sessionStorage.getItem(flagsKey);
            if (rawFlags) cachedFlags = JSON.parse(rawFlags);
          } catch {
            // Bỏ qua lỗi đọc sessionStorage
          }
        }

        const mergedAnswers = {
          ...(res.saved_answers || {}),
          ...cachedAnswers,
        };
        setAnswers(mergedAnswers);
        setFlaggedMap(cachedFlags);

        const durationSec = (res.duration_minutes || 45) * 60;
        if (
          typeof res.remaining_seconds === "number" &&
          res.remaining_seconds > 0
        ) {
          setRemainingSec(res.remaining_seconds);
        } else {
          setRemainingSec(durationSec);
        }

        if (res.resumed) {
          showToast("Đã khôi phục bài làm đang diễn ra", "info");
        }
        lastTickRef.current = Date.now();
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof ApiError ? err.detail : "Không thể bắt đầu bài thi";
        showToast(msg, "error");
        router.push("/student/exams");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    initExam();
    return () => {
      cancelled = true;
    };
  }, [examId, router, showToast]);

  // 2. Hàm nộp bài chính thức
  const handleFinalSubmit = useCallback(async () => {
    if (!attemptId || submitting || submitResult) return;
    setSubmitting(true);
    setConfirmSubmitOpen(false);
    setMobilePaletteOpen(false);
    setOnlyShowFlagged(false);
    try {
      const res = await api.submitExam(attemptId);
      setSubmitResult(res);
      if (typeof window !== "undefined") {
        sessionStorage.removeItem(`edtech_attempt_${attemptId}`);
        sessionStorage.removeItem(`edtech_flags_${attemptId}`);
      }
      showToast(
        res.show_score_immediately === false
          ? "Đã nộp bài thành công!"
          : `Đã nộp bài thành công! Điểm số: ${res.total_score.toFixed(2)} / 10`,
        "success"
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      const msg = err instanceof ApiError ? err.detail : "Lỗi khi nộp bài";
      showToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  }, [attemptId, submitting, submitResult, showToast]);

  // 3. Đồng hồ đếm ngược
  useEffect(() => {
    if (loading || !attemptId || submitResult) return;

    const timer = setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            handleFinalSubmit();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [loading, attemptId, submitResult, handleFinalSubmit]);

  // 4. Cập nhật câu trả lời (Optimistic UI + Lưu tự động lên Server)
  const handleAnswerChange = async (questionId: string, value: unknown) => {
    if (submitResult) return;

    const nextAnswers = { ...answers, [questionId]: value };
    setAnswers(nextAnswers);

    if (attemptId && typeof window !== "undefined") {
      try {
        sessionStorage.setItem(
          `edtech_attempt_${attemptId}`,
          JSON.stringify(nextAnswers)
        );
      } catch {
        // Bỏ qua lỗi bộ nhớ
      }
    }

    if (!attemptId) return;
    setSavingStatus("saving");
    try {
      const nowMs = Date.now();
      const deltaSec = Math.min(
        300,
        Math.max(1, Math.floor((nowMs - lastTickRef.current) / 1000))
      );
      lastTickRef.current = nowMs;
      const accumulatedSec =
        (questionTimeMapRef.current[questionId] || 0) + deltaSec;
      questionTimeMapRef.current[questionId] = accumulatedSec;

      await api.submitAnswer(attemptId, {
        question_id: questionId,
        user_response: value,
        time_spent_sec: accumulatedSec,
      });
      setSavingStatus("saved");
    } catch {
      setSavingStatus("idle");
    }
  };

  // 5. Cắm cờ câu hỏi phân vân (Chỉ lưu ở trình duyệt, không đụng CSDL)
  const handleToggleFlag = (questionId: string) => {
    if (submitResult) return;
    const nextFlags = { ...flaggedMap, [questionId]: !flaggedMap[questionId] };
    if (!nextFlags[questionId]) {
      delete nextFlags[questionId];
    }
    setFlaggedMap(nextFlags);
    if (Object.keys(nextFlags).length === 0) {
      setOnlyShowFlagged(false);
    }
    if (attemptId && typeof window !== "undefined") {
      try {
        sessionStorage.setItem(
          `edtech_flags_${attemptId}`,
          JSON.stringify(nextFlags)
        );
      } catch {
        // Bỏ qua
      }
    }
  };

  const scrollToQuestion = (index: number) => {
    setMobilePaletteOpen(false);
    if (onlyShowFlagged || onlyShowWrongReview) {
      setOnlyShowFlagged(false);
      setOnlyShowWrongReview(false);
      setTimeout(() => {
        const el = document.getElementById(`question-card-${index}`);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
      return;
    }
    const el = document.getElementById(`question-card-${index}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <div className="w-10 h-10 rounded-full border-3 border-primary-500 border-t-transparent animate-spin" />
        <p className="text-xs text-slate-500 font-medium">
          Đang chuẩn bị đề thi...
        </p>
      </div>
    );
  }

  const answeredCount = questions.filter((q) =>
    isAnsweredValue(answers[q.question_id || q.id])
  ).length;
  const unansweredCount = questions.length - answeredCount;
  const flaggedCount = questions.filter(
    (q) => flaggedMap[q.question_id || q.id]
  ).length;
  const progressPercent =
    questions.length > 0
      ? Math.round((answeredCount / questions.length) * 100)
      : 0;

  const detailMap: Record<string, AnswerDetail> = {};
  if (submitResult) {
    submitResult.answers_detail.forEach((d) => {
      detailMap[d.question_id] = d;
    });
  }
  const fullyCorrectCount = submitResult
    ? submitResult.answers_detail.filter((d) => d.is_correct).length
    : 0;
  const hasWrongQuestions =
    Boolean(submitResult) &&
    submitResult?.show_score_immediately !== false &&
    fullyCorrectCount < questions.length;

  const confirmParts: string[] = [];
  if (unansweredCount > 0) {
    confirmParts.push(`còn ${unansweredCount} câu chưa trả lời`);
  }
  if (flaggedCount > 0) {
    confirmParts.push(`${flaggedCount} câu đang cắm cờ xem lại`);
  }
  const confirmDescription =
    confirmParts.length > 0
      ? `Bạn đã làm ${answeredCount}/${questions.length} câu (${confirmParts.join(
          ", "
        )}). Bạn có chắc chắn muốn nộp bài ngay?`
      : `Bạn đã hoàn thành toàn bộ ${questions.length}/${questions.length} câu hỏi. Xác nhận nộp bài và chấm điểm?`;

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {/* Thanh tiêu đề phòng thi (Chế độ tập trung) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-lg bg-primary-50 text-primary-700 font-mono font-bold text-xs">
              {examId}
            </span>
            <h1 className="text-base sm:text-lg font-bold text-slate-800">
              {examTitle}
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Tổng số: <strong>{questions.length}</strong> câu hỏi • Thang điểm{" "}
            <strong>10.0</strong>
          </p>
        </div>

        {submitResult ? (
          <Link
            href="/student/exams"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 self-start"
          >
            <ArrowLeft className="w-4 h-4" />
            Danh sách đề thi
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmExitOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-500 hover:text-slate-700 hover:bg-slate-50 self-start"
            title="Tạm rời phòng thi (đáp án đã lưu tự động)"
          >
            <LogOut className="w-3.5 h-3.5" />
            Tạm thoát
          </button>
        )}
      </div>

      {/* Thanh Sticky thông minh dành riêng cho màn hình Điện thoại / Tablet dọc (< lg) */}
      {!submitResult && (
        <div className="lg:hidden sticky top-16 z-20 bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200 shadow-sm p-3 flex items-center justify-between gap-2">
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-mono font-bold ${
              remainingSec <= 60
                ? "bg-[#FFE4E6] text-[#9F1239] animate-pulse"
                : remainingSec <= 300
                ? "bg-[#FEF3C7] text-[#92400E]"
                : "bg-primary-50 text-primary-800"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            {formatCountdown(remainingSec)}
          </div>

          <span className="text-xs font-semibold text-slate-600">
            {answeredCount}/{questions.length} câu
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMobilePaletteOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Bảng câu
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setConfirmSubmitOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-primary-600 text-white text-xs font-semibold"
            >
              <Send className="w-3.5 h-3.5" />
              Nộp
            </button>
          </div>
        </div>
      )}

      {/* Bảng tổng kết kết quả (Chỉ hiện sau khi đã nộp bài) */}
      {submitResult && (
        <div className="bg-white rounded-2xl border-2 border-emerald-300 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#D1FAE5] text-[#065F46] flex items-center justify-center shrink-0">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  {submitResult.show_score_immediately === false
                    ? "Đã ghi nhận bài nộp"
                    : "Kết quả bài thi"}
                </p>
                <h2 className="text-2xl font-bold text-slate-800">
                  {submitResult.show_score_immediately === false ? (
                    <span className="text-base font-bold text-slate-700">
                      Bài làm đã được chấm và lưu (Điểm sẽ hiển thị sau khi đóng đề)
                    </span>
                  ) : (
                    <>
                      {submitResult.total_score.toFixed(2)}{" "}
                      <span className="text-sm font-medium text-slate-400">
                        / {submitResult.max_score.toFixed(1)} điểm
                      </span>
                    </>
                  )}
                </h2>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {submitResult.show_score_immediately !== false && (
                <div className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  Số câu đúng hoàn toàn:{" "}
                  <strong className="text-slate-800">
                    {fullyCorrectCount} / {questions.length}
                  </strong>
                </div>
              )}

              {hasWrongQuestions && (
                <button
                  type="button"
                  onClick={() => setOnlyShowWrongReview((prev) => !prev)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    onlyShowWrongReview
                      ? "bg-rose-600 text-white border-rose-600"
                      : "bg-[#FFE4E6]/60 text-[#9F1239] border-rose-200 hover:bg-[#FFE4E6]"
                  }`}
                >
                  {onlyShowWrongReview
                    ? `Hiện toàn bộ đề (${questions.length} câu)`
                    : `Chỉ xem câu làm sai (${questions.length - fullyCorrectCount})`}
                </button>
              )}

              <Link
                href="/student/results"
                className="px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold transition-colors"
              >
                Xem lịch sử làm bài
              </Link>
              <Link
                href="/student/results?tab=profile"
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
              >
                Hồ sơ năng lực
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Bố cục 2 cột: Cột trái (Câu hỏi) — Cột phải (Đồng hồ & Bảng câu hỏi) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Cột trái: Nội dung câu hỏi */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-4">
          {onlyShowFlagged && !submitResult && (
            <div className="bg-[#FEF3C7]/60 border border-amber-300 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs text-[#92400E]">
              <span className="font-semibold">
                Đang lọc riêng {flaggedCount} câu hỏi đã cắm cờ xem lại
              </span>
              <button
                type="button"
                onClick={() => setOnlyShowFlagged(false)}
                className="font-bold underline hover:no-underline"
              >
                Hiện toàn bộ đề ({questions.length} câu)
              </button>
            </div>
          )}

          {questions.map((q, idx) => {
            const qKey = q.question_id || q.id;
            const isFlagged = !!flaggedMap[qKey];
            const ansRes = detailMap[qKey];
            if (onlyShowFlagged && !submitResult && !isFlagged) {
              return null;
            }
            if (onlyShowWrongReview && ansRes?.is_correct) {
              return null;
            }
            return (
              <div
                key={qKey}
                id={`question-card-${idx}`}
                className="scroll-mt-32 lg:scroll-mt-20"
              >
                <QuestionRenderer
                  question={q}
                  index={idx + 1}
                  value={answers[qKey]}
                  onChange={(val) => handleAnswerChange(qKey, val)}
                  disabled={!!submitResult}
                  answerResult={ansRes}
                  flagged={isFlagged}
                  onToggleFlag={() => handleToggleFlag(qKey)}
                />
              </div>
            );
          })}
        </div>

        {/* Cột phải: Đồng hồ, Tiến độ & Bảng chọn câu hỏi (Sticky trên Desktop) */}
        <div className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-20 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
            {/* Đồng hồ đếm ngược */}
            {!submitResult && (
              <div
                className={`p-3.5 rounded-xl border flex items-center justify-between ${
                  remainingSec <= 60
                    ? "bg-[#FFE4E6] border-rose-300 text-[#9F1239] animate-pulse"
                    : remainingSec <= 300
                    ? "bg-[#FEF3C7] border-amber-300 text-[#92400E]"
                    : "bg-primary-50/70 border-primary-200 text-primary-900"
                }`}
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <Clock className="w-4 h-4" />
                  Thời gian còn lại
                </span>
                <span className="font-mono text-lg font-bold">
                  {formatCountdown(remainingSec)}
                </span>
              </div>
            )}

            {/* Thanh tiến độ */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-semibold text-slate-600">
                  Tiến độ làm bài
                </span>
                <span className="font-bold text-slate-800">
                  {answeredCount} / {questions.length} câu ({progressPercent}%)
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-primary-600 transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {/* Trạng thái lưu tự động */}
            {!submitResult && (
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Trạng thái lưu:</span>
                {savingStatus === "saving" ? (
                  <span className="inline-flex items-center gap-1 text-amber-600 font-medium">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Đang lưu...
                  </span>
                ) : savingStatus === "saved" ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Đã lưu tự động
                  </span>
                ) : (
                  <span>Sẵn sàng</span>
                )}
              </div>
            )}

            {/* Bảng chuyển nhanh câu hỏi (Question Palette) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-slate-600">
                  Danh sách câu hỏi
                </p>
                {!submitResult && flaggedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setOnlyShowFlagged((prev) => !prev)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${
                      onlyShowFlagged
                        ? "bg-amber-500 text-white border-amber-500"
                        : "bg-[#FEF3C7] text-[#92400E] border-amber-300 hover:bg-amber-200/70"
                    }`}
                  >
                    <Flag className="w-3 h-3 fill-current" />
                    Xem lại ({flaggedCount})
                  </button>
                )}
              </div>

              <div className="grid grid-cols-5 gap-2">
                {questions.map((q, idx) => {
                  const qKey = q.question_id || q.id;
                  const answered = isAnsweredValue(answers[qKey]);
                  const isFlagged = !!flaggedMap[qKey];
                  const detail = detailMap[qKey];

                  let btnClass =
                    "bg-slate-50 text-slate-600 border-slate-200 hover:border-primary-300";
                  if (submitResult && detail) {
                    btnClass = detail.is_correct
                      ? "bg-[#D1FAE5] text-[#065F46] border-emerald-300 font-bold"
                      : detail.score_earned > 0
                      ? "bg-[#FEF3C7] text-[#92400E] border-amber-300 font-bold"
                      : "bg-[#FFE4E6] text-[#9F1239] border-rose-300 font-bold";
                  } else if (answered) {
                    btnClass =
                      "bg-primary-600 text-white border-primary-600 font-bold";
                  }

                  return (
                    <button
                      key={qKey}
                      type="button"
                      onClick={() => scrollToQuestion(idx)}
                      className={`relative h-9 rounded-xl border text-xs transition-all ${btnClass} ${
                        isFlagged && !submitResult
                          ? "ring-2 ring-amber-400 ring-offset-1"
                          : ""
                      }`}
                    >
                      {idx + 1}
                      {isFlagged && !submitResult && (
                        <span
                          className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-amber-400 border border-white"
                          title="Đã cắm cờ xem lại"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {!submitResult && (
                <div className="flex flex-wrap items-center gap-3 mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded bg-primary-600 inline-block" />
                    Đã làm
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded bg-slate-100 border border-slate-300 inline-block" />
                    Chưa làm
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
                    Cắm cờ ({flaggedCount})
                  </span>
                </div>
              )}
            </div>

            {/* Nút Nộp bài */}
            {!submitResult && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmSubmitOpen(true)}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs sm:text-sm font-semibold transition-colors disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {submitting ? "Đang chấm điểm..." : "Nộp bài"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Hộp thoại Bảng câu hỏi nhanh trên Mobile */}
      {mobilePaletteOpen && !submitResult && (
        <div
          className="fixed inset-0 !m-0 z-[95] lg:hidden flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-xs p-3"
          onClick={() => setMobilePaletteOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">
                Chọn nhanh câu hỏi ({answeredCount}/{questions.length} đã làm)
              </h3>
              <button
                type="button"
                onClick={() => setMobilePaletteOpen(false)}
                aria-label="Đóng"
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-5 gap-2 max-h-64 overflow-y-auto p-1">
              {questions.map((q, idx) => {
                const qKey = q.question_id || q.id;
                const answered = isAnsweredValue(answers[qKey]);
                const isFlagged = !!flaggedMap[qKey];
                return (
                  <button
                    key={qKey}
                    type="button"
                    onClick={() => scrollToQuestion(idx)}
                    className={`relative h-10 rounded-xl border text-xs font-bold ${
                      answered
                        ? "bg-primary-600 text-white border-primary-600"
                        : "bg-slate-50 text-slate-700 border-slate-200"
                    } ${isFlagged ? "ring-2 ring-amber-400" : ""}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Hộp thoại xác nhận nộp bài */}
      <ConfirmModal
        open={confirmSubmitOpen}
        title="Xác nhận nộp bài"
        description={confirmDescription}
        confirmLabel="Nộp bài ngay"
        variant={
          unansweredCount > 0 || flaggedCount > 0 ? "warning" : "primary"
        }
        loading={submitting}
        onConfirm={handleFinalSubmit}
        onCancel={() => setConfirmSubmitOpen(false)}
      />

      {/* Hộp thoại xác nhận tạm thoát phòng thi */}
      <ConfirmModal
        open={confirmExitOpen}
        title="Tạm rời phòng thi?"
        description="Các câu trả lời bạn đã chọn đều được lưu tự động. Đồng hồ làm bài vẫn tiếp tục tính giờ cho đến khi bạn quay lại."
        confirmLabel="Rời phòng thi"
        variant="warning"
        onConfirm={() => router.push("/student/exams")}
        onCancel={() => setConfirmExitOpen(false)}
      />
    </div>
  );
}
