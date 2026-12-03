// frontend/src/components/questions/MatchingForm.tsx
"use client";

import React from "react";
import type { MatchingItem } from "@/lib/types";
import RichText from "@/components/RichText";
import { ArrowRight, CheckCircle2, XCircle } from "lucide-react";

interface MatchingFormProps {
  leftItems: MatchingItem[];
  rightItems: MatchingItem[];
  mapping: Record<string, string>;
  onChange: (newMapping: Record<string, string>) => void;
  disabled?: boolean;
  correctMapping?: Record<string, string>;
}

export default function MatchingForm({
  leftItems,
  rightItems,
  mapping,
  onChange,
  disabled = false,
  correctMapping,
}: MatchingFormProps) {
  const isReviewMode = Boolean(correctMapping);

  const handleSelectPair = (leftKey: string, rightKey: string) => {
    if (disabled) return;
    const updated = { ...mapping };
    if (!rightKey) {
      delete updated[leftKey];
    } else {
      updated[leftKey] = rightKey;
    }
    onChange(updated);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Cột A + Chọn ghép nối */}
        <div className="lg:col-span-7 space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Cột A (chọn ý tương ứng ở cột B)
          </p>
          {leftItems.map((left) => {
            const matchedRightKey = mapping[left.key] || "";
            const expectedRightKey = isReviewMode
              ? correctMapping?.[left.key]
              : undefined;
            const isPairCorrect =
              isReviewMode &&
              matchedRightKey !== "" &&
              matchedRightKey === expectedRightKey;

            let rowClass = "border-slate-200 bg-white";
            if (isReviewMode) {
              rowClass = isPairCorrect
                ? "border-emerald-300 bg-[#D1FAE5]/30"
                : "border-rose-300 bg-[#FFE4E6]/30";
            }

            return (
              <div
                key={left.key}
                className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${rowClass}`}
              >
                <div className="flex items-start gap-2.5 flex-1">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-primary-50 text-primary-700 text-xs font-bold shrink-0 mt-0.5">
                    {left.key}
                  </span>
                  <div className="space-y-1">
                    <span className="text-sm text-slate-800 leading-relaxed block">
                      <RichText text={left.text} inline />
                    </span>
                    {isReviewMode && expectedRightKey && (
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                          isPairCorrect ? "text-[#065F46]" : "text-[#9F1239]"
                        }`}
                      >
                        {isPairCorrect ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        {isPairCorrect
                          ? `Ghép đúng (${expectedRightKey})`
                          : `Đáp án đúng: ${expectedRightKey}`}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <ArrowRight className="w-4 h-4 text-slate-400 hidden sm:block" />
                  <select
                    value={matchedRightKey}
                    disabled={disabled}
                    onChange={(e) => handleSelectPair(left.key, e.target.value)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold outline-none transition-colors ${
                      matchedRightKey
                        ? "border-primary-400 bg-primary-50 text-primary-800"
                        : "border-slate-200 bg-slate-50 text-slate-600"
                    }`}
                  >
                    <option value="">-- Chọn cột B --</option>
                    {rightItems.map((r) => (
                      <option key={r.key} value={r.key}>
                        Ý {r.key}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>

        {/* Cột B (Danh sách tham chiếu) */}
        <div className="lg:col-span-5 space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Cột B (Nội dung ghép)
          </p>
          {rightItems.map((right) => {
            const isUsed = Object.values(mapping).includes(right.key);
            return (
              <div
                key={right.key}
                className={`p-3.5 rounded-xl border transition-colors flex items-start gap-2.5 ${
                  isUsed
                    ? "border-emerald-200 bg-[#D1FAE5]/30"
                    : "border-slate-200 bg-slate-50/70"
                }`}
              >
                <span
                  className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-xs font-bold shrink-0 mt-0.5 ${
                    isUsed
                      ? "bg-[#D1FAE5] text-[#065F46]"
                      : "bg-white border border-slate-200 text-slate-600"
                  }`}
                >
                  {right.key}
                </span>
                <span className="text-sm text-slate-700 leading-relaxed">
                  <RichText text={right.text} inline />
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
