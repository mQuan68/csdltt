// frontend/src/app/admin/layout.tsx
"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import AppShell from "@/components/AppShell";
import {
  Users,
  ShieldAlert,
  Database,
  BookOpenCheck,
} from "lucide-react";

const ADMIN_NAV = [
  {
    label: "Người dùng & Hệ thống",
    href: "/admin",
    icon: <Users className="w-4 h-4" />,
  },
  {
    label: "Kiểm tra Schema",
    href: "/admin?tab=validation",
    icon: <ShieldAlert className="w-4 h-4" />,
  },
  {
    label: "Ngân hàng câu hỏi",
    href: "/teacher/questions",
    icon: <BookOpenCheck className="w-4 h-4" />,
  },
  {
    label: "Tài liệu API",
    href: "/docs",
    external: true,
    icon: <Database className="w-4 h-4" />,
  },
];

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && (!user || user.role !== "ADMIN")) {
      router.replace("/login");
    }
  }, [user, loading, router]);

  if (loading || !user || user.role !== "ADMIN") {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#F8FAFC]">
        <div className="w-10 h-10 rounded-full border-3 border-primary-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <AppShell sidebarTitle="Quản trị hệ thống" navItems={ADMIN_NAV}>
      {children}
    </AppShell>
  );
}
