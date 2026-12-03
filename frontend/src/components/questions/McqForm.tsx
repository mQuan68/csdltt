// frontend/src/components/questions/McqForm.tsx
"use client";

import React from "react";
import type { McqOption } from "@/lib/types";
import RichText from "@/components/RichText";
import { CheckCircle2, XCircle } from "lucide-react";

interface McqFormProps {
  questionId?: string;
  options: McqOption[];
  selected: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  correctOptionKey?: string;
}

export default function McqForm({
  questionId,
  options,
  selected,
  onChange,
  disabled = false,
  correctOptionKey,
}: McqFormProps) {
  const isReviewMode = Boolean(correctOptionKey);
  const radioName = `mcq-${questionId || "option"}`;

  return (
    <div className="space-y-2.5">
      {options.map((opt) => {
        const isSelected = selected === opt.key;
        const isRightOption = isReviewMode && opt.key === correctOptionKey;
        const isWrongPicked = isReviewMode && isSelected && !isRightOption;

        let cardStyle = isSelected
          ? "border-primary-500 bg-primary-50/60 text-slate-900 ring-1 ring-primary-200"
          : "border-slate-200 hover:border-slate-300 hover:bg-slate-50/70 bg-white text-slate-700";

        let badgeStyle = isSelected
          ? "bg-primary-600 text-white"
          : "bg-slate-100 text-slate-600";

        if (isReviewMode) {
          if (isRightOption) {
            cardStyle =
              "border-emerald-400 bg-[#D1FAE5]/55 text-[#065F46] font-medium";
            badgeStyle = "bg-[#065F46] text-white";
          } else if (isWrongPicked) {
            cardStyle = "border-rose-300 bg-[#FFE4E6]/55 text-[#9F1239]";
            badgeStyle = "bg-[#9F1239] text-white";
          } else {
            cardStyle = "border-slate-200/80 bg-white text-slate-600";
            badgeStyle = "bg-slate-100 text-slate-500";
          }
        }

        return (
          <label
            key={opt.key}
            className={`flex items-start gap-3 p-3.5 rounded-xl border transition-all min-h-[48px] ${cardStyle} ${
              disabled
                ? isReviewMode
                  ? "cursor-default"
                  : "opacity-60 cursor-not-allowed"
                : "cursor-pointer"
            }`}
          >
            <input
              type="radio"
              name={radioName}
              value={opt.key}
              checked={isSelected}
              onChange={() => !disabled && onChange(opt.key)}
              disabled={disabled}
              className="sr-only"
            />
            <span
              className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-xs font-bold shrink-0 mt-0.5 ${badgeStyle}`}
            >
              {opt.key}
            </span>

            <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-3">
              <span className="text-sm leading-relaxed break-words min-w-0">
                <RichText text={opt.text} inline />
              </span>

              {isRightOption && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#D1FAE5] text-[#065F46] text-[11px] font-bold shrink-0 self-start">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {isSelected ? "Chọn đúng" : "Đáp án đúng"}
                </span>
              )}
              {isWrongPicked && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFE4E6] text-[#9F1239] text-[11px] font-bold shrink-0 self-start">
                  <XCircle className="w-3.5 h-3.5" />
                  Bạn chọn
                </span>
              )}
            </div>
          </label>
        );
      })}
    </div>
  );
}
