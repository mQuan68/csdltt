// frontend/src/app/student/layout.tsx
"use client";

import React, { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import AppShell from "@/components/AppShell";
import { ClipboardCheck, History, Award } from "lucide-react";

const STUDENT_NAV = [
  {
    label: "Danh sách đề thi",
    href: "/student/exams",
    icon: <ClipboardCheck className="w-4 h-4" />,
  },
  {
    label: "Lịch sử làm bài",
    href: "/student/results",
    icon: <History className="w-4 h-4" />,
  },
  {
    label: "Hồ sơ năng lực",
    href: "/student/results?tab=profile",
    icon: <Award className="w-4 h-4" />,
  },
];

export default function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const isExamFocusMode = pathname.startsWith("/student/take-exam/");

  useEffect(() => {
    if (!loading && (!user || user.role !== "STUDENT")) {
      router.replace("/login");
    }
  }, [user, loading, router]);

  if (loading || !user || user.role !== "STUDENT") {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#F8FAFC]">
        <div className="w-10 h-10 rounded-full border-3 border-primary-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <AppShell
      sidebarTitle="Học sinh"
      navItems={STUDENT_NAV}
      hideSidebar={isExamFocusMode}
    >
      {children}
    </AppShell>
  );
}
