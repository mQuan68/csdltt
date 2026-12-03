// frontend/src/components/Navbar.tsx
"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import {
  Menu,
  LogOut,
  Database,
  ShieldCheck,
  GraduationCap,
  BookOpenCheck,
} from "lucide-react";

interface NavbarProps {
  onOpenMobileMenu?: () => void;
}

export const ROLE_META: Record<
  string,
  { label: string; shortLabel: string; badgeClass: string; icon: React.ReactNode }
> = {
  ADMIN: {
    label: "Quản trị viên",
    shortLabel: "Admin",
    badgeClass: "bg-[#F3E8FF] text-[#6B21A8] border-purple-200",
    icon: <ShieldCheck className="w-3.5 h-3.5" />,
  },
  TEACHER: {
    label: "Giáo viên",
    shortLabel: "Giáo viên",
    badgeClass: "bg-[#E0F2FE] text-[#075985] border-sky-200",
    icon: <BookOpenCheck className="w-3.5 h-3.5" />,
  },
  STUDENT: {
    label: "Học sinh",
    shortLabel: "Học sinh",
    badgeClass: "bg-[#D1FAE5] text-[#065F46] border-emerald-200",
    icon: <GraduationCap className="w-3.5 h-3.5" />,
  },
};

export default function Navbar({ onOpenMobileMenu }: NavbarProps) {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const handleLogout = () => {
    logout();
    showToast("Đã đăng xuất", "info");
    router.push("/login");
  };

  const roleInfo = user ? ROLE_META[user.role] ?? ROLE_META.STUDENT : null;

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-3 sm:px-6 h-16 flex items-center justify-between gap-2 shadow-2xs">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="md:hidden w-10 h-10 rounded-xl text-slate-600 hover:bg-slate-100 transition-colors flex items-center justify-center shrink-0"
            aria-label="Mở menu điều hướng"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        <Link href="/" className="flex items-center gap-2 sm:gap-2.5 group min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-primary-500 group-hover:bg-primary-600 transition-colors flex items-center justify-center shrink-0">
            <Database className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
          </div>
          <span className="text-sm sm:text-base font-bold text-slate-800 tracking-tight whitespace-nowrap truncate">
            EdTech Assessment
          </span>
        </Link>
      </div>

      {user && (
        <div className="flex items-center gap-2 sm:gap-3.5 shrink-0">
          <div className="flex items-center gap-2">
            <div className="text-right hidden sm:block">
              <div className="flex items-center justify-end gap-2">
                <p className="text-sm font-semibold text-slate-800 leading-none">
                  {user.full_name}
                </p>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-primary-700 border border-slate-200/80">
                  {user.id}
                </span>
              </div>
              {roleInfo && (
                <div className="flex justify-end mt-1">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${roleInfo.badgeClass}`}
                  >
                    {roleInfo.icon}
                    {roleInfo.label}
                  </span>
                </div>
              )}
            </div>

            {/* Nhãn vai trò gọn trên Mobile (< sm) để luôn nhận diện được tài khoản */}
            {roleInfo && (
              <span
                className={`sm:hidden inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-bold border ${roleInfo.badgeClass}`}
                title={`${user.full_name} (${user.id})`}
              >
                {roleInfo.icon}
                {roleInfo.shortLabel}
              </span>
            )}

            <div
              className="w-9 h-9 rounded-xl bg-primary-100 border border-primary-200 flex items-center justify-center text-primary-800 font-bold text-sm shrink-0"
              title={`${user.full_name} (${user.id})`}
            >
              {user.full_name ? user.full_name.charAt(0).toUpperCase() : "U"}
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            aria-label="Đăng xuất"
            className="inline-flex items-center justify-center gap-1.5 min-w-[38px] h-9 px-2.5 sm:px-3 rounded-xl text-xs sm:text-sm font-medium text-rose-700 bg-[#FFE4E6]/60 hover:bg-[#FFE4E6] border border-rose-200/70 transition-colors"
            title="Đăng xuất"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Đăng xuất</span>
          </button>
        </div>
      )}
    </header>
  );
}
