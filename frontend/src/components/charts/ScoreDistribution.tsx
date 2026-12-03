// frontend/src/components/charts/ScoreDistribution.tsx
"use client";

import React from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import type { ScoreBucket } from "@/lib/types";

interface ScoreDistributionProps {
  data: ScoreBucket[];
}

const PASTEL_BAR_COLORS = [
  "#FDA4AF", // 0-1
  "#FDA4AF", // 1-2
  "#FDBA74", // 2-3
  "#FDBA74", // 3-4
  "#FCD34D", // 4-5
  "#93C5FD", // 5-6
  "#93C5FD", // 6-7
  "#818CF8", // 7-8
  "#6EE7B7", // 8-9
  "#34D399", // 9-10
];

function formatSec(sec?: number): string {
  if (!sec || sec <= 0) return "—";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}p ${s}s`;
}

export default function ScoreDistribution({ data }: ScoreDistributionProps) {
  const totalCount = (data || []).reduce(
    (sum, b) => sum + (b.student_count ?? b.count ?? 0),
    0
  );

  if (!data || totalCount === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-xs text-slate-400">
        Chưa có dữ liệu phổ điểm
      </div>
    );
  }

  // Luôn khởi tạo đầy đủ 10 khoảng điểm chuẩn (0–1 đến 9–10) để trục hoành không bị nhảy cóc
  const fullBins = Array.from({ length: 10 }, (_, idx) => ({
    binIndex: idx,
    label: `${idx}–${idx + 1}`,
    count: 0,
    durationWeightedSum: 0,
    perfectTenCount: 0,
    sampleStudents: [] as { student_id: string; full_name: string; score: number }[],
    color: PASTEL_BAR_COLORS[idx],
  }));

  data.forEach((b) => {
    const startNum = Number(b.range_start);
    if (Number.isNaN(startNum)) return;
    const targetIdx = startNum >= 10 ? 9 : Math.min(9, Math.max(0, Math.floor(startNum)));
    const cnt = b.student_count ?? b.count ?? 0;
    const dur = b.avg_duration_sec ?? 0;

    fullBins[targetIdx].count += cnt;
    fullBins[targetIdx].durationWeightedSum += dur * cnt;
    if (startNum >= 10) {
      fullBins[targetIdx].perfectTenCount += cnt;
    }
    if (b.students && b.students.length > 0) {
      fullBins[targetIdx].sampleStudents.push(...b.students);
    }
  });

  const chartData = fullBins.map((bin) => ({
    label: bin.label,
    count: bin.count,
    pct: totalCount > 0 ? Math.round((bin.count / totalCount) * 1000) / 10 : 0,
    avgDuration:
      bin.count > 0 ? Math.round(bin.durationWeightedSum / bin.count) : 0,
    perfectTenCount: bin.perfectTenCount,
    topStudents: bin.sampleStudents
      .sort((a, b) => b.score - a.score)
      .slice(0, 3),
    color: bin.color,
  }));

  return (
    <div className="w-full h-80">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={chartData}
          margin={{ top: 12, right: 8, left: -12, bottom: 8 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
          <XAxis
            dataKey="label"
            interval={0}
            tickMargin={6}
            tick={{ fontSize: 10.5, fill: "#475569" }}
            axisLine={{ stroke: "#CBD5E1" }}
          />
          <YAxis
            allowDecimals={false}
            width={40}
            tick={{ fontSize: 11, fill: "#475569" }}
            axisLine={{ stroke: "#CBD5E1" }}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload || !payload.length) return null;
              const item = payload[0].payload as (typeof chartData)[number];
              return (
                <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-lg text-xs space-y-1.5 max-w-xs">
                  <p className="font-bold text-slate-800">
                    Khoảng điểm: {item.label} điểm
                  </p>
                  <p className="text-slate-600">
                    Số lượng:{" "}
                    <strong className="text-primary-700">
                      {item.count} lượt ({item.pct}%)
                    </strong>
                    {item.perfectTenCount > 0
                      ? ` • ${item.perfectTenCount} điểm 10 tuyệt đối`
                      : ""}
                  </p>
                  {item.count > 0 && (
                    <p className="text-slate-500">
                      Thời gian làm TB:{" "}
                      <strong className="text-slate-700">
                        {formatSec(item.avgDuration)}
                      </strong>
                    </p>
                  )}
                  {item.topStudents.length > 0 && (
                    <div className="pt-1 border-t border-slate-100 space-y-0.5">
                      <p className="text-[11px] font-semibold text-slate-400">
                        Thí sinh trong nhóm:
                      </p>
                      {item.topStudents.map((st, idx) => (
                        <p key={idx} className="text-[11px] text-slate-600 truncate">
                          • {st.full_name || st.student_id} ({st.score.toFixed(2)})
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              );
            }}
          />
          <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={48}>
            {chartData.map((entry, index) => (
              <Cell
                key={index}
                fill={entry.count > 0 ? entry.color : "#F1F5F9"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
