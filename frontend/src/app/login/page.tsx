// frontend/src/app/login/page.tsx
"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import {
  Database,
  ShieldCheck,
  BookOpenCheck,
  GraduationCap,
  LogIn,
  Lock,
  Eye,
  EyeOff,
  User as UserIcon,
  ArrowRight,
} from "lucide-react";

interface DemoAccount {
  roleLabel: string;
  username: string;
  userid: string;
  fullName: string;
  desc: string;
  badgeClass: string;
  cardHover: string;
  icon: React.ReactNode;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    roleLabel: "ADMIN",
    username: "admin1",
    userid: "AD000001",
    fullName: "Quản trị viên",
    desc: "Quản lý người dùng, chỉ mục và kiểm tra ràng buộc dữ liệu",
    badgeClass: "bg-[#F3E8FF] text-[#6B21A8] border-purple-200",
    cardHover: "hover:border-purple-300 hover:bg-[#F3E8FF]/25",
    icon: <ShieldCheck className="w-5 h-5 text-[#6B21A8]" />,
  },
  {
    roleLabel: "TEACHER",
    username: "teacher1",
    userid: "TC000001",
    fullName: "Nguyễn Văn Minh",
    desc: "Quản lý ngân hàng câu hỏi, đề thi và thống kê",
    badgeClass: "bg-[#E0F2FE] text-[#075985] border-sky-200",
    cardHover: "hover:border-sky-300 hover:bg-[#E0F2FE]/25",
    icon: <BookOpenCheck className="w-5 h-5 text-[#075985]" />,
  },
  {
    roleLabel: "STUDENT",
    username: "student1",
    userid: "ST000001",
    fullName: "Nguyễn Văn A",
    desc: "Làm bài thi trực tuyến và xem kết quả năng lực",
    badgeClass: "bg-[#D1FAE5] text-[#065F46] border-emerald-200",
    cardHover: "hover:border-emerald-300 hover:bg-[#D1FAE5]/25",
    icon: <GraduationCap className="w-5 h-5 text-[#065F46]" />,
  },
];

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [quickLoadingUser, setQuickLoadingUser] = useState<string | null>(null);

  const { login } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const redirectByRole = (role: string) => {
    if (role === "ADMIN") router.push("/admin");
    else if (role === "TEACHER") router.push("/teacher/questions");
    else router.push("/student/exams");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const loggedUser = await login(username.trim(), password);
      showToast(`Xin chào ${loggedUser.full_name}`, "success");
      redirectByRole(loggedUser.role);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Sai tên đăng nhập hoặc mật khẩu";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemoLogin = async (acc: DemoAccount) => {
    setError("");
    setUsername(acc.username);
    setPassword("123456");
    setQuickLoadingUser(acc.username);
    try {
      const loggedUser = await login(acc.username, "123456");
      showToast(`Đã đăng nhập: ${loggedUser.full_name}`, "success");
      redirectByRole(loggedUser.role);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Không thể kết nối máy chủ";
      setError(msg);
    } finally {
      setQuickLoadingUser(null);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#EEF2FF] via-[#F8FAFC] to-[#FDFBF7] p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Cột trái: Form đăng nhập */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-primary-600 flex items-center justify-center shrink-0">
                <Database className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-800">
                  EdTech Assessment
                </h1>
                <p className="text-xs text-slate-500">
                  Hệ thống ngân hàng câu hỏi đa năng và tổ chức thi trực tuyến
                </p>
              </div>
            </div>

            <h2 className="text-base font-bold text-slate-800 mb-4">
              Đăng nhập hệ thống
            </h2>

            {error && (
              <div className="mb-4 px-4 py-3 rounded-xl bg-[#FFE4E6] border border-rose-300 text-[#9F1239] text-sm font-medium">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="block text-sm font-semibold text-slate-700 mb-1.5"
                >
                  Tên đăng nhập hoặc mã định danh
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-username"
                    name="username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    placeholder="VD: teacher1 hoặc TC000001"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-primary-200 focus:border-primary-500 outline-none transition-all"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-sm font-semibold text-slate-700 mb-1.5"
                >
                  Mật khẩu
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder="Nhập mật khẩu"
                    className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-primary-200 focus:border-primary-500 outline-none transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100/70 transition-colors"
                    title={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !!quickLoadingUser}
                className="w-full py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-semibold text-sm transition-all disabled:opacity-50 flex items-center justify-center gap-2 min-h-[42px]"
              >
                {loading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Đang xử lý...
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    Đăng nhập
                  </>
                )}
              </button>
            </form>
          </div>

          <p className="text-center text-sm text-slate-500 mt-6 pt-4 border-t border-slate-100">
            Chưa có tài khoản?{" "}
            <Link
              href="/register"
              className="text-primary-600 hover:text-primary-700 font-semibold"
            >
              Đăng ký ngay
            </Link>
          </p>
        </div>

        {/* Cột phải: Tài khoản dùng thử 1-Click */}
        <div className="lg:col-span-6 bg-white/90 rounded-2xl border border-slate-200/80 shadow-xs p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-800">
              Đăng nhập nhanh tài khoản dùng thử
            </h2>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Chạm vào một thẻ vai trò bên dưới để vào thẳng hệ thống (mật khẩu chung:{" "}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-slate-700">
                123456
              </code>
              )
            </p>

            <div className="space-y-3">
              {DEMO_ACCOUNTS.map((acc) => {
                const isBusy = quickLoadingUser === acc.username;
                return (
                  <button
                    key={acc.username}
                    type="button"
                    disabled={loading || !!quickLoadingUser}
                    onClick={() => handleQuickDemoLogin(acc)}
                    className={`group w-full text-left p-4 rounded-xl border border-slate-200/90 transition-all flex items-start gap-3.5 ${acc.cardHover} disabled:opacity-50`}
                  >
                    <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200/60 flex items-center justify-center shrink-0">
                      {isBusy ? (
                        <span className="w-4 h-4 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
                      ) : (
                        acc.icon
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-800">
                          {acc.fullName}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                            @{acc.username} • {acc.userid}
                          </span>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${acc.badgeClass}`}
                          >
                            {acc.roleLabel}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-1.5">
                        <p className="text-xs text-slate-500">{acc.desc}</p>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-primary-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
