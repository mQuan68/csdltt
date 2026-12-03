// frontend/src/components/Skeleton.tsx
"use client";

import React from "react";

export function SkeletonCard({ rows = 3 }: { rows?: number }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs animate-pulse space-y-3">
      <div className="flex items-center justify-between">
        <div className="h-4 bg-primary-100/70 rounded-full w-28" />
        <div className="h-5 bg-slate-100 rounded-full w-16" />
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className={`h-3.5 bg-slate-100 rounded-full ${
            i === rows - 1 ? "w-2/3" : "w-full"
          }`}
        />
      ))}
    </div>
  );
}

export function SkeletonTable({ rows = 5 }: { rows?: number }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs animate-pulse">
      <div className="h-11 bg-slate-100/80 border-b border-slate-200/60" />
      <div className="divide-y divide-slate-100 p-4 space-y-3">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="flex items-center gap-4 pt-3 first:pt-0">
            <div className="h-4 bg-primary-100/60 rounded-full w-20" />
            <div className="h-4 bg-slate-100 rounded-full flex-1" />
            <div className="h-6 bg-slate-100 rounded-full w-24" />
            <div className="h-8 bg-slate-100 rounded-xl w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}

