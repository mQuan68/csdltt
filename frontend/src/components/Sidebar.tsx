// frontend/src/components/Sidebar.tsx
"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { ROLE_META } from "./Navbar";
import { X, ExternalLink } from "lucide-react";

export interface SidebarNavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  badge?: string;
  highlight?: boolean;
  external?: boolean;
}

interface SidebarProps {
  title?: string;
  subtitle?: string;
  items: SidebarNavItem[];
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

function SidebarNavList({
  items,
  isMobile,
  onCloseMobile,
}: {
  items: SidebarNavItem[];
  isMobile: boolean;
  onCloseMobile?: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentTab = searchParams.get("tab");

  return (
    <nav className="space-y-1">
      {items.map((item) => {
        const isExternal = Boolean(item.external) || item.href.startsWith("http");

        let isActive = false;
        if (!isExternal) {
          const [itemPath, itemQuery] = item.href.split("?");
          const itemTab = itemQuery
            ? new URLSearchParams(itemQuery).get("tab")
            : null;

          const hasSiblingWithTab = items.some(
            (other) =>
              other.href !== item.href &&
              other.href.startsWith(`${itemPath}?tab=`)
          );

          if (itemTab) {
            isActive = pathname === itemPath && currentTab === itemTab;
          } else if (hasSiblingWithTab) {
            isActive =
              pathname === itemPath &&
              (!currentTab ||
                currentTab === "overview" ||
                currentTab === "history" ||
                currentTab === "exam");
          } else {
            isActive = pathname === itemPath;
          }
        }

        if (isExternal) {
          return (
            <a
              key={item.href}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={isMobile ? onCloseMobile : undefined}
              className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 transition-all"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-slate-400 shrink-0">{item.icon}</span>
                <span className="whitespace-nowrap">{item.label}</span>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </a>
          );
        }

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={isMobile ? onCloseMobile : undefined}
            className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
              item.highlight
                ? "text-slate-600 bg-slate-50 hover:bg-slate-100 border border-dashed border-slate-300 font-semibold mb-3"
                : isActive
                ? "bg-primary-50 text-primary-800 border border-primary-200/80 font-semibold"
                : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`shrink-0 ${
                  item.highlight
                    ? "text-slate-500"
                    : isActive
                    ? "text-primary-600"
                    : "text-slate-400"
                }`}
              >
                {item.icon}
              </span>
              <span className="leading-snug">{item.label}</span>
            </div>
            {item.badge && (
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  item.highlight
                    ? "bg-purple-200/80 text-[#6B21A8]"
                    : isActive
                    ? "bg-primary-200/70 text-primary-900"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {item.badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

export default function Sidebar({
  title = "Danh mục",
  subtitle,
  items,
  mobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const { user } = useAuth();
  const roleInfo = user ? ROLE_META[user.role] ?? ROLE_META.STUDENT : null;

  const renderLinks = (isMobile = false) => (
    <div className="flex flex-col h-full">
      <div className="px-3 mb-3 flex items-center justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
            {title}
          </p>
          {subtitle && (
            <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
          )}
        </div>
        {isMobile && onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Đóng menu"
            className="w-9 h-9 rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Thẻ thông tin tài khoản hiện hành trong ngăn kéo Mobile */}
      {isMobile && user && (
        <div className="mx-2 mb-3.5 p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-slate-800 truncate">
              {user.full_name}
            </p>
            <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-primary-700 shrink-0">
              {user.id}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500 truncate">
              @{user.username}
              {user.profile?.class_name ? ` • Lớp ${user.profile.class_name}` : ""}
            </span>
            {roleInfo && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${roleInfo.badgeClass}`}
              >
                {roleInfo.icon}
                {roleInfo.label}
              </span>
            )}
          </div>
        </div>
      )}

      <Suspense fallback={<div className="space-y-2 p-2" />}>
        <SidebarNavList
          items={items}
          isMobile={isMobile}
          onCloseMobile={onCloseMobile}
        />
      </Suspense>
    </div>
  );

  return (
    <>
      <aside className="hidden md:block w-68 shrink-0 bg-white border-r border-slate-200/80 self-stretch">
        <div className="sticky top-16 max-h-[calc(100vh-4rem)] overflow-y-auto p-4">
          {renderLinks(false)}
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-50 w-72 max-w-[86vw] bg-white h-full p-4 shadow-2xl overflow-y-auto">
            {renderLinks(true)}
          </aside>
        </div>
      )}
    </>
  );
}
