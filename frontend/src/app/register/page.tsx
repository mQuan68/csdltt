// frontend/src/app/register/page.tsx
"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import {
  Database,
  GraduationCap,
  BookOpenCheck,
  UserPlus,
  Eye,
  EyeOff,
} from "lucide-react";

export default function RegisterPage() {
  const [form, setForm] = useState({
    username: "",
    email: "",
    password: "",
    full_name: "",
    role: "STUDENT" as "STUDENT" | "TEACHER",
    grade: "12",
    class_name: "",
    school: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const { register } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const updateField = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const parsedGrade = Number(form.grade) || 12;
      await register({
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
        full_name: form.full_name.trim(),
        role: form.role,
        profile:
          form.role === "STUDENT"
            ? {
                grade: parsedGrade,
                class_name: form.class_name.trim() || `${parsedGrade}A1`,
                school: form.school.trim() || "THPT Chuyên Hà Nội - Amsterdam",
              }
            : {
                grade: parsedGrade,
                class_name: null,
                school: form.school.trim() || "THPT Chuyên Hà Nội - Amsterdam",
              },
      });
      showToast("Đăng ký thành công", "success");
      router.push("/login");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Đăng ký thất bại";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#EEF2FF] via-[#F8FAFC] to-[#FDFBF7] p-4 sm:p-6">
      <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 sm:p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-primary-600 flex items-center justify-center shrink-0">
            <Database className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-800">
              Đăng ký tài khoản
            </h1>
            <p className="text-xs text-slate-500">
              Điền thông tin để tạo tài khoản mới trên hệ thống
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 px-4 py-3 rounded-xl bg-[#FFE4E6] border border-rose-300 text-[#9F1239] text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="reg-fullname"
              className="block text-sm font-semibold text-slate-700 mb-1"
            >
              Họ và tên *
            </label>
            <input
              id="reg-fullname"
              name="full_name"
              type="text"
              value={form.full_name}
              onChange={(e) => updateField("full_name", e.target.value)}
              required
              placeholder="Nguyễn Văn B"
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-200 focus:border-primary-500 outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="reg-username"
                className="block text-sm font-semibold text-slate-700 mb-1"
              >
                Tên đăng nhập *
              </label>
              <input
                id="reg-username"
                name="username"
                type="text"
                value={form.username}
                onChange={(e) => updateField("username", e.target.value)}
                required
                minLength={3}
                placeholder="nguyenvanb"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-200 focus:border-primary-500 outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="reg-password"
                className="block text-sm font-semibold text-slate-700 mb-1"
              >
                Mật khẩu *
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={form.password}
                  onChange={(e) => updateField("password", e.target.value)}
                  required
                  minLength={6}
                  placeholder="Tối thiểu 6 ký tự"
                  className="w-full pl-3.5 pr-11 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-200 focus:border-primary-500 outline-none"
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
          </div>

          <div>
            <label
              htmlFor="reg-email"
              className="block text-sm font-semibold text-slate-700 mb-1"
            >
              Email *
            </label>
            <input
              id="reg-email"
              name="email"
              type="email"
              value={form.email}
              onChange={(e) => updateField("email", e.target.value)}
              required
              placeholder="nguyenvanb@edtech.vn"
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-200 focus:border-primary-500 outline-none"
            />
          </div>

          <div>
            <span className="block text-sm font-semibold text-slate-700 mb-1.5">
              Vai trò
            </span>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => updateField("role", "STUDENT")}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border-2 text-sm font-semibold transition-all ${
                  form.role === "STUDENT"
                    ? "border-emerald-500 bg-[#D1FAE5]/60 text-[#065F46]"
                    : "border-slate-200 text-slate-600 hover:border-slate-300"
                }`}
              >
                <GraduationCap className="w-4 h-4" />
                Học sinh
              </button>
              <button
                type="button"
                onClick={() => updateField("role", "TEACHER")}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border-2 text-sm font-semibold transition-all ${
                  form.role === "TEACHER"
                    ? "border-sky-500 bg-[#E0F2FE]/60 text-[#075985]"
                    : "border-slate-200 text-slate-600 hover:border-slate-300"
                }`}
              >
                <BookOpenCheck className="w-4 h-4" />
                Giáo viên
              </button>
            </div>
          </div>

          {form.role === "STUDENT" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="reg-grade"
                  className="block text-sm font-semibold text-slate-700 mb-1"
                >
                  Khối lớp
                </label>
                <select
                  id="reg-grade"
                  name="grade"
                  value={form.grade}
                  onChange={(e) => updateField("grade", e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:ring-2 focus:ring-primary-200 focus:border-primary-500 outline-none"
                >
                  <option value="10">Khối 10</option>
                  <option value="11">Khối 11</option>
                  <option value="12">Khối 12</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="reg-class"
                  className="block text-sm font-semibold text-slate-700 mb-1"
                >
                  Lớp
                </label>
                <input
                  id="reg-class"
                  name="class_name"
                  type="text"
                  value={form.class_name}
                  onChange={(e) => {
                    const val = e.target.value;
                    updateField("class_name", val);
                    if (/^(10|11|12)/.test(val.trim())) {
                      updateField("grade", val.trim().slice(0, 2));
                    }
                  }}
                  placeholder={`VD: ${form.grade}A1`}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-200 focus:border-primary-500 outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="reg-school"
                  className="block text-sm font-semibold text-slate-700 mb-1"
                >
                  Trường học
                </label>
                <input
                  id="reg-school"
                  name="school"
                  type="text"
                  value={form.school}
                  onChange={(e) => updateField("school", e.target.value)}
                  placeholder="VD: THPT Chuyên Hà Nội - Amsterdam"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-200 focus:border-primary-500 outline-none"
                />
              </div>
            </div>
          ) : (
            <div>
              <label
                htmlFor="reg-teacher-school"
                className="block text-sm font-semibold text-slate-700 mb-1"
              >
                Đơn vị công tác / Trường
              </label>
              <input
                id="reg-teacher-school"
                name="school"
                type="text"
                value={form.school}
                onChange={(e) => updateField("school", e.target.value)}
                placeholder="VD: THPT Chuyên Hà Nội - Amsterdam"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-200 focus:border-primary-500 outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-semibold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2 min-h-[42px]"
          >
            <UserPlus className="w-4 h-4" />
            {loading ? "Đang xử lý..." : "Đăng ký"}
          </button>
        </form>

        <p className="text-center text-sm text-slate-500 mt-6">
          Đã có tài khoản?{" "}
          <Link
            href="/login"
            className="text-primary-600 hover:text-primary-700 font-semibold"
          >
            Đăng nhập
          </Link>
        </p>
      </div>
    </div>
  );
}
