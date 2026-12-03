// frontend/src/app/teacher/questions/page.tsx
"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { useToast } from "@/contexts/ToastContext";
import ConfirmModal from "@/components/ConfirmModal";
import { SkeletonTable } from "@/components/Skeleton";
import RichText from "@/components/RichText";
import {
  FormulaCodeToolbar,
  MediaUrlsEditor,
  QuestionMediaGallery,
} from "@/components/QuestionMedia";
import {
  SUBJECTS_TOPICS,
  TYPE_LABELS,
  TYPE_BADGES,
  DIFF_LABELS,
  DIFF_BADGES,
  type Question,
  type QuestionType,
  type Difficulty,
  type TopicStat,
  type McqPayload,
  type TrueFalsePayload,
  type ShortAnswerPayload,
  type MatchingPayload,
} from "@/lib/types";
import {
  Plus,
  Search,
  Eye,
  Pencil,
  Trash2,
  BarChart2,
  X,
  ArrowUp,
  ArrowDown,
  RotateCcw,
} from "lucide-react";

function QuestionsPageContent() {
  const { showToast } = useToast();
  const searchParams = useSearchParams();
  const router = useRouter();

  const [questions, setQuestions] = useState<Question[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageJumpInput, setPageJumpInput] = useState("1");
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [idSortOrder, setIdSortOrder] = useState<"asc" | "desc">("asc");

  // Bộ lọc tìm kiếm
  const [subject, setSubject] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [questionType, setQuestionType] = useState("");
  const [tags, setTags] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // Thống kê theo môn & chuyên đề (Pipeline 5)
  const [showTopicStats, setShowTopicStats] = useState(false);
  const [topicStats, setTopicStats] = useState<TopicStat[]>([]);
  const [selectedStatsSubject, setSelectedStatsSubject] = useState<
    string | null
  >(null);
  const [loadingStats, setLoadingStats] = useState(false);

  // Modal Xem chi tiết / Sửa / Xóa
  const [detailQuestion, setDetailQuestion] = useState<Question | null>(null);
  const [editQuestion, setEditQuestion] = useState<Question | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Question | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Debounce tìm kiếm 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchQuestions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getQuestions({
        page,
        limit: 20,
        subject: subject || undefined,
        grade: gradeFilter ? Number(gradeFilter) : undefined,
        topic: topic || undefined,
        difficulty: difficulty || undefined,
        question_type: questionType || undefined,
        tags: tags.trim() || undefined,
        search: debouncedSearch || undefined,
        sort_order: idSortOrder,
      });
      setQuestions(res.items);
      setTotal(res.total);
      setPages(res.pages);
      setPageJumpInput(String(res.page));
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.detail : "Không thể tải danh sách câu hỏi";
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [
    page,
    subject,
    gradeFilter,
    topic,
    difficulty,
    questionType,
    tags,
    debouncedSearch,
    idSortOrder,
    showToast,
  ]);

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  // Tự động mở Modal Chỉnh sửa khi có tham số ?edit=Q... (từ trang Phân tích đề thi)
  useEffect(() => {
    const editId = searchParams.get("edit");
    if (!editId) return;
    let cancelled = false;
    api
      .getQuestion(editId)
      .then((q) => {
        if (!cancelled) {
          setEditQuestion(JSON.parse(JSON.stringify(q)));
          router.replace("/teacher/questions", { scroll: false });
        }
      })
      .catch(() => {
        if (!cancelled) {
          showToast(`Không tìm thấy câu hỏi ${editId}`, "warning");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [searchParams, router, showToast]);

  // Đóng Modal bằng phím Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (detailQuestion) setDetailQuestion(null);
        else if (editQuestion) setEditQuestion(null);
        else if (deleteTarget) setDeleteTarget(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [detailQuestion, editQuestion, deleteTarget]);

  const fetchTopicStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const data = await api.getQuestionStatsByTopic();
      setTopicStats(data);
    } catch {
      // Bỏ qua lỗi phụ
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    if (showTopicStats) {
      fetchTopicStats();
    }
  }, [showTopicStats, fetchTopicStats]);

  // Nhóm thống kê theo môn học (Cấp 1)
  const subjectSummary = React.useMemo(() => {
    const map: Record<
      string,
      {
        subject: string;
        totalQuestions: number;
        topics: Set<string>;
      }
    > = {};

    topicStats.forEach((st) => {
      const subj = st.subject || "Khác";
      if (!map[subj]) {
        map[subj] = {
          subject: subj,
          totalQuestions: 0,
          topics: new Set(),
        };
      }
      map[subj].totalQuestions += st.question_count;
      map[subj].topics.add(st.topic);
    });

    return Object.values(map)
      .map((item) => ({
        subject: item.subject,
        totalQuestions: item.totalQuestions,
        topicCount: item.topics.size,
      }))
      .sort((a, b) => a.subject.localeCompare(b.subject, "vi"));
  }, [topicStats]);

  // Danh sách chuyên đề của môn đang chọn (Cấp 2)
  const filteredTopicStats = React.useMemo(() => {
    if (!selectedStatsSubject) return [];
    const diffOrder: Record<string, number> = {
      NHAN_BIET: 1,
      THONG_HIEU: 2,
      VAN_DUNG: 3,
      VAN_DUNG_CAO: 4,
    };
    return topicStats
      .filter((st) => (st.subject || "Khác") === selectedStatsSubject)
      .sort((a, b) => {
        const topicCmp = a.topic.localeCompare(b.topic, "vi");
        if (topicCmp !== 0) return topicCmp;
        return (diffOrder[a.difficulty] || 99) - (diffOrder[b.difficulty] || 99);
      });
  }, [topicStats, selectedStatsSubject]);

  // Đã sắp xếp trực tiếp từ Server theo sort_order (trên toàn bộ 5.000 câu)
  const sortedQuestions = questions;

  const handleResetFilters = () => {
    setSubject("");
    setGradeFilter("");
    setTopic("");
    setDifficulty("");
    setQuestionType("");
    setTags("");
    setSearchInput("");
    setDebouncedSearch("");
    setPage(1);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteQuestion(deleteTarget.id);
      showToast(`Đã xóa câu hỏi ${deleteTarget.id}`, "success");
      setDeleteTarget(null);
      fetchQuestions();
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.detail : "Không thể xóa câu hỏi";
      showToast(msg, "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editQuestion) return;
    setEditSaving(true);
    try {
      await api.updateQuestion(editQuestion.id, {
        subject: editQuestion.subject,
        grade: editQuestion.grade,
        topic: editQuestion.topic,
        difficulty: editQuestion.difficulty,
        content: editQuestion.content,
        media_urls: editQuestion.media_urls || [],
        explanation: editQuestion.explanation,
        tags: editQuestion.tags,
        payload: editQuestion.payload,
      });
      showToast(`Đã cập nhật câu hỏi ${editQuestion.id}`, "success");
      setEditQuestion(null);
      fetchQuestions();
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.detail : "Không thể cập nhật câu hỏi";
      showToast(msg, "error");
    } finally {
      setEditSaving(false);
    }
  };

  const availableTopics = subject ? SUBJECTS_TOPICS[subject] || [] : [];

  return (
    <div className="space-y-5">
      {/* Tiêu đề & Nút chức năng */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800">
            Ngân hàng câu hỏi ({total.toLocaleString("vi-VN")})
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Quản lý câu hỏi đa hình, tìm kiếm và lọc theo ma trận kiến thức
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setShowTopicStats((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              showTopicStats
                ? "bg-primary-50 text-primary-700 border-primary-200"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            <BarChart2 className="w-4 h-4" />
            Thống kê chuyên đề
          </button>

          <Link
            href="/teacher/questions/new"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold transition-colors"
          >
            <Plus className="w-4 h-4" />
            Thêm câu hỏi
          </Link>
        </div>
      </div>

      {/* Khung Thống kê theo Môn học -> Chuyên đề (Pipeline 5) */}
      {showTopicStats && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {selectedStatsSubject && (
                <button
                  type="button"
                  onClick={() => setSelectedStatsSubject(null)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors"
                >
                  ← Tất cả môn học
                </button>
              )}
              <h2 className="text-sm font-bold text-slate-800">
                {selectedStatsSubject
                  ? `Phân bố câu hỏi theo chuyên đề — Môn ${selectedStatsSubject}`
                  : "Phân bố câu hỏi theo môn học"}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowTopicStats(false)}
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {loadingStats ? (
            <p className="text-xs text-slate-400 py-4 text-center">
              Đang tải thống kê...
            </p>
          ) : topicStats.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">
              Không có dữ liệu thống kê
            </p>
          ) : !selectedStatsSubject ? (
            /* Cấp 1: Danh sách các Môn học */
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {subjectSummary.map((item) => (
                <button
                  key={item.subject}
                  type="button"
                  onClick={() => setSelectedStatsSubject(item.subject)}
                  className="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-primary-50/50 hover:border-primary-300 transition-all text-left flex items-center justify-between gap-2 group"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-800 group-hover:text-primary-700 truncate">
                      {item.subject}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {item.topicCount} chuyên đề
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-base font-bold text-primary-700">
                      {item.totalQuestions.toLocaleString("vi-VN")}
                    </span>
                    <p className="text-[10px] text-slate-400">câu hỏi</p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            /* Cấp 2: Danh sách các Chuyên đề của Môn học đã chọn (Click để lọc ngay bảng bên dưới) */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
              {filteredTopicStats.map((st, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    if (selectedStatsSubject && selectedStatsSubject !== "Khác") {
                      setSubject(selectedStatsSubject);
                    }
                    setTopic(st.topic);
                    setDifficulty(st.difficulty);
                    setPage(1);
                    showToast(
                      `Đang lọc: ${st.topic} (${DIFF_LABELS[st.difficulty] || st.difficulty})`,
                      "info"
                    );
                  }}
                  title="Nhấn để lọc danh sách câu hỏi bên dưới theo chuyên đề & độ khó này"
                  className="p-3 rounded-xl border border-slate-200/70 bg-slate-50/50 hover:bg-primary-50/60 hover:border-primary-300 transition-all text-left flex items-center justify-between gap-2 group"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800 group-hover:text-primary-800 truncate">
                      {st.topic}
                    </p>
                    <span
                      className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        DIFF_BADGES[st.difficulty] || "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {DIFF_LABELS[st.difficulty] || st.difficulty}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-sm font-bold text-primary-700">
                      {st.question_count}
                    </span>
                    <p className="text-[10px] text-slate-400">câu • Lọc</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Thanh Bộ lọc 5 chiều */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          {/* Tìm kiếm nội dung */}
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm theo mã Q000001 hoặc nội dung..."
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none focus:border-primary-500"
            />
          </div>

          {/* Môn học */}
          <select
            value={subject}
            onChange={(e) => {
              setSubject(e.target.value);
              setTopic("");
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

          {/* Chuyên đề */}
          <select
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm bg-white outline-none focus:border-primary-500"
          >
            <option value="">Tất cả chuyên đề</option>
            {subject
              ? availableTopics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))
              : Object.entries(SUBJECTS_TOPICS).map(([subj, topics]) => (
                  <optgroup key={subj} label={subj}>
                    {topics.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </optgroup>
                ))}
          </select>

          {/* Độ khó */}
          <select
            value={difficulty}
            onChange={(e) => {
              setDifficulty(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm bg-white outline-none focus:border-primary-500"
          >
            <option value="">Tất cả độ khó</option>
            {(Object.keys(DIFF_LABELS) as Difficulty[]).map((d) => (
              <option key={d} value={d}>
                {DIFF_LABELS[d]}
              </option>
            ))}
          </select>

          {/* Loại câu hỏi */}
          <select
            value={questionType}
            onChange={(e) => {
              setQuestionType(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm bg-white outline-none focus:border-primary-500"
          >
            <option value="">Tất cả định dạng</option>
            {(Object.keys(TYPE_LABELS) as QuestionType[]).map((qt) => (
              <option key={qt} value={qt}>
                {TYPE_LABELS[qt]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 flex-1">
            <select
              aria-label="Lọc theo khối lớp"
              value={gradeFilter}
              onChange={(e) => {
                setGradeFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-44 px-3 py-2 sm:py-1.5 border border-slate-200 rounded-xl sm:rounded-lg text-xs bg-white outline-none focus:border-primary-500"
            >
              <option value="">Tất cả khối lớp</option>
              <option value="10">Khối 10</option>
              <option value="11">Khối 11</option>
              <option value="12">Khối 12</option>
            </select>

            <input
              type="text"
              aria-label="Lọc theo thẻ tags"
              value={tags}
              onChange={(e) => {
                setTags(e.target.value);
                setPage(1);
              }}
              placeholder="Lọc theo tags (cách nhau dấu phẩy)..."
              className="w-full sm:w-64 px-3 py-2 sm:py-1.5 border border-slate-200 rounded-xl sm:rounded-lg text-xs outline-none focus:border-primary-500"
            />
          </div>

          {(subject ||
            gradeFilter ||
            topic ||
            difficulty ||
            questionType ||
            tags ||
            searchInput) && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Đặt lại bộ lọc
            </button>
          )}
        </div>
      </div>

      {/* Bảng danh sách câu hỏi */}
      {loading ? (
        <SkeletonTable rows={8} />
      ) : sortedQuestions.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-sm text-slate-400">
          Không tìm thấy câu hỏi phù hợp
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          {/* Thanh sắp xếp nhanh cho Mobile */}
          <div className="md:hidden px-4 py-2.5 bg-slate-50/70 border-b border-slate-200/70 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-500">
              Danh sách câu hỏi
            </span>
            <button
              type="button"
              onClick={() => {
                setIdSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
                setPage(1);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-semibold text-primary-700"
            >
              Mã câu hỏi
              {idSortOrder === "asc" ? (
                <ArrowUp className="w-3.5 h-3.5" />
              ) : (
                <ArrowDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Giao diện Thẻ câu hỏi trên Mobile (< md) */}
          <div className="md:hidden divide-y divide-slate-100">
            {sortedQuestions.map((q) => (
              <div key={q.id} className="p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-lg bg-primary-50/80 text-primary-800 font-mono font-semibold text-xs border border-primary-100">
                      {q.id}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                        TYPE_BADGES[q.question_type] ||
                        "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {TYPE_LABELS[q.question_type] || q.question_type}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        DIFF_BADGES[q.difficulty] ||
                        "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {DIFF_LABELS[q.difficulty] || q.difficulty}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400 font-medium">
                    Khối {q.grade}
                  </span>
                </div>

                <div className="text-sm text-slate-800 line-clamp-3 leading-relaxed">
                  <RichText text={q.content} inline />
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-600 truncate">
                      {q.subject} • {q.topic}
                    </p>
                    <div className="flex flex-wrap items-center gap-1 mt-1">
                      <QuestionMediaGallery urls={q.media_urls} compact />
                      {(q.tags || []).slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px]"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="inline-flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Xem chi tiết ${q.id}`}
                      onClick={() => setDetailQuestion(q)}
                      className="w-9 h-9 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-primary-600 flex items-center justify-center"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Chỉnh sửa ${q.id}`}
                      onClick={() =>
                        setEditQuestion(JSON.parse(JSON.stringify(q)))
                      }
                      className="w-9 h-9 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-amber-700 flex items-center justify-center"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Xóa ${q.id}`}
                      onClick={() => setDeleteTarget(q)}
                      className="w-9 h-9 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-rose-600 flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Giao diện Bảng trên Tablet / Desktop (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[820px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-4 w-28">
                    <button
                      type="button"
                      onClick={() => {
                        setIdSortOrder((prev) =>
                          prev === "asc" ? "desc" : "asc"
                        );
                        setPage(1);
                      }}
                      className="inline-flex items-center gap-1 text-primary-700 hover:text-primary-800 font-bold uppercase"
                      title="Sắp xếp theo mã trên toàn bộ ngân hàng câu hỏi"
                    >
                      <span>Mã</span>
                      {idSortOrder === "asc" ? (
                        <ArrowUp className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </th>
                  <th className="py-3.5 px-4 min-w-[260px]">
                    Nội dung câu hỏi
                  </th>
                  <th className="py-3.5 px-4 w-44 whitespace-nowrap">
                    Môn / Chuyên đề
                  </th>
                  <th className="py-3.5 px-4 text-center w-32 whitespace-nowrap">
                    Định dạng
                  </th>
                  <th className="py-3.5 px-4 text-center w-32 whitespace-nowrap">
                    Độ khó
                  </th>
                  <th className="py-3.5 px-4 text-right w-32 whitespace-nowrap">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {sortedQuestions.map((q) => (
                  <tr
                    key={q.id}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    <td className="py-3.5 px-4 align-top">
                      <span className="inline-block px-2.5 py-1 rounded-lg bg-primary-50/80 text-primary-800 font-semibold text-xs border border-primary-100">
                        {q.id}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <div className="text-slate-800 line-clamp-2 leading-relaxed">
                        <RichText text={q.content} inline />
                      </div>
                      {((q.media_urls && q.media_urls.length > 0) ||
                        (q.tags && q.tags.length > 0)) && (
                        <div className="flex flex-wrap items-center gap-1 mt-1.5">
                          <QuestionMediaGallery
                            urls={q.media_urls}
                            compact
                          />
                          {(q.tags || []).map((tag) => (
                            <span
                              key={tag}
                              className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[11px]"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <p className="text-xs font-semibold text-slate-700">
                        {q.subject}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                        {q.topic}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 align-top text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${
                          TYPE_BADGES[q.question_type] ||
                          "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {TYPE_LABELS[q.question_type] || q.question_type}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 align-top text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${
                          DIFF_BADGES[q.difficulty] ||
                          "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {DIFF_LABELS[q.difficulty] || q.difficulty}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 align-top text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailQuestion(q)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-primary-600 hover:bg-primary-50 transition-colors"
                          title="Xem chi tiết & đáp án"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEditQuestion(JSON.parse(JSON.stringify(q)))
                          }
                          className="p-1.5 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 transition-colors"
                          title="Chỉnh sửa"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(q)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Xóa"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phân trang thông minh có nhảy nhanh tới trang bất kỳ */}
          <div className="px-4 sm:px-5 py-3.5 bg-slate-50/50 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
            <span>
              Trang <strong>{page}</strong> /{" "}
              <strong>{pages.toLocaleString("vi-VN")}</strong> (Tổng{" "}
              {total.toLocaleString("vi-VN")} câu hỏi)
            </span>
            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage(1)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                  title="Trang đầu"
                >
                  «
                </button>
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                >
                  Trước
                </button>
                <button
                  type="button"
                  disabled={page >= pages}
                  onClick={() => setPage((p) => Math.min(pages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                >
                  Sau
                </button>
                <button
                  type="button"
                  disabled={page >= pages}
                  onClick={() => setPage(pages)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                  title="Trang cuối"
                >
                  »
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = Math.min(
                    pages,
                    Math.max(1, Number(pageJumpInput) || 1)
                  );
                  setPage(parsed);
                  setPageJumpInput(String(parsed));
                }}
                className="inline-flex items-center gap-1.5"
              >
                <span>Tới trang</span>
                <input
                  type="number"
                  aria-label="Số trang câu hỏi"
                  min={1}
                  max={pages}
                  value={pageJumpInput}
                  onChange={(e) => setPageJumpInput(e.target.value)}
                  className="w-14 px-2 py-1 rounded-lg border border-slate-200 bg-white text-center font-semibold text-slate-700 outline-none focus:border-primary-500"
                />
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal Xem chi tiết câu hỏi & đáp án */}
      {detailQuestion && (
        <div className="fixed inset-0 !m-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-2xl w-full max-h-[88vh] overflow-hidden flex flex-col">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-4 shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-primary-50 text-primary-800 font-bold text-xs">
                    {detailQuestion.id}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      TYPE_BADGES[detailQuestion.question_type]
                    }`}
                  >
                    {TYPE_LABELS[detailQuestion.question_type]}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      DIFF_BADGES[detailQuestion.difficulty]
                    }`}
                  >
                    {DIFF_LABELS[detailQuestion.difficulty]}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {detailQuestion.subject} • {detailQuestion.topic} (Khối{" "}
                  {detailQuestion.grade})
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng chi tiết câu hỏi"
                onClick={() => setDetailQuestion(null)}
                className="w-9 h-9 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 py-4 overflow-y-auto space-y-4 flex-1">
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase text-slate-400 mb-1">
                Nội dung câu hỏi
              </p>
              <div className="text-sm text-slate-800 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200/70">
                <RichText text={detailQuestion.content} />
              </div>
              <QuestionMediaGallery urls={detailQuestion.media_urls} />
            </div>

            {/* Hiển thị Payload theo từng loại câu hỏi */}
            <div>
              <p className="text-xs font-semibold uppercase text-slate-400 mb-2">
                Phương án &amp; Đáp án chuẩn
              </p>

              {detailQuestion.question_type === "MCQ_SINGLE" && (
                <div className="space-y-2">
                  {((detailQuestion.payload as McqPayload).options || []).map(
                    (opt) => {
                      const isCorrect =
                        opt.key ===
                        (detailQuestion.payload as McqPayload)
                          .correct_option_key;
                      return (
                        <div
                          key={opt.key}
                          className={`p-3 rounded-xl border text-sm flex items-center justify-between gap-2 ${
                            isCorrect
                              ? "bg-[#D1FAE5]/60 border-emerald-300 text-[#065F46] font-semibold"
                              : "bg-white border-slate-200 text-slate-700"
                          }`}
                        >
                          <span>
                            <strong>{opt.key}.</strong>{" "}
                            <RichText text={opt.text} inline />
                          </span>
                          {isCorrect && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-[#D1FAE5] text-[#065F46] shrink-0">
                              Đáp án đúng
                            </span>
                          )}
                        </div>
                      );
                    }
                  )}
                </div>
              )}

              {detailQuestion.question_type === "TRUE_FALSE_GROUP" && (
                <div className="space-y-2">
                  {(
                    (detailQuestion.payload as TrueFalsePayload).statements ||
                    []
                  ).map((st) => (
                    <div
                      key={st.key}
                      className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-3 text-sm"
                    >
                      <span>
                        <strong>{st.key})</strong>{" "}
                        <RichText text={st.text} inline />
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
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

              {detailQuestion.question_type === "SHORT_ANSWER" && (
                <div className="p-3.5 rounded-xl border border-emerald-200 bg-[#D1FAE5]/40 text-sm text-[#065F46]">
                  Đáp án chấp nhận:{" "}
                  <strong>
                    {(
                      (detailQuestion.payload as ShortAnswerPayload)
                        .accepted_answers || []
                    ).join(" | ")}
                  </strong>
                </div>
              )}

              {detailQuestion.question_type === "MATCHING" && (
                <div className="space-y-2">
                  {(
                    (detailQuestion.payload as MatchingPayload).left_items || []
                  ).map((left) => {
                    const mPayload = detailQuestion.payload as MatchingPayload;
                    const rightKey =
                      mPayload.correct_mapping?.[left.key] || "";
                    const rightObj = (mPayload.right_items || []).find(
                      (r) => r.key === rightKey
                    );
                    return (
                      <div
                        key={left.key}
                        className="p-3 rounded-xl border border-slate-200 bg-white text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <span>
                          <strong>{left.key}.</strong>{" "}
                          <RichText text={left.text} inline />
                        </span>
                        <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#D1FAE5] text-[#065F46] shrink-0">
                          → {rightKey}:{" "}
                          <RichText text={rightObj?.text || ""} inline />
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {detailQuestion.explanation && (
              <div className="p-3.5 rounded-xl bg-primary-50/60 border border-primary-100 text-xs text-slate-700 leading-relaxed">
                <strong className="text-primary-800">Giải thích:</strong>{" "}
                <RichText text={detailQuestion.explanation} inline />
              </div>
            )}

            {/* Thông tin thống kê & Nguồn tham chiếu dữ liệu (Dataset Provenance) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {detailQuestion.stats_cache && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs space-y-1">
                  <p className="font-bold text-slate-700">Thống kê lượt làm bài</p>
                  <p className="text-slate-600">
                    Số lượt thi:{" "}
                    <strong>{detailQuestion.stats_cache.attempt_count}</strong> • Tỷ lệ đúng:{" "}
                    <strong>
                      {Math.round((detailQuestion.stats_cache.correct_rate || 0) * 100)}%
                    </strong>{" "}
                    • TG TB: <strong>{detailQuestion.stats_cache.avg_time_sec}s</strong>
                  </p>
                </div>
              )}

              {detailQuestion.dataset_source && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs space-y-1">
                  <p className="font-bold text-slate-700">
                    Nguồn dữ liệu ({detailQuestion.dataset_source.code || "MOET_764"})
                  </p>
                  {detailQuestion.dataset_source.reference_url && (
                    <a
                      href={detailQuestion.dataset_source.reference_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary-600 hover:underline block truncate"
                    >
                      {detailQuestion.dataset_source.reference_url}
                    </a>
                  )}
                  {detailQuestion.dataset_source.standard && (
                    <p className="text-[11px] text-slate-500 truncate">
                      {detailQuestion.dataset_source.standard}
                    </p>
                  )}
                </div>
              )}
            </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Chỉnh sửa câu hỏi */}
      {editQuestion && (
        <div className="fixed inset-0 !m-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-2xl w-full max-h-[88vh] overflow-hidden flex flex-col"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 shrink-0">
              <h3 className="text-base font-bold text-slate-800">
                Chỉnh sửa câu hỏi {editQuestion.id}
              </h3>
              <button
                type="button"
                aria-label="Đóng chỉnh sửa câu hỏi"
                onClick={() => setEditQuestion(null)}
                className="w-9 h-9 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-5 sm:px-6 py-4 overflow-y-auto space-y-4 flex-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Môn học
                </label>
                <select
                  value={editQuestion.subject}
                  onChange={(e) => {
                    const nextSubject = e.target.value;
                    const firstTopic = SUBJECTS_TOPICS[nextSubject]?.[0] || "";
                    setEditQuestion({
                      ...editQuestion,
                      subject: nextSubject,
                      topic: firstTopic,
                    });
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white outline-none focus:border-primary-500"
                >
                  {Object.keys(SUBJECTS_TOPICS).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Chuyên đề
                </label>
                <select
                  value={editQuestion.topic}
                  onChange={(e) =>
                    setEditQuestion({ ...editQuestion, topic: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white outline-none focus:border-primary-500"
                >
                  {(SUBJECTS_TOPICS[editQuestion.subject] || []).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                  {!(SUBJECTS_TOPICS[editQuestion.subject] || []).includes(
                    editQuestion.topic
                  ) && (
                    <option value={editQuestion.topic}>
                      {editQuestion.topic}
                    </option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Khối lớp
                </label>
                <select
                  value={editQuestion.grade || 12}
                  onChange={(e) =>
                    setEditQuestion({
                      ...editQuestion,
                      grade: Number(e.target.value) || 12,
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white outline-none focus:border-primary-500"
                >
                  <option value={10}>Khối 10</option>
                  <option value={11}>Khối 11</option>
                  <option value={12}>Khối 12</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Độ khó
                </label>
                <select
                  value={editQuestion.difficulty}
                  onChange={(e) =>
                    setEditQuestion({
                      ...editQuestion,
                      difficulty: e.target.value as Difficulty,
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white outline-none focus:border-primary-500"
                >
                  {(Object.keys(DIFF_LABELS) as Difficulty[]).map((d) => (
                    <option key={d} value={d}>
                      {DIFF_LABELS[d]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Thẻ phân loại (Tags — phân cách bởi dấu phẩy)
              </label>
              <input
                type="text"
                value={(editQuestion.tags || []).join(", ")}
                onChange={(e) =>
                  setEditQuestion({
                    ...editQuestion,
                    tags: e.target.value
                      .split(",")
                      .map((t) => t.trim())
                      .filter(Boolean),
                  })
                }
                placeholder="VD: mongodb, nosql, lop12"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs outline-none focus:border-primary-500"
              />
            </div>

            <div className="space-y-2.5">
              <label className="block text-xs font-semibold text-slate-600">
                Nội dung câu hỏi (hỗ trợ KaTeX $...$ &amp; khối ```code```)
              </label>
              <FormulaCodeToolbar
                onInsert={(snip) =>
                  setEditQuestion({
                    ...editQuestion,
                    content: editQuestion.content
                      ? `${editQuestion.content}${snip}`
                      : snip.trimStart(),
                  })
                }
              />
              <textarea
                rows={3}
                value={editQuestion.content}
                onChange={(e) =>
                  setEditQuestion({ ...editQuestion, content: e.target.value })
                }
                required
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary-500"
              />
              {(editQuestion.content.includes("$") ||
                editQuestion.content.includes("`")) && (
                <div className="p-3 rounded-xl bg-slate-50 border border-dashed border-primary-200 text-sm text-slate-800">
                  <p className="text-[10px] font-bold uppercase text-primary-700 mb-1">
                    Xem trước công thức / code
                  </p>
                  <RichText text={editQuestion.content} />
                </div>
              )}
            </div>

            <MediaUrlsEditor
              urls={editQuestion.media_urls || []}
              onChange={(nextUrls) =>
                setEditQuestion({ ...editQuestion, media_urls: nextUrls })
              }
              onError={(msg) => showToast(msg, "warning")}
            />

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Giải thích đáp án
              </label>
              <textarea
                rows={2}
                value={editQuestion.explanation || ""}
                onChange={(e) =>
                  setEditQuestion({
                    ...editQuestion,
                    explanation: e.target.value,
                  })
                }
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs outline-none focus:border-primary-500"
              />
            </div>

            {/* Chỉnh sửa trực tiếp phương án trả lời (Polymorphic Payload) */}
            <div className="pt-2 border-t border-slate-100 space-y-3">
              <label className="block text-xs font-bold text-slate-700">
                Phương án & Đáp án đúng ({TYPE_LABELS[editQuestion.question_type]})
              </label>

              {/* 1. MCQ_SINGLE */}
              {editQuestion.question_type === "MCQ_SINGLE" && (() => {
                const mcq = editQuestion.payload as McqPayload;
                const opts = mcq.options || [];
                return (
                  <div className="space-y-2">
                    {opts.map((opt, idx) => (
                      <div
                        key={opt.key}
                        className="flex flex-col sm:flex-row sm:items-center gap-2 p-2 sm:p-0 rounded-xl border sm:border-0 border-slate-200/80 bg-slate-50/40 sm:bg-transparent"
                      >
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              setEditQuestion({
                                ...editQuestion,
                                payload: {
                                  ...mcq,
                                  correct_option_key: opt.key,
                                },
                              })
                            }
                            className={`w-8 h-8 rounded-lg text-xs font-bold border shrink-0 transition-all ${
                              mcq.correct_option_key === opt.key
                                ? "bg-[#D1FAE5] text-[#065F46] border-emerald-400"
                                : "bg-white sm:bg-slate-50 text-slate-600 border-slate-200"
                            }`}
                            title="Chọn làm đáp án đúng"
                          >
                            {opt.key}
                          </button>
                          <input
                            type="text"
                            value={opt.text}
                            onChange={(e) => {
                              const nextOpts = [...opts];
                              nextOpts[idx] = { ...opt, text: e.target.value };
                              setEditQuestion({
                                ...editQuestion,
                                payload: { ...mcq, options: nextOpts },
                              });
                            }}
                            required
                            className="flex-1 min-w-0 px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white outline-none focus:border-primary-500"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setEditQuestion({
                              ...editQuestion,
                              payload: { ...mcq, correct_option_key: opt.key },
                            })
                          }
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border shrink-0 self-end sm:self-auto ${
                            mcq.correct_option_key === opt.key
                              ? "bg-[#D1FAE5] text-[#065F46] border-emerald-300"
                              : "bg-white text-slate-500 border-slate-200"
                          }`}
                        >
                          {mcq.correct_option_key === opt.key
                            ? "Đáp án đúng"
                            : "Chọn đúng"}
                        </button>
                      </div>
                    ))}
                  </div>
                );
              })()}

              {/* 2. TRUE_FALSE_GROUP */}
              {editQuestion.question_type === "TRUE_FALSE_GROUP" && (() => {
                const tf = editQuestion.payload as TrueFalsePayload;
                const stmts = tf.statements || [];
                return (
                  <div className="space-y-2">
                    {stmts.map((st, idx) => (
                      <div
                        key={st.key}
                        className="flex flex-col sm:flex-row sm:items-center gap-2 p-2 sm:p-0 rounded-xl border sm:border-0 border-slate-200/80 bg-slate-50/40 sm:bg-transparent"
                      >
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">
                            {st.key}
                          </span>
                          <input
                            type="text"
                            value={st.text}
                            onChange={(e) => {
                              const nextStmts = [...stmts];
                              nextStmts[idx] = { ...st, text: e.target.value };
                              setEditQuestion({
                                ...editQuestion,
                                payload: { ...tf, statements: nextStmts },
                              });
                            }}
                            required
                            className="flex-1 min-w-0 px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white outline-none focus:border-primary-500"
                          />
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                          <button
                            type="button"
                            onClick={() => {
                              const nextStmts = [...stmts];
                              nextStmts[idx] = { ...st, is_true: true };
                              setEditQuestion({
                                ...editQuestion,
                                payload: { ...tf, statements: nextStmts },
                              });
                            }}
                            className={`px-3 py-1 rounded-lg text-xs font-semibold border ${
                              st.is_true
                                ? "bg-[#D1FAE5] text-[#065F46] border-emerald-300"
                                : "bg-white text-slate-500 border-slate-200"
                            }`}
                          >
                            Đúng
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const nextStmts = [...stmts];
                              nextStmts[idx] = { ...st, is_true: false };
                              setEditQuestion({
                                ...editQuestion,
                                payload: { ...tf, statements: nextStmts },
                              });
                            }}
                            className={`px-3 py-1 rounded-lg text-xs font-semibold border ${
                              !st.is_true
                                ? "bg-[#FFE4E6] text-[#9F1239] border-rose-300"
                                : "bg-white text-slate-500 border-slate-200"
                            }`}
                          >
                            Sai
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}

              {/* 3. SHORT_ANSWER */}
              {editQuestion.question_type === "SHORT_ANSWER" && (() => {
                const sa = editQuestion.payload as ShortAnswerPayload;
                const answersList = sa.accepted_answers?.length
                  ? sa.accepted_answers
                  : [""];
                return (
                  <div className="space-y-2">
                    {answersList.map((ans, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={ans}
                          onChange={(e) => {
                            const nextAns = [...answersList];
                            nextAns[idx] = e.target.value;
                            setEditQuestion({
                              ...editQuestion,
                              payload: { ...sa, accepted_answers: nextAns },
                            });
                          }}
                          required={idx === 0}
                          placeholder={`Đáp án chấp nhận #${idx + 1}...`}
                          className="flex-1 px-3 py-1.5 border border-slate-200 rounded-xl text-xs outline-none focus:border-primary-500"
                        />
                        {answersList.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextAns = answersList.filter(
                                (_, i) => i !== idx
                              );
                              setEditQuestion({
                                ...editQuestion,
                                payload: { ...sa, accepted_answers: nextAns },
                              });
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setEditQuestion({
                          ...editQuestion,
                          payload: {
                            ...sa,
                            accepted_answers: [...answersList, ""],
                          },
                        })
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Thêm phương án đồng nghĩa
                    </button>
                  </div>
                );
              })()}

              {/* 4. MATCHING */}
              {editQuestion.question_type === "MATCHING" && (() => {
                const match = editQuestion.payload as MatchingPayload;
                const lefts = match.left_items || [];
                const rights = match.right_items || [];
                const mapping = match.correct_mapping || {};

                const addPair = () => {
                  const nextIdx = lefts.length + 1;
                  const lKey = `L${nextIdx}`;
                  const rKey = `R${nextIdx}`;
                  const nextLefts = [...lefts, { key: lKey, text: "" }];
                  const nextRights = [...rights, { key: rKey, text: "" }];
                  setEditQuestion({
                    ...editQuestion,
                    payload: {
                      ...match,
                      left_items: nextLefts,
                      right_items: nextRights,
                      correct_mapping: { ...mapping, [lKey]: rKey },
                    },
                  });
                };

                const removePair = (removeIdx: number) => {
                  if (lefts.length <= 2) return;
                  const nextLefts = lefts
                    .filter((_, i) => i !== removeIdx)
                    .map((item, idx) => ({
                      key: `L${idx + 1}`,
                      text: item.text,
                    }));
                  const nextRights = rights
                    .filter((_, i) => i !== removeIdx)
                    .map((item, idx) => ({
                      key: `R${idx + 1}`,
                      text: item.text,
                    }));
                  const nextMap: Record<string, string> = {};
                  nextLefts.forEach((l, idx) => {
                    nextMap[l.key] =
                      nextRights[idx]?.key || nextRights[0]?.key || "R1";
                  });
                  setEditQuestion({
                    ...editQuestion,
                    payload: {
                      ...match,
                      left_items: nextLefts,
                      right_items: nextRights,
                      correct_mapping: nextMap,
                    },
                  });
                };

                return (
                  <div className="space-y-2.5">
                    {lefts.map((left, idx) => {
                      const right = rights[idx];
                      return (
                        <div
                          key={left.key}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                        >
                          <div className="sm:col-span-5 flex items-center gap-1.5">
                            <span className="w-6 h-6 rounded bg-primary-50 text-primary-700 font-bold text-xs flex items-center justify-center shrink-0">
                              {left.key}
                            </span>
                            <input
                              type="text"
                              value={left.text}
                              onChange={(e) => {
                                const nextLefts = [...lefts];
                                nextLefts[idx] = {
                                  ...left,
                                  text: e.target.value,
                                };
                                setEditQuestion({
                                  ...editQuestion,
                                  payload: { ...match, left_items: nextLefts },
                                });
                              }}
                              required
                              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs outline-none focus:border-primary-500"
                            />
                          </div>
                          <div className="sm:col-span-4 flex items-center gap-1.5">
                            <span className="w-6 h-6 rounded bg-emerald-50 text-emerald-700 font-bold text-xs flex items-center justify-center shrink-0">
                              {right?.key}
                            </span>
                            <input
                              type="text"
                              value={right?.text || ""}
                              onChange={(e) => {
                                const nextRights = [...rights];
                                nextRights[idx] = {
                                  key:
                                    right?.key ||
                                    `R${idx + 1}`,
                                  text: e.target.value,
                                };
                                setEditQuestion({
                                  ...editQuestion,
                                  payload: {
                                    ...match,
                                    right_items: nextRights,
                                  },
                                });
                              }}
                              required
                              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs outline-none focus:border-primary-500"
                            />
                          </div>
                          <div className="sm:col-span-3 flex items-center justify-end gap-1">
                            <select
                              value={mapping[left.key] || ""}
                              onChange={(e) =>
                                setEditQuestion({
                                  ...editQuestion,
                                  payload: {
                                    ...match,
                                    correct_mapping: {
                                      ...mapping,
                                      [left.key]: e.target.value,
                                    },
                                  },
                                })
                              }
                              className="px-2 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold bg-white"
                            >
                              {rights.map((r) => (
                                <option key={r.key} value={r.key}>
                                  {left.key} - {r.key}
                                </option>
                              ))}
                            </select>
                            {lefts.length > 2 && (
                              <button
                                type="button"
                                onClick={() => removePair(idx)}
                                className="p-1 text-slate-400 hover:text-rose-600"
                                title="Xóa cặp ghép nối"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={addPair}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Thêm lựa chọn ghép nối
                    </button>
                  </div>
                );
              })()}
            </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-100 bg-slate-50/40 shrink-0">
              <button
                type="button"
                onClick={() => setEditQuestion(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="px-5 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {editSaving ? "Đang lưu..." : "Lưu thay đổi"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Xác nhận xóa */}
      <ConfirmModal
        open={!!deleteTarget}
        title="Xóa câu hỏi"
        description={`Xác nhận xóa câu hỏi "${deleteTarget?.id}" khỏi ngân hàng đề?`}
        confirmLabel="Xóa"
        variant="danger"
        loading={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export default function QuestionsPage() {
  return (
    <Suspense fallback={<SkeletonTable rows={8} />}>
      <QuestionsPageContent />
    </Suspense>
  );
}
