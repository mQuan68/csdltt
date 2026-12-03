// frontend/src/components/questions/TrueFalseForm.tsx
"use client";

import React from "react";
import type { TrueFalseStatement } from "@/lib/types";
import RichText from "@/components/RichText";
import { CheckCircle2, XCircle } from "lucide-react";

interface TrueFalseFormProps {
  statements: TrueFalseStatement[];
  answers: Record<string, boolean>;
  onChange: (key: string, value: boolean) => void;
  disabled?: boolean;
  correctAnswers?: Record<string, boolean>;
}

export default function TrueFalseForm({
  statements,
  answers,
  onChange,
  disabled = false,
  correctAnswers,
}: TrueFalseFormProps) {
  const isReviewMode = Boolean(correctAnswers);

  return (
    <div className="space-y-2.5">
      <div className="text-xs text-slate-500 bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200/70">
        Quy tắc tính điểm: Đúng 1 ý (10%) • 2 ý (25%) • 3 ý (50%) • 4 ý (100%)
      </div>

      {statements.map((stmt) => {
        const val = answers[stmt.key];
        const isTrueSelected = val === true;
        const isFalseSelected = val === false;
        const expected = isReviewMode ? correctAnswers?.[stmt.key] : undefined;
        const matchedExpected =
          isReviewMode && val !== undefined && val === expected;

        let rowClass = "border-slate-200 bg-white";
        if (isReviewMode) {
          rowClass = matchedExpected
            ? "border-emerald-300 bg-[#D1FAE5]/25"
            : "border-rose-300 bg-[#FFE4E6]/25";
        }

        return (
          <div
            key={stmt.key}
            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border ${rowClass}`}
          >
            <div className="flex items-start gap-2.5 flex-1">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold shrink-0 mt-0.5">
                {stmt.key}
              </span>
              <div className="space-y-1 flex-1">
                <span className="text-sm text-slate-800 leading-relaxed block">
                  <RichText text={stmt.text} inline />
                </span>
                {isReviewMode && expected !== undefined && (
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                      matchedExpected ? "text-[#065F46]" : "text-[#9F1239]"
                    }`}
                  >
                    {matchedExpected ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    Đáp án chuẩn: {expected ? "Đúng" : "Sai"}
                    {val === undefined ? " (Bạn chưa chọn)" : ""}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(stmt.key, true)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-all min-w-[68px] ${
                  isTrueSelected
                    ? "bg-[#D1FAE5] text-[#065F46] border-emerald-400"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                } ${
                  disabled && !isReviewMode ? "opacity-60 cursor-not-allowed" : ""
                }`}
              >
                Đúng
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(stmt.key, false)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-all min-w-[68px] ${
                  isFalseSelected
                    ? "bg-[#FFE4E6] text-[#9F1239] border-rose-400"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                } ${
                  disabled && !isReviewMode ? "opacity-60 cursor-not-allowed" : ""
                }`}
              >
                Sai
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
