// frontend/src/app/teacher/exams/page.tsx
"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import { useToast } from "@/contexts/ToastContext";
import ConfirmModal from "@/components/ConfirmModal";
import { SkeletonTable } from "@/components/Skeleton";
import RichText from "@/components/RichText";
import { QuestionMediaGallery } from "@/components/QuestionMedia";
import {
  SUBJECTS_TOPICS,
  TYPE_LABELS,
  TYPE_BADGES,
  DIFF_LABELS,
  DIFF_BADGES,
  type Exam,
  type QuestionType,
  type Difficulty,
  type McqPayload,
  type TrueFalsePayload,
  type ShortAnswerPayload,
  type MatchingPayload,
} from "@/lib/types";
import {
  Search,
  Eye,
  Pencil,
  BarChart3,
  Trash2,
  ArrowUp,
  ArrowDown,
  X,
  CheckCircle2,
  FileEdit,
  Loader2,
  RotateCcw,
  Plus,
} from "lucide-react";

const PAGE_SIZE = 10;

function toLocalDatetimeInput(iso?: string, fallbackDaysOffset = 0): string {
  const base = iso
    ? new Date(iso)
    : new Date(Date.now() + fallbackDaysOffset * 24 * 60 * 60 * 1000);
  const safe = Number.isNaN(base.getTime()) ? new Date() : base;
  const offsetMs = safe.getTimezoneOffset() * 60 * 1000;
  return new Date(safe.getTime() - offsetMs).toISOString().slice(0, 16);
}

export default function TeacherExamsPage() {
  const { showToast } = useToast();

  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [subjectFilter, setSubjectFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [searchKeyword, setSearchKeyword] = useState("");
  const [codeSortOrder, setCodeSortOrder] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);

  // Modal chi tiết câu hỏi trong đề
  const [detailExam, setDetailExam] = useState<Exam | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Modal sửa cấu hình đề thi
  const [editExam, setEditExam] = useState<Exam | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editGrade, setEditGrade] = useState(12);
  const [editDuration, setEditDuration] = useState(45);
  const [editMaxAttempts, setEditMaxAttempts] = useState(1);
  const [editShuffle, setEditShuffle] = useState(false);
  const [editShowScore, setEditShowScore] = useState(true);
  const [editStartTime, setEditStartTime] = useState("");
  const [editEndTime, setEditEndTime] = useState("");
  const [editStatus, setEditStatus] = useState<"PUBLISHED" | "DRAFT">("PUBLISHED");
  const [savingEdit, setSavingEdit] = useState(false);

  // Modal xóa & toggle trạng thái
  const [deleteTarget, setDeleteTarget] = useState<Exam | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fetchExams = useCallback(async () => {
    setLoading(true);
    try {
      const items = await api.getExams(statusFilter || undefined);
      setExams(items);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.detail : "Không thể tải danh sách đề thi";
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, showToast]);

  useEffect(() => {
    fetchExams();
  }, [fetchExams]);

  // Hỗ trợ đóng Modal bằng phím Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (detailExam) setDetailExam(null);
        else if (editExam) setEditExam(null);
        else if (deleteTarget) setDeleteTarget(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [detailExam, editExam, deleteTarget]);

  const filteredAndSortedExams = useMemo(() => {
    const kw = searchKeyword.trim().toLowerCase();
    const list = exams.filter((e) => {
      if (subjectFilter && e.subject !== subjectFilter) return false;
      if (!kw) return true;
      return (
        e.id.toLowerCase().includes(kw) ||
        e.title.toLowerCase().includes(kw) ||
        e.subject.toLowerCase().includes(kw)
      );
    });
    return list.sort((a, b) => {
      const cmp = (a.id || "").localeCompare(b.id || "", undefined, {
        numeric: true,
      });
      return codeSortOrder === "asc" ? cmp : -cmp;
    });
  }, [exams, subjectFilter, searchKeyword, codeSortOrder]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredAndSortedExams.length / PAGE_SIZE)
  );
  const safePage = Math.min(page, totalPages);
  const pagedExams = filteredAndSortedExams.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleOpenDetail = async (ex: Exam) => {
    setDetailExam(ex);
    setLoadingDetail(true);
    try {
      const fullExam = await api.getExam(ex.id);
      setDetailExam(fullExam);
    } catch {
      // Giữ danh sách tóm tắt nếu có lỗi mạng
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleOpenEdit = (ex: Exam) => {
    setEditExam(ex);
    setEditTitle(ex.title);
    setEditGrade(ex.grade ?? 12);
    setEditDuration(ex.duration_minutes || 45);
    setEditMaxAttempts(ex.settings?.max_attempts ?? 1);
    setEditShuffle(ex.settings?.shuffle_questions ?? false);
    setEditShowScore(ex.settings?.show_score_immediately ?? true);
    setEditStartTime(toLocalDatetimeInput(ex.schedule?.start_time, 0));
    setEditEndTime(toLocalDatetimeInput(ex.schedule?.end_time, 60));
    setEditStatus(ex.status);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editExam) return;

    const startDt = new Date(editStartTime);
    const endDt = new Date(editEndTime);
    if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) {
      showToast("Thời gian mở/đóng đề không hợp lệ", "warning");
      return;
    }
    if (endDt <= startDt) {
      showToast("Thời gian đóng đề phải sau thời gian mở đề", "warning");
      return;
    }

    setSavingEdit(true);
    try {
      await api.updateExam(editExam.id, {
        title: editTitle.trim(),
        grade: editGrade,
        duration_minutes: editDuration,
        status: editStatus,
        schedule: {
          start_time: startDt.toISOString(),
          end_time: endDt.toISOString(),
        },
        settings: {
          shuffle_questions: editShuffle,
          max_attempts: editMaxAttempts,
          show_score_immediately: editShowScore,
        },
      });
      showToast(`Đã cập nhật cấu hình đề ${editExam.id}`, "success");
      setEditExam(null);
      fetchExams();
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.detail : "Không thể cập nhật đề thi";
      showToast(msg, "error");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleStatus = async (exam: Exam) => {
    const nextStatus = exam.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
    setTogglingId(exam.id);
    try {
      await api.updateExamStatus(exam.id, nextStatus);
      showToast(
        `Đã chuyển đề ${exam.id} sang ${
          nextStatus === "PUBLISHED" ? "Đang mở" : "Bản nháp"
        }`,
        "success"
      );
      fetchExams();
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.detail : "Không thể cập nhật trạng thái";
      showToast(msg, "error");
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteExam = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteExam(deleteTarget.id);
      showToast(`Đã xóa đề thi ${deleteTarget.id}`, "success");
      setDeleteTarget(null);
      fetchExams();
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.detail : "Không thể xóa đề thi";
      showToast(msg, "error");
    } finally {
      setDeleting(false);
    }
  };

  const hasFilters = !!(subjectFilter || statusFilter || searchKeyword);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800">
            Danh sách đề thi ({filteredAndSortedExams.length})
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Quản lý cấu hình đề thi, trạng thái mở thi và duyệt nội dung câu hỏi trong đề
          </p>
        </div>

        <Link
          href="/teacher/exams/new"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold transition-colors self-start sm:self-auto shrink-0"
        >
          <Plus className="w-4 h-4" />
          Tạo đề thi
        </Link>
      </div>

      {/* Bộ lọc */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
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
          className="px-3.5 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm bg-white outline-none focus:border-primary-500"
        >
          <option value="">Tất cả môn học</option>
          {Object.keys(SUBJECTS_TOPICS).map((subj) => (
            <option key={subj} value={subj}>
              {subj}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3.5 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm bg-white outline-none focus:border-primary-500"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="PUBLISHED">Đang mở thi</option>
          <option value="DRAFT">Bản nháp</option>
        </select>

        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setSubjectFilter("");
              setStatusFilter("");
              setSearchKeyword("");
              setPage(1);
            }}
            className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Đặt lại
          </button>
        )}
      </div>

      {/* Bảng danh sách đề thi */}
      {loading ? (
        <SkeletonTable rows={6} />
      ) : filteredAndSortedExams.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-sm text-slate-400">
          Không tìm thấy đề thi phù hợp
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          {/* Chế độ Thẻ (Card View) tối ưu cho Mobile (< md) */}
          <div className="md:hidden">
            <div className="px-4 py-2.5 bg-slate-50/80 border-b border-slate-200/70 flex items-center justify-between text-xs text-slate-500">
              <span>{filteredAndSortedExams.length} đề thi</span>
              <button
                type="button"
                onClick={() =>
                  setCodeSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
                }
                className="inline-flex items-center gap-1 text-primary-700 font-bold"
              >
                <span>Mã đề thi</span>
                {codeSortOrder === "asc" ? (
                  <ArrowUp className="w-3.5 h-3.5" />
                ) : (
                  <ArrowDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {pagedExams.map((ex) => {
                const isPublished = ex.status === "PUBLISHED";
                const qCount =
                  ex.question_count ?? ex.questions_list?.length ?? 0;
                return (
                  <div key={ex.id} className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span className="px-2.5 py-0.5 rounded-lg bg-primary-50/80 text-primary-800 font-mono font-bold text-xs border border-primary-100">
                          {ex.id}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-medium">
                          {ex.subject} • Khối {ex.grade ?? 12}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={togglingId === ex.id}
                        onClick={() => handleToggleStatus(ex)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-opacity shrink-0 ${
                          isPublished
                            ? "bg-[#D1FAE5] text-[#065F46]"
                            : "bg-[#FEF3C7] text-[#92400E]"
                        } ${togglingId === ex.id ? "opacity-50" : ""}`}
                      >
                        {isPublished ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <FileEdit className="w-3 h-3" />
                        )}
                        {isPublished ? "Đang mở" : "Bản nháp"}
                      </button>
                    </div>

                    <p className="text-sm font-bold text-slate-800 leading-snug">
                      {ex.title}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                      <span>{ex.duration_minutes} phút</span>
                      <span>• {qCount} câu</span>
                      <span>• Tối đa {ex.settings?.max_attempts ?? 1} lượt</span>
                      {ex.stats_cache ? (
                        <span>• Đã nộp: {ex.stats_cache.attempt_count}</span>
                      ) : null}
                    </div>

                    <div className="pt-2 border-t border-slate-100 grid grid-cols-4 gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenDetail(ex)}
                        className="py-1.5 px-2 rounded-lg border border-slate-200 bg-white hover:bg-primary-50 hover:text-primary-700 text-xs font-semibold text-slate-600 inline-flex items-center justify-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Xem
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(ex)}
                        className="py-1.5 px-2 rounded-lg border border-slate-200 bg-white hover:bg-amber-50 hover:text-amber-700 text-xs font-semibold text-slate-600 inline-flex items-center justify-center gap-1"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Sửa
                      </button>
                      <Link
                        href={`/teacher/analytics?exam=${encodeURIComponent(
                          ex.id
                        )}`}
                        className="py-1.5 px-2 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 hover:text-emerald-700 text-xs font-semibold text-slate-600 inline-flex items-center justify-center gap-1"
                      >
                        <BarChart3 className="w-3.5 h-3.5" />
                        Điểm
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(ex)}
                        className="py-1.5 px-2 rounded-lg border border-rose-200/80 bg-rose-50/40 hover:bg-rose-50 text-xs font-semibold text-rose-600 inline-flex items-center justify-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Xóa
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bảng đầy đủ trên Tablet / Desktop (≥ md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[820px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-4 w-36 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() =>
                        setCodeSortOrder((prev) =>
                          prev === "asc" ? "desc" : "asc"
                        )
                      }
                      className="inline-flex items-center gap-1 text-primary-700 hover:text-primary-800 font-bold uppercase"
                    >
                      <span>Mã đề thi</span>
                      {codeSortOrder === "asc" ? (
                        <ArrowUp className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </th>
                  <th className="py-3.5 px-4">Tên đề thi</th>
                  <th className="py-3.5 px-4 w-32 whitespace-nowrap">Môn học</th>
                  <th className="py-3.5 px-4 text-center w-28 whitespace-nowrap">
                    Thời gian
                  </th>
                  <th className="py-3.5 px-4 text-center w-24 whitespace-nowrap">
                    Số câu
                  </th>
                  <th className="py-3.5 px-4 text-center w-32 whitespace-nowrap">
                    Trạng thái
                  </th>
                  <th className="py-3.5 px-4 text-right w-40 whitespace-nowrap">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {pagedExams.map((ex) => {
                  const isPublished = ex.status === "PUBLISHED";
                  const qCount =
                    ex.question_count ?? ex.questions_list?.length ?? 0;
                  return (
                    <tr
                      key={ex.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-block px-2.5 py-1 rounded-lg bg-primary-50/80 text-primary-800 font-semibold text-xs border border-primary-100 whitespace-nowrap">
                          {ex.id}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-800">
                          {ex.title}
                        </p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Khối {ex.grade ?? 12} • Tối đa{" "}
                          {ex.settings?.max_attempts ?? 1} lượt thi
                          {ex.stats_cache
                            ? ` • Đã nộp: ${ex.stats_cache.attempt_count}`
                            : ""}
                          {ex.settings?.shuffle_questions
                            ? " • Có đảo câu"
                            : ""}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-slate-600 whitespace-nowrap">
                        {ex.subject}
                      </td>
                      <td className="py-3.5 px-4 text-center text-xs text-slate-600 whitespace-nowrap">
                        {ex.duration_minutes} phút
                      </td>
                      <td className="py-3.5 px-4 text-center text-xs font-semibold text-slate-700 whitespace-nowrap">
                        {qCount} câu
                      </td>
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <button
                          type="button"
                          disabled={togglingId === ex.id}
                          onClick={() => handleToggleStatus(ex)}
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold transition-opacity whitespace-nowrap ${
                            isPublished
                              ? "bg-[#D1FAE5] text-[#065F46]"
                              : "bg-[#FEF3C7] text-[#92400E]"
                          } ${togglingId === ex.id ? "opacity-50" : ""}`}
                          title="Nhấn để chuyển đổi Đang mở / Bản nháp"
                        >
                          {isPublished ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <FileEdit className="w-3 h-3" />
                          )}
                          {isPublished ? "Đang mở" : "Bản nháp"}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(ex)}
                            aria-label={`Xem nội dung đề ${ex.id}`}
                            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-primary-600 hover:bg-primary-50"
                            title="Xem toàn bộ nội dung câu hỏi trong đề"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(ex)}
                            aria-label={`Sửa cấu hình đề ${ex.id}`}
                            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50"
                            title="Sửa cấu hình đề thi"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <Link
                            href={`/teacher/analytics?exam=${encodeURIComponent(
                              ex.id
                            )}`}
                            aria-label={`Phân tích đề ${ex.id}`}
                            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50"
                            title="Xem phổ điểm & danh sách bài nộp"
                          >
                            <BarChart3 className="w-4 h-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(ex)}
                            aria-label={`Xóa đề ${ex.id}`}
                            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                            title="Xóa đề thi"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Phân trang */}
          <div className="px-4 sm:px-5 py-3.5 bg-slate-50/50 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              Hiển thị {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filteredAndSortedExams.length)} /{" "}
              {filteredAndSortedExams.length} đề thi
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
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
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
              >
                Sau
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Xem chi tiết nội dung đề thi & đáp án */}
      {detailExam && (
        <div className="fixed inset-0 !m-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
          <div className="bg-[#F8FAFC] rounded-2xl border border-slate-200 shadow-xl max-w-3xl w-full max-h-[88vh] overflow-hidden flex flex-col">
            <div className="bg-white flex items-start justify-between gap-3 border-b border-slate-200/80 px-4 sm:px-6 py-4 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-primary-50 text-primary-800 font-mono font-bold text-xs">
                    {detailExam.id}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    {detailExam.subject} (Khối {detailExam.grade ?? 12}) •{" "}
                    {detailExam.duration_minutes} phút •{" "}
                    {detailExam.questions_list?.length || 0} câu hỏi • Thang{" "}
                    {detailExam.total_points ?? 10} điểm
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-800 mt-1">
                  {detailExam.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailExam(null)}
                aria-label="Đóng"
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-3.5">
              {loadingDetail ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-6 h-6 text-primary-600 animate-spin" />
                  Đang tải nội dung câu hỏi...
                </div>
              ) : (
                (detailExam.questions_list || []).map((qItem, idx) => {
                  const qt = qItem.question_type as QuestionType | undefined;
                  const diff = qItem.difficulty as Difficulty | undefined;
                  const payload = qItem.payload as Record<string, unknown> | undefined;

                  return (
                    <div
                      key={`${qItem.order}-${qItem.question_id}`}
                      className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2.5 shadow-2xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded-lg bg-primary-600 text-white font-bold text-xs">
                            Câu {qItem.order || idx + 1}
                          </span>
                          <span className="font-mono font-semibold text-xs text-primary-700">
                            {qItem.question_id}
                          </span>
                          {qt && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                TYPE_BADGES[qt] || "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {TYPE_LABELS[qt] || qt}
                            </span>
                          )}
                          {diff && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                DIFF_BADGES[diff] ||
                                "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {DIFF_LABELS[diff] || diff}
                            </span>
                          )}
                          {qItem.topic && (
                            <span className="text-xs text-slate-400">
                              • {qItem.topic}
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-semibold text-slate-600">
                          {qItem.points} điểm
                        </span>
                      </div>

                      {qItem.content ? (
                        <div className="space-y-2">
                          <div className="text-sm text-slate-800 font-medium leading-relaxed">
                            <RichText text={qItem.content} />
                          </div>
                          <QuestionMediaGallery urls={qItem.media_urls} />
                        </div>
                      ) : (
                        <p className="text-xs italic text-slate-400">
                          Không tìm thấy nội dung câu hỏi gốc trong ngân hàng
                        </p>
                      )}

                      {/* Xem nhanh các phương án & đáp án đúng */}
                      {qt === "MCQ_SINGLE" && payload && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                          {((payload as unknown as McqPayload).options || []).map(
                            (opt) => {
                              const isAns =
                                (payload as unknown as McqPayload)
                                  .correct_option_key === opt.key;
                              return (
                                <div
                                  key={opt.key}
                                  className={`px-3 py-1.5 rounded-xl border text-xs flex items-start gap-2 ${
                                    isAns
                                      ? "bg-[#D1FAE5]/50 border-emerald-300 text-[#065F46] font-semibold"
                                      : "bg-slate-50/60 border-slate-200/70 text-slate-600"
                                  }`}
                                >
                                  <span className="font-bold">{opt.key}.</span>
                                  <span>
                                    <RichText text={opt.text} inline />
                                  </span>
                                </div>
                              );
                            }
                          )}
                        </div>
                      )}

                      {qt === "TRUE_FALSE_GROUP" && payload && (
                        <div className="space-y-1.5 pt-1">
                          {(
                            (payload as unknown as TrueFalsePayload)
                              .statements || []
                          ).map((st) => (
                            <div
                              key={st.key}
                              className="px-3 py-2 rounded-xl bg-slate-50/70 border border-slate-200/70 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <span className="text-slate-700 min-w-0">
                                <strong>{st.key})</strong>{" "}
                                <RichText text={st.text} inline />
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full font-bold shrink-0 self-start sm:self-auto ${
                                  st.is_true
                                    ? "bg-[#D1FAE5] text-[#065F46]"
                                    : "bg-[#FFE4E6] text-[#9F1239]"
                                }`}
                              >
                                {st.is_true ? "Đúng" : "Sai"}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {qt === "SHORT_ANSWER" && payload && (
                        <div className="text-xs bg-[#D1FAE5]/40 border border-emerald-200 text-[#065F46] px-3 py-1.5 rounded-xl">
                          <strong>Đáp án chấp nhận:</strong>{" "}
                          {(
                            (payload as unknown as ShortAnswerPayload)
                              .accepted_answers || []
                          ).join(" | ")}
                        </div>
                      )}

                      {qt === "MATCHING" && payload && (() => {
                        const mp = payload as unknown as MatchingPayload;
                        const cmap = mp.correct_mapping || {};
                        return (
                          <div className="text-xs bg-slate-50/80 border border-slate-200/70 px-3 py-2 rounded-xl space-y-1">
                            <p className="font-semibold text-slate-600">
                              Cặp ghép đúng:{" "}
                              <span className="font-mono text-[#065F46]">
                                {Object.entries(cmap)
                                  .map(([l, r]) => `${l} → ${r}`)
                                  .join("  •  ")}
                              </span>
                            </p>
                          </div>
                        );
                      })()}

                      {qItem.explanation && (
                        <div className="text-xs text-slate-500 bg-slate-50 px-3 py-2 rounded-xl border border-slate-100">
                          <strong className="text-slate-700">Giải thích:</strong>{" "}
                          <RichText text={qItem.explanation} inline />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="bg-white border-t border-slate-200/80 px-6 py-3.5 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setDetailExam(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Chỉnh sửa cấu hình đề thi */}
      {editExam && (
        <div className="fixed inset-0 !m-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full max-h-[90vh] overflow-hidden flex flex-col"
          >
            <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-100 shrink-0">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-800">
                  Cấu hình đề thi {editExam.id}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Môn {editExam.subject} •{" "}
                  {editExam.question_count ??
                    editExam.questions_list?.length ??
                    0}{" "}
                  câu hỏi
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditExam(null)}
                aria-label="Đóng"
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Tên đề thi *
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary-500"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Khối lớp *
                  </label>
                  <select
                    value={editGrade}
                    onChange={(e) => setEditGrade(Number(e.target.value) || 12)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white outline-none focus:border-primary-500"
                  >
                    <option value={10}>Khối 10</option>
                    <option value={11}>Khối 11</option>
                    <option value={12}>Khối 12</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Thời gian (phút) *
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={editDuration}
                    onChange={(e) =>
                      setEditDuration(Number(e.target.value) || 45)
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Số lượt thi tối đa
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={editMaxAttempts}
                    onChange={(e) =>
                      setEditMaxAttempts(Number(e.target.value) || 1)
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Trạng thái
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) =>
                      setEditStatus(e.target.value as "PUBLISHED" | "DRAFT")
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white outline-none focus:border-primary-500"
                  >
                    <option value="PUBLISHED">Đang mở</option>
                    <option value="DRAFT">Bản nháp</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Thời gian mở đề *
                  </label>
                  <input
                    type="datetime-local"
                    value={editStartTime}
                    onChange={(e) => setEditStartTime(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white outline-none focus:border-primary-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Thời gian đóng đề *
                  </label>
                  <input
                    type="datetime-local"
                    value={editEndTime}
                    onChange={(e) => setEditEndTime(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white outline-none focus:border-primary-500"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editShuffle}
                    onChange={(e) => setEditShuffle(e.target.checked)}
                    className="rounded text-primary-600 w-4 h-4"
                  />
                  Đảo ngẫu nhiên thứ tự câu hỏi khi học sinh vào thi
                </label>

                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editShowScore}
                    onChange={(e) => setEditShowScore(e.target.checked)}
                    className="rounded text-primary-600 w-4 h-4"
                  />
                  Hiển thị điểm & đáp án ngay sau khi nộp bài
                </label>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50/50 border-t border-slate-100 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEditExam(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {savingEdit ? "Đang lưu..." : "Lưu thay đổi"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Xác nhận xóa đề thi */}
      <ConfirmModal
        open={!!deleteTarget}
        title="Xóa đề thi"
        description={`Xác nhận xóa đề thi "${deleteTarget?.title}" (${deleteTarget?.id})?`}
        confirmLabel="Xóa"
        variant="danger"
        loading={deleting}
        onConfirm={handleDeleteExam}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
