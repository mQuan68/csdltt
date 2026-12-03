// frontend/src/components/questions/QuestionRenderer.tsx
"use client";

import React from "react";
import {
  TYPE_LABELS,
  TYPE_BADGES,
  DIFF_LABELS,
  DIFF_BADGES,
  type Question,
  type AnswerDetail,
  type McqPayload,
  type TrueFalsePayload,
  type MatchingPayload,
} from "@/lib/types";
import McqForm from "./McqForm";
import TrueFalseForm from "./TrueFalseForm";
import ShortAnswerForm from "./ShortAnswerForm";
import MatchingForm from "./MatchingForm";
import RichText from "@/components/RichText";
import { QuestionMediaGallery } from "@/components/QuestionMedia";
import { CheckCircle2, XCircle, MinusCircle, Flag } from "lucide-react";

interface QuestionRendererProps {
  question: Question;
  index: number;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled?: boolean;
  answerResult?: AnswerDetail;
  flagged?: boolean;
  onToggleFlag?: () => void;
}

function formatCorrectAnswer(
  questionType: Question["question_type"],
  correctAnswer: unknown
): string {
  if (correctAnswer === null || correctAnswer === undefined) return "—";
  if (questionType === "MCQ_SINGLE") return String(correctAnswer);
  if (questionType === "SHORT_ANSWER") {
    return Array.isArray(correctAnswer)
      ? correctAnswer.join(" | ")
      : String(correctAnswer);
  }
  if (typeof correctAnswer === "object") {
    return Object.entries(correctAnswer as Record<string, unknown>)
      .map(([k, v]) => {
        if (typeof v === "boolean") return `${k}) ${v ? "Đúng" : "Sai"}`;
        return `${k} → ${String(v)}`;
      })
      .join("   •   ");
  }
  return String(correctAnswer);
}

export default function QuestionRenderer({
  question,
  index,
  value,
  onChange,
  disabled = false,
  answerResult,
  flagged = false,
  onToggleFlag,
}: QuestionRendererProps) {
  const { question_type: questionType, payload } = question;
  const qCode = question.question_id || question.id;

  const renderInputForm = () => {
    switch (questionType) {
      case "MCQ_SINGLE": {
        const mcq = payload as unknown as McqPayload;
        return (
          <McqForm
            questionId={qCode}
            options={mcq.options || []}
            selected={(value as string) || ""}
            onChange={(val) => onChange(val)}
            disabled={disabled}
            correctOptionKey={
              answerResult?.correct_answer
                ? String(answerResult.correct_answer)
                : undefined
            }
          />
        );
      }

      case "TRUE_FALSE_GROUP": {
        const tf = payload as unknown as TrueFalsePayload;
        const currentMap =
          value && typeof value === "object"
            ? (value as Record<string, boolean>)
            : {};
        const correctMap =
          answerResult?.correct_answer &&
          typeof answerResult.correct_answer === "object"
            ? (answerResult.correct_answer as Record<string, boolean>)
            : undefined;
        return (
          <TrueFalseForm
            statements={tf.statements || []}
            answers={currentMap}
            onChange={(key, val) => onChange({ ...currentMap, [key]: val })}
            disabled={disabled}
            correctAnswers={correctMap}
          />
        );
      }

      case "SHORT_ANSWER": {
        return (
          <ShortAnswerForm
            value={typeof value === "string" ? value : ""}
            onChange={(val) => onChange(val)}
            disabled={disabled}
            reviewStatus={
              answerResult
                ? answerResult.is_correct
                  ? "correct"
                  : "wrong"
                : undefined
            }
          />
        );
      }

      case "MATCHING": {
        const match = payload as unknown as MatchingPayload;
        const currentMapping =
          value && typeof value === "object"
            ? (value as Record<string, string>)
            : {};
        const correctMap =
          answerResult?.correct_answer &&
          typeof answerResult.correct_answer === "object"
            ? (answerResult.correct_answer as Record<string, string>)
            : undefined;
        return (
          <MatchingForm
            leftItems={match.left_items || []}
            rightItems={match.right_items || []}
            mapping={currentMapping}
            onChange={(newMap) => onChange(newMap)}
            disabled={disabled}
            correctMapping={correctMap}
          />
        );
      }

      default:
        return (
          <div className="p-4 rounded-xl bg-slate-50 text-xs text-slate-500">
            Không hỗ trợ hiển thị loại câu hỏi: {questionType}
          </div>
        );
    }
  };

  return (
    <div
      className={`bg-white rounded-2xl border p-5 shadow-2xs space-y-4 transition-colors ${
        flagged && !disabled
          ? "border-amber-300 ring-1 ring-amber-200/70"
          : "border-slate-200/80"
      }`}
    >
      {/* Header câu hỏi */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-lg bg-primary-600 text-white font-bold text-xs">
            Câu {index}
          </span>
          <span className="font-mono text-xs font-bold text-slate-500">
            {qCode}
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
              TYPE_BADGES[questionType] || "bg-slate-100 text-slate-600"
            }`}
          >
            {TYPE_LABELS[questionType] || questionType}
          </span>
          {question.difficulty && (
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                DIFF_BADGES[question.difficulty] || "bg-slate-100 text-slate-600"
              }`}
            >
              {DIFF_LABELS[question.difficulty] || question.difficulty}
            </span>
          )}
          {question.topic && (
            <span className="text-xs text-slate-400">• {question.topic}</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {typeof question.points === "number" && !answerResult && (
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
              {question.points} điểm
            </span>
          )}

          {!disabled && onToggleFlag && (
            <button
              type="button"
              onClick={onToggleFlag}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                flagged
                  ? "bg-[#FEF3C7] text-[#92400E] border-amber-300"
                  : "bg-white text-slate-500 border-slate-200 hover:bg-slate-50 hover:text-slate-700"
              }`}
              title="Đánh dấu câu hỏi để kiểm tra lại trước khi nộp bài"
            >
              <Flag
                className={`w-3.5 h-3.5 ${flagged ? "fill-current" : ""}`}
              />
              {flagged ? "Đã cắm cờ" : "Xem lại"}
            </button>
          )}

          {/* Hiển thị điểm đạt được sau khi nộp bài */}
          {answerResult && (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                answerResult.is_correct
                  ? "bg-[#D1FAE5] text-[#065F46]"
                  : answerResult.score_earned > 0
                  ? "bg-[#FEF3C7] text-[#92400E]"
                  : "bg-[#FFE4E6] text-[#9F1239]"
              }`}
            >
              {answerResult.is_correct ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : answerResult.score_earned > 0 ? (
                <MinusCircle className="w-3.5 h-3.5" />
              ) : (
                <XCircle className="w-3.5 h-3.5" />
              )}
              +{answerResult.score_earned} điểm
            </span>
          )}
        </div>
      </div>

      {/* Nội dung câu hỏi (KaTeX + Code highlight) & Hình ảnh minh họa */}
      <div className="space-y-3">
        <div className="text-sm sm:text-base text-slate-800 font-medium leading-relaxed">
          <RichText text={question.content} />
        </div>
        <QuestionMediaGallery
          urls={question.media_urls || answerResult?.media_urls}
        />
      </div>

      {/* Vùng chọn / nhập đáp án */}
      <div>{renderInputForm()}</div>

      {/* Khung đối chiếu đáp án đúng & lời giải (chỉ hiển thị sau khi nộp bài) */}
      {answerResult && (
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-500">Đáp án đúng:</span>
            <span className="font-mono font-bold text-[#065F46] bg-[#D1FAE5]/60 px-2 py-0.5 rounded">
              {formatCorrectAnswer(questionType, answerResult.correct_answer)}
            </span>
          </div>
          {answerResult.explanation && (
            <div className="text-slate-600 leading-relaxed pt-1 border-t border-slate-200/60">
              <strong className="text-slate-700">Giải thích:</strong>{" "}
              <RichText text={answerResult.explanation} inline />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
