// frontend/src/components/SchemaValidationLab.tsx
"use client";

import React, { useState, useRef } from "react";
import { api, ApiError } from "@/lib/api";
import { useToast } from "@/contexts/ToastContext";
import type { ValidationScenario } from "@/lib/types";
import {
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Terminal,
} from "lucide-react";

interface ScenarioMeta {
  id: ValidationScenario;
  badge: string;
  badgeClass: string;
  collection: "exam_attempts" | "questions";
  title: string;
  ruleViolated: string;
  samplePayload: Record<string, unknown>;
}

const SCENARIO_LIST: ScenarioMeta[] = [
  {
    id: "attempt_score_over_10",
    badge: "Vi phạm miền giá trị",
    badgeClass: "bg-[#FFE4E6] text-[#9F1239] border-rose-200",
    collection: "exam_attempts",
    title: "Điểm số vượt giới hạn (total_score = 15.0) & sai trạng thái",
    ruleViolated: "total_score ∈ [0, 10], status ∈ ['IN_PROGRESS', 'SUBMITTED', 'GRADED']",
    samplePayload: {
      exam_id: "EXAM-2026-001",
      student_id: "ST000001",
      status: "INVALID_STATUS",
      total_score: 15.0,
    },
  },
  {
    id: "question_invalid_enum",
    badge: "Sai kiểu danh mục",
    badgeClass: "bg-[#FEF3C7] text-[#92400E] border-amber-200",
    collection: "questions",
    title: "Loại câu hỏi và mức độ khó ngoài danh mục quy định",
    ruleViolated: "question_type ∈ ['MCQ_SINGLE', 'TRUE_FALSE_GROUP', 'SHORT_ANSWER', 'MATCHING']",
    samplePayload: {
      question_id: "Q999999",
      subject: "Tin học",
      question_type: "ESSAY_LONG",
      difficulty: "EXTREME",
      content: "Câu hỏi kiểm tra ràng buộc",
      payload: {},
      created_by: "TC000001",
    },
  },
  {
    id: "question_missing_required",
    badge: "Thiếu trường bắt buộc",
    badgeClass: "bg-[#F3E8FF] text-[#6B21A8] border-purple-200",
    collection: "questions",
    title: "Bỏ trống các trường bắt buộc (content, payload, created_by)",
    ruleViolated: "required: ['subject', 'question_type', 'difficulty', 'content', 'payload', 'created_by']",
    samplePayload: {
      subject: "Toán",
    },
  },
  {
    id: "valid_document_pass",
    badge: "Dữ liệu hợp lệ",
    badgeClass: "bg-[#D1FAE5] text-[#065F46] border-emerald-200",
    collection: "exam_attempts",
    title: "Bản ghi tuân thủ đúng cấu trúc (total_score = 8.5)",
    ruleViolated: "Hợp lệ với $jsonSchema (tự động xóa sau khi kiểm tra)",
    samplePayload: {
      exam_id: "EXAM-2026-001",
      student_id: "ST000001",
      status: "SUBMITTED",
      total_score: 8.5,
    },
  },
];

export default function SchemaValidationLab() {
  const { showToast } = useToast();
  const [selectedScenario, setSelectedScenario] = useState<ScenarioMeta>(
    SCENARIO_LIST[0]
  );
  const [loading, setLoading] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);
  const [resultState, setResultState] = useState<{
    status: "blocked" | "passed";
    httpCode: number;
    headline: string;
    payloadSent: unknown;
    mongoResponse: unknown;
  } | null>(null);

  const runScenario = async (scenario: ScenarioMeta) => {
    setSelectedScenario(scenario);
    setLoading(true);
    try {
      const res = await api.testSchemaValidation({ scenario: scenario.id });
      setResultState({
        status: "passed",
        httpCode: 200,
        headline: res.message,
        payloadSent: res.tested_payload ?? scenario.samplePayload,
        mongoResponse: res,
      });
      showToast("Dữ liệu hợp lệ", "success", res.message);
    } catch (err) {
      if (err instanceof ApiError) {
        setResultState({
          status: "blocked",
          httpCode: err.status,
          headline: err.detail,
          payloadSent: scenario.samplePayload,
          mongoResponse: err.rawDetail,
        });
        showToast(
          "Dữ liệu bị từ chối bởi $jsonSchema",
          "warning",
          `HTTP ${err.status} — WriteError 121`
        );
      } else {
        showToast("Lỗi kết nối máy chủ", "error");
      }
    } finally {
      setLoading(false);
      setTimeout(() => {
        resultRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      }, 60);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
      {/* Header */}
      <div className="p-5 border-b border-slate-200/80 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center shrink-0">
          <ShieldAlert className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-800">
            Các kịch bản kiểm thử ràng buộc $jsonSchema
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Chọn kịch bản và gửi dữ liệu để đối chiếu phản hồi thực tế từ tầng MongoDB
          </p>
        </div>
      </div>

      {/* 4 Kịch bản lựa chọn */}
      <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {SCENARIO_LIST.map((sc) => {
          const isSelected = selectedScenario.id === sc.id;
          return (
            <div
              key={sc.id}
              onClick={() => setSelectedScenario(sc)}
              className={`p-4 rounded-xl border cursor-pointer transition-all flex flex-col justify-between gap-3 ${
                isSelected
                  ? "border-primary-500 bg-primary-50/30"
                  : "border-slate-200/80 hover:border-slate-300 bg-white"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${sc.badgeClass}`}
                  >
                    {sc.badge}
                  </span>
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                    {sc.collection}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-slate-800">
                  {sc.title}
                </h3>
                <p className="text-xs text-slate-500 mt-1 font-mono">
                  {sc.ruleViolated}
                </p>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    runScenario(sc);
                  }}
                  disabled={loading}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-900 text-white transition-colors disabled:opacity-50"
                >
                  Gửi dữ liệu
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Khung kết quả trả về từ MongoDB */}
      <div ref={resultRef} className="px-5 pb-5 scroll-mt-20">
        {!resultState ? (
          <div className="p-5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-slate-500 text-xs">
            Chọn một kịch bản và nhấn <strong>Gửi dữ liệu</strong> để xem kết quả kiểm tra từ MongoDB.
          </div>
        ) : (
          <div
            className={`rounded-xl border p-4 space-y-3.5 ${
              resultState.status === "blocked"
                ? "bg-[#FFE4E6]/30 border-rose-200"
                : "bg-[#D1FAE5]/30 border-emerald-200"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {resultState.status === "blocked" ? (
                <XCircle className="w-5 h-5 text-[#9F1239] shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-[#065F46] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <span
                  className={`inline-block text-[11px] font-bold uppercase px-2 py-0.5 rounded-full ${
                    resultState.status === "blocked"
                      ? "bg-[#FFE4E6] text-[#9F1239]"
                      : "bg-[#D1FAE5] text-[#065F46]"
                  }`}
                >
                  {resultState.status === "blocked"
                    ? `Từ chối (HTTP ${resultState.httpCode})`
                    : `Hợp lệ (HTTP ${resultState.httpCode})`}
                </span>
                <p className="text-sm font-semibold text-slate-800 mt-1 break-words">
                  {resultState.headline}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
              <div className="bg-slate-900 text-slate-100 rounded-xl p-3.5 overflow-hidden">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300 mb-2">
                  <Terminal className="w-3.5 h-3.5" />
                  Dữ liệu gửi đi ({selectedScenario.collection})
                </div>
                <pre className="text-xs font-mono leading-relaxed overflow-x-auto max-h-[380px] overflow-y-auto">
                  {JSON.stringify(resultState.payloadSent, null, 2)}
                </pre>
              </div>

              <div className="bg-slate-900 text-slate-100 rounded-xl p-3.5 overflow-hidden">
                <div className="flex items-center gap-2 text-xs font-semibold text-rose-300 mb-2">
                  <Terminal className="w-3.5 h-3.5" />
                  Phản hồi từ MongoDB
                </div>
                <pre className="text-xs font-mono leading-relaxed overflow-x-auto max-h-[380px] overflow-y-auto">
                  {JSON.stringify(resultState.mongoResponse, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
