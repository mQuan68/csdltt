// frontend/src/components/charts/TopicRadar.tsx
"use client";

import React, { useMemo, useRef, useState, useEffect } from "react";
import {
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { SUBJECTS_TOPICS, type StudentTopicMetric } from "@/lib/types";

interface TopicRadarProps {
  data: StudentTopicMetric[];
  groupBySubject?: boolean;
}

function splitVietnameseLabel(text: string, isSide: boolean): string[] {
  if (!text) return [""];
  const maxLen = isSide ? 16 : 18;
  if (text.length <= maxLen) return [text];

  const words = text.split(" ");
  if (words.length <= 2) return [text];

  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const next = current ? `${current} ${w}` : w;
    if (next.length > maxLen && current) {
      lines.push(current);
      current = w;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);

  if (lines.length > 3) {
    return [lines[0], lines[1], lines.slice(2).join(" ")];
  }
  return lines;
}

interface CustomAngleTickProps {
  x?: number;
  y?: number;
  cx?: number;
  cy?: number;
  payload?: { value: string };
  totalTicks: number;
}

function CustomAngleTick({
  x = 0,
  y = 0,
  cx = 0,
  cy = 0,
  payload,
  totalTicks,
}: CustomAngleTickProps) {
  const raw = payload?.value || "";

  const dx = x - cx;
  const dy = y - cy;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;

  const isSide = Math.abs(ux) > 0.25;
  const lines = splitVietnameseLabel(raw, isSide);

  let textAnchor: "start" | "middle" | "end" = "middle";
  if (ux > 0.25) textAnchor = "start";
  else if (ux < -0.25) textAnchor = "end";

  const radialPush = 8;
  const tx = x + ux * radialPush;
  const ty = y + uy * radialPush;

  let firstLineDy = "0.35em";
  if (uy < -0.6) {
    firstLineDy = lines.length > 1 ? `-${(lines.length - 1) * 0.75 + 0.2}em` : "-0.25em";
  } else if (uy > 0.6) {
    firstLineDy = "0.85em";
  } else if (lines.length > 1) {
    firstLineDy = `-${(lines.length - 1) * 0.45}em`;
  }

  const fontSize = totalTicks > 10 ? 11 : 11.5;

  return (
    <text
      x={tx}
      y={ty}
      textAnchor={textAnchor}
      fill="#334155"
      fontSize={fontSize}
      fontWeight={500}
    >
      {lines.map((line, i) => (
        <tspan key={i} x={tx} dy={i === 0 ? firstLineDy : "1.2em"}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

function RankedBarsView({ items }: { items: StudentTopicMetric[] }) {
  const sorted = [...items].sort(
    (a, b) => b.accuracy_percent - a.accuracy_percent
  );

  return (
    <div className="py-2 space-y-3">
      {sorted.map((d) => {
        const pct = Math.min(100, Math.max(0, d.accuracy_percent));
        const barColor =
          pct >= 70
            ? "bg-emerald-500"
            : pct >= 45
            ? "bg-amber-400"
            : "bg-rose-400";
        const badgeColor =
          pct >= 70
            ? "bg-[#D1FAE5] text-[#065F46]"
            : pct >= 45
            ? "bg-[#FEF3C7] text-[#92400E]"
            : "bg-[#FFE4E6] text-[#9F1239]";

        return (
          <div
            key={d.topic}
            className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-1.5"
          >
            <div className="flex items-start justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800 leading-snug">
                {d.topic}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${badgeColor}`}
              >
                {d.accuracy_percent}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200/70 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${barColor}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>
                Đúng <strong>{d.correct_answers}</strong>/{d.questions_answered} câu
              </span>
              <span>TB: {d.avg_time_sec}s/câu</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function TopicRadar({
  data,
  groupBySubject = false,
}: TopicRadarProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(640);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const update = () => setContainerWidth(el.clientWidth || 640);
    update();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(() => update());
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const topicToSubject = useMemo(() => {
    const map: Record<string, string> = {};
    Object.entries(SUBJECTS_TOPICS).forEach(([subj, topics]) => {
      topics.forEach((t) => {
        map[t] = subj;
      });
    });
    return map;
  }, []);

  const shouldAggregateSubjects = Boolean(
    groupBySubject && data && data.length > 8
  );

  const displayData = useMemo(() => {
    if (!data || data.length === 0) return [];
    if (!shouldAggregateSubjects) return data;

    const grouped: Record<
      string,
      {
        answered: number;
        correct: number;
        scoreSum: number;
        timeWeightedSum: number;
      }
    > = {};

    data.forEach((item) => {
      const subj = topicToSubject[item.topic] || "Chuyên đề khác";
      if (!grouped[subj]) {
        grouped[subj] = {
          answered: 0,
          correct: 0,
          scoreSum: 0,
          timeWeightedSum: 0,
        };
      }
      grouped[subj].answered += item.questions_answered;
      grouped[subj].correct += item.correct_answers;
      grouped[subj].scoreSum += item.total_score;
      grouped[subj].timeWeightedSum +=
        (item.avg_time_sec || 0) * item.questions_answered;
    });

    const subjRows: StudentTopicMetric[] = Object.entries(grouped).map(
      ([subj, g]) => ({
        topic: subj,
        questions_answered: g.answered,
        correct_answers: g.correct,
        accuracy_percent:
          g.answered > 0 ? Math.round((g.correct / g.answered) * 1000) / 10 : 0,
        total_score: Math.round(g.scoreSum * 100) / 100,
        avg_time_sec:
          g.answered > 0
            ? Math.round((g.timeWeightedSum / g.answered) * 10) / 10
            : 0,
      })
    );

    return subjRows.length >= 3 ? subjRows : data;
  }, [data, shouldAggregateSubjects, topicToSubject]);

  if (!displayData || displayData.length === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-xs text-slate-400">
        Chưa có dữ liệu năng lực theo chuyên đề
      </div>
    );
  }

  const isShowingAggregated =
    shouldAggregateSubjects && displayData.length < data.length;

  // Khi dưới 3 trục hoặc khung hiển thị hẹp (< 460px trên điện thoại), hiển thị Thanh năng lực xếp hạng để không bao giờ cắt chữ
  const useBarsLayout = displayData.length < 3 || containerWidth < 460;

  return (
    <div ref={wrapperRef} className="space-y-2.5 w-full">
      {isShowingAggregated && (
        <p className="text-[11px] text-slate-500 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200/70">
          Đang tổng hợp theo <strong>{displayData.length} môn học</strong> — chọn từng môn ở thanh trên để xem chi tiết từng chuyên đề.
        </p>
      )}

      {useBarsLayout ? (
        <RankedBarsView items={displayData} />
      ) : (
        <div
          className={`w-full ${
            displayData.length > 10 ? "h-[460px]" : "h-[390px]"
          }`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart
              data={displayData}
              outerRadius="66%"
              margin={{ top: 32, right: 92, bottom: 32, left: 92 }}
            >
              <PolarGrid stroke="#E2E8F0" />
              <PolarAngleAxis
                dataKey="topic"
                tick={(props) => (
                  <CustomAngleTick
                    {...(props as Omit<CustomAngleTickProps, "totalTicks">)}
                    totalTicks={displayData.length}
                  />
                )}
              />
              <PolarRadiusAxis
                angle={90}
                domain={[0, 100]}
                tickCount={3}
                tick={{ fontSize: 10, fill: "#94A3B8" }}
                axisLine={false}
              />
              <Tooltip
                formatter={(value: number) => [`${value}%`, "Tỷ lệ đúng"]}
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid #E2E8F0",
                  fontSize: "12px",
                }}
              />
              <Radar
                name="Tỷ lệ đúng"
                dataKey="accuracy_percent"
                stroke="#6366F1"
                strokeWidth={2}
                fill="#818CF8"
                fillOpacity={0.32}
                dot={{ r: 3.5, fill: "#6366F1", strokeWidth: 0 }}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
