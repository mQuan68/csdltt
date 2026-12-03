// frontend/src/app/teacher/questions/new/page.tsx
"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import { useToast } from "@/contexts/ToastContext";
import {
  SUBJECTS_TOPICS,
  TYPE_LABELS,
  DIFF_LABELS,
  type QuestionType,
  type Difficulty,
} from "@/lib/types";
import RichText from "@/components/RichText";
import {
  FormulaCodeToolbar,
  MediaUrlsEditor,
  QuestionMediaGallery,
} from "@/components/QuestionMedia";
import { Plus, Trash2, Save, Eye } from "lucide-react";

export default function NewQuestionPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(false);

  // Thông tin chung
  const [subject, setSubject] = useState("Tin học");
  const [grade, setGrade] = useState(12);
  const [topic, setTopic] = useState("Cơ sở dữ liệu NoSQL");
  const [difficulty, setDifficulty] = useState<Difficulty>("NHAN_BIET");
  const [questionType, setQuestionType] =
    useState<QuestionType>("MCQ_SINGLE");
  const [content, setContent] = useState("");
  const [explanation, setExplanation] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);

  // 1. State cho MCQ_SINGLE
  const [mcqOptions, setMcqOptions] = useState([
    { key: "A", text: "" },
    { key: "B", text: "" },
    { key: "C", text: "" },
    { key: "D", text: "" },
  ]);
  const [correctOptionKey, setCorrectOptionKey] = useState("A");

  // 2. State cho TRUE_FALSE_GROUP
  const [tfStatements, setTfStatements] = useState([
    { key: "a", text: "", is_true: true },
    { key: "b", text: "", is_true: false },
    { key: "c", text: "", is_true: true },
    { key: "d", text: "", is_true: false },
  ]);

  // 3. State cho SHORT_ANSWER
  const [acceptedAnswers, setAcceptedAnswers] = useState<string[]>([""]);
  const [caseSensitive, setCaseSensitive] = useState(false);

  // 4. State cho MATCHING (Chuẩn khóa L1..Ln -> R1..Rn đồng bộ với CSDL)
  const [leftItems, setLeftItems] = useState([
    { key: "L1", text: "" },
    { key: "L2", text: "" },
    { key: "L3", text: "" },
    { key: "L4", text: "" },
  ]);
  const [rightItems, setRightItems] = useState([
    { key: "R1", text: "" },
    { key: "R2", text: "" },
    { key: "R3", text: "" },
    { key: "R4", text: "" },
  ]);
  const [correctMapping, setCorrectMapping] = useState<Record<string, string>>({
    L1: "R1",
    L2: "R2",
    L3: "R3",
    L4: "R4",
  });

  const handleAddMatchingPair = () => {
    const nextIndex = leftItems.length + 1;
    const newLeftKey = `L${nextIndex}`;
    const newRightKey = `R${nextIndex}`;
    setLeftItems([...leftItems, { key: newLeftKey, text: "" }]);
    setRightItems([...rightItems, { key: newRightKey, text: "" }]);
    setCorrectMapping({ ...correctMapping, [newLeftKey]: newRightKey });
  };

  const handleRemoveMatchingPair = (removeIdx: number) => {
    if (leftItems.length <= 2) return;
    const nextLeft = leftItems
      .filter((_, i) => i !== removeIdx)
      .map((item, idx) => ({ key: `L${idx + 1}`, text: item.text }));
    const nextRight = rightItems
      .filter((_, i) => i !== removeIdx)
      .map((item, idx) => ({
        key: `R${idx + 1}`,
        text: item.text,
      }));

    const nextMap: Record<string, string> = {};
    nextLeft.forEach((l, idx) => {
      const defaultRightKey = nextRight[idx]?.key || nextRight[0]?.key || "R1";
      nextMap[l.key] = defaultRightKey;
    });

    setLeftItems(nextLeft);
    setRightItems(nextRight);
    setCorrectMapping(nextMap);
  };

  const buildPayload = (): Record<string, unknown> => {
    switch (questionType) {
      case "MCQ_SINGLE":
        return {
          options: mcqOptions,
          correct_option_key: correctOptionKey,
        };
      case "TRUE_FALSE_GROUP":
        return {
          statements: tfStatements,
          scoring_rule: {
            "1_correct": 0.1,
            "2_correct": 0.25,
            "3_correct": 0.5,
            "4_correct": 1.0,
          },
        };
      case "SHORT_ANSWER":
        return {
          accepted_answers: acceptedAnswers
            .map((a) => a.trim())
            .filter(Boolean),
          case_sensitive: caseSensitive,
          trim_whitespace: true,
        };
      case "MATCHING":
        return {
          left_items: leftItems,
          right_items: rightItems,
          correct_mapping: correctMapping,
          scoring_rule: {
            per_correct_pair: Number((1 / Math.max(1, leftItems.length)).toFixed(2)),
          },
        };
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) {
      showToast("Vui lòng nhập nội dung câu hỏi", "warning");
      return;
    }
    if (
      questionType === "SHORT_ANSWER" &&
      acceptedAnswers.map((a) => a.trim()).filter(Boolean).length === 0
    ) {
      showToast("Vui lòng nhập ít nhất 1 đáp án chấp nhận", "warning");
      return;
    }

    setLoading(true);
    try {
      const tags = tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const res = await api.createQuestion({
        subject,
        grade,
        topic,
        difficulty,
        question_type: questionType,
        content: content.trim(),
        explanation: explanation.trim() || undefined,
        tags,
        media_urls: mediaUrls,
        payload: buildPayload(),
      });

      showToast(`Đã tạo câu hỏi ${res.question_id}`, "success");
      router.push("/teacher/questions");
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.detail : "Không thể tạo câu hỏi";
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  };

  const suggestedTopics = SUBJECTS_TOPICS[subject] || [];

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-800">Thêm câu hỏi mới</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Biểu mẫu tự động điều chỉnh cấu trúc phương án và đáp án theo từng định dạng câu hỏi
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Thông tin phân loại */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
          <h2 className="text-sm font-bold text-slate-800">
            1. Thông tin phân loại
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Môn học *
              </label>
              <select
                value={subject}
                onChange={(e) => {
                  const newSub = e.target.value;
                  setSubject(newSub);
                  const firstTopic = SUBJECTS_TOPICS[newSub]?.[0] || "";
                  if (firstTopic) setTopic(firstTopic);
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm bg-white outline-none focus:border-primary-500"
              >
                {Object.keys(SUBJECTS_TOPICS).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Chuyên đề *
              </label>
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm bg-white outline-none focus:border-primary-500"
              >
                {suggestedTopics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Khối lớp *
              </label>
              <select
                value={grade}
                onChange={(e) => setGrade(Number(e.target.value) || 12)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm bg-white outline-none focus:border-primary-500"
              >
                <option value={10}>Khối 10</option>
                <option value={11}>Khối 11</option>
                <option value={12}>Khối 12</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Định dạng câu hỏi *
              </label>
              <select
                value={questionType}
                onChange={(e) =>
                  setQuestionType(e.target.value as QuestionType)
                }
                className="w-full px-3 py-2 border border-primary-300 bg-primary-50/40 text-primary-900 font-semibold rounded-xl text-xs sm:text-sm outline-none"
              >
                {(Object.keys(TYPE_LABELS) as QuestionType[]).map((qt) => (
                  <option key={qt} value={qt}>
                    {TYPE_LABELS[qt]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Mức độ nhận thức *
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm bg-white outline-none focus:border-primary-500"
              >
                {(Object.keys(DIFF_LABELS) as Difficulty[]).map((d) => (
                  <option key={d} value={d}>
                    {DIFF_LABELS[d]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Thẻ (Tags)
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="VD: btree, index, nosql"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none focus:border-primary-500"
              />
            </div>
          </div>
        </div>

        {/* Nội dung câu hỏi, Công thức KaTeX, Code & Hình ảnh minh họa */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
          <h2 className="text-sm font-bold text-slate-800">
            2. Nội dung câu hỏi &amp; Minh họa
          </h2>

          <FormulaCodeToolbar
            onInsert={(snippet) =>
              setContent((prev) =>
                prev ? `${prev}${snippet}` : snippet.trimStart()
              )
            }
          />

          <div>
            <textarea
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              required
              placeholder="Nhập nội dung câu hỏi... Hỗ trợ công thức Toán/Hóa ($x^2 + 1$), lệnh ngắn (`find()`) và khối code (```python ... ```)"
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary-500 font-sans"
            />
          </div>

          <MediaUrlsEditor
            urls={mediaUrls}
            onChange={setMediaUrls}
            onError={(msg) => showToast(msg, "warning")}
          />

          {(content.trim() || mediaUrls.length > 0) && (
            <div className="p-4 rounded-xl bg-slate-50/80 border border-dashed border-primary-200 space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-primary-700 inline-flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5" />
                Xem trước hiển thị thực tế (KaTeX / Code / Hình ảnh)
              </p>
              {content.trim() && (
                <div className="text-sm text-slate-800 font-medium leading-relaxed bg-white p-3.5 rounded-xl border border-slate-200/80">
                  <RichText text={content} />
                </div>
              )}
              <QuestionMediaGallery urls={mediaUrls} />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Giải thích đáp án (hỗ trợ công thức $...$ và `code`, hiển thị sau khi nộp bài)
            </label>
            <textarea
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Nhập lời giải hoặc hướng dẫn..."
              className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs outline-none focus:border-primary-500"
            />
          </div>
        </div>

        {/* Cấu hình Đáp án Đa hình (Polymorphic Payload) */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
          <h2 className="text-sm font-bold text-slate-800">
            3. Cấu hình đáp án ({TYPE_LABELS[questionType]})
          </h2>

          {/* 3A. Trắc nghiệm 1 đáp án */}
          {questionType === "MCQ_SINGLE" && (
            <div className="space-y-2.5">
              {mcqOptions.map((opt, idx) => {
                const isCorrect = correctOptionKey === opt.key;
                return (
                  <div
                    key={opt.key}
                    className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 p-2.5 sm:p-0 rounded-xl border sm:border-0 border-slate-200/80 bg-slate-50/40 sm:bg-transparent"
                  >
                    <div className="flex items-center gap-2.5 flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => setCorrectOptionKey(opt.key)}
                        className={`w-9 h-9 rounded-xl text-xs font-bold border transition-all shrink-0 ${
                          isCorrect
                            ? "bg-[#D1FAE5] text-[#065F46] border-emerald-400"
                            : "bg-white sm:bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300"
                        }`}
                        title="Nhấn để chọn làm đáp án đúng"
                      >
                        {opt.key}
                      </button>
                      <input
                        type="text"
                        value={opt.text}
                        onChange={(e) => {
                          const next = [...mcqOptions];
                          next[idx] = { ...opt, text: e.target.value };
                          setMcqOptions(next);
                        }}
                        required
                        placeholder={`Nội dung phương án ${opt.key}...`}
                        className="flex-1 min-w-0 px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white outline-none focus:border-primary-500"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setCorrectOptionKey(opt.key)}
                      className={`sm:w-28 text-center text-xs font-semibold px-3 py-1.5 rounded-xl border transition-all shrink-0 self-end sm:self-auto ${
                        isCorrect
                          ? "bg-[#D1FAE5] text-[#065F46] border-emerald-300"
                          : "bg-white text-slate-500 border-slate-200 hover:text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {isCorrect ? "Đáp án đúng" : "Chọn đúng"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* 3B. Đúng / Sai 4 mệnh đề */}
          {questionType === "TRUE_FALSE_GROUP" && (
            <div className="space-y-2.5">
              {tfStatements.map((stmt, idx) => (
                <div
                  key={stmt.key}
                  className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 p-2.5 sm:p-0 rounded-xl border sm:border-0 border-slate-200/80 bg-slate-50/40 sm:bg-transparent"
                >
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">
                      {stmt.key}
                    </span>
                    <input
                      type="text"
                      value={stmt.text}
                      onChange={(e) => {
                        const next = [...tfStatements];
                        next[idx] = { ...stmt, text: e.target.value };
                        setTfStatements(next);
                      }}
                      required
                      placeholder={`Nội dung mệnh đề ${stmt.key}...`}
                      className="flex-1 min-w-0 px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white outline-none focus:border-primary-500"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...tfStatements];
                        next[idx] = { ...stmt, is_true: true };
                        setTfStatements(next);
                      }}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border ${
                        stmt.is_true
                          ? "bg-[#D1FAE5] text-[#065F46] border-emerald-300"
                          : "bg-white text-slate-500 border-slate-200"
                      }`}
                    >
                      Đúng
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...tfStatements];
                        next[idx] = { ...stmt, is_true: false };
                        setTfStatements(next);
                      }}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border ${
                        !stmt.is_true
                          ? "bg-[#FFE4E6] text-[#9F1239] border-rose-300"
                          : "bg-white text-slate-500 border-slate-200"
                      }`}
                    >
                      Sai
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 3C. Trả lời ngắn */}
          {questionType === "SHORT_ANSWER" && (
            <div className="space-y-3">
              {acceptedAnswers.map((ans, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={ans}
                    onChange={(e) => {
                      const next = [...acceptedAnswers];
                      next[idx] = e.target.value;
                      setAcceptedAnswers(next);
                    }}
                    required={idx === 0}
                    placeholder={`Phương án trả lời đúng #${idx + 1}...`}
                    className="flex-1 min-w-0 px-3.5 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary-500"
                  />
                  {acceptedAnswers.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setAcceptedAnswers(
                          acceptedAnswers.filter((_, i) => i !== idx)
                        )
                      }
                      className="p-2 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setAcceptedAnswers([...acceptedAnswers, ""])}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Thêm phương án đồng nghĩa
                </button>
                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={caseSensitive}
                    onChange={(e) => setCaseSensitive(e.target.checked)}
                    className="rounded text-primary-600"
                  />
                  Phân biệt chữ hoa / thường
                </label>
              </div>
            </div>
          )}

          {/* 3D. Ghép nối cột A - B */}
          {questionType === "MATCHING" && (
            <div className="space-y-3">
              {leftItems.map((left, idx) => {
                const right = rightItems[idx];
                return (
                  <div
                    key={left.key}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                  >
                    <div className="sm:col-span-5 flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-primary-50 text-primary-700 font-bold text-xs flex items-center justify-center shrink-0">
                        {left.key}
                      </span>
                      <input
                        type="text"
                        value={left.text}
                        onChange={(e) => {
                          const next = [...leftItems];
                          next[idx] = { ...left, text: e.target.value };
                          setLeftItems(next);
                        }}
                        required
                        placeholder={`Vế A (${left.key})...`}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none focus:border-primary-500"
                      />
                    </div>
                    <div className="sm:col-span-4 flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 font-bold text-xs flex items-center justify-center shrink-0">
                        {right?.key}
                      </span>
                      <input
                        type="text"
                        value={right?.text || ""}
                        onChange={(e) => {
                          const next = [...rightItems];
                          next[idx] = { ...right, text: e.target.value };
                          setRightItems(next);
                        }}
                        required
                        placeholder={`Vế B (${right?.key})...`}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none focus:border-primary-500"
                      />
                    </div>
                    <div className="sm:col-span-3 flex items-center justify-end gap-1.5">
                      <span className="text-xs text-slate-400 shrink-0">
                        Đúng:
                      </span>
                      <select
                        value={correctMapping[left.key] || ""}
                        onChange={(e) =>
                          setCorrectMapping({
                            ...correctMapping,
                            [left.key]: e.target.value,
                          })
                        }
                        className="px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-semibold bg-white outline-none focus:border-primary-500"
                      >
                        {rightItems.map((r) => (
                          <option key={r.key} value={r.key}>
                            {left.key} - {r.key}
                          </option>
                        ))}
                      </select>
                      {leftItems.length > 2 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveMatchingPair(idx)}
                          className="p-2 text-slate-400 hover:text-rose-600 transition-colors"
                          title="Xóa cặp ghép nối này"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleAddMatchingPair}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-600 hover:text-primary-700"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Thêm lựa chọn ghép nối
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3">
          <Link
            href="/teacher/questions"
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Hủy
          </Link>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs sm:text-sm font-semibold disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {loading ? "Đang lưu..." : "Lưu câu hỏi"}
          </button>
        </div>
      </form>
    </div>
  );
}
