// frontend/src/lib/types.ts
// === Định nghĩa TypeScript interfaces chuẩn xác với Backend FastAPI + MongoDB ===

export type UserRole = "ADMIN" | "TEACHER" | "STUDENT";
export type UserStatus = "ACTIVE" | "INACTIVE";

export interface UserProfile {
  grade?: number;
  class_name?: string;
  school?: string;
  subject_taught?: string;
}

export interface User {
  id: string;
  userid?: string;
  username: string;
  email: string;
  full_name: string;
  role: UserRole;
  profile?: UserProfile;
  status?: UserStatus;
  created_at?: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: "bearer";
}

export interface RegisterRequest {
  username: string;
  email: string;
  password: string;
  full_name: string;
  role: UserRole;
  profile?: UserProfile;
}

export interface RegisterResponse {
  user_id: string;
  message: string;
}

// --- Câu hỏi Đa hình (Polymorphic Schema) ---
export type QuestionType =
  | "MCQ_SINGLE"
  | "TRUE_FALSE_GROUP"
  | "SHORT_ANSWER"
  | "MATCHING";

export type Difficulty =
  | "NHAN_BIET"
  | "THONG_HIEU"
  | "VAN_DUNG"
  | "VAN_DUNG_CAO";

export interface McqOption {
  key: string;
  text: string;
}

export interface McqPayload {
  options: McqOption[];
  correct_option_key?: string;
}

export interface TrueFalseStatement {
  key: string;
  text: string;
  is_true?: boolean;
}

export interface TrueFalsePayload {
  statements: TrueFalseStatement[];
  scoring_rule?: Record<string, number>;
}

export interface ShortAnswerPayload {
  accepted_answers?: string[];
  case_sensitive?: boolean;
  trim_whitespace?: boolean;
}

export interface MatchingItem {
  key: string;
  text: string;
}

export interface MatchingPayload {
  left_items: MatchingItem[];
  right_items: MatchingItem[];
  correct_mapping?: Record<string, string>;
  scoring_rule?: Record<string, number>;
}

export type QuestionPayload =
  | McqPayload
  | TrueFalsePayload
  | ShortAnswerPayload
  | MatchingPayload
  | Record<string, unknown>;

export interface Question {
  id: string;
  question_id?: string;
  subject: string;
  grade: number;
  topic: string;
  difficulty: Difficulty;
  question_type: QuestionType;
  content: string;
  payload: QuestionPayload;
  explanation?: string;
  tags?: string[];
  media_urls?: string[];
  stats_cache?: {
    attempt_count: number;
    correct_rate: number;
    avg_time_sec: number;
  };
  dataset_source?: {
    code?: string;
    reference_url?: string;
    mirror_url?: string;
    benchmark_url?: string;
    standard?: string;
  };
  created_by?: string;
  created_at?: string;
  order?: number;
  points?: number;
}

export interface PaginatedQuestions {
  items: Question[];
  total: number;
  page: number;
  pages: number;
}

// --- Đề thi ---
export interface ExamQuestionItem {
  question_id: string;
  order: number;
  points: number;
  topic?: string;
  question_type?: string;
  difficulty?: Difficulty;
  content?: string;
  media_urls?: string[];
  explanation?: string;
  payload?: QuestionPayload;
}

export interface Exam {
  id: string;
  exam_code?: string;
  title: string;
  subject: string;
  grade?: number;
  duration_minutes: number;
  schedule?: {
    start_time?: string;
    end_time?: string;
  };
  settings?: {
    shuffle_questions?: boolean;
    max_attempts?: number;
    show_score_immediately?: boolean;
  };
  questions_list: ExamQuestionItem[];
  question_count?: number;
  total_points?: number;
  stats_cache?: {
    attempt_count: number;
    avg_score: number;
    highest_score: number;
    lowest_score: number;
  };
  created_by?: string;
  status: "DRAFT" | "PUBLISHED";
  created_at?: string;
}

// --- Lượt làm bài (Exam Attempts) ---
export interface Attempt {
  id: string;
  exam_id: string;
  student_id: string;
  student_snapshot?: {
    full_name?: string;
    class_name?: string;
    school?: string;
  };
  status: "IN_PROGRESS" | "SUBMITTED" | "GRADED";
  started_at?: string;
  submitted_at?: string;
  duration_sec?: number;
  total_score: number | null;
  score_hidden?: boolean;
  max_score?: number;
  answers?: {
    question_id: string;
    question_type: QuestionType;
    topic?: string;
    subject?: string;
    difficulty?: Difficulty;
    content?: string;
    media_urls?: string[];
    explanation?: string;
    payload?: Record<string, unknown>;
    correct_answer?: unknown;
    user_response: unknown;
    is_fully_correct?: boolean;
    score_earned?: number;
    time_spent_sec?: number;
  }[];
}

export interface StartExamResponse {
  attempt_id: string;
  exam_title?: string;
  duration_minutes?: number;
  remaining_seconds?: number;
  started_at?: string;
  resumed?: boolean;
  show_score_immediately?: boolean;
  saved_answers?: Record<string, unknown>;
  questions: Question[];
}

export interface AnswerDetail {
  question_id: string;
  question_type?: QuestionType;
  user_response: unknown;
  correct_answer: unknown;
  is_correct: boolean;
  score_earned: number;
  explanation?: string;
  media_urls?: string[];
}

export interface SubmitResult {
  total_score: number;
  max_score: number;
  show_score_immediately?: boolean;
  answers_detail: AnswerDetail[];
}

// --- Thống kê & Phân tích (Aggregation Pipelines 1-5) ---
export interface ScoreBucket {
  range_start: number | string;
  count: number;
  student_count: number;
  avg_duration_sec?: number;
  students?: {
    student_id: string;
    full_name: string;
    score: number;
  }[];
}

export interface ScoreDistributionResponse {
  exam_id: string;
  distribution: ScoreBucket[];
  summary: {
    total_students?: number;
    avg_score?: number;
    min_score?: number;
    max_score?: number;
    std_dev?: number;
  };
}

export interface ItemAnalysis {
  question_id: string;
  content: string;
  subject?: string;
  grade?: number;
  question_type: QuestionType;
  topic: string;
  difficulty: Difficulty;
  media_urls?: string[];
  payload?: QuestionPayload;
  explanation?: string;
  tags?: string[];
  dataset_source?: Question["dataset_source"];
  total_attempts: number;
  correct_count: number;
  correct_rate: number;
  avg_time_sec: number;
}

export interface McqOptionStat {
  key: string;
  text: string;
  is_correct: boolean;
  selected_count: number;
  selected_pct: number;
}

export interface TrueFalseStatementStat {
  key: string;
  text: string;
  is_true: boolean;
  chose_true_count: number;
  chose_false_count: number;
  blank_count: number;
  correct_count: number;
  correct_pct: number;
}

export interface MatchingPairStat {
  left_key: string;
  left_text: string;
  expected_right_key: string;
  expected_right_text: string;
  correct_count: number;
  correct_pct: number;
  top_wrong_key?: string | null;
  top_wrong_count?: number;
}

export interface ItemDistractorDetailResponse {
  exam_id: string;
  question: Question;
  summary: {
    total_attempts: number;
    correct_count: number;
    partial_count: number;
    wrong_count: number;
    unanswered_count: number;
    correct_rate: number;
    avg_time_sec: number;
  };
  breakdown: {
    type: QuestionType;
    options?: McqOptionStat[];
    unanswered_pct?: number;
    statements?: TrueFalseStatementStat[];
    correct_count_distribution?: Record<string, number>;
    pairs?: MatchingPairStat[];
    accepted_answers?: string[];
    top_wrong_answers?: { answer: string; count: number }[];
  };
}

export interface TopicStat {
  subject?: string;
  topic: string;
  difficulty: Difficulty;
  question_count: number;
  question_types: QuestionType[];
  avg_correct_rate: number;
}

export interface StudentTopicMetric {
  topic: string;
  questions_answered: number;
  correct_answers: number;
  accuracy_percent: number;
  total_score: number;
  avg_time_sec: number;
}

export interface StudentProfileResponse {
  student_id: string;
  full_name: string;
  profile?: UserProfile;
  overall: {
    total_exams?: number;
    avg_score?: number;
    total_duration_sec?: number;
  };
  by_topic: StudentTopicMetric[];
}

export interface StudentSearchItem {
  student_id: string;
  full_name: string;
  class_name?: string;
  school?: string;
}

export interface ExamAttemptRow {
  id: string;
  student_id: string;
  full_name: string;
  class_name?: string;
  total_score: number;
  duration_sec?: number;
  submitted_at?: string;
  attempt_count?: number;
}

// --- Admin & Schema Validation Lab ---
export interface SystemStatsResponse {
  collections: {
    users: { total: number; by_role: Record<string, number> };
    questions: { total: number; by_type: Record<string, number> };
    exams: { total: number; published: number };
    exam_attempts: { total: number; submitted: number };
  };
  indexes: {
    collection: string;
    name: string;
    keys: string[];
    unique: boolean;
  }[];
}

export type ValidationScenario =
  | "attempt_score_over_10"
  | "question_invalid_enum"
  | "question_missing_required"
  | "valid_document_pass";

// --- Hằng số dùng chung cho Câu hỏi & Đề thi ---
export const SUBJECTS_TOPICS: Record<string, string[]> = {
  "Tin học": [
    "Cơ sở dữ liệu NoSQL",
    "Tối ưu hóa truy vấn",
    "Mạng máy tính và Internet",
    "Thuật toán và Cấu trúc dữ liệu",
    "Trí tuệ nhân tạo cơ bản",
  ],
  Toán: [
    "Toán đại số",
    "Toán hình học",
    "Hàm số và đồ thị",
    "Nguyên hàm - Tích phân",
    "Xác suất thống kê",
  ],
  "Vật lý": [
    "Dao động cơ",
    "Sóng cơ và sóng âm",
    "Dòng điện xoay chiều",
    "Sóng ánh sáng",
    "Vật lý hạt nhân",
  ],
  "Hóa học": [
    "Este - Lipit",
    "Cacbohidrat",
    "Amin - Amino axit - Protein",
    "Polime",
    "Đại cương kim loại",
  ],
  "Sinh học": [
    "Cơ chế di truyền và biến dị",
    "Tính quy luật của hiện tượng di truyền",
    "Di truyền học quần thể",
    "Tiến hóa",
    "Sinh thái học",
  ],
  "Tiếng Anh": [
    "Ngữ pháp - Thì động từ",
    "Câu điều kiện & Câu bị động",
    "Mệnh đề quan hệ",
    "Từ vựng theo chủ đề",
    "Đọc hiểu văn bản",
  ],
  "Lịch sử": [
    "Lịch sử thế giới hiện đại",
    "Lịch sử Việt Nam 1919-1945",
    "Lịch sử Việt Nam 1945-1975",
    "Việt Nam thời kỳ Đổi mới",
  ],
  "Địa lý": [
    "Địa lý tự nhiên Việt Nam",
    "Địa lý dân cư",
    "Địa lý các ngành kinh tế",
    "Địa lý các vùng kinh tế",
  ],
  GDCD: [
    "Pháp luật và đời sống",
    "Thực hiện pháp luật",
    "Quyền bình đẳng của công dân",
    "Quyền dân chủ của công dân",
  ],
};

export const TYPE_LABELS: Record<QuestionType, string> = {
  MCQ_SINGLE: "Trắc nghiệm",
  TRUE_FALSE_GROUP: "Đúng / Sai",
  SHORT_ANSWER: "Trả lời ngắn",
  MATCHING: "Ghép nối",
};

export const TYPE_BADGES: Record<QuestionType, string> = {
  MCQ_SINGLE: "bg-[#E0F2FE] text-[#075985] border-sky-200",
  TRUE_FALSE_GROUP: "bg-[#F3E8FF] text-[#6B21A8] border-purple-200",
  SHORT_ANSWER: "bg-[#FEF3C7] text-[#92400E] border-amber-200",
  MATCHING: "bg-[#D1FAE5] text-[#065F46] border-emerald-200",
};

export const DIFF_LABELS: Record<Difficulty, string> = {
  NHAN_BIET: "Nhận biết",
  THONG_HIEU: "Thông hiểu",
  VAN_DUNG: "Vận dụng",
  VAN_DUNG_CAO: "Vận dụng cao",
};

export const DIFF_BADGES: Record<Difficulty, string> = {
  NHAN_BIET: "bg-[#D1FAE5] text-[#065F46]",
  THONG_HIEU: "bg-[#E0F2FE] text-[#075985]",
  VAN_DUNG: "bg-[#FEF3C7] text-[#92400E]",
  VAN_DUNG_CAO: "bg-[#FFE4E6] text-[#9F1239]",
};


