// frontend/src/components/questions/ShortAnswerForm.tsx
"use client";

import React from "react";

interface ShortAnswerFormProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  reviewStatus?: "correct" | "wrong";
}

export default function ShortAnswerForm({
  value,
  onChange,
  disabled = false,
  reviewStatus,
}: ShortAnswerFormProps) {
  let stateClass = disabled
    ? "border-slate-200 bg-slate-50 opacity-75 cursor-not-allowed"
    : "border-slate-200 bg-white focus:ring-2 focus:ring-primary-200 focus:border-primary-500";

  if (reviewStatus === "correct") {
    stateClass =
      "border-emerald-400 bg-[#D1FAE5]/40 text-[#065F46] font-semibold";
  } else if (reviewStatus === "wrong") {
    stateClass = "border-rose-300 bg-[#FFE4E6]/40 text-[#9F1239] font-medium";
  }

  return (
    <div>
      <label className="block text-xs font-semibold text-slate-600 mb-1.5">
        Câu trả lời của bạn
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        placeholder={
          reviewStatus ? "Không nhập câu trả lời" : "Nhập đáp án ngắn gọn..."
        }
        className={`w-full px-4 py-3 rounded-xl border text-sm text-slate-800 outline-none transition-all ${stateClass}`}
      />
    </div>
  );
}
