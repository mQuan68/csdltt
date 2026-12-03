// frontend/src/app/teacher/layout.tsx
"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import AppShell from "@/components/AppShell";
import type { SidebarNavItem } from "@/components/Sidebar";
import {
  FileQuestion,
  PlusCircle,
  ClipboardList,
  FilePlus2,
  BarChart3,
  UserCheck,
  ArrowLeft,
} from "lucide-react";

const BASE_TEACHER_NAV: SidebarNavItem[] = [
  {
    label: "Ngân hàng câu hỏi",
    href: "/teacher/questions",
    icon: <FileQuestion className="w-4 h-4" />,
  },
  {
    label: "Thêm câu hỏi",
    href: "/teacher/questions/new",
    icon: <PlusCircle className="w-4 h-4" />,
  },
  {
    label: "Danh sách đề thi",
    href: "/teacher/exams",
    icon: <ClipboardList className="w-4 h-4" />,
  },
  {
    label: "Tạo đề thi",
    href: "/teacher/exams/new",
    icon: <FilePlus2 className="w-4 h-4" />,
  },
  {
    label: "Phân tích đề thi",
    href: "/teacher/analytics",
    icon: <BarChart3 className="w-4 h-4" />,
  },
  {
    label: "Hồ sơ học sinh",
    href: "/teacher/analytics?tab=student",
    icon: <UserCheck className="w-4 h-4" />,
  },
];

export default function TeacherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (
      !loading &&
      (!user || (user.role !== "TEACHER" && user.role !== "ADMIN"))
    ) {
      router.replace("/login");
    }
  }, [user, loading, router]);

  if (
    loading ||
    !user ||
    (user.role !== "TEACHER" && user.role !== "ADMIN")
  ) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#F8FAFC]">
        <div className="w-10 h-10 rounded-full border-3 border-primary-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  const navItems: SidebarNavItem[] =
    user.role === "ADMIN"
      ? [
          {
            label: "Quản trị hệ thống",
            href: "/admin",
            icon: <ArrowLeft className="w-4 h-4" />,
            highlight: true,
          },
          ...BASE_TEACHER_NAV,
        ]
      : BASE_TEACHER_NAV;

  return (
    <AppShell sidebarTitle="Giáo viên" navItems={navItems}>
      {children}
    </AppShell>
  );
}
