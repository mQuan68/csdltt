// frontend/src/app/teacher/analytics/page.tsx
"use client";

import React, { useState, useEffect, useCallback, Suspense, useMemo } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { useToast } from "@/contexts/ToastContext";
import ScoreDistribution from "@/components/charts/ScoreDistribution";
import TopicRadar from "@/components/charts/TopicRadar";
import QuestionRenderer from "@/components/questions/QuestionRenderer";
import RichText from "@/components/RichText";
import { QuestionMediaGallery } from "@/components/QuestionMedia";
import { SkeletonCard, SkeletonTable } from "@/components/Skeleton";
import {
  SUBJECTS_TOPICS,
  DIFF_LABELS,
  DIFF_BADGES,
  TYPE_LABELS,
  TYPE_BADGES,
  type Exam,
  type ScoreDistributionResponse,
  type ItemAnalysis,
  type ItemDistractorDetailResponse,
  type StudentProfileResponse,
  type StudentSearchItem,
  type ExamAttemptRow,
  type Attempt,
  type Question,
  type McqPayload,
  type TrueFalsePayload,
  type ShortAnswerPayload,
  type MatchingPayload,
} from "@/lib/types";
import {
  Search,
  UserCheck,
  X,
  Eye,
  Download,
  Pencil,
  Loader2,
  ChevronDown,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

function formatDuration(sec?: number): string {
  if (!sec || sec <= 0) return "—";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}p ${s}s`;
}

function TeacherAnalyticsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { showToast } = useToast();

  const tabParam = searchParams.get("tab") === "student" ? "student" : "exam";
  const examQuery = searchParams.get("exam") || "";
  const studentQuery = searchParams.get("student") || "";

  const [activeTab, setActiveTab] = useState<"exam" | "student">(tabParam);

  // --- Dữ liệu Phân tích đề thi (Pipeline 1, Pipeline 2 & Danh sách bài nộp) ---
  const [exams, setExams] = useState<Exam[]>([]);
  const [selectedExamId, setSelectedExamId] = useState(examQuery);
  const [examSubjectFilter, setExamSubjectFilter] = useState("");
  const [examPickerSearch, setExamPickerSearch] = useState("");
  const [examDropdownOpen, setExamDropdownOpen] = useState(false);

  const [scoreDist, setScoreDist] =
    useState<ScoreDistributionResponse | null>(null);
  const [itemStats, setItemStats] = useState<ItemAnalysis[]>([]);
  const [loadingExamAnalytics, setLoadingExamAnalytics] = useState(false);

  // Modal Chi tiết câu hỏi & Phân tích phương án nhiễu (Distractor Analysis)
  const [selectedItemSummary, setSelectedItemSummary] =
    useState<ItemAnalysis | null>(null);
  const [itemDetailData, setItemDetailData] =
    useState<ItemDistractorDetailResponse | null>(null);
  const [loadingItemDetail, setLoadingItemDetail] = useState(false);

  // Danh sách học sinh đã nộp bài theo đề
  const [attemptRows, setAttemptRows] = useState<ExamAttemptRow[]>([]);
  const [attemptsTotal, setAttemptsTotal] = useState(0);
  const [attemptsPage, setAttemptsPage] = useState(1);
  const [attemptsPages, setAttemptsPages] = useState(1);
  const [attemptSearch, setAttemptSearch] = useState("");
  const [debouncedAttemptSearch, setDebouncedAttemptSearch] = useState("");
  const [uniqueStudentsOnly, setUniqueStudentsOnly] = useState(true);
  const [loadingAttemptRows, setLoadingAttemptRows] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Modal Xem bài thi chi tiết của học sinh ngay trên bảng điểm Giáo viên
  const [viewingAttempt, setViewingAttempt] = useState<Attempt | null>(null);
  const [loadingAttemptDetail, setLoadingAttemptDetail] = useState(false);
  const [onlyWrongInAttempt, setOnlyWrongInAttempt] = useState(false);

  // --- Dữ liệu Hồ sơ học sinh (Pipeline 3 + Tìm kiếm theo Tên / Lớp) ---
  const [studentSearchQuery, setStudentSearchQuery] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [availableClasses, setAvailableClasses] = useState<string[]>([]);
  const [studentSuggestions, setStudentSuggestions] = useState<
    StudentSearchItem[]
  >([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState(
    studentQuery || "ST000001"
  );
  const [studentProfile, setStudentProfile] =
    useState<StudentProfileResponse | null>(null);
  const [loadingStudent, setLoadingStudent] = useState(false);
  const [studentTopicSubject, setStudentTopicSubject] = useState("");

  useEffect(() => {
    const nextTab = searchParams.get("tab") === "student" ? "student" : "exam";
    setActiveTab(nextTab);
    const sParam = searchParams.get("student");
    if (sParam) {
      setSelectedStudentId(sParam);
    }
    const eParam = searchParams.get("exam");
    if (eParam) {
      setSelectedExamId(eParam);
    }
  }, [searchParams]);

  // Đóng Modal nhanh bằng phím Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (selectedItemSummary) {
          setSelectedItemSummary(null);
          setItemDetailData(null);
        } else if (viewingAttempt) {
          setViewingAttempt(null);
        } else if (examDropdownOpen) {
          setExamDropdownOpen(false);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedItemSummary, viewingAttempt, examDropdownOpen]);

  const topicToSubjectMap = useMemo(() => {
    const map: Record<string, string> = {};
    Object.entries(SUBJECTS_TOPICS).forEach(([subj, topics]) => {
      topics.forEach((t) => {
        map[t] = subj;
      });
    });
    return map;
  }, []);

  // Debounce tìm kiếm trong bảng điểm đề thi
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedAttemptSearch(attemptSearch.trim());
      setAttemptsPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [attemptSearch]);

  // Tải danh sách đề thi
  useEffect(() => {
    const loadExams = async () => {
      try {
        const list = await api.getExams();
        setExams(list);
        if (!selectedExamId && list.length > 0) {
          setSelectedExamId(list[0].id);
        }
      } catch {
        // Bỏ qua
      }
    };
    loadExams();
  }, [selectedExamId]);

  const selectedExamObj = useMemo(
    () => exams.find((x) => x.id === selectedExamId) || null,
    [exams, selectedExamId]
  );

  const filteredExamsForPicker = useMemo(() => {
    const kw = examPickerSearch.trim().toLowerCase();
    return exams.filter((ex) => {
      if (examSubjectFilter && ex.subject !== examSubjectFilter) return false;
      if (!kw) return true;
      return (
        ex.id.toLowerCase().includes(kw) ||
        ex.title.toLowerCase().includes(kw) ||
        ex.subject.toLowerCase().includes(kw)
      );
    });
  }, [exams, examSubjectFilter, examPickerSearch]);

  const handleChooseExam = (examCode: string) => {
    setSelectedExamId(examCode);
    setAttemptsPage(1);
    setExamDropdownOpen(false);
    setExamPickerSearch("");
    router.replace(`/teacher/analytics?exam=${encodeURIComponent(examCode)}`, {
      scroll: false,
    });
  };

  // Tải Pipeline 1 & Pipeline 2 khi chọn đề thi
  useEffect(() => {
    if (!selectedExamId || activeTab !== "exam") return;
    const loadAnalytics = async () => {
      setLoadingExamAnalytics(true);
      try {
        const [distRes, itemsRes] = await Promise.all([
          api.getScoreDistribution(selectedExamId),
          api.getItemAnalysis(selectedExamId, 50),
        ]);
        setScoreDist(distRes);
        setItemStats(itemsRes);
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.detail
            : "Không thể tải dữ liệu phân tích";
        showToast(msg, "error");
      } finally {
        setLoadingExamAnalytics(false);
      }
    };
    loadAnalytics();
  }, [selectedExamId, activeTab, showToast]);

  // Tải danh sách học sinh đã nộp bài theo đề thi
  useEffect(() => {
    if (!selectedExamId || activeTab !== "exam") return;
    const loadExamAttemptRows = async () => {
      setLoadingAttemptRows(true);
      try {
        const res = await api.getExamAttempts(selectedExamId, {
          search: debouncedAttemptSearch,
          page: attemptsPage,
          limit: 10,
          unique_students: uniqueStudentsOnly,
        });
        setAttemptRows(res.items);
        setAttemptsTotal(res.total);
        setAttemptsPages(res.pages);
      } catch {
        setAttemptRows([]);
      } finally {
        setLoadingAttemptRows(false);
      }
    };
    loadExamAttemptRows();
  }, [
    selectedExamId,
    activeTab,
    debouncedAttemptSearch,
    attemptsPage,
    uniqueStudentsOnly,
  ]);

  // Mở Modal Chi tiết câu hỏi & Phân tích phương án nhiễu
  const handleOpenItemDetail = async (item: ItemAnalysis) => {
    setSelectedItemSummary(item);
    setItemDetailData(null);
    setLoadingItemDetail(true);
    try {
      const detail = await api.getItemDistractorDetail(
        selectedExamId,
        item.question_id
      );
      setItemDetailData(detail);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.detail
          : "Không thể tải chi tiết phương án câu hỏi";
      showToast(msg, "error");
    } finally {
      setLoadingItemDetail(false);
    }
  };

  // Mở Modal Xem bài thi chi tiết của 1 học sinh
  const handleOpenStudentAttempt = async (row: ExamAttemptRow) => {
    setOnlyWrongInAttempt(false);
    setViewingAttempt({
      id: row.id,
      exam_id: selectedExamId,
      student_id: row.student_id,
      student_snapshot: {
        full_name: row.full_name,
        class_name: row.class_name,
      },
      status: "SUBMITTED",
      total_score: row.total_score,
      duration_sec: row.duration_sec,
      submitted_at: row.submitted_at,
      answers: [],
    });
    setLoadingAttemptDetail(true);
    try {
      const full = await api.getAttempt(row.id);
      setViewingAttempt(full);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.detail : "Không thể tải chi tiết bài thi";
      showToast(msg, "error");
    } finally {
      setLoadingAttemptDetail(false);
    }
  };

  // Xuất bảng điểm đề thi ra CSV (hỗ trợ tiếng Việt chuẩn UTF-8 BOM cho Excel)
  const handleExportCsv = async () => {
    if (!selectedExamId) return;
    setExportingCsv(true);
    try {
      const res = await api.getExamAttempts(selectedExamId, {
        search: debouncedAttemptSearch,
        page: 1,
        limit: 500,
        unique_students: uniqueStudentsOnly,
      });
      if (!res.items.length) {
        showToast("Không có dữ liệu bài nộp để xuất", "warning");
        return;
      }
      const escapeCsv = (val: unknown) => {
        const s = String(val ?? "").replace(/"/g, '""');
        return `"${s}"`;
      };
      const headers = [
        "Hạng",
        "Mã đề",
        "Mã học sinh",
        "Họ và tên",
        "Lớp",
        "Điểm số (thang 10)",
        "Thời gian làm (giây)",
        ...(uniqueStudentsOnly ? ["Số lượt nộp"] : []),
        "Thời điểm nộp",
      ];
      const lines = [
        headers.map(escapeCsv).join(","),
        ...res.items.map((r, idx) =>
          [
            idx + 1,
            selectedExamId,
            r.student_id,
            r.full_name,
            r.class_name || "",
            r.total_score.toFixed(2),
            r.duration_sec ?? 0,
            ...(uniqueStudentsOnly ? [r.attempt_count ?? 1] : []),
            r.submitted_at
              ? new Date(r.submitted_at).toLocaleString("vi-VN")
              : "",
          ]
            .map(escapeCsv)
            .join(",")
        ),
      ];
      const csvContent = "\uFEFF" + lines.join("\r\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Bang_diem_${selectedExamId}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast(`Đã xuất ${res.items.length} dòng điểm ra CSV`, "success");
    } catch {
      showToast("Không thể xuất bảng điểm CSV", "error");
    } finally {
      setExportingCsv(false);
    }
  };

  // Gợi ý học sinh theo Tên / Mã / Lớp (debounce 200ms)
  useEffect(() => {
    if (activeTab !== "student") return;
    const timer = setTimeout(async () => {
      try {
        const res = await api.searchStudents({
          q: studentSearchQuery,
          class_name: classFilter,
          limit: 50,
        });
        setStudentSuggestions(res.items);
        if (res.classes.length > 0 && availableClasses.length === 0) {
          setAvailableClasses(res.classes);
        }
      } catch {
        // Bỏ qua
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [activeTab, studentSearchQuery, classFilter, availableClasses.length]);

  // Tải Hồ sơ năng lực học sinh (Pipeline 3)
  const fetchStudentProfile = useCallback(
    async (sid: string) => {
      if (!sid.trim()) return;
      setLoadingStudent(true);
      try {
        const data = await api.getStudentProfile(sid.trim());
        setStudentProfile(data);
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.detail
            : `Không tìm thấy hồ sơ học sinh "${sid}"`;
        showToast(msg, "error");
        setStudentProfile(null);
      } finally {
        setLoadingStudent(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (activeTab === "student" && selectedStudentId) {
      fetchStudentProfile(selectedStudentId);
    }
  }, [activeTab, selectedStudentId, fetchStudentProfile]);

  const handleSelectStudent = (s: StudentSearchItem) => {
    setSelectedStudentId(s.student_id);
    setStudentSearchQuery(`${s.full_name} (${s.student_id})`);
    setStudentTopicSubject("");
    setShowDropdown(false);
  };

  const handleJumpToStudentProfile = (sid: string) => {
    setStudentTopicSubject("");
    setStudentSearchQuery("");
    setSelectedStudentId(sid);
    router.push(
      `/teacher/analytics?tab=student&student=${encodeURIComponent(sid)}`
    );
  };

  const summary = scoreDist?.summary || {};

  // Dữ liệu câu hỏi hiển thị trong Modal (ưu tiên từ itemDetailData, fallback sang selectedItemSummary)
  const modalQuestion: Question | null = useMemo(() => {
    if (itemDetailData?.question) return itemDetailData.question;
    if (!selectedItemSummary) return null;
    return {
      id: selectedItemSummary.question_id,
      question_id: selectedItemSummary.question_id,
      subject: selectedItemSummary.subject || "",
      grade: selectedItemSummary.grade || 12,
      topic: selectedItemSummary.topic,
      difficulty: selectedItemSummary.difficulty,
      question_type: selectedItemSummary.question_type,
      content: selectedItemSummary.content,
      media_urls: selectedItemSummary.media_urls,
      payload: selectedItemSummary.payload || {},
      explanation: selectedItemSummary.explanation,
      tags: selectedItemSummary.tags,
      dataset_source: selectedItemSummary.dataset_source,
    };
  }, [itemDetailData, selectedItemSummary]);

  return (
    <div className="space-y-5">
      {/* Header đồng bộ theo mục Sidebar */}
      <div>
        <h1 className="text-xl font-bold text-slate-800">
          {activeTab === "student" ? "Hồ sơ học sinh" : "Phân tích đề thi"}
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          {activeTab === "student"
            ? "Tra cứu học sinh theo họ tên, lớp học và theo dõi biểu đồ năng lực theo chuyên đề"
            : "Phổ điểm bài thi, danh sách thí sinh đã nộp bài và phân tích chi tiết các câu hỏi học sinh hay sai"}
        </p>
      </div>

      {/* MỤC 1: PHÂN TÍCH ĐỀ THI */}
      {activeTab === "exam" && (
        <div className="space-y-5">
          {/* Bộ chọn đề thi nâng cấp: Lọc môn + Tìm kiếm nhanh (Combobox) */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center gap-3">
            <span className="text-xs font-semibold text-slate-600 shrink-0">
              Đề thi phân tích:
            </span>

            <select
              value={examSubjectFilter}
              onChange={(e) => {
                const nextSubj = e.target.value;
                setExamSubjectFilter(nextSubj);
                if (nextSubj) {
                  const firstMatch = exams.find((x) => x.subject === nextSubj);
                  if (firstMatch && firstMatch.id !== selectedExamId) {
                    handleChooseExam(firstMatch.id);
                  }
                }
              }}
              className="px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm bg-white outline-none focus:border-primary-500 lg:w-44"
            >
              <option value="">Tất cả môn ({exams.length})</option>
              {Object.keys(SUBJECTS_TOPICS).map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>

            {/* Combobox chọn đề có ô tìm kiếm */}
            <div className="relative flex-1">
              <button
                type="button"
                onClick={() => setExamDropdownOpen((prev) => !prev)}
                className="w-full px-3.5 py-2 border border-slate-200 hover:border-primary-300 rounded-xl text-xs sm:text-sm bg-white flex items-center justify-between gap-2 text-left transition-colors"
              >
                <span className="truncate font-semibold text-slate-800">
                  {selectedExamObj
                    ? `[${selectedExamObj.id}] ${selectedExamObj.title} (${selectedExamObj.subject})`
                    : selectedExamId || "Chọn đề thi..."}
                </span>
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              {examDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setExamDropdownOpen(false)}
                  />
                  <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
                    <div className="p-2.5 border-b border-slate-100 relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        autoFocus
                        value={examPickerSearch}
                        onChange={(e) => setExamPickerSearch(e.target.value)}
                        placeholder="Gõ mã EXAM-2026-... hoặc tên đề thi để lọc nhanh..."
                        className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs outline-none focus:border-primary-500"
                      />
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                      {filteredExamsForPicker.length === 0 ? (
                        <p className="p-4 text-center text-xs text-slate-400">
                          Không tìm thấy đề thi phù hợp
                        </p>
                      ) : (
                        filteredExamsForPicker.map((ex) => {
                          const isSelected = ex.id === selectedExamId;
                          return (
                            <button
                              key={ex.id}
                              type="button"
                              onClick={() => handleChooseExam(ex.id)}
                              className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-slate-50 transition-colors ${
                                isSelected ? "bg-primary-50/70" : ""
                              }`}
                            >
                              <div className="min-w-0">
                                <span className="font-mono font-bold text-primary-700 mr-2">
                                  {ex.id}
                                </span>
                                <span className="font-semibold text-slate-800">
                                  {ex.title}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                                  {ex.subject}
                                </span>
                                {ex.stats_cache && (
                                  <span className="text-[11px] text-slate-400">
                                    {ex.stats_cache.attempt_count} lượt
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {loadingExamAnalytics ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <SkeletonCard rows={2} />
                <SkeletonCard rows={2} />
                <SkeletonCard rows={2} />
                <SkeletonCard rows={2} />
              </div>
              <SkeletonTable rows={5} />
            </div>
          ) : (
            <>
              {/* 4 Thẻ chỉ số tổng quan */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
                  <p className="text-xs text-slate-500">Tổng lượt nộp bài</p>
                  <p className="text-2xl font-bold text-slate-800 mt-1">
                    {(summary.total_students ?? 0).toLocaleString("vi-VN")}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
                  <p className="text-xs text-slate-500">Điểm trung bình</p>
                  <p className="text-2xl font-bold text-primary-600 mt-1">
                    {summary.avg_score ?? "—"} / 10
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
                  <p className="text-xs text-slate-500">Cao nhất / Thấp nhất</p>
                  <p className="text-2xl font-bold text-[#065F46] mt-1">
                    {summary.max_score ?? "—"} / {summary.min_score ?? "—"}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
                  <p className="text-xs text-slate-500">Độ lệch chuẩn (σ)</p>
                  <p className="text-2xl font-bold text-slate-800 mt-1">
                    {summary.std_dev ?? "—"}
                  </p>
                </div>
              </div>

              {/* Biểu đồ phổ điểm */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
                <h2 className="text-sm font-bold text-slate-800 mb-1">
                  Phổ điểm bài thi
                </h2>
                <p className="text-xs text-slate-500 mb-4">
                  Phân bố đầy đủ 10 khoảng điểm trên thang 10 (chạm hoặc di chuột vào cột để xem tỷ lệ % và thời gian làm trung bình)
                </p>
                <ScoreDistribution data={scoreDist?.distribution || []} />
              </div>

              {/* Bảng danh sách học sinh đã nộp bài theo đề thi */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-800">
                      Bảng xếp hạng & bài nộp (
                      {attemptsTotal.toLocaleString("vi-VN")}{" "}
                      {uniqueStudentsOnly ? "học sinh" : "lượt nộp"})
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {uniqueStudentsOnly
                        ? "Xếp hạng theo điểm cao nhất của từng học sinh (ưu tiên thời gian hoàn thành nhanh hơn)"
                        : "Hiển thị toàn bộ các lượt nộp bài theo điểm số giảm dần"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => {
                          setUniqueStudentsOnly(true);
                          setAttemptsPage(1);
                        }}
                        className={`px-2.5 py-1 rounded-lg transition-all ${
                          uniqueStudentsOnly
                            ? "bg-white text-primary-700 shadow-2xs"
                            : "text-slate-600 hover:text-slate-800"
                        }`}
                      >
                        Điểm cao nhất mỗi HS
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUniqueStudentsOnly(false);
                          setAttemptsPage(1);
                        }}
                        className={`px-2.5 py-1 rounded-lg transition-all ${
                          !uniqueStudentsOnly
                            ? "bg-white text-primary-700 shadow-2xs"
                            : "text-slate-600 hover:text-slate-800"
                        }`}
                      >
                        Tất cả lượt nộp
                      </button>
                    </div>

                    <div className="relative w-full sm:w-56">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={attemptSearch}
                        onChange={(e) => setAttemptSearch(e.target.value)}
                        placeholder="Tìm tên, mã HS hoặc lớp..."
                        className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs outline-none focus:border-primary-500"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={exportingCsv || attemptsTotal === 0}
                      onClick={handleExportCsv}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors disabled:opacity-40"
                      title="Tải bảng điểm ra file CSV (mở trực tiếp bằng Excel)"
                    >
                      <Download className="w-3.5 h-3.5 text-primary-600" />
                      {exportingCsv ? "Đang xuất..." : "Xuất CSV"}
                    </button>
                  </div>
                </div>

                {loadingAttemptRows ? (
                  <div className="p-5">
                    <SkeletonTable rows={5} />
                  </div>
                ) : attemptRows.length === 0 ? (
                  <p className="p-8 text-center text-xs text-slate-400">
                    Chưa có học sinh phù hợp nộp bài cho đề thi này
                  </p>
                ) : (
                  <>
                    {/* Thẻ Bảng điểm tối ưu trên Mobile (< md) */}
                    <div className="md:hidden divide-y divide-slate-100">
                      {attemptRows.map((row, idx) => {
                        const rank = (attemptsPage - 1) * 10 + idx + 1;
                        return (
                          <div key={row.id} className="p-4 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs font-bold">
                                    #{rank}
                                  </span>
                                  <span className="text-sm font-bold text-slate-800">
                                    {row.full_name}
                                  </span>
                                  {uniqueStudentsOnly &&
                                    (row.attempt_count ?? 1) > 1 && (
                                      <span className="px-1.5 py-0.5 rounded-md bg-primary-50 text-primary-700 text-[11px] font-semibold">
                                        {row.attempt_count} lượt
                                      </span>
                                    )}
                                </div>
                                <p className="text-xs text-slate-500 mt-1">
                                  <span className="font-mono font-bold text-primary-700">
                                    {row.student_id}
                                  </span>{" "}
                                  • Lớp {row.class_name || "—"} •{" "}
                                  {formatDuration(row.duration_sec)}
                                </p>
                              </div>

                              <span
                                className={`px-2.5 py-0.5 rounded-full text-xs font-bold shrink-0 ${
                                  row.total_score >= 8
                                    ? "bg-[#D1FAE5] text-[#065F46]"
                                    : row.total_score >= 5
                                    ? "bg-[#E0F2FE] text-[#075985]"
                                    : "bg-[#FFE4E6] text-[#9F1239]"
                                }`}
                              >
                                {row.total_score.toFixed(2)} / 10
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => handleOpenStudentAttempt(row)}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-primary-50 hover:text-primary-700 text-xs font-semibold text-slate-700"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Xem bài thi
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleJumpToStudentProfile(row.student_id)
                                }
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 hover:text-emerald-800 text-xs font-semibold text-slate-700"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                Hồ sơ năng lực
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Bảng đầy đủ trên Tablet / Desktop (≥ md) */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full min-w-[760px] text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold uppercase text-slate-500">
                            <th className="py-3 px-4 w-16 text-center whitespace-nowrap">
                              Hạng
                            </th>
                            <th className="py-3 px-4 w-32 whitespace-nowrap">
                              Mã HS
                            </th>
                            <th className="py-3 px-4">Họ và tên</th>
                            <th className="py-3 px-4 w-24 whitespace-nowrap">
                              Lớp
                            </th>
                            <th className="py-3 px-4 w-28 text-center whitespace-nowrap">
                              Điểm số
                            </th>
                            <th className="py-3 px-4 w-28 text-center whitespace-nowrap">
                              Thời gian
                            </th>
                            <th className="py-3 px-4 text-right whitespace-nowrap">
                              Thao tác
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                          {attemptRows.map((row, idx) => {
                            const rank = (attemptsPage - 1) * 10 + idx + 1;
                            return (
                              <tr
                                key={row.id}
                                className="hover:bg-slate-50/70 transition-colors"
                              >
                                <td className="py-3 px-4 text-center font-bold text-slate-500">
                                  #{rank}
                                </td>
                                <td className="py-3 px-4 font-mono font-bold text-primary-700 whitespace-nowrap">
                                  {row.student_id}
                                </td>
                                <td className="py-3 px-4 font-semibold text-slate-800">
                                  <span>{row.full_name}</span>
                                  {uniqueStudentsOnly &&
                                    (row.attempt_count ?? 1) > 1 && (
                                      <span className="ml-2 px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[11px] font-medium">
                                        {row.attempt_count} lượt
                                      </span>
                                    )}
                                </td>
                                <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                                  {row.class_name || "—"}
                                </td>
                                <td className="py-3 px-4 text-center whitespace-nowrap">
                                  <span
                                    className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                      row.total_score >= 8
                                        ? "bg-[#D1FAE5] text-[#065F46]"
                                        : row.total_score >= 5
                                        ? "bg-[#E0F2FE] text-[#075985]"
                                        : "bg-[#FFE4E6] text-[#9F1239]"
                                    }`}
                                  >
                                    {row.total_score.toFixed(2)} / 10
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-center text-xs text-slate-500 whitespace-nowrap">
                                  {formatDuration(row.duration_sec)}
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleOpenStudentAttempt(row)
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-primary-50 hover:text-primary-700 hover:border-primary-200 text-xs font-semibold text-slate-700 transition-colors"
                                      title="Xem chi tiết bài làm từng câu của học sinh này"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      Bài thi
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleJumpToStudentProfile(
                                          row.student_id
                                        )
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-200 text-xs font-semibold text-slate-700 transition-colors"
                                      title="Xem biểu đồ năng lực tổng hợp của học sinh"
                                    >
                                      <UserCheck className="w-3.5 h-3.5" />
                                      Năng lực
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="px-4 sm:px-5 py-3 bg-slate-50/50 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        Trang {attemptsPage} / {attemptsPages} (Tổng{" "}
                        {attemptsTotal.toLocaleString("vi-VN")}{" "}
                        {uniqueStudentsOnly ? "học sinh" : "lượt nộp"})
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={attemptsPage <= 1}
                          onClick={() =>
                            setAttemptsPage((p) => Math.max(1, p - 1))
                          }
                          className="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                        >
                          Trước
                        </button>
                        <button
                          type="button"
                          disabled={attemptsPage >= attemptsPages}
                          onClick={() =>
                            setAttemptsPage((p) =>
                              Math.min(attemptsPages, p + 1)
                            )
                          }
                          className="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                        >
                          Sau
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Bảng Phân tích câu hỏi khó (Item Analysis — Pipeline 2 + Click để xem chi tiết & phương án nhiễu) */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-800">
                      Phân tích chất lượng câu hỏi (Các câu học sinh hay sai nhất)
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Nhấn vào bất kỳ câu hỏi nào để xem đầy đủ đề bài, các phương án trả lời và tỷ lệ học sinh chọn từng phương án
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-primary-700 bg-primary-50 px-2.5 py-1 rounded-full border border-primary-100 self-start sm:self-auto shrink-0">
                    {itemStats.length} câu hỏi trong đề
                  </span>
                </div>

                {itemStats.length === 0 ? (
                  <p className="p-8 text-center text-xs text-slate-400">
                    Chưa có dữ liệu làm bài cho đề thi này
                  </p>
                ) : (
                  <>
                    {/* Thẻ Phân tích câu hỏi tối ưu trên Mobile (< md) */}
                    <div className="md:hidden divide-y divide-slate-100">
                      {itemStats.map((item) => {
                        const ratePct = Math.round(
                          (item.correct_rate || 0) * 100
                        );
                        return (
                          <div
                            key={item.question_id}
                            onClick={() => handleOpenItemDetail(item)}
                            className="p-4 space-y-2.5 hover:bg-primary-50/40 cursor-pointer transition-colors"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-xs font-bold text-primary-700">
                                  {item.question_id}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                    TYPE_BADGES[item.question_type] ||
                                    "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {TYPE_LABELS[item.question_type] ||
                                    item.question_type}
                                </span>
                                {item.difficulty && (
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                      DIFF_BADGES[item.difficulty] ||
                                      "bg-slate-100 text-slate-600"
                                    }`}
                                  >
                                    {DIFF_LABELS[item.difficulty] ||
                                      item.difficulty}
                                  </span>
                                )}
                              </div>
                              <span className="text-xs text-slate-500">
                                TB {Math.round(item.avg_time_sec || 0)}s
                              </span>
                            </div>

                            <div className="text-sm text-slate-800 line-clamp-3 leading-relaxed">
                              <RichText text={item.content || "—"} inline />
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] text-slate-400">
                                {item.topic}
                              </span>
                              <QuestionMediaGallery
                                urls={item.media_urls}
                                compact
                              />
                            </div>

                            <div className="flex items-center justify-between gap-3 pt-1">
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                <div className="w-24 h-2 rounded-full bg-slate-100 overflow-hidden shrink-0">
                                  <div
                                    className={`h-full rounded-full ${
                                      ratePct < 35
                                        ? "bg-rose-400"
                                        : ratePct < 65
                                        ? "bg-amber-400"
                                        : "bg-emerald-400"
                                    }`}
                                    style={{
                                      width: `${Math.min(100, ratePct)}%`,
                                    }}
                                  />
                                </div>
                                <span
                                  className={`text-xs font-bold ${
                                    ratePct < 35
                                      ? "text-[#9F1239]"
                                      : ratePct < 65
                                      ? "text-[#92400E]"
                                      : "text-[#065F46]"
                                  }`}
                                >
                                  Đúng {ratePct}%
                                </span>
                              </div>

                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-primary-200 bg-primary-50/50 text-primary-700 text-xs font-semibold shrink-0">
                                <Eye className="w-3.5 h-3.5" />
                                Xem chi tiết
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Bảng đầy đủ trên Tablet / Desktop (≥ md) */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full min-w-[780px] text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold uppercase text-slate-500">
                          <th className="py-3 px-4 w-28 whitespace-nowrap">
                            Mã câu
                          </th>
                          <th className="py-3 px-4">Nội dung</th>
                          <th className="py-3 px-4 text-center w-32 whitespace-nowrap">
                            Định dạng
                          </th>
                          <th className="py-3 px-4 text-center w-32 whitespace-nowrap">
                            Độ khó
                          </th>
                          <th className="py-3 px-4 text-center w-40 whitespace-nowrap">
                            Tỷ lệ đúng
                          </th>
                          <th className="py-3 px-4 text-right w-28 whitespace-nowrap">
                            TG trung bình
                          </th>
                          <th className="py-3 px-4 text-right w-28 whitespace-nowrap">
                            Chi tiết
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {itemStats.map((item) => {
                          const ratePct = Math.round(
                            (item.correct_rate || 0) * 100
                          );
                          return (
                            <tr
                              key={item.question_id}
                              onClick={() => handleOpenItemDetail(item)}
                              className="hover:bg-primary-50/40 cursor-pointer transition-colors group"
                            >
                              <td className="py-3 px-4 font-mono text-xs font-bold text-primary-700 whitespace-nowrap group-hover:underline">
                                {item.question_id}
                              </td>
                              <td className="py-3 px-4">
                                <div className="text-xs sm:text-sm text-slate-800 line-clamp-2 group-hover:text-primary-900">
                                  <RichText text={item.content || "—"} inline />
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                  <span className="text-[11px] text-slate-400">
                                    {item.topic}
                                  </span>
                                  <QuestionMediaGallery
                                    urls={item.media_urls}
                                    compact
                                  />
                                </div>
                              </td>
                              <td className="py-3 px-4 text-center text-xs text-slate-600 whitespace-nowrap">
                                {TYPE_LABELS[item.question_type] ||
                                  item.question_type}
                              </td>
                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                {item.difficulty && (
                                  <span
                                    className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${
                                      DIFF_BADGES[item.difficulty] ||
                                      "bg-slate-100 text-slate-600"
                                    }`}
                                  >
                                    {DIFF_LABELS[item.difficulty] ||
                                      item.difficulty}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                <div className="flex items-center justify-center gap-2">
                                  <div className="w-16 h-2 rounded-full bg-slate-100 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${
                                        ratePct < 35
                                          ? "bg-rose-400"
                                          : ratePct < 65
                                          ? "bg-amber-400"
                                          : "bg-emerald-400"
                                      }`}
                                      style={{
                                        width: `${Math.min(100, ratePct)}%`,
                                      }}
                                    />
                                  </div>
                                  <span
                                    className={`text-xs font-bold ${
                                      ratePct < 35
                                        ? "text-[#9F1239]"
                                        : ratePct < 65
                                        ? "text-[#92400E]"
                                        : "text-[#065F46]"
                                    }`}
                                  >
                                    {ratePct}%
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 px-4 text-right text-xs text-slate-500 whitespace-nowrap">
                                {Math.round(item.avg_time_sec || 0)}s
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenItemDetail(item);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white group-hover:border-primary-300 group-hover:text-primary-700 text-xs font-semibold text-slate-600 transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  Xem
                                </button>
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
            </>
          )}
        </div>
      )}

      {/* MỤC 2: HỒ SƠ HỌC SINH (Tìm kiếm theo Tên / Lớp + Biểu đồ năng lực) */}
      {activeTab === "student" && (
        <div className="space-y-5">
          {/* Thanh tìm kiếm gợi ý tự động theo Tên / Mã / Lớp */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={studentSearchQuery}
                onFocus={() => setShowDropdown(true)}
                onBlur={() => setTimeout(() => setShowDropdown(false), 200)}
                onChange={(e) => {
                  setStudentSearchQuery(e.target.value);
                  setShowDropdown(true);
                }}
                placeholder="Gõ tên học sinh (VD: Nguyễn Văn) hoặc mã ST000001..."
                className="w-full pl-10 pr-9 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none focus:border-primary-500"
              />

              {studentSearchQuery && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setStudentSearchQuery("");
                    setShowDropdown(true);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors"
                  title="Xóa nội dung tìm kiếm"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Danh sách gợi ý tự động */}
              {showDropdown && (
                <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white rounded-2xl border border-slate-200 shadow-xl max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {studentSuggestions.length > 0 ? (
                    studentSuggestions.map((s) => {
                      const isCurrent = s.student_id === selectedStudentId;
                      return (
                        <button
                          key={s.student_id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectStudent(s);
                          }}
                          className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm hover:bg-slate-50 transition-colors ${
                            isCurrent ? "bg-primary-50/70" : ""
                          }`}
                        >
                          <div>
                            <span className="font-semibold text-slate-800">
                              {s.full_name}
                            </span>
                            <span className="ml-2 font-mono text-xs text-primary-700 font-bold">
                              {s.student_id}
                            </span>
                          </div>
                          {s.class_name && (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-medium shrink-0">
                              Lớp {s.class_name}
                            </span>
                          )}
                        </button>
                      );
                    })
                  ) : (
                    <div className="p-4 text-center text-xs text-slate-400">
                      {classFilter
                        ? `Không tìm thấy học sinh nào thuộc lớp ${classFilter}`
                        : "Không tìm thấy học sinh phù hợp"}
                    </div>
                  )}
                </div>
              )}
            </div>

            <select
              value={classFilter}
              onChange={(e) => {
                const nextClass = e.target.value;
                setClassFilter(nextClass);
                setStudentSearchQuery("");
                setShowDropdown(true);
              }}
              className="px-3.5 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm bg-white outline-none focus:border-primary-500 sm:w-44 font-medium text-slate-700"
            >
              <option value="">Tất cả các lớp</option>
              {availableClasses.map((cls) => (
                <option key={cls} value={cls}>
                  Lớp {cls}
                </option>
              ))}
            </select>

            {studentProfile && (
              <div className="px-3.5 py-2 rounded-xl bg-primary-50/70 border border-primary-100 text-xs text-primary-900 font-semibold flex items-center gap-2 shrink-0">
                <span>Đang xem:</span>
                <span>
                  {studentProfile.full_name} ({studentProfile.student_id})
                </span>
              </div>
            )}
          </div>

          {loadingStudent ? (
            <SkeletonTable rows={5} />
          ) : (
            studentProfile &&
            (() => {
              const profileSubjects = Array.from(
                new Set(
                  studentProfile.by_topic.map(
                    (t) => topicToSubjectMap[t.topic] || "Khác"
                  )
                )
              );
              const filteredBySubj = studentTopicSubject
                ? studentProfile.by_topic.filter(
                    (t) =>
                      (topicToSubjectMap[t.topic] || "Khác") ===
                      studentTopicSubject
                  )
                : studentProfile.by_topic;

              return (
                <div className="space-y-3">
                  {/* Bộ lọc theo Môn học cho Hồ sơ năng lực */}
                  {studentProfile.by_topic.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setStudentTopicSubject("")}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                          studentTopicSubject === ""
                            ? "bg-primary-600 text-white border-primary-600"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        Tất cả môn ({studentProfile.by_topic.length} chuyên đề)
                      </button>
                      {profileSubjects.map((subj) => (
                        <button
                          key={subj}
                          type="button"
                          onClick={() => setStudentTopicSubject(subj)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                            studentTopicSubject === subj
                              ? "bg-primary-600 text-white border-primary-600"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          {subj}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                    <div className="xl:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <h3 className="text-sm font-bold text-slate-800">
                          {studentProfile.full_name} (
                          {studentProfile.student_id})
                        </h3>
                        {studentProfile.profile?.class_name && (
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
                            Lớp {studentProfile.profile.class_name}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mb-2">
                        Số bài đã nộp:{" "}
                        <strong>
                          {studentProfile.overall.total_exams ?? 0}
                        </strong>{" "}
                        • Điểm TB:{" "}
                        <strong className="text-primary-600">
                          {studentProfile.overall.avg_score ?? 0} / 10
                        </strong>
                      </p>
                      <TopicRadar
                        data={filteredBySubj}
                        groupBySubject={!studentTopicSubject}
                      />
                    </div>

                    <div className="xl:col-span-6 bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden flex flex-col">
                      <div className="p-4 border-b border-slate-200/80 flex items-center justify-between">
                        <h3 className="text-sm font-bold text-slate-800">
                          Chi tiết độ chính xác theo chuyên đề
                        </h3>
                        <span className="text-xs text-slate-400">
                          Tổng:{" "}
                          {filteredBySubj.reduce(
                            (acc, x) => acc + x.questions_answered,
                            0
                          )}{" "}
                          câu hỏi
                        </span>
                      </div>
                      <div className="overflow-x-auto max-h-[580px]">
                        <table className="w-full min-w-[540px] text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold uppercase text-slate-500">
                              <th className="py-3 px-4">Chuyên đề</th>
                              <th className="py-3 px-3">Môn học</th>
                              <th className="py-3 px-3 text-right whitespace-nowrap">
                                Số câu
                              </th>
                              <th className="py-3 px-3 text-right whitespace-nowrap">
                                Câu đúng
                              </th>
                              <th className="py-3 px-3 text-center whitespace-nowrap">
                                Tỷ lệ đúng
                              </th>
                              <th className="py-3 px-4 text-right whitespace-nowrap">
                                TG TB
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredBySubj.map((t) => (
                              <tr key={t.topic} className="hover:bg-slate-50/70">
                                <td className="py-3 px-4 font-semibold text-slate-800">
                                  {t.topic}
                                </td>
                                <td className="py-3 px-3 text-slate-500">
                                  {topicToSubjectMap[t.topic] || "—"}
                                </td>
                                <td className="py-3 px-3 text-right text-slate-600 whitespace-nowrap">
                                  {t.questions_answered} câu
                                </td>
                                <td className="py-3 px-3 text-right text-slate-600 whitespace-nowrap">
                                  {t.correct_answers} câu
                                </td>
                                <td className="py-3 px-3 text-center whitespace-nowrap">
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                      t.accuracy_percent >= 70
                                        ? "bg-[#D1FAE5] text-[#065F46]"
                                        : t.accuracy_percent >= 50
                                        ? "bg-[#FEF3C7] text-[#92400E]"
                                        : "bg-[#FFE4E6] text-[#9F1239]"
                                    }`}
                                  >
                                    {t.accuracy_percent}%
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-right text-slate-500 whitespace-nowrap">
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
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 1: CHI TIẾT CÂU HỎI HAY SAI & PHÂN TÍCH PHƯƠNG ÁN NHIỄU         */}
      {/* ===================================================================== */}
      {selectedItemSummary && modalQuestion && (
        <div
          className="fixed inset-0 !m-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
          onClick={() => {
            setSelectedItemSummary(null);
            setItemDetailData(null);
          }}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Modal */}
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200/80 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-primary-50 text-primary-800 font-mono font-bold text-xs border border-primary-100">
                    {modalQuestion.id}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                      TYPE_BADGES[modalQuestion.question_type] ||
                      "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {TYPE_LABELS[modalQuestion.question_type]}
                  </span>
                  {modalQuestion.difficulty && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        DIFF_BADGES[modalQuestion.difficulty] ||
                        "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {DIFF_LABELS[modalQuestion.difficulty]}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {modalQuestion.subject || selectedExamObj?.subject || "—"} •{" "}
                  {modalQuestion.topic} • Khối {modalQuestion.grade || 12} (Đề{" "}
                  <span className="font-mono font-semibold text-slate-700">
                    {selectedExamId}
                  </span>
                  )
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Link
                  href={`/teacher/questions?edit=${encodeURIComponent(
                    modalQuestion.id
                  )}`}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-amber-50 hover:border-amber-200 hover:text-amber-800 text-xs font-semibold text-slate-700 transition-colors"
                  title="Mở câu hỏi này trong Ngân hàng đề để chỉnh sửa"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sửa câu hỏi</span>
                  <span className="sm:hidden">Sửa</span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedItemSummary(null);
                    setItemDetailData(null);
                  }}
                  aria-label="Đóng"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Nội dung cuộn */}
            <div className="px-4 sm:px-6 py-4 sm:py-5 overflow-y-auto space-y-5 flex-1">
              {/* 4 Thẻ chỉ số nhanh của câu hỏi trong đề */}
              {(() => {
                const s = itemDetailData?.summary;
                const totalAtt =
                  s?.total_attempts ?? selectedItemSummary.total_attempts ?? 0;
                const correctCnt =
                  s?.correct_count ?? selectedItemSummary.correct_count ?? 0;
                const ratePct = Math.round(
                  ((s?.correct_rate ?? selectedItemSummary.correct_rate) || 0) *
                    100
                );
                const partialCnt = s?.partial_count ?? 0;
                const wrongOrBlank = Math.max(
                  0,
                  totalAtt - correctCnt - partialCnt
                );
                const avgSec = Math.round(
                  s?.avg_time_sec ?? selectedItemSummary.avg_time_sec ?? 0
                );

                return (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                      <p className="text-[11px] text-slate-500">Lượt trả lời</p>
                      <p className="text-lg font-bold text-slate-800 mt-0.5">
                        {totalAtt} lượt
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#D1FAE5]/45 border border-emerald-200">
                      <p className="text-[11px] text-[#065F46]">
                        Đúng hoàn toàn
                      </p>
                      <p className="text-lg font-bold text-[#065F46] mt-0.5">
                        {correctCnt} ({ratePct}%)
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#FFE4E6]/45 border border-rose-200">
                      <p className="text-[11px] text-[#9F1239]">
                        {partialCnt > 0 ? "Đúng 1 phần / Sai" : "Trả lời sai"}
                      </p>
                      <p className="text-lg font-bold text-[#9F1239] mt-0.5">
                        {partialCnt > 0
                          ? `${partialCnt} / ${wrongOrBlank}`
                          : `${wrongOrBlank} lượt`}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                      <p className="text-[11px] text-slate-500">
                        TG suy nghĩ TB
                      </p>
                      <p className="text-lg font-bold text-slate-800 mt-0.5">
                        {avgSec} giây
                      </p>
                    </div>
                  </div>
                );
              })()}

              {/* Nội dung đề bài & Hình ảnh minh họa */}
              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Nội dung câu hỏi
                </p>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-sm text-slate-800 font-medium leading-relaxed">
                  <RichText text={modalQuestion.content} />
                </div>
                <QuestionMediaGallery urls={modalQuestion.media_urls} />
              </div>

              {/* Các phương án & Thống kê tỷ lệ chọn từng phương án (Distractor Breakdown) */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Phương án trả lời & Phân bố lựa chọn của học sinh
                  </p>
                  {loadingItemDetail && (
                    <span className="inline-flex items-center gap-1 text-xs text-primary-600 font-medium">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Đang tính tỷ lệ chọn...
                    </span>
                  )}
                </div>

                {/* 1. MCQ_SINGLE */}
                {modalQuestion.question_type === "MCQ_SINGLE" && (() => {
                  const mcqPayload = modalQuestion.payload as McqPayload;
                  const optStats = itemDetailData?.breakdown?.options;
                  const optionsToRender = optStats
                    ? optStats
                    : (mcqPayload.options || []).map((o) => ({
                        key: o.key,
                        text: o.text,
                        is_correct: o.key === mcqPayload.correct_option_key,
                        selected_count: 0,
                        selected_pct: 0,
                      }));

                  return (
                    <div className="space-y-2.5">
                      {optionsToRender.map((opt) => {
                        const isHighTrap =
                          !opt.is_correct && opt.selected_pct >= 25;
                        return (
                          <div
                            key={opt.key}
                            className={`p-3.5 rounded-xl border space-y-2 ${
                              opt.is_correct
                                ? "bg-[#D1FAE5]/45 border-emerald-300"
                                : isHighTrap
                                ? "bg-[#FFE4E6]/35 border-rose-300"
                                : "bg-white border-slate-200"
                            }`}
                          >
                            <div className="flex items-start gap-2.5 text-sm">
                              <span
                                className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                                  opt.is_correct
                                    ? "bg-[#065F46] text-white"
                                    : isHighTrap
                                    ? "bg-[#9F1239] text-white"
                                    : "bg-slate-100 text-slate-700"
                                }`}
                              >
                                {opt.key}
                              </span>
                              <div
                                className={`flex-1 min-w-0 break-words leading-relaxed ${
                                  opt.is_correct
                                    ? "font-semibold text-[#065F46]"
                                    : "text-slate-800"
                                }`}
                              >
                                <RichText text={opt.text} inline />
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pl-8">
                              <div>
                                {opt.is_correct ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#D1FAE5] text-[#065F46] text-[11px] font-bold">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Đáp án đúng
                                  </span>
                                ) : isHighTrap ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFE4E6] text-[#9F1239] text-[11px] font-bold">
                                    <AlertCircle className="w-3 h-3" />
                                    Hay nhầm
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-slate-400 font-medium">
                                    Phương án nhiễu
                                  </span>
                                )}
                              </div>

                              {optStats && (
                                <span className="text-xs font-mono font-bold text-slate-700">
                                  {opt.selected_count} lượt ({opt.selected_pct}%)
                                </span>
                              )}
                            </div>

                            {optStats && (
                              <div className="pl-8">
                                <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${
                                      opt.is_correct
                                        ? "bg-emerald-500"
                                        : isHighTrap
                                        ? "bg-rose-500"
                                        : "bg-slate-400"
                                    }`}
                                    style={{
                                      width: `${Math.min(100, opt.selected_pct)}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {itemDetailData?.summary &&
                        itemDetailData.summary.unanswered_count > 0 && (
                          <p className="text-xs text-slate-500 pl-1">
                            • Bỏ trống không chọn:{" "}
                            <strong>
                              {itemDetailData.summary.unanswered_count} lượt (
                              {itemDetailData.breakdown.unanswered_pct ?? 0}%)
                            </strong>
                          </p>
                        )}
                    </div>
                  );
                })()}

                {/* 2. TRUE_FALSE_GROUP */}
                {modalQuestion.question_type === "TRUE_FALSE_GROUP" && (() => {
                  const tfPayload = modalQuestion.payload as TrueFalsePayload;
                  const stmtStats = itemDetailData?.breakdown?.statements;
                  const dist =
                    itemDetailData?.breakdown?.correct_count_distribution;
                  const listToRender = stmtStats
                    ? stmtStats
                    : (tfPayload.statements || []).map((s) => ({
                        key: s.key,
                        text: s.text,
                        is_true: !!s.is_true,
                        chose_true_count: 0,
                        chose_false_count: 0,
                        blank_count: 0,
                        correct_count: 0,
                        correct_pct: 0,
                      }));

                  return (
                    <div className="space-y-3">
                      {dist && (
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-slate-600">
                            Mức độ hoàn thành 4 ý:
                          </span>
                          {["4", "3", "2", "1", "0"].map((k) => (
                            <span
                              key={k}
                              className={`px-2.5 py-0.5 rounded-full font-semibold ${
                                k === "4"
                                  ? "bg-[#D1FAE5] text-[#065F46]"
                                  : k === "0"
                                  ? "bg-[#FFE4E6] text-[#9F1239]"
                                  : "bg-white border border-slate-200 text-slate-700"
                              }`}
                            >
                              Đúng {k}/4 ý: {dist[k] ?? 0} HS
                            </span>
                          ))}
                        </div>
                      )}

                      {listToRender.map((st) => (
                        <div
                          key={st.key}
                          className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                            <div className="text-sm text-slate-800 min-w-0 break-words leading-relaxed">
                              <strong className="text-primary-700 mr-1.5">
                                {st.key})
                              </strong>
                              <RichText text={st.text} inline />
                            </div>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-bold shrink-0 self-start ${
                                st.is_true
                                  ? "bg-[#D1FAE5] text-[#065F46]"
                                  : "bg-[#FFE4E6] text-[#9F1239]"
                              }`}
                            >
                              Đáp án: {st.is_true ? "Đúng" : "Sai"}
                            </span>
                          </div>

                          {stmtStats && (
                            <div className="space-y-1.5 pt-1">
                              <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 gap-2">
                                <span>
                                  Chọn Đúng:{" "}
                                  <strong className="text-slate-700">
                                    {st.chose_true_count}
                                  </strong>{" "}
                                  • Chọn Sai:{" "}
                                  <strong className="text-slate-700">
                                    {st.chose_false_count}
                                  </strong>
                                  {st.blank_count > 0
                                    ? ` • Bỏ trống: ${st.blank_count}`
                                    : ""}
                                </span>
                                <span
                                  className={`font-bold ${
                                    st.correct_pct < 45
                                      ? "text-[#9F1239]"
                                      : st.correct_pct < 70
                                      ? "text-[#92400E]"
                                      : "text-[#065F46]"
                                  }`}
                                >
                                  Làm đúng ý này: {st.correct_pct}%
                                </span>
                              </div>
                              <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    st.correct_pct < 45
                                      ? "bg-rose-400"
                                      : st.correct_pct < 70
                                      ? "bg-amber-400"
                                      : "bg-emerald-500"
                                  }`}
                                  style={{
                                    width: `${Math.min(100, st.correct_pct)}%`,
                                  }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })()}

                {/* 3. MATCHING */}
                {modalQuestion.question_type === "MATCHING" && (() => {
                  const mPayload = modalQuestion.payload as MatchingPayload;
                  const pairStats = itemDetailData?.breakdown?.pairs;
                  const pairsToRender = pairStats
                    ? pairStats
                    : (mPayload.left_items || []).map((l) => {
                        const rk = mPayload.correct_mapping?.[l.key] || "";
                        const ro = (mPayload.right_items || []).find(
                          (r) => r.key === rk
                        );
                        return {
                          left_key: l.key,
                          left_text: l.text,
                          expected_right_key: rk,
                          expected_right_text: ro?.text || "",
                          correct_count: 0,
                          correct_pct: 0,
                          top_wrong_key: null,
                          top_wrong_count: 0,
                        };
                      });

                  return (
                    <div className="space-y-2.5">
                      {pairsToRender.map((p) => (
                        <div
                          key={p.left_key}
                          className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                            <div>
                              <span className="font-bold text-primary-700 mr-1.5">
                                {p.left_key}.
                              </span>
                              <span className="text-slate-800">
                                <RichText text={p.left_text} inline />
                              </span>
                            </div>
                            <span className="px-2.5 py-1 rounded-lg bg-[#D1FAE5] text-[#065F46] text-xs font-semibold shrink-0">
                              → {p.expected_right_key}:{" "}
                              <RichText text={p.expected_right_text} inline />
                            </span>
                          </div>

                          {pairStats && (
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-1 border-t border-slate-100">
                              <span>
                                Ghép đúng cặp này:{" "}
                                <strong className="text-[#065F46]">
                                  {p.correct_count} lượt ({p.correct_pct}%)
                                </strong>
                              </span>
                              {p.top_wrong_key && (
                                <span className="text-[#9F1239]">
                                  Hay ghép nhầm sang{" "}
                                  <strong>{p.top_wrong_key}</strong> (
                                  {p.top_wrong_count} lượt)
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })()}

                {/* 4. SHORT_ANSWER */}
                {modalQuestion.question_type === "SHORT_ANSWER" && (() => {
                  const saPayload = modalQuestion.payload as ShortAnswerPayload;
                  const accepted =
                    itemDetailData?.breakdown?.accepted_answers ||
                    saPayload.accepted_answers ||
                    [];
                  const wrongList =
                    itemDetailData?.breakdown?.top_wrong_answers || [];

                  return (
                    <div className="space-y-3">
                      <div className="p-3.5 rounded-xl border border-emerald-200 bg-[#D1FAE5]/45 text-sm text-[#065F46]">
                        <strong>Đáp án chuẩn được chấp nhận:</strong>{" "}
                        <span className="font-mono font-bold">
                          {accepted.join("  |  ") || "—"}
                        </span>
                      </div>

                      {wrongList.length > 0 && (
                        <div className="p-3.5 rounded-xl border border-rose-200 bg-[#FFE4E6]/30 space-y-1.5">
                          <p className="text-xs font-bold text-[#9F1239]">
                            Các câu trả lời sai phổ biến nhất của học sinh:
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {wrongList.map((w, i) => (
                              <span
                                key={i}
                                className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-xs font-mono text-slate-700"
                              >
                                &ldquo;{w.answer}&rdquo; ({w.count} lượt)
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Giải thích chi tiết & Nguồn tham chiếu */}
              {modalQuestion.explanation && (
                <div className="p-4 rounded-xl bg-primary-50/60 border border-primary-100 text-xs sm:text-sm text-slate-700 leading-relaxed">
                  <strong className="text-primary-800">
                    Lời giải / Hướng dẫn chấm:
                  </strong>{" "}
                  <RichText text={modalQuestion.explanation} inline />
                </div>
              )}

              {modalQuestion.dataset_source?.reference_url && (
                <div className="text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                  <span className="break-all">
                    Nguồn tham chiếu ({modalQuestion.dataset_source.code}):{" "}
                    <a
                      href={modalQuestion.dataset_source.reference_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary-600 hover:underline break-all"
                    >
                      {modalQuestion.dataset_source.reference_url}
                    </a>
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: XEM BÀI LÀM CHI TIẾT CỦA TỪNG HỌC SINH TRÊN BẢNG ĐIỂM       */}
      {/* ===================================================================== */}
      {viewingAttempt && (
        <div
          className="fixed inset-0 !m-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
          onClick={() => setViewingAttempt(null)}
        >
          <div
            className="bg-[#F8FAFC] rounded-2xl border border-slate-200 shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-white border-b border-slate-200/80 px-4 sm:px-6 py-4 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-primary-50 text-primary-700 font-mono font-bold text-xs">
                    {viewingAttempt.student_id}
                  </span>
                  <span className="text-sm font-bold text-slate-800">
                    {viewingAttempt.student_snapshot?.full_name ||
                      viewingAttempt.student_id}
                  </span>
                  {viewingAttempt.student_snapshot?.class_name && (
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-medium">
                      Lớp {viewingAttempt.student_snapshot.class_name}
                    </span>
                  )}
                  <span className="px-2.5 py-0.5 rounded-full bg-[#D1FAE5] text-[#065F46] font-bold text-xs">
                    {(viewingAttempt.total_score ?? 0).toFixed(2)} / 10 điểm
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <p className="text-xs text-slate-500">
                    Đề {viewingAttempt.exam_id} • Thời gian làm:{" "}
                    {formatDuration(viewingAttempt.duration_sec)}
                  </p>
                  {!loadingAttemptDetail &&
                    (viewingAttempt.answers || []).some(
                      (a) => !a.is_fully_correct
                    ) && (
                      <button
                        type="button"
                        onClick={() => setOnlyWrongInAttempt((prev) => !prev)}
                        className={`px-3 py-1 rounded-xl text-xs font-semibold border transition-colors ${
                          onlyWrongInAttempt
                            ? "bg-rose-600 text-white border-rose-600"
                            : "bg-white text-rose-700 border-rose-200 hover:bg-rose-50"
                        }`}
                      >
                        {onlyWrongInAttempt
                          ? "Hiện tất cả câu"
                          : "Chỉ xem câu sai"}
                      </button>
                    )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setViewingAttempt(null)}
                aria-label="Đóng"
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
              {loadingAttemptDetail ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-6 h-6 text-primary-600 animate-spin" />
                  Đang tải bài làm của học sinh...
                </div>
              ) : (
                (viewingAttempt.answers || []).map((ans, idx) => {
                  if (onlyWrongInAttempt && ans.is_fully_correct) return null;
                  if (!ans.content || !ans.payload) return null;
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
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TeacherAnalyticsPage() {
  return (
    <Suspense fallback={<SkeletonTable rows={6} />}>
      <TeacherAnalyticsContent />
    </Suspense>
  );
}
