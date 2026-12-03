// frontend/src/lib/api.ts
// === Fetch API Wrapper tự động gắn JWT Bearer Token & xử lý lỗi có cấu trúc ===

import { getToken } from "./auth";
import type {
  User,
  UserRole,
  UserStatus,
  PaginatedQuestions,
  Question,
  Exam,
  StartExamResponse,
  SubmitResult,
  Attempt,
  ScoreDistributionResponse,
  ItemAnalysis,
  ItemDistractorDetailResponse,
  StudentProfileResponse,
  StudentSearchItem,
  ExamAttemptRow,
  TopicStat,
  SystemStatsResponse,
} from "./types";

const BASE_URL = "/api";

export class ApiError extends Error {
  status: number;
  detail: string;
  rawDetail: unknown;

  constructor(status: number, detail: string, rawDetail?: unknown) {
    super(detail);
    this.status = status;
    this.detail = detail;
    this.rawDetail = rawDetail ?? detail;
  }
}

async function request<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let detailStr = "Đã xảy ra lỗi kết nối máy chủ";
    let rawDetail: unknown = null;
    try {
      const errorBody = await response.json();
      rawDetail = errorBody.detail ?? errorBody;
      if (typeof errorBody.detail === "string") {
        detailStr = errorBody.detail;
      } else if (
        errorBody.detail &&
        typeof errorBody.detail === "object" &&
        "message" in errorBody.detail
      ) {
        detailStr = String(errorBody.detail.message);
      } else if (Array.isArray(errorBody.detail)) {
        detailStr = errorBody.detail
          .map((item: { msg?: string; loc?: string[] }) =>
            `${item.loc?.slice(1).join(".") || "field"}: ${item.msg || "không hợp lệ"}`
          )
          .join("; ");
      } else if (errorBody.message) {
        detailStr = String(errorBody.message);
      }
    } catch {
      detailStr = response.statusText || detailStr;
    }
    throw new ApiError(response.status, detailStr, rawDetail);
  }

  return response.json() as Promise<T>;
}

export const api = {
  // --- 1. Auth (/api/auth) ---
  login: (data: { username: string; password: string }) =>
    request<{ access_token: string; token_type: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  register: (data: {
    username: string;
    email: string;
    password: string;
    full_name: string;
    role: string;
    profile?: Record<string, unknown>;
  }) =>
    request<{ user_id: string; message: string }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  getMe: () => request<User>("/auth/me"),

  // --- 2. Questions (/api/questions) ---
  createQuestion: (data: Record<string, unknown>) =>
    request<{ question_id: string }>("/questions", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  getQuestions: (params: Record<string, string | number | undefined>) => {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== "" && val !== undefined && val !== null) {
        searchParams.set(key, String(val));
      }
    });
    return request<PaginatedQuestions>(`/questions?${searchParams.toString()}`);
  },

  getQuestion: (id: string) => request<Question>(`/questions/${id}`),

  updateQuestion: (id: string, data: Record<string, unknown>) =>
    request<{ modified_count: number }>(`/questions/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  deleteQuestion: (id: string) =>
    request<{ deleted_count: number }>(`/questions/${id}`, {
      method: "DELETE",
    }),

  getQuestionStatsByTopic: (subject?: string) => {
    const qs = subject ? `?subject=${encodeURIComponent(subject)}` : "";
    return request<{ data: TopicStat[] }>(`/questions/stats/by-topic${qs}`).then(
      (res) => res.data
    );
  },

  // --- 3. Exams (/api/exams) ---
  createExam: (data: Record<string, unknown>) =>
    request<{ exam_id: string; exam_code: string }>("/exams", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  getExams: (statusFilter?: string) => {
    const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
    return request<{ items: Exam[]; total: number }>(`/exams${qs}`).then(
      (res) => res.items
    );
  },

  getExam: (id: string) => request<Exam>(`/exams/${id}`),

  updateExam: (
    id: string,
    data: {
      title?: string;
      grade?: number;
      duration_minutes?: number;
      status?: "DRAFT" | "PUBLISHED";
      schedule?: {
        start_time: string;
        end_time: string;
      };
      settings?: {
        shuffle_questions: boolean;
        max_attempts: number;
        show_score_immediately: boolean;
      };
    }
  ) =>
    request<Exam>(`/exams/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  updateExamStatus: (id: string, status: "DRAFT" | "PUBLISHED") =>
    request<{ exam_id: string; status: string; modified_count: number }>(
      `/exams/${id}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }
    ),

  deleteExam: (id: string) =>
    request<{ deleted_count: number }>(`/exams/${id}`, {
      method: "DELETE",
    }),

  // --- 4. Attempts (/api/exams/{id}/start, /api/attempts) ---
  startExam: (examId: string) =>
    request<StartExamResponse>(`/exams/${examId}/start`, {
      method: "POST",
    }),

  submitAnswer: (
    attemptId: string,
    data: {
      question_id: string;
      user_response: unknown;
      time_spent_sec: number;
    }
  ) =>
    request<{ success: boolean }>(`/attempts/${attemptId}/answer`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  submitExam: (attemptId: string) =>
    request<SubmitResult>(`/attempts/${attemptId}/submit`, {
      method: "POST",
    }),

  getAttempt: (attemptId: string) =>
    request<Attempt>(`/attempts/${attemptId}`),

  getMyAttempts: () =>
    request<{ items: Attempt[]; total: number }>("/my-attempts").then(
      (res) => res.items
    ),

  // --- 5. Analytics (/api/analytics) ---
  getScoreDistribution: (examId: string) =>
    request<ScoreDistributionResponse>(
      `/analytics/score-distribution/${examId}`
    ),

  getItemAnalysis: (examId: string, limit = 50) =>
    request<{ exam_id: string; items: ItemAnalysis[]; total: number }>(
      `/analytics/item-analysis/${encodeURIComponent(examId)}?limit=${limit}`
    ).then((res) => res.items),

  getItemDistractorDetail: (examId: string, questionId: string) =>
    request<ItemDistractorDetailResponse>(
      `/analytics/item-detail/${encodeURIComponent(examId)}/${encodeURIComponent(
        questionId
      )}`
    ),

  getStudentProfile: (studentId: string) =>
    request<StudentProfileResponse>(
      `/analytics/student-profile/${studentId}`
    ),

  searchStudents: (params?: {
    q?: string;
    class_name?: string;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.class_name) qs.set("class_name", params.class_name);
    if (params?.limit) qs.set("limit", String(params.limit));
    const queryStr = qs.toString() ? `?${qs.toString()}` : "";
    return request<{ items: StudentSearchItem[]; classes: string[] }>(
      `/analytics/students/search${queryStr}`
    );
  },

  getExamAttempts: (
    examId: string,
    params?: {
      search?: string;
      page?: number;
      limit?: number;
      unique_students?: boolean;
    }
  ) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set("search", params.search);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.unique_students) qs.set("unique_students", "true");
    const queryStr = qs.toString() ? `?${qs.toString()}` : "";
    return request<{
      exam_id: string;
      items: ExamAttemptRow[];
      total: number;
      page: number;
      pages: number;
    }>(`/analytics/exam-attempts/${encodeURIComponent(examId)}${queryStr}`);
  },

  // --- 6. Admin (/api/admin) ---
  getSystemStats: () => request<SystemStatsResponse>("/admin/stats"),

  getUsers: (params?: { role?: UserRole | ""; status?: UserStatus | "" }) => {
    const qs = new URLSearchParams();
    if (params?.role) qs.set("role", params.role);
    if (params?.status) qs.set("status", params.status);
    const queryStr = qs.toString() ? `?${qs.toString()}` : "";
    return request<{ items: User[]; total: number }>(`/admin/users${queryStr}`);
  },

  updateUserStatus: (userId: string, status: UserStatus) =>
    request<{ message: string; modified_count: number }>(
      `/admin/users/${userId}/status`,
      {
        method: "PUT",
        body: JSON.stringify({ status }),
      }
    ),

  // --- 7. Demo & Validation Lab (/api/demo) ---
  testSchemaValidation: (payload?: Record<string, unknown>) =>
    request<{
      valid: boolean;
      collection?: string;
      message: string;
      tested_payload?: Record<string, unknown>;
    }>("/demo/test-validation", {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    }),
};

