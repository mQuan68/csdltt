// frontend/src/app/student/exams/page.tsx
"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { SkeletonCard } from "@/components/Skeleton";
import {
  SUBJECTS_TOPICS,
  type Exam,
  type Attempt,
} from "@/lib/types";
import {
  Clock,
  FileQuestion,
  Play,
  RotateCw,
  Search,
  CheckCircle2,
  History,
  CalendarClock,
  RotateCcw,
} from "lucide-react";

type ProgressTab = "all" | "in_progress" | "not_started" | "completed";
type ExamSortKey = "code_asc" | "code_desc" | "deadline_asc";

const PAGE_SIZE = 12;

export default function StudentExamsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [exams, setExams] = useState<Exam[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [loading, setLoading] = useState(true);

  const [progressTab, setProgressTab] = useState<ProgressTab>("all");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [gradeInitialized, setGradeInitialized] = useState(false);
  const [searchKeyword, setSearchKeyword] = useState("");
  const [sortBy, setSortBy] = useState<ExamSortKey>("code_asc");
  const [page, setPage] = useState(1);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [examList, attemptList] = await Promise.all([
        api.getExams("PUBLISHED"),
        api.getMyAttempts().catch(() => [] as Attempt[]),
      ]);
      setExams(examList);
      setAttempts(attemptList);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.detail : "Không thể tải danh sách đề thi";
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Mặc định lọc sẵn theo khối lớp của học sinh nếu có đề phù hợp
  useEffect(() => {
    if (loading || gradeInitialized || exams.length === 0) return;
    const studentGrade = user?.profile?.grade
      ? String(user.profile.grade)
      : "";
    if (
      studentGrade &&
      exams.some((e) => String(e.grade ?? 12) === studentGrade)
    ) {
      setGradeFilter(studentGrade);
    }
    setGradeInitialized(true);
  }, [loading, gradeInitialized, exams, user?.profile?.grade]);

  // Thống kê trạng thái làm bài của học sinh theo từng mã đề
  const attemptSummaryByExam = useMemo(() => {
    const map: Record<
      string,
      {
        inProgress: boolean;
        completedCount: number;
        bestScore: number | null;
        scoreHidden: boolean;
      }
    > = {};

    attempts.forEach((att) => {
      const key = att.exam_id;
      if (!map[key]) {
        map[key] = {
          inProgress: false,
          completedCount: 0,
          bestScore: null,
          scoreHidden: false,
        };
      }
      if (att.status === "IN_PROGRESS") {
        map[key].inProgress = true;
      } else if (att.status === "SUBMITTED" || att.status === "GRADED") {
        map[key].completedCount += 1;
        if (att.score_hidden) {
          map[key].scoreHidden = true;
        } else if (
          typeof att.total_score === "number" &&
          (map[key].bestScore === null || att.total_score > map[key].bestScore!)
        ) {
          map[key].bestScore = att.total_score;
        }
      }
    });

    return map;
  }, [attempts]);

  const baseFilteredExams = useMemo(() => {
    const kw = searchKeyword.trim().toLowerCase();
    return exams.filter((e) => {
      const code = e.exam_code || e.id;
      if (subjectFilter && e.subject !== subjectFilter) return false;
      if (gradeFilter && String(e.grade ?? 12) !== gradeFilter) return false;
      if (!kw) return true;
      return (
        code.toLowerCase().includes(kw) ||
        e.title.toLowerCase().includes(kw) ||
        e.subject.toLowerCase().includes(kw)
      );
    });
  }, [exams, subjectFilter, gradeFilter, searchKeyword]);

  const tabCounts = useMemo(() => {
    let inProg = 0;
    let notDone = 0;
    let done = 0;
    baseFilteredExams.forEach((e) => {
      const s = attemptSummaryByExam[e.exam_code || e.id];
      if (s?.inProgress) inProg += 1;
      else if ((s?.completedCount || 0) > 0) done += 1;
      else notDone += 1;
    });
    return {
      all: baseFilteredExams.length,
      in_progress: inProg,
      not_started: notDone,
      completed: done,
    };
  }, [baseFilteredExams, attemptSummaryByExam]);

  const filteredExams = useMemo(() => {
    const list = baseFilteredExams.filter((e) => {
      const code = e.exam_code || e.id;
      const s = attemptSummaryByExam[code];
      if (progressTab === "in_progress" && !s?.inProgress) return false;
      if (progressTab === "completed" && (s?.completedCount || 0) === 0)
        return false;
      if (
        progressTab === "not_started" &&
        (s?.inProgress || (s?.completedCount || 0) > 0)
      )
        return false;
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === "deadline_asc") {
        const endA = a.schedule?.end_time
          ? new Date(a.schedule.end_time).getTime()
          : Number.MAX_SAFE_INTEGER;
        const endB = b.schedule?.end_time
          ? new Date(b.schedule.end_time).getTime()
          : Number.MAX_SAFE_INTEGER;
        if (endA !== endB) return endA - endB;
      }
      const codeA = a.exam_code || a.id || "";
      const codeB = b.exam_code || b.id || "";
      const cmp = codeA.localeCompare(codeB, undefined, { numeric: true });
      return sortBy === "code_desc" ? -cmp : cmp;
    });
  }, [baseFilteredExams, attemptSummaryByExam, progressTab, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredExams.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedExams = filteredExams.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );
  const hasFilters = !!(subjectFilter || gradeFilter || searchKeyword);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800">
            Danh sách đề thi ({filteredExams.length}
            {gradeFilter ? ` • Khối ${gradeFilter}` : ""})
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Chọn đề thi đang mở để bắt đầu làm bài hoặc tiếp tục phiên thi đang diễn ra
          </p>
        </div>

        <select
          value={sortBy}
          onChange={(e) => {
            setSortBy(e.target.value as ExamSortKey);
            setPage(1);
          }}
          aria-label="Thứ tự sắp xếp đề thi"
          className="px-3.5 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 bg-white outline-none focus:border-primary-500 self-start sm:self-auto"
        >
          <option value="code_asc">Sắp xếp: Mã đề tăng dần</option>
          <option value="code_desc">Sắp xếp: Mã đề giảm dần</option>
          <option value="deadline_asc">Sắp xếp: Hạn đóng gần nhất</option>
        </select>
      </div>

      {/* Tab lọc nhanh theo trạng thái làm bài cá nhân */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { key: "all", label: `Tất cả (${tabCounts.all})` },
            {
              key: "in_progress",
              label: `Đang làm dở (${tabCounts.in_progress})`,
            },
            { key: "not_started", label: `Chưa làm (${tabCounts.not_started})` },
            {
              key: "completed",
              label: `Đã hoàn thành (${tabCounts.completed})`,
            },
          ] as { key: ProgressTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setProgressTab(tab.key);
              setPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
              progressTab === tab.key
                ? "bg-primary-600 text-white border-primary-600 shadow-2xs"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Bộ lọc tìm kiếm, môn học & khối lớp */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchKeyword}
            onChange={(e) => {
              setSearchKeyword(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm theo mã EXAM-2026-001 hoặc tên đề thi..."
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none focus:border-primary-500"
          />
        </div>

        <select
          value={subjectFilter}
          onChange={(e) => {
            setSubjectFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm bg-white outline-none focus:border-primary-500"
        >
          <option value="">Tất cả môn học</option>
          {Object.keys(SUBJECTS_TOPICS).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          value={gradeFilter}
          onChange={(e) => {
            setGradeFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm bg-white outline-none focus:border-primary-500"
        >
          <option value="">Tất cả khối ({exams.length} đề)</option>
          <option value="10">Khối 10</option>
          <option value="11">Khối 11</option>
          <option value="12">Khối 12</option>
        </select>

        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setSubjectFilter("");
              setGradeFilter("");
              setSearchKeyword("");
              setPage(1);
            }}
            className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Xem tất cả khối
          </button>
        )}
      </div>

      {/* Danh sách thẻ đề thi */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : filteredExams.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center space-y-2">
          <p className="text-sm text-slate-500">
            Không có đề thi nào phù hợp với bộ lọc hiện tại
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSubjectFilter("");
                setGradeFilter("");
                setSearchKeyword("");
                setProgressTab("all");
                setPage(1);
              }}
              className="text-xs font-semibold text-primary-600 hover:underline"
            >
              Hiển thị toàn bộ {exams.length} đề thi →
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {pagedExams.map((exam) => {
            const examCode = exam.exam_code || exam.id;
            const summary = attemptSummaryByExam[examCode] || {
              inProgress: false,
              completedCount: 0,
              bestScore: null,
              scoreHidden: false,
            };
            const maxAttempts = exam.settings?.max_attempts || 1;
            const questionCount =
              exam.question_count ?? exam.questions_list?.length ?? 0;
            const isOutOfAttempts =
              !summary.inProgress && summary.completedCount >= maxAttempts;

            const nowMs = Date.now();
            const startMs = exam.schedule?.start_time
              ? new Date(exam.schedule.start_time).getTime()
              : null;
            const endMs = exam.schedule?.end_time
              ? new Date(exam.schedule.end_time).getTime()
              : null;
            const isNotStarted =
              startMs !== null && !Number.isNaN(startMs) && nowMs < startMs;
            const isExpired =
              endMs !== null && !Number.isNaN(endMs) && nowMs > endMs;

            return (
              <div
                key={exam.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex flex-col justify-between gap-4 hover:border-primary-300 transition-all"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg bg-primary-50 text-primary-700 font-mono font-bold text-xs">
                      {examCode}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-xs">
                      {exam.subject}
                      {exam.grade ? ` • Khối ${exam.grade}` : ""}
                    </span>
                  </div>

                  <h2 className="text-sm sm:text-base font-bold text-slate-800 line-clamp-2">
                    {exam.title}
                  </h2>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 pt-1">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {exam.duration_minutes} phút
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <FileQuestion className="w-3.5 h-3.5 text-slate-400" />
                      {questionCount} câu hỏi
                    </span>
                    <span>
                      Đã thi:{" "}
                      <strong className="text-slate-700">
                        {summary.completedCount}/{maxAttempts}
                      </strong>
                    </span>
                  </div>

                  {endMs !== null && !Number.isNaN(endMs) && (
                    <p className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5" />
                      Hạn đóng:{" "}
                      {new Date(endMs).toLocaleDateString("vi-VN", {
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                      })}
                    </p>
                  )}

                  {summary.bestScore !== null ? (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#D1FAE5]/60 text-[#065F46] text-xs font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Điểm cao nhất: {summary.bestScore.toFixed(2)} / 10
                    </div>
                  ) : summary.scoreHidden ? (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs font-semibold">
                      Đã nộp • Chờ công bố điểm
                    </div>
                  ) : null}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                  {summary.inProgress && !isExpired ? (
                    <Link
                      href={`/student/take-exam/${examCode}`}
                      className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-semibold transition-colors"
                    >
                      <RotateCw className="w-4 h-4" />
                      Tiếp tục làm bài
                    </Link>
                  ) : isNotStarted ? (
                    <span className="flex-1 inline-flex items-center justify-center py-2.5 px-4 rounded-xl border border-slate-200 bg-slate-50 text-slate-400 text-xs sm:text-sm font-semibold cursor-not-allowed">
                      Chưa đến giờ mở đề
                    </span>
                  ) : isExpired ? (
                    <span className="flex-1 inline-flex items-center justify-center py-2.5 px-4 rounded-xl border border-slate-200 bg-slate-50 text-slate-400 text-xs sm:text-sm font-semibold cursor-not-allowed">
                      Đã kết thúc hạn thi
                    </span>
                  ) : isOutOfAttempts ? (
                    <Link
                      href={`/student/results?exam=${examCode}`}
                      className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 text-xs sm:text-sm font-semibold transition-colors"
                    >
                      Đã hết lượt — Xem lịch sử
                    </Link>
                  ) : (
                    <Link
                      href={`/student/take-exam/${examCode}`}
                      className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs sm:text-sm font-semibold transition-colors"
                    >
                      <Play className="w-4 h-4" />
                      Vào thi
                    </Link>
                  )}

                  {summary.completedCount > 0 && !isOutOfAttempts && (
                    <Link
                      href={`/student/results?exam=${examCode}`}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors shrink-0"
                      title="Xem lịch sử các lần thi đề này"
                    >
                      <History className="w-4 h-4 text-primary-600" />
                      Lịch sử
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
          </div>

          {totalPages > 1 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 px-4 sm:px-5 py-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Hiển thị {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredExams.length)} /{" "}
                {filteredExams.length} đề thi
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => {
                    setPage((p) => Math.max(1, p - 1));
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                >
                  Trước
                </button>
                <span className="font-semibold text-slate-700">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => {
                    setPage((p) => Math.min(totalPages, p + 1));
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
