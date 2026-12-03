// frontend/src/app/teacher/exams/new/page.tsx
"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { api, ApiError } from "@/lib/api";
import { useToast } from "@/contexts/ToastContext";
import RichText from "@/components/RichText";
import { QuestionMediaGallery } from "@/components/QuestionMedia";
import {
  SUBJECTS_TOPICS,
  TYPE_LABELS,
  TYPE_BADGES,
  DIFF_LABELS,
  DIFF_BADGES,
  type Question,
  type QuestionType,
  type Difficulty,
  type McqPayload,
  type TrueFalsePayload,
  type ShortAnswerPayload,
  type MatchingPayload,
} from "@/lib/types";
import {
  Wand2,
  ListChecks,
  Search,
  Save,
  GripVertical,
  Eye,
  X,
  Trash2,
} from "lucide-react";

function toLocalDatetimeValue(date: Date): string {
  const offsetMs = date.getTimezoneOffset() * 60 * 1000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function SortableSelectedRow({
  id,
  index,
  points,
  question,
  onPreview,
  onRemove,
}: {
  id: string;
  index: number;
  points: number;
  question?: Question;
  onPreview: () => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`p-2.5 sm:px-3 rounded-xl border bg-white text-xs transition-shadow space-y-1.5 sm:space-y-0 sm:flex sm:items-center sm:gap-2.5 ${
        isDragging
          ? "border-primary-400 shadow-lg z-20"
          : "border-slate-200/90 hover:border-slate-300"
      }`}
    >
      <div className="flex items-center justify-between sm:contents gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label="Kéo thả để thay đổi thứ tự câu hỏi"
            className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-grab active:cursor-grabbing shrink-0"
            title="Kéo thả để thay đổi thứ tự câu hỏi trong đề"
          >
            <GripVertical className="w-4 h-4" />
          </button>

          <span className="px-2 py-0.5 rounded-md bg-primary-600 text-white font-bold shrink-0">
            Câu {index + 1}
          </span>

          <span className="font-mono font-bold text-primary-700 shrink-0">
            {id}
          </span>
        </div>

        <span className="hidden sm:block sm:flex-1 sm:min-w-0 text-slate-700 truncate">
          {question?.content || id}
        </span>

        <div className="flex items-center gap-1 shrink-0">
          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold shrink-0">
            {points} đ
          </span>

          {question && (
            <button
              type="button"
              onClick={onPreview}
              aria-label={`Xem nhanh câu hỏi ${id}`}
              className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50"
              title="Xem nhanh phương án & đáp án"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onRemove}
            aria-label={`Bỏ câu hỏi ${id} khỏi đề`}
            className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
            title="Bỏ câu hỏi này khỏi đề"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <p className="sm:hidden pl-9 text-slate-700 line-clamp-2 leading-relaxed">
        {question?.content || id}
      </p>
    </div>
  );
}

export default function NewExamPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [mode, setMode] = useState<"auto" | "manual">("auto");
  const [loading, setLoading] = useState(false);

  // Thông tin chung (đồng bộ 100% với schema collection exams)
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("Tin học");
  const [grade, setGrade] = useState(12);
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [status, setStatus] = useState<"PUBLISHED" | "DRAFT">("PUBLISHED");

  // Lịch thi (schedule: { start_time, end_time })
  const [startTime, setStartTime] = useState(() =>
    toLocalDatetimeValue(new Date(Date.now() - 5 * 60 * 1000))
  );
  const [endTime, setEndTime] = useState(() =>
    toLocalDatetimeValue(new Date(Date.now() + 60 * 24 * 60 * 60 * 1000))
  );

  // Cài đặt bài thi (settings)
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [showScoreImmediately, setShowScoreImmediately] = useState(true);

  // Chế độ 1: Sinh tự động theo ma trận ($facet + $sample)
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [diffMatrix, setDiffMatrix] = useState<Record<Difficulty, number>>({
    NHAN_BIET: 4,
    THONG_HIEU: 3,
    VAN_DUNG: 2,
    VAN_DUNG_CAO: 1,
  });

  // Chế độ 2: Chọn thủ công (hỗ trợ phân trang + xem nhanh đáp án + kéo thả thứ tự)
  const [bankQuestions, setBankQuestions] = useState<Question[]>([]);
  const [bankPage, setBankPage] = useState(1);
  const [bankPages, setBankPages] = useState(1);
  const [bankTotal, setBankTotal] = useState(0);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [selectedQuestionMap, setSelectedQuestionMap] = useState<
    Record<string, Question>
  >({});
  const [searchQ, setSearchQ] = useState("");
  const [debouncedSearchQ, setDebouncedSearchQ] = useState("");
  const [manualTopic, setManualTopic] = useState("");
  const [manualType, setManualType] = useState("");
  const [manualDifficulty, setManualDifficulty] = useState("");
  const [loadingQ, setLoadingQ] = useState(false);
  const [previewQuestion, setPreviewQuestion] = useState<Question | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearchQ(searchQ.trim());
      setBankPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchQ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && previewQuestion) {
        setPreviewQuestion(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewQuestion]);

  const totalMatrixQuestions =
    diffMatrix.NHAN_BIET +
    diffMatrix.THONG_HIEU +
    diffMatrix.VAN_DUNG +
    diffMatrix.VAN_DUNG_CAO;

  const activeQuestionCount =
    mode === "auto" ? totalMatrixQuestions : selectedQuestionIds.length;

  const fetchBankQuestions = useCallback(async () => {
    if (mode !== "manual") return;
    setLoadingQ(true);
    try {
      const res = await api.getQuestions({
        page: bankPage,
        limit: 20,
        subject: subject || undefined,
        topic: manualTopic || undefined,
        question_type: manualType || undefined,
        difficulty: manualDifficulty || undefined,
        search: debouncedSearchQ || undefined,
      });
      setBankQuestions(res.items);
      setBankPages(res.pages);
      setBankTotal(res.total);
    } catch {
      // Bỏ qua lỗi
    } finally {
      setLoadingQ(false);
    }
  }, [
    mode,
    bankPage,
    subject,
    manualTopic,
    manualType,
    manualDifficulty,
    debouncedSearchQ,
  ]);

  useEffect(() => {
    fetchBankQuestions();
  }, [fetchBankQuestions]);

  const toggleTopic = (t: string) => {
    setSelectedTopics((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]
    );
  };

  const toggleSelectQuestion = (q: Question) => {
    setSelectedQuestionIds((prev) =>
      prev.includes(q.id) ? prev.filter((x) => x !== q.id) : [...prev, q.id]
    );
    setSelectedQuestionMap((prev) => ({
      ...prev,
      [q.id]: q,
    }));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setSelectedQuestionIds((items) => {
        const oldIdx = items.indexOf(String(active.id));
        const newIdx = items.indexOf(String(over.id));
        return arrayMove(items, oldIdx, newIdx);
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      showToast("Vui lòng nhập tên đề thi", "warning");
      return;
    }

    if (mode === "auto" && totalMatrixQuestions <= 0) {
      showToast("Tổng số câu hỏi trong ma trận phải lớn hơn 0", "warning");
      return;
    }

    if (mode === "manual" && selectedQuestionIds.length === 0) {
      showToast("Vui lòng chọn ít nhất 1 câu hỏi", "warning");
      return;
    }

    const startDt = new Date(startTime);
    const endDt = new Date(endTime);
    if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) {
      showToast("Vui lòng chọn thời gian mở/đóng đề hợp lệ", "warning");
      return;
    }
    if (endDt <= startDt) {
      showToast("Thời gian đóng đề phải sau thời gian mở đề", "warning");
      return;
    }

    setLoading(true);
    try {
      const perQuestionPoints = Number(
        (10.0 / Math.max(1, activeQuestionCount)).toFixed(2)
      );

      const payload: Record<string, unknown> = {
        title: title.trim(),
        subject,
        grade,
        duration_minutes: durationMinutes,
        total_points: 10.0,
        status,
        schedule: {
          start_time: startDt.toISOString(),
          end_time: endDt.toISOString(),
        },
        settings: {
          shuffle_questions: shuffleQuestions,
          max_attempts: maxAttempts,
          show_score_immediately: showScoreImmediately,
        },
      };

      if (mode === "auto") {
        payload.auto_generate = {
          subject,
          total_questions: totalMatrixQuestions,
          difficulty_distribution: diffMatrix,
          topic_list: selectedTopics.length > 0 ? selectedTopics : undefined,
          points_per_question: perQuestionPoints,
        };
      } else {
        const count = selectedQuestionIds.length;
        const basePts = Number((10.0 / count).toFixed(2));
        payload.questions_list = selectedQuestionIds.map((qid, idx) => {
          const found =
            selectedQuestionMap[qid] ||
            bankQuestions.find((q) => q.id === qid);
          const pts =
            idx === count - 1
              ? Number((10.0 - basePts * (count - 1)).toFixed(2))
              : basePts;
          return {
            order: idx + 1,
            question_id: qid,
            points: pts,
            topic: found?.topic || "",
            question_type: found?.question_type || "",
          };
        });
      }

      const res = await api.createExam(payload);
      showToast(`Đã tạo đề thi ${res.exam_code}`, "success");
      router.push("/teacher/exams");
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.detail : "Không thể tạo đề thi";
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  };

  const availableTopics = SUBJECTS_TOPICS[subject] || [];

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-800">Tạo đề thi</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Tạo đề nhanh theo ma trận mức độ nhận thức hoặc tự chọn & sắp xếp câu hỏi từ ngân hàng (chuẩn thang điểm 10)
        </p>
      </div>

      {/* Chuyển đổi 2 chế độ */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200/80 shadow-2xs">
        <button
          type="button"
          onClick={() => setMode("auto")}
          className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
            mode === "auto"
              ? "bg-primary-600 text-white shadow-2xs"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          <Wand2 className="w-4 h-4 shrink-0" />
          Sinh tự động theo ma trận
        </button>
        <button
          type="button"
          onClick={() => setMode("manual")}
          className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
            mode === "manual"
              ? "bg-primary-600 text-white shadow-2xs"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          <ListChecks className="w-4 h-4 shrink-0" />
          Chọn câu hỏi thủ công
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Thông tin đề thi */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-800">
              1. Thông tin & Cài đặt đề thi
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
              Thang điểm chuẩn: 10.0 điểm
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Tên đề thi *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="VD: Kiểm tra Chuyên đề Cơ sở dữ liệu NoSQL"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Môn học *
              </label>
              <select
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setSelectedTopics([]);
                  setManualTopic("");
                  setBankPage(1);
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white outline-none focus:border-primary-500"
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
                Khối lớp *
              </label>
              <select
                value={grade}
                onChange={(e) => setGrade(Number(e.target.value) || 12)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white outline-none focus:border-primary-500"
              >
                <option value={10}>Khối 10</option>
                <option value={11}>Khối 11</option>
                <option value={12}>Khối 12</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Thời gian làm bài (phút) *
              </label>
              <input
                type="number"
                min={5}
                max={180}
                value={durationMinutes}
                onChange={(e) =>
                  setDurationMinutes(Number(e.target.value) || 45)
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Số lần thi tối đa
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={maxAttempts}
                onChange={(e) => setMaxAttempts(Number(e.target.value) || 1)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Trạng thái công bố
              </label>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as "PUBLISHED" | "DRAFT")
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white outline-none focus:border-primary-500"
              >
                <option value="PUBLISHED">Mở thi ngay</option>
                <option value="DRAFT">Lưu bản nháp</option>
              </select>
            </div>
          </div>

          {/* Lịch thi (schedule) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Thời gian mở đề *
              </label>
              <input
                type="datetime-local"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm bg-white outline-none focus:border-primary-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Thời gian đóng đề *
              </label>
              <input
                type="datetime-local"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm bg-white outline-none focus:border-primary-500"
              />
            </div>
          </div>

          {/* Tùy chọn settings */}
          <div className="flex flex-wrap items-center gap-6 pt-1 border-t border-slate-100">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-2">
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
                className="rounded text-primary-600 w-4 h-4"
              />
              Đảo ngẫu nhiên thứ tự câu hỏi khi thi
            </label>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-2">
              <input
                type="checkbox"
                checked={showScoreImmediately}
                onChange={(e) => setShowScoreImmediately(e.target.checked)}
                className="rounded text-primary-600 w-4 h-4"
              />
              Hiển thị điểm & lời giải ngay sau khi nộp bài
            </label>
          </div>
        </div>

        {/* Chế độ 1: Ma trận nhận thức */}
        {mode === "auto" ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-800">
                2. Cấu hình ma trận mức độ nhận thức
              </h2>
              <span className="px-3 py-1 rounded-full bg-primary-50 text-primary-800 text-xs font-bold">
                Tổng cộng: {totalMatrixQuestions} câu (~
                {totalMatrixQuestions > 0
                  ? (10 / totalMatrixQuestions).toFixed(2)
                  : "0.00"}{" "}
                điểm/câu)
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(Object.keys(DIFF_LABELS) as Difficulty[]).map((diff) => (
                <div
                  key={diff}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
                >
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${DIFF_BADGES[diff]}`}
                  >
                    {DIFF_LABELS[diff]}
                  </span>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Số lượng câu hỏi
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={diffMatrix[diff]}
                      onChange={(e) =>
                        setDiffMatrix({
                          ...diffMatrix,
                          [diff]: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm font-bold bg-white outline-none focus:border-primary-500"
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Lọc theo chuyên đề (tùy chọn) */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-2">
                Giới hạn chuyên đề (để trống để lấy tất cả chuyên đề môn {subject})
              </label>
              <div className="flex flex-wrap gap-2">
                {availableTopics.map((t) => {
                  const active = selectedTopics.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleTopic(t)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                        active
                          ? "bg-primary-50 text-primary-800 border-primary-300"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Chế độ 2: Chọn thủ công + Kéo thả thứ tự */
          <div className="space-y-4">
            {/* Ngăn danh sách câu đã chọn (Drag & Drop) */}
            {selectedQuestionIds.length > 0 && (
              <div className="bg-primary-50/40 rounded-2xl border border-primary-200/80 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-primary-900">
                      Danh sách câu hỏi đã chọn ({selectedQuestionIds.length} câu • Tổng 10.0 điểm)
                    </h3>
                    <p className="text-[11px] text-primary-700/80">
                      Kéo biểu tượng ⋮⋮ để sắp xếp thứ tự xuất hiện của câu hỏi trong đề thi
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedQuestionIds([])}
                    className="text-xs font-semibold text-rose-600 hover:underline shrink-0"
                  >
                    Xóa hết
                  </button>
                </div>

                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext
                    items={selectedQuestionIds}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                      {selectedQuestionIds.map((qid, idx) => {
                        const count = selectedQuestionIds.length;
                        const basePts = Number((10.0 / count).toFixed(2));
                        const pts =
                          idx === count - 1
                            ? Number((10.0 - basePts * (count - 1)).toFixed(2))
                            : basePts;
                        const qObj = selectedQuestionMap[qid];
                        return (
                          <SortableSelectedRow
                            key={qid}
                            id={qid}
                            index={idx}
                            points={pts}
                            question={qObj}
                            onPreview={() => qObj && setPreviewQuestion(qObj)}
                            onRemove={() =>
                              setSelectedQuestionIds((prev) =>
                                prev.filter((x) => x !== qid)
                              )
                            }
                          />
                        );
                      })}
                    </div>
                  </SortableContext>
                </DndContext>
              </div>
            )}

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-800">
                  2. Tìm & chọn câu hỏi từ ngân hàng ({bankTotal.toLocaleString("vi-VN")} câu phù hợp)
                </h2>
                <span className="text-xs text-slate-500">
                  Đã chọn: <strong className="text-primary-700">{selectedQuestionIds.length}</strong> câu
                </span>
              </div>

              {/* Bộ lọc câu hỏi trong chế độ thủ công */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQ}
                    onChange={(e) => setSearchQ(e.target.value)}
                    placeholder="Tìm mã hoặc nội dung..."
                    className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs outline-none focus:border-primary-500"
                  />
                </div>

                <select
                  value={manualTopic}
                  onChange={(e) => {
                    setManualTopic(e.target.value);
                    setBankPage(1);
                  }}
                  className="px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white outline-none focus:border-primary-500"
                >
                  <option value="">Tất cả chuyên đề ({subject})</option>
                  {availableTopics.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>

                <select
                  value={manualType}
                  onChange={(e) => {
                    setManualType(e.target.value);
                    setBankPage(1);
                  }}
                  className="px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white outline-none focus:border-primary-500"
                >
                  <option value="">Tất cả dạng câu hỏi</option>
                  {(Object.keys(TYPE_LABELS) as QuestionType[]).map((qt) => (
                    <option key={qt} value={qt}>
                      {TYPE_LABELS[qt]}
                    </option>
                  ))}
                </select>

                <select
                  value={manualDifficulty}
                  onChange={(e) => {
                    setManualDifficulty(e.target.value);
                    setBankPage(1);
                  }}
                  className="px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white outline-none focus:border-primary-500"
                >
                  <option value="">Tất cả độ khó</option>
                  {(Object.keys(DIFF_LABELS) as Difficulty[]).map((d) => (
                    <option key={d} value={d}>
                      {DIFF_LABELS[d]}
                    </option>
                  ))}
                </select>
              </div>

              {loadingQ ? (
                <p className="text-xs text-slate-400 py-8 text-center">
                  Đang tải câu hỏi...
                </p>
              ) : bankQuestions.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">
                  Không tìm thấy câu hỏi phù hợp với bộ lọc
                </p>
              ) : (
                <>
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {bankQuestions.map((q) => {
                      const isSelected = selectedQuestionIds.includes(q.id);
                      return (
                        <div
                          key={q.id}
                          onClick={() => toggleSelectQuestion(q)}
                          className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                            isSelected
                              ? "border-primary-500 bg-primary-50/40"
                              : "border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {}}
                            className="mt-1 rounded text-primary-600"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-1">
                              <span className="text-xs font-mono font-bold text-primary-700">
                                {q.id}
                              </span>
                              <span
                                className={`text-[11px] px-2 py-0.5 rounded-full border font-semibold ${
                                  TYPE_BADGES[q.question_type] ||
                                  "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {TYPE_LABELS[q.question_type]}
                              </span>
                              <span
                                className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
                                  DIFF_BADGES[q.difficulty]
                                }`}
                              >
                                {DIFF_LABELS[q.difficulty]}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                • Khối {q.grade} • {q.topic}
                              </span>
                              <QuestionMediaGallery
                                urls={q.media_urls}
                                compact
                              />
                            </div>
                            <div className="text-xs sm:text-sm text-slate-800 line-clamp-2">
                              <RichText text={q.content} inline />
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewQuestion(q);
                            }}
                            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-primary-600 hover:border-primary-200 shrink-0"
                            title="Xem trước các phương án & đáp án đúng"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Phân trang ngân hàng câu hỏi trong chế độ chọn thủ công */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span>
                      Trang <strong>{bankPage}</strong> / {bankPages} (
                      {bankTotal.toLocaleString("vi-VN")} câu)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={bankPage <= 1}
                        onClick={() => setBankPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                      >
                        Trước
                      </button>
                      <button
                        type="button"
                        disabled={bankPage >= bankPages}
                        onClick={() =>
                          setBankPage((p) => Math.min(bankPages, p + 1))
                        }
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                      >
                        Sau
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          <Link
            href="/teacher/exams"
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Hủy
          </Link>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs sm:text-sm font-semibold disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {loading ? "Đang tạo đề..." : "Lưu đề thi"}
          </button>
        </div>
      </form>

      {/* Modal Xem trước câu hỏi trước khi chọn vào đề */}
      {previewQuestion && (
        <div
          className="fixed inset-0 !m-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
          onClick={() => setPreviewQuestion(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-xl w-full max-h-[85vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="px-2.5 py-0.5 rounded-lg bg-primary-50 text-primary-800 font-mono font-bold text-xs">
                  {previewQuestion.id}
                </span>
                <span className="text-xs text-slate-500">
                  {previewQuestion.topic} • Khối {previewQuestion.grade}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewQuestion(null)}
                aria-label="Đóng"
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3 text-sm">
              <div className="font-medium text-slate-800 leading-relaxed">
                <RichText text={previewQuestion.content} />
              </div>
              <QuestionMediaGallery urls={previewQuestion.media_urls} />

              {previewQuestion.question_type === "MCQ_SINGLE" && (
                <div className="space-y-1.5">
                  {((previewQuestion.payload as McqPayload).options || []).map(
                    (opt) => {
                      const isAns =
                        opt.key ===
                        (previewQuestion.payload as McqPayload)
                          .correct_option_key;
                      return (
                        <div
                          key={opt.key}
                          className={`px-3 py-2 rounded-xl border text-xs ${
                            isAns
                              ? "bg-[#D1FAE5]/50 border-emerald-300 text-[#065F46] font-semibold"
                              : "bg-slate-50 border-slate-200 text-slate-700"
                          }`}
                        >
                          <strong>{opt.key}.</strong>{" "}
                          <RichText text={opt.text} inline />
                        </div>
                      );
                    }
                  )}
                </div>
              )}

              {previewQuestion.question_type === "TRUE_FALSE_GROUP" && (
                <div className="space-y-1.5">
                  {(
                    (previewQuestion.payload as TrueFalsePayload).statements ||
                    []
                  ).map((st) => (
                    <div
                      key={st.key}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs flex items-center justify-between gap-2"
                    >
                      <span>
                        <strong>{st.key})</strong>{" "}
                        <RichText text={st.text} inline />
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold shrink-0 ${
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

              {previewQuestion.question_type === "SHORT_ANSWER" && (
                <div className="p-3 rounded-xl bg-[#D1FAE5]/45 border border-emerald-200 text-xs text-[#065F46]">
                  <strong>Đáp án chấp nhận:</strong>{" "}
                  {(
                    (previewQuestion.payload as ShortAnswerPayload)
                      .accepted_answers || []
                  ).join(" | ")}
                </div>
              )}

              {previewQuestion.question_type === "MATCHING" && (
                <div className="space-y-1.5 text-xs">
                  {(
                    (previewQuestion.payload as MatchingPayload).left_items ||
                    []
                  ).map((l) => {
                    const mp = previewQuestion.payload as MatchingPayload;
                    const rk = mp.correct_mapping?.[l.key] || "";
                    const ro = (mp.right_items || []).find(
                      (r) => r.key === rk
                    );
                    return (
                      <div
                        key={l.key}
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                      >
                        <span>
                          <strong>{l.key}.</strong>{" "}
                          <RichText text={l.text} inline />
                        </span>
                        <span className="font-semibold text-[#065F46]">
                          → {rk}: <RichText text={ro?.text || ""} inline />
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  toggleSelectQuestion(previewQuestion);
                  setPreviewQuestion(null);
                }}
                className="px-4 py-1.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold"
              >
                {selectedQuestionIds.includes(previewQuestion.id)
                  ? "Bỏ chọn khỏi đề"
                  : "Chọn câu hỏi này"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
