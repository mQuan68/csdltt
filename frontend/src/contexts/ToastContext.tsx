// frontend/src/contexts/ToastContext.tsx
"use client";

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from "lucide-react";

export type ToastType = "success" | "error" | "warning" | "info";

interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
}

interface ToastContextType {
  showToast: (
    title: string,
    type?: ToastType,
    message?: string,
    durationMs?: number
  ) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const TOAST_STYLES: Record<
  ToastType,
  { bg: string; border: string; text: string; icon: ReactNode }
> = {
  success: {
    bg: "bg-[#D1FAE5]",
    border: "border-emerald-300",
    text: "text-[#065F46]",
    icon: <CheckCircle2 className="w-5 h-5 text-[#065F46] shrink-0" />,
  },
  warning: {
    bg: "bg-[#FEF3C7]",
    border: "border-amber-300",
    text: "text-[#92400E]",
    icon: <AlertTriangle className="w-5 h-5 text-[#92400E] shrink-0" />,
  },
  error: {
    bg: "bg-[#FFE4E6]",
    border: "border-rose-300",
    text: "text-[#9F1239]",
    icon: <XCircle className="w-5 h-5 text-[#9F1239] shrink-0" />,
  },
  info: {
    bg: "bg-[#E0F2FE]",
    border: "border-sky-300",
    text: "text-[#075985]",
    icon: <Info className="w-5 h-5 text-[#075985] shrink-0" />,
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (
      title: string,
      type: ToastType = "success",
      message?: string,
      durationMs = 3800
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, type, title, message }]);
      setTimeout(() => {
        removeToast(id);
      }, durationMs);
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {/* Khung hiển thị Toast cố định góc dưới phải */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-md w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => {
          const st = TOAST_STYLES[t.type];
          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-start gap-3 px-4 py-3.5 rounded-2xl border shadow-lg transition-all duration-200 ${st.bg} ${st.border} ${st.text}`}
            >
              <div className="mt-0.5">{st.icon}</div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold leading-snug">{t.title}</p>
                {t.message && (
                  <p className="text-xs opacity-90 mt-1 leading-relaxed break-words">
                    {t.message}
                  </p>
                )}
              </div>
              <button
                onClick={() => removeToast(t.id)}
                className="p-1 rounded-lg hover:bg-black/5 transition-colors"
                aria-label="Đóng thông báo"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextType {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast phải được sử dụng bên trong ToastProvider");
  }
  return context;
}

