// frontend/src/app/admin/page.tsx
"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { useToast } from "@/contexts/ToastContext";
import ConfirmModal from "@/components/ConfirmModal";
import SchemaValidationLab from "@/components/SchemaValidationLab";
import { SkeletonCard, SkeletonTable } from "@/components/Skeleton";
import type {
  User,
  UserRole,
  UserStatus,
  SystemStatsResponse,
} from "@/lib/types";
import {
  Users,
  FileQuestion,
  ClipboardList,
  Activity,
  Search,
  Lock,
  Unlock,
  RefreshCw,
  KeyRound,
  ArrowUp,
  ArrowDown,
} from "lucide-react";

function AdminDashboardContent() {
  const { showToast } = useToast();
  const searchParams = useSearchParams();

  const urlTab =
    searchParams.get("tab") === "validation" ? "validation" : "overview";
  const [activeTab, setActiveTab] = useState<"overview" | "validation">(urlTab);

  useEffect(() => {
    setActiveTab(urlTab);
  }, [urlTab]);

  const [stats, setStats] = useState<SystemStatsResponse | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loadingStats, setLoadingStats] = useState(true);
  const [loadingUsers, setLoadingUsers] = useState(true);

  const [roleFilter, setRoleFilter] = useState<UserRole | "">("");
  const [statusFilter, setStatusFilter] = useState<UserStatus | "">("");
  const [searchKeyword, setSearchKeyword] = useState("");
  const [idSortOrder, setIdSortOrder] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageJumpInput, setPageJumpInput] = useState("1");
  const PAGE_SIZE = 15;

  const [confirmUser, setConfirmUser] = useState<User | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const data = await api.getSystemStats();
      setStats(data);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.detail : "Không thể tải thống kê";
      showToast(msg, "error");
    } finally {
      setLoadingStats(false);
    }
  }, [showToast]);

  const loadUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const res = await api.getUsers({
        role: roleFilter,
        status: statusFilter,
      });
      setUsers(res.items);
      setPage(1);
      setPageJumpInput("1");
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.detail
          : "Không thể tải danh sách người dùng";
      showToast(msg, "error");
    } finally {
      setLoadingUsers(false);
    }
  }, [roleFilter, statusFilter, showToast]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const filteredAndSortedUsers = React.useMemo(() => {
    const filtered = users.filter((u) => {
      if (!searchKeyword.trim()) return true;
      const kw = searchKeyword.toLowerCase();
      return (
        u.full_name?.toLowerCase().includes(kw) ||
        u.username?.toLowerCase().includes(kw) ||
        u.email?.toLowerCase().includes(kw) ||
        u.id?.toLowerCase().includes(kw)
      );
    });

    return [...filtered].sort((a, b) => {
      const cmp = (a.id || "").localeCompare(b.id || "", undefined, {
        numeric: true,
        sensitivity: "base",
      });
      return idSortOrder === "asc" ? cmp : -cmp;
    });
  }, [users, searchKeyword, idSortOrder]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredAndSortedUsers.length / PAGE_SIZE)
  );
  const safePage = Math.min(page, totalPages);
  const pagedUsers = filteredAndSortedUsers.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  useEffect(() => {
    setPageJumpInput(String(safePage));
  }, [safePage]);

  const handleToggleUserStatus = async () => {
    if (!confirmUser) return;
    const nextStatus: UserStatus =
      confirmUser.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setUpdatingStatus(true);
    try {
      await api.updateUserStatus(confirmUser.id, nextStatus);
      showToast(
        nextStatus === "ACTIVE"
          ? `Đã mở khóa ${confirmUser.username}`
          : `Đã khóa ${confirmUser.username}`,
        "success"
      );
      setConfirmUser(null);
      loadUsers();
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.detail : "Không thể cập nhật trạng thái";
      showToast(msg, "error");
    } finally {
      setUpdatingStatus(false);
    }
  };

  const ROLE_BADGE: Record<string, string> = {
    ADMIN: "bg-[#F3E8FF] text-[#6B21A8] border-purple-200",
    TEACHER: "bg-[#E0F2FE] text-[#075985] border-sky-200",
    STUDENT: "bg-[#D1FAE5] text-[#065F46] border-emerald-200",
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-slate-800">
          {activeTab === "validation"
            ? "Kiểm tra Schema"
            : "Người dùng & Hệ thống"}
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          {activeTab === "validation"
            ? "Kiểm chứng các ràng buộc dữ liệu $jsonSchema trực tiếp trên tầng MongoDB"
            : "Tổng quan dữ liệu, danh sách người dùng và chỉ mục cơ sở dữ liệu"}
        </p>
      </div>

      {/* 4 Thẻ thống kê (Chỉ hiển thị ở mục Người dùng & Hệ thống) */}
      {activeTab === "overview" &&
        (loadingStats ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <SkeletonCard rows={2} />
            <SkeletonCard rows={2} />
            <SkeletonCard rows={2} />
            <SkeletonCard rows={2} />
          </div>
        ) : (
          stats && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Người dùng (users)
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-[#F3E8FF] text-[#6B21A8] flex items-center justify-center">
                    <Users className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-2xl font-bold text-slate-800">
                  {stats.collections.users.total.toLocaleString("vi-VN")}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Admin:{" "}
                  {(stats.collections.users.by_role.ADMIN || 0).toLocaleString(
                    "vi-VN"
                  )}{" "}
                  • Giáo viên:{" "}
                  {(
                    stats.collections.users.by_role.TEACHER || 0
                  ).toLocaleString("vi-VN")}{" "}
                  • Học sinh:{" "}
                  {(
                    stats.collections.users.by_role.STUDENT || 0
                  ).toLocaleString("vi-VN")}
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Câu hỏi (questions)
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-[#E0F2FE] text-[#075985] flex items-center justify-center">
                    <FileQuestion className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-2xl font-bold text-slate-800">
                  {stats.collections.questions.total.toLocaleString("vi-VN")}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  4 định dạng câu hỏi
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Đề thi (exams)
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-[#FEF3C7] text-[#92400E] flex items-center justify-center">
                    <ClipboardList className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-2xl font-bold text-slate-800">
                  {stats.collections.exams.total.toLocaleString("vi-VN")}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Đã công bố: {stats.collections.exams.published}
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Lượt làm bài (exam_attempts)
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-[#D1FAE5] text-[#065F46] flex items-center justify-center">
                    <Activity className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-2xl font-bold text-slate-800">
                  {stats.collections.exam_attempts.total.toLocaleString("vi-VN")}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Đã nộp:{" "}
                  {stats.collections.exam_attempts.submitted.toLocaleString(
                    "vi-VN"
                  )}
                </p>
              </div>
            </div>
          )
        ))}

      {activeTab === "validation" ? (
        <SchemaValidationLab />
      ) : (
        <>
          {/* Bảng Quản lý Người dùng */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-800">
                  Danh sách người dùng (
                  {filteredAndSortedUsers.length.toLocaleString("vi-VN")})
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setIdSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
                  }
                  className="md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-primary-700"
                >
                  Mã
                  {idSortOrder === "asc" ? (
                    <ArrowUp className="w-3.5 h-3.5" />
                  ) : (
                    <ArrowDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    aria-label="Tìm kiếm người dùng"
                    value={searchKeyword}
                    onChange={(e) => {
                      setSearchKeyword(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Tìm theo mã, tên, username..."
                    className="pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm w-full focus:ring-2 focus:ring-primary-200 focus:border-primary-500 outline-none"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <select
                    aria-label="Lọc theo vai trò"
                    value={roleFilter}
                    onChange={(e) =>
                      setRoleFilter(e.target.value as UserRole | "")
                    }
                    className="flex-1 sm:flex-initial px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm bg-white outline-none focus:border-primary-500"
                  >
                    <option value="">Tất cả vai trò</option>
                    <option value="ADMIN">ADMIN</option>
                    <option value="TEACHER">TEACHER</option>
                    <option value="STUDENT">STUDENT</option>
                  </select>

                  <select
                    aria-label="Lọc theo trạng thái"
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as UserStatus | "")
                    }
                    className="flex-1 sm:flex-initial px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm bg-white outline-none focus:border-primary-500"
                  >
                    <option value="">Tất cả trạng thái</option>
                    <option value="ACTIVE">Đang hoạt động</option>
                    <option value="INACTIVE">Đã khóa</option>
                  </select>

                  <button
                    type="button"
                    aria-label="Làm mới danh sách"
                    onClick={() => {
                      loadStats();
                      loadUsers();
                    }}
                    className="w-9 h-9 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center justify-center shrink-0"
                    title="Làm mới"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {loadingUsers ? (
              <div className="p-5">
                <SkeletonTable rows={6} />
              </div>
            ) : filteredAndSortedUsers.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-400">
                Không tìm thấy người dùng phù hợp
              </div>
            ) : (
              <>
                {/* Giao diện Thẻ trên Mobile (< md) — Không cắt chữ, thao tác 1 chạm */}
                <div className="md:hidden divide-y divide-slate-100">
                  {pagedUsers.map((u) => {
                    const isActive = u.status !== "INACTIVE";
                    return (
                      <div key={u.id} className="p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2.5 py-0.5 rounded-lg bg-primary-50/80 text-primary-800 font-mono font-semibold text-xs border border-primary-100">
                              {u.id}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                ROLE_BADGE[u.role] ?? ROLE_BADGE.STUDENT
                              }`}
                            >
                              {u.role}
                            </span>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              isActive
                                ? "bg-[#D1FAE5] text-[#065F46]"
                                : "bg-[#FFE4E6] text-[#9F1239]"
                            }`}
                          >
                            {isActive ? "Hoạt động" : "Đã khóa"}
                          </span>
                        </div>

                        <div>
                          <p className="text-sm font-bold text-slate-800">
                            {u.full_name}
                          </p>
                          <p className="text-xs text-slate-500 break-all mt-0.5">
                            @{u.username} • {u.email}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-xs text-slate-500 min-w-0 truncate">
                            {u.profile?.class_name
                              ? `${u.profile.class_name} • ${u.profile.school || ""}`
                              : u.profile?.school || "—"}
                          </span>

                          {u.role !== "ADMIN" && (
                            <button
                              type="button"
                              onClick={() => setConfirmUser(u)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                                isActive
                                  ? "bg-[#FFE4E6]/70 hover:bg-[#FFE4E6] text-[#9F1239]"
                                  : "bg-[#D1FAE5]/70 hover:bg-[#D1FAE5] text-[#065F46]"
                              }`}
                            >
                              {isActive ? (
                                <>
                                  <Lock className="w-3.5 h-3.5" />
                                  Khóa
                                </>
                              ) : (
                                <>
                                  <Unlock className="w-3.5 h-3.5" />
                                  Mở khóa
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Giao diện Bảng trên Tablet / Desktop (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full min-w-[820px] text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 px-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setIdSortOrder((prev) =>
                                prev === "asc" ? "desc" : "asc"
                              )
                            }
                            className="inline-flex items-center gap-1.5 text-primary-700 hover:text-primary-800 font-bold uppercase"
                            title="Sắp xếp theo mã định danh"
                          >
                            <span>Mã định danh</span>
                            {idSortOrder === "asc" ? (
                              <ArrowUp className="w-3.5 h-3.5" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </th>
                        <th className="py-3.5 px-4 min-w-[200px]">
                          Họ và tên / Email
                        </th>
                        <th className="py-3.5 px-4">Username</th>
                        <th className="py-3.5 px-4 text-center">Vai trò</th>
                        <th className="py-3.5 px-4 min-w-[180px]">
                          Đơn vị / Lớp
                        </th>
                        <th className="py-3.5 px-4 text-center">Trạng thái</th>
                        <th className="py-3.5 px-4 text-right whitespace-nowrap">
                          Thao tác
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {pagedUsers.map((u) => {
                        const isActive = u.status !== "INACTIVE";
                        return (
                          <tr
                            key={u.id}
                            className="hover:bg-slate-50/70 transition-colors"
                          >
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className="inline-block px-2.5 py-1 rounded-lg bg-primary-50/80 text-primary-800 font-semibold text-xs border border-primary-100">
                                {u.id}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-slate-800">
                                {u.full_name}
                              </p>
                              <p className="text-xs text-slate-400">{u.email}</p>
                            </td>
                            <td className="py-3 px-4 text-xs font-medium text-slate-600">
                              {u.username}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <span
                                className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                                  ROLE_BADGE[u.role] ?? ROLE_BADGE.STUDENT
                                }`}
                              >
                                {u.role}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-500">
                              {u.profile?.class_name ? (
                                <span>
                                  {u.profile.class_name} • {u.profile.school}
                                </span>
                              ) : (
                                u.profile?.school || "—"
                              )}
                            </td>
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              <span
                                className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                  isActive
                                    ? "bg-[#D1FAE5] text-[#065F46]"
                                    : "bg-[#FFE4E6] text-[#9F1239]"
                                }`}
                              >
                                {isActive ? "ACTIVE" : "INACTIVE"}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {u.role !== "ADMIN" ? (
                                <button
                                  type="button"
                                  onClick={() => setConfirmUser(u)}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                                    isActive
                                      ? "bg-[#FFE4E6]/70 hover:bg-[#FFE4E6] text-[#9F1239]"
                                      : "bg-[#D1FAE5]/70 hover:bg-[#D1FAE5] text-[#065F46]"
                                  }`}
                                >
                                  {isActive ? (
                                    <>
                                      <Lock className="w-3.5 h-3.5" />
                                      Khóa
                                    </>
                                  ) : (
                                    <>
                                      <Unlock className="w-3.5 h-3.5" />
                                      Mở khóa
                                    </>
                                  )}
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400 pr-2">
                                  —
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Phân trang thông minh có nhảy nhanh tới trang bất kỳ */}
                <div className="px-4 sm:px-5 py-3.5 bg-slate-50/50 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
                  <span>
                    Hiển thị{" "}
                    <strong>
                      {filteredAndSortedUsers.length === 0
                        ? 0
                        : (safePage - 1) * PAGE_SIZE + 1}
                      –
                      {Math.min(
                        safePage * PAGE_SIZE,
                        filteredAndSortedUsers.length
                      )}
                    </strong>{" "}
                    / {filteredAndSortedUsers.length.toLocaleString("vi-VN")}
                  </span>

                  <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage(1)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                        title="Trang đầu"
                      >
                        «
                      </button>
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                      >
                        Trước
                      </button>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() =>
                          setPage((p) => Math.min(totalPages, p + 1))
                        }
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                      >
                        Sau
                      </button>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage(totalPages)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                        title="Trang cuối"
                      >
                        »
                      </button>
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const parsed = Math.min(
                          totalPages,
                          Math.max(1, Number(pageJumpInput) || 1)
                        );
                        setPage(parsed);
                        setPageJumpInput(String(parsed));
                      }}
                      className="inline-flex items-center gap-1.5"
                    >
                      <span>Tới trang</span>
                      <input
                        type="number"
                        aria-label="Số trang cần tới"
                        min={1}
                        max={totalPages}
                        value={pageJumpInput}
                        onChange={(e) => setPageJumpInput(e.target.value)}
                        className="w-14 px-2 py-1 rounded-lg border border-slate-200 bg-white text-center font-semibold text-slate-700 outline-none focus:border-primary-500"
                      />
                      <span>/ {totalPages}</span>
                    </form>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Danh sách Indexes */}
          {stats && stats.indexes.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
              <div className="flex items-center gap-2.5 mb-4">
                <div className="w-8 h-8 rounded-xl bg-primary-50 text-primary-700 flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-800">
                  Chỉ mục cơ sở dữ liệu ({stats.indexes.length})
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {stats.indexes.map((idx) => (
                  <div
                    key={`${idx.collection}-${idx.name}`}
                    className="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 flex flex-col justify-between gap-2 min-w-0"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-1.5">
                      <span className="text-xs font-mono font-bold text-primary-700 break-all min-w-0">
                        {idx.name}
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 font-medium shrink-0">
                        {idx.collection}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-slate-500 truncate min-w-0">
                        [{idx.keys.join(", ")}]
                      </span>
                      {idx.unique && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] shrink-0">
                          UNIQUE
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal xác nhận khóa/mở khóa tài khoản */}
      <ConfirmModal
        open={!!confirmUser}
        title={
          confirmUser?.status === "ACTIVE"
            ? "Khóa tài khoản"
            : "Mở khóa tài khoản"
        }
        description={
          confirmUser?.status === "ACTIVE"
            ? `Vô hiệu hóa tài khoản "${confirmUser?.full_name}" (${confirmUser?.username})?`
            : `Kích hoạt lại tài khoản "${confirmUser?.full_name}" (${confirmUser?.username})?`
        }
        confirmLabel={confirmUser?.status === "ACTIVE" ? "Khóa" : "Mở khóa"}
        variant={confirmUser?.status === "ACTIVE" ? "danger" : "primary"}
        loading={updatingStatus}
        onConfirm={handleToggleUserStatus}
        onCancel={() => setConfirmUser(null)}
      />
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <SkeletonCard rows={2} />
            <SkeletonCard rows={2} />
            <SkeletonCard rows={2} />
            <SkeletonCard rows={2} />
          </div>
          <SkeletonTable rows={6} />
        </div>
      }
    >
      <AdminDashboardContent />
    </Suspense>
  );
}
