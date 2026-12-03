// frontend/src/app/page.tsx
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
    } else if (user.role === "ADMIN") {
      router.replace("/admin");
    } else if (user.role === "TEACHER") {
      router.replace("/teacher/questions");
    } else {
      router.replace("/student/exams");
    }
  }, [user, loading, router]);

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-[#F8FAFC] gap-3">
      <div className="w-11 h-11 rounded-full border-3 border-primary-500 border-t-transparent animate-spin" />
      <p className="text-sm font-medium text-slate-500">
        Đang điều hướng theo phân quyền RBAC...
      </p>
    </div>
  );
}

