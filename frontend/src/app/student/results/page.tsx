// frontend/src/app/student/results/page.tsx
"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import TopicRadar from "@/components/charts/TopicRadar";
import QuestionRenderer from "@/components/questions/QuestionRenderer";
import { SkeletonCard, SkeletonTable } from "@/components/Skeleton";
import {
  SUBJECTS_TOPICS,
  TYPE_LABELS,
  type Attempt,
  type Exam,
  type StudentProfileResponse,
  type QuestionType,
  type Question,
} from "@/lib/types";
import {
  Eye,
  Play,
  X,
  CheckCircle2,
  XCircle,
  MinusCircle,
  Lock,
} from "lucide-react";

function formatDuration(sec?: number): string {
  if (!sec || sec <= 0) return "—";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}p ${s}s`;
}

function formatResponsePreview(val: unknown): string {
  if (val === null || val === undefined || val === "") return "Chưa trả lời";
  if (typeof val === "string") return val;
  if (typeof val === "object") {
    return Object.entries(val as Record<string, unknown>)
      .map(([k, v]) => {
        if (typeof v === "boolean") return `${k}:${v ? "Đ" : "S"}`;
        return `${k}-${String(v)}`;
      })
      .join(", ");
  }
  return String(val);
}

function StudentResultsContent() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const searchParams = useSearchParams();
  const router = useRouter();

  const tabParam = searchParams.get("tab") === "profile" ? "profile" : "history";
  const examParam = searchParams.get("exam") || "";

  const [activeTab, setActiveTab] = useState<"history" | "profile">(tabParam);
  const [examFilter, setExamFilter] = useState<string>(examParam);

  useEffect(() => {
    setActiveTab(searchParams.get("tab") === "profile" ? "profile" : "history");
    setExamFilter(searchParams.get("exam") || "");
  }, [searchParams]);

  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [examMap, setExamMap] = useState<Record<string, Exam>>({});
  const [profileData, setProfileData] =
    useState<StudentProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedAttempt, setSelectedAttempt] = useState<Attempt | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [onlyWrongReview, setOnlyWrongReview] = useState(false);
  const [selectedTopicSubject, setSelectedTopicSubject] = useState<string>("");

  // Đóng Modal bằng phím Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && selectedAttempt) {
        setSelectedAttempt(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedAttempt]);

  const handleOpenAttemptDetail = async (att: Attempt) => {
    if (att.score_hidden) {
      showToast(
        "Giáo viên đã cấu hình ẩn điểm và đáp án cho tới khi kết thúc thời gian đóng đề",
        "info"
      );
      return;
    }
    setOnlyWrongReview(false);
    setSelectedAttempt(att);
    setLoadingDetail(true);
    try {
      const fullAtt = await api.getAttempt(att.id);
      setSelectedAttempt(fullAtt);
    } catch {
      // Giữ thông tin cơ bản nếu lỗi
    } finally {
      setLoadingDetail(false);
    }
  };

  const topicToSubjectMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    Object.entries(SUBJECTS_TOPICS).forEach(([subj, topics]) => {
      topics.forEach((t) => {
        map[t] = subj;
      });
    });
    return map;
  }, []);

  const fetchResults = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const [attList, prof, examsList] = await Promise.all([
        api.getMyAttempts(),
        api.getStudentProfile(user.id).catch(() => null),
        api.getExams().catch(() => [] as Exam[]),
      ]);
      setAttempts(attList);
      setProfileData(prof);
      const map: Record<string, Exam> = {};
      examsList.forEach((ex) => {
        map[ex.exam_code || ex.id] = ex;
      });
      setExamMap(map);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.detail
          : "Không thể tải lịch sử kết quả thi";
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [user?.id, showToast]);

  useEffect(() => {
    fetchResults();
  }, [fetchResults]);

  const submittedVisibleAttempts = attempts.filter(
    (a) =>
      (a.status === "SUBMITTED" || a.status === "GRADED") &&
      !a.score_hidden &&
      typeof a.total_score === "number"
  );
  const bestScore =
    submittedVisibleAttempts.length > 0
      ? Math.max(...submittedVisibleAttempts.map((a) => a.total_score ?? 0))
      : null;

  const displayedAttempts = examFilter
    ? attempts.filter((a) => a.exam_id === examFilter)
    : attempts;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-slate-800">
          {activeTab === "history" ? "Lịch sử làm bài" : "Hồ sơ năng lực"}
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          {activeTab === "history"
            ? "Tra cứu các bài thi đã thực hiện, xem lại đề thi, đáp án chuẩn và lời giải"
            : "Phân tích tỷ lệ làm đúng và thời gian phản hồi theo từng môn học, chuyên đề"}
        </p>
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
          <SkeletonTable rows={6} />
        </div>
      ) : activeTab === "history" ? (
        /* TAB 1: LỊCH SỬ LÀM BÀI */
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-800">
                Danh sách lượt thi ({displayedAttempts.length})
              </h2>
              {examFilter && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-primary-50 text-primary-700 text-xs font-semibold">
                  Đề: {examFilter}
                  <button
                    type="button"
                    onClick={() => {
                      setExamFilter("");
                      router.replace("/student/results");
                    }}
                    className="hover:text-primary-900"
                    title="Bỏ lọc theo đề"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              )}
            </div>
          </div>

          {displayedAttempts.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <p className="text-sm text-slate-500">
                Chưa có lượt làm bài nào
              </p>
              <Link
                href="/student/exams"
                className="inline-block text-xs font-semibold text-primary-600 hover:underline"
              >
                Chuyển đến Danh sách đề thi →
              </Link>
            </div>
          ) : (
            <>
              {/* Thẻ Lịch sử làm bài tối ưu trên Mobile (< md) */}
              <div className="md:hidden divide-y divide-slate-100">
                {displayedAttempts.map((att) => {
                  const isInProgress = att.status === "IN_PROGRESS";
                  const examInfo = examMap[att.exam_id];
                  const examTitle = examInfo?.title || "Đề kiểm tra đã lưu trữ";
                  const examSubtitle = examInfo?.subject
                    ? `${examInfo.subject}${
                        examInfo.grade ? ` • Khối ${examInfo.grade}` : ""
                      }`
                    : `Mã đề gốc: ${att.exam_id}`;

                  return (
                    <div key={att.id} className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2.5 py-0.5 rounded-lg bg-primary-50 text-primary-700 font-mono font-bold text-xs">
                            {att.exam_id}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                              isInProgress
                                ? "bg-[#FEF3C7] text-[#92400E]"
                                : "bg-[#D1FAE5] text-[#065F46]"
                            }`}
                          >
                            {isInProgress ? "Đang làm dở" : "Đã chấm điểm"}
                          </span>
                        </div>

                        {isInProgress ? (
                          <span className="text-xs text-slate-400">—</span>
                        ) : att.score_hidden ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-xs font-medium">
                            <Lock className="w-3 h-3" />
                            Chờ công bố
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 font-bold text-xs text-slate-800">
                            {(att.total_score ?? 0).toFixed(2)} / 10
                          </span>
                        )}
                      </div>

                      <div>
                        <p className="text-sm font-bold text-slate-800 leading-snug">
                          {examTitle}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {examSubtitle}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 text-xs text-slate-500">
                        <span>
                          {att.started_at
                            ? new Date(att.started_at).toLocaleString("vi-VN")
                            : "—"}{" "}
                          • {formatDuration(att.duration_sec)}
                        </span>

                        {isInProgress ? (
                          <Link
                            href={`/student/take-exam/${att.exam_id}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold shrink-0"
                          >
                            <Play className="w-3.5 h-3.5" />
                            Tiếp tục
                          </Link>
                        ) : att.score_hidden ? (
                          <span className="text-xs text-slate-400 shrink-0">
                            Đợi đóng đề
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenAttemptDetail(att)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shrink-0"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Xem bài làm
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bảng đầy đủ trên Tablet / Desktop (≥ md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full min-w-[780px] text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3.5 px-4 whitespace-nowrap">Mã đề</th>
                      <th className="py-3.5 px-4">Đề thi / Môn học</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Trạng thái</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Thời điểm bắt đầu</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Thời gian làm</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Điểm số</th>
                      <th className="py-3.5 px-4 text-right whitespace-nowrap">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {displayedAttempts.map((att) => {
                      const isInProgress = att.status === "IN_PROGRESS";
                      const examInfo = examMap[att.exam_id];
                      return (
                        <tr
                          key={att.id}
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          <td className="py-3.5 px-4 font-mono font-bold text-primary-700 whitespace-nowrap">
                            {att.exam_id}
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-slate-800 line-clamp-1">
                              {examInfo?.title || "Đề kiểm tra đã lưu trữ"}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {examInfo?.subject
                                ? `${examInfo.subject}${
                                    examInfo.grade
                                      ? ` • Khối ${examInfo.grade}`
                                      : ""
                                  }`
                                : "Đề thi đã xóa / lưu trữ"}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                isInProgress
                                  ? "bg-[#FEF3C7] text-[#92400E]"
                                  : "bg-[#D1FAE5] text-[#065F46]"
                              }`}
                            >
                              {isInProgress ? "Đang làm dở" : "Đã chấm điểm"}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                            {att.started_at
                              ? new Date(att.started_at).toLocaleString("vi-VN")
                              : "—"}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                            {formatDuration(att.duration_sec)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {isInProgress ? (
                              <span className="text-xs text-slate-400">—</span>
                            ) : att.score_hidden ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-xs font-medium">
                                <Lock className="w-3 h-3" />
                                Chờ công bố
                              </span>
                            ) : (
                              <span className="font-bold text-slate-800">
                                {(att.total_score ?? 0).toFixed(2)}{" "}
                                <span className="text-xs font-normal text-slate-400">
                                  / 10
                                </span>
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            {isInProgress ? (
                              <Link
                                href={`/student/take-exam/${att.exam_id}`}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold transition-colors"
                              >
                                <Play className="w-3.5 h-3.5" />
                                Tiếp tục
                              </Link>
                            ) : att.score_hidden ? (
                              <span className="text-xs text-slate-400">
                                Đợi đóng đề
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenAttemptDetail(att)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Xem bài làm
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : (
        /* TAB 2: HỒ SƠ NĂNG LỰC */
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
              <p className="text-xs text-slate-500">Số bài đã nộp</p>
              <p className="text-2xl font-bold text-slate-800 mt-1">
                {profileData?.overall?.total_exams ??
                  submittedVisibleAttempts.length}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
              <p className="text-xs text-slate-500">Điểm trung bình</p>
              <p className="text-2xl font-bold text-primary-700 mt-1">
                {profileData?.overall?.avg_score !== undefined
                  ? `${profileData.overall.avg_score} / 10`
                  : "—"}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
              <p className="text-xs text-slate-500">Điểm cao nhất</p>
              <p className="text-2xl font-bold text-[#065F46] mt-1">
                {bestScore !== null ? `${bestScore.toFixed(2)} / 10` : "—"}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
              <p className="text-xs text-slate-500">Chuyên đề đã đánh giá</p>
              <p className="text-2xl font-bold text-slate-800 mt-1">
                {profileData?.by_topic?.length ?? 0}
              </p>
            </div>
          </div>

          {profileData && profileData.by_topic.length > 0 ? (
            (() => {
              const subjectsInProfile = Array.from(
                new Set(
                  profileData.by_topic.map(
                    (t) => topicToSubjectMap[t.topic] || "Khác"
                  )
                )
              );
              const filteredTopics = selectedTopicSubject
                ? profileData.by_topic.filter(
                    (t) =>
                      (topicToSubjectMap[t.topic] || "Khác") ===
                      selectedTopicSubject
                  )
                : profileData.by_topic;

              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedTopicSubject("")}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                        selectedTopicSubject === ""
                          ? "bg-primary-600 text-white border-primary-600"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      Tất cả môn ({profileData.by_topic.length} chuyên đề)
                    </button>
                    {subjectsInProfile.map((subj) => (
                      <button
                        key={subj}
                        type="button"
                        onClick={() => setSelectedTopicSubject(subj)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                          selectedTopicSubject === subj
                            ? "bg-primary-600 text-white border-primary-600"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        {subj}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                    <div className="xl:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
                      <h2 className="text-sm font-bold text-slate-800 mb-2">
                        Biểu đồ năng lực
                        {selectedTopicSubject
                          ? ` — Môn ${selectedTopicSubject}`
                          : " tổng hợp"}
                      </h2>
                      <TopicRadar
                        data={filteredTopics}
                        groupBySubject={!selectedTopicSubject}
                      />
                    </div>

                    <div className="xl:col-span-6 bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs flex flex-col">
                      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                        <h2 className="text-sm font-bold text-slate-800">
                          Chi tiết độ chính xác theo chuyên đề
                        </h2>
                        <span className="text-xs text-slate-400">
                          Tổng:{" "}
                          {filteredTopics.reduce(
                            (acc, x) => acc + x.questions_answered,
                            0
                          )}{" "}
                          câu hỏi
                        </span>
                      </div>
                      <div className="overflow-x-auto max-h-[580px]">
                        <table className="w-full min-w-[540px] text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold uppercase text-slate-500">
                              <th className="py-3 px-4">Chuyên đề</th>
                              <th className="py-3 px-3 whitespace-nowrap">Môn học</th>
                              <th className="py-3 px-3 text-right whitespace-nowrap">Số câu</th>
                              <th className="py-3 px-3 text-right whitespace-nowrap">Câu đúng</th>
                              <th className="py-3 px-3 text-right whitespace-nowrap">Độ chính xác</th>
                              <th className="py-3 px-4 text-right whitespace-nowrap">TG TB</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-xs">
                            {filteredTopics.map((t, idx) => (
                              <tr key={idx} className="hover:bg-slate-50/70">
                                <td className="py-3 px-4 font-semibold text-slate-800">
                                  {t.topic}
                                </td>
                                <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                                  {topicToSubjectMap[t.topic] || "—"}
                                </td>
                                <td className="py-3 px-3 text-right text-slate-600 whitespace-nowrap">
                                  {t.questions_answered} câu
                                </td>
                                <td className="py-3 px-3 text-right text-slate-600 whitespace-nowrap">
                                  {t.correct_answers} câu
                                </td>
                                <td className="py-3 px-3 text-right whitespace-nowrap">
                                  <span
                                    className={`px-2 py-0.5 rounded-full font-bold ${
                                      t.accuracy_percent >= 70
                                        ? "bg-[#D1FAE5] text-[#065F46]"
                                        : t.accuracy_percent >= 40
                                        ? "bg-[#FEF3C7] text-[#92400E]"
                                        : "bg-[#FFE4E6] text-[#9F1239]"
                                    }`}
                                  >
                                    {t.accuracy_percent}%
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-right text-slate-500">
                                  {t.avg_time_sec}s
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-xs text-slate-400">
              Chưa có dữ liệu đánh giá năng lực. Hãy hoàn thành ít nhất 1 bài thi.
            </div>
          )}
        </div>
      )}

      {/* Modal Chi tiết bài làm (Hiển thị đầy đủ câu hỏi, tô màu đúng/sai & lọc câu sai) */}
      {selectedAttempt && (
        <div
          className="fixed inset-0 !m-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
          onClick={() => setSelectedAttempt(null)}
        >
          <div
            className="bg-[#F8FAFC] rounded-2xl border border-slate-200 shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-white border-b border-slate-200/80 px-4 sm:px-6 py-4 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-primary-50 text-primary-700 font-mono font-bold text-xs">
                    {selectedAttempt.exam_id}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#D1FAE5] text-[#065F46] font-bold text-xs">
                    {(selectedAttempt.total_score ?? 0).toFixed(2)} / 10 điểm
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <p className="text-xs text-slate-500">
                    Thời gian làm bài:{" "}
                    {formatDuration(selectedAttempt.duration_sec)} • Nộp lúc:{" "}
                    {selectedAttempt.submitted_at
                      ? new Date(selectedAttempt.submitted_at).toLocaleString(
                          "vi-VN"
                        )
                      : "—"}
                  </p>
                  {!loadingDetail &&
                    (selectedAttempt.answers || []).some(
                      (a) => !a.is_fully_correct
                    ) && (
                      <button
                        type="button"
                        onClick={() => setOnlyWrongReview((prev) => !prev)}
                        className={`px-3 py-1 rounded-xl text-xs font-semibold border transition-colors ${
                          onlyWrongReview
                            ? "bg-rose-600 text-white border-rose-600"
                            : "bg-[#FFE4E6]/60 text-[#9F1239] border-rose-200 hover:bg-[#FFE4E6]"
                        }`}
                      >
                        {onlyWrongReview
                          ? "Hiện tất cả câu"
                          : "Chỉ xem câu làm sai"}
                      </button>
                    )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedAttempt(null)}
                aria-label="Đóng"
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
              {loadingDetail ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  Đang tải nội dung câu hỏi và lời giải...
                </div>
              ) : (
                (selectedAttempt.answers || []).map((ans, idx) => {
                  if (onlyWrongReview && ans.is_fully_correct) return null;
                  if (ans.content && ans.payload) {
                    const qObj: Question = {
                      id: ans.question_id,
                      question_id: ans.question_id,
                      subject: ans.subject || "",
                      grade: 12,
                      topic: ans.topic || "",
                      difficulty: ans.difficulty || "NHAN_BIET",
                      question_type: ans.question_type,
                      content: ans.content,
                      media_urls: ans.media_urls,
                      explanation: ans.explanation,
                      payload: ans.payload as unknown as Question["payload"],
                    };
                    return (
                      <QuestionRenderer
                        key={ans.question_id || idx}
                        question={qObj}
                        index={idx + 1}
                        value={ans.user_response}
                        onChange={() => {}}
                        disabled={true}
                        answerResult={{
                          question_id: ans.question_id,
                          question_type: ans.question_type,
                          user_response: ans.user_response,
                          correct_answer: ans.correct_answer,
                          is_correct: !!ans.is_fully_correct,
                          score_earned: ans.score_earned ?? 0,
                          explanation: ans.explanation,
                        }}
                      />
                    );
                  }

                  const earned = ans.score_earned ?? 0;
                  const isFull = ans.is_fully_correct;
                  return (
                    <div
                      key={idx}
                      className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-primary-700 mr-2">
                          Câu {idx + 1} ({ans.question_id})
                        </span>
                        <span className="text-slate-500">
                          {TYPE_LABELS[ans.question_type as QuestionType] ||
                            ans.question_type}{" "}
                          • Đã trả lời: {formatResponsePreview(ans.user_response)}
                        </span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold ${
                          isFull
                            ? "bg-[#D1FAE5] text-[#065F46]"
                            : earned > 0
                            ? "bg-[#FEF3C7] text-[#92400E]"
                            : "bg-[#FFE4E6] text-[#9F1239]"
                        }`}
                      >
                        {isFull ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : earned > 0 ? (
                          <MinusCircle className="w-3 h-3" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        +{earned} điểm
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function StudentResultsPage() {
  return (
    <Suspense fallback={<SkeletonTable rows={6} />}>
      <StudentResultsContent />
    </Suspense>
  );
}
