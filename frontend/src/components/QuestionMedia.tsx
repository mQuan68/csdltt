// frontend/src/components/QuestionMedia.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  Image as ImageIcon,
  ImageOff,
  ZoomIn,
  X,
  Plus,
  Upload,
  Trash2,
  Sparkles,
  ExternalLink,
  Code2,
  Sigma,
} from "lucide-react";

// 3 Sơ đồ minh họa học thuật chuẩn SVG nhẹ (dùng được ngay không phụ thuộc mạng ngoài)
const SAMPLE_DIAGRAMS: { label: string; subject: string; url: string }[] = [
  {
    label: "Đồ thị hàm số (Toán)",
    subject: "Toán",
    url:
      "data:image/svg+xml;utf8," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="260" viewBox="0 0 440 260">
          <rect width="440" height="260" rx="16" fill="#F8FAFC"/>
          <g stroke="#E2E8F0" stroke-width="1">
            <line x1="40" y1="50" x2="400" y2="50"/><line x1="40" y1="90" x2="400" y2="90"/>
            <line x1="40" y1="170" x2="400" y2="170"/><line x1="40" y1="210" x2="400" y2="210"/>
            <line x1="140" y1="20" x2="140" y2="240"/><line x1="180" y1="20" x2="180" y2="240"/>
            <line x1="260" y1="20" x2="260" y2="240"/><line x1="300" y1="20" x2="300" y2="240"/>
          </g>
          <line x1="40" y1="130" x2="405" y2="130" stroke="#334155" stroke-width="2"/>
          <line x1="220" y1="238" x2="220" y2="20" stroke="#334155" stroke-width="2"/>
          <polygon points="408,130 398,125 398,135" fill="#334155"/>
          <polygon points="220,16 215,26 225,26" fill="#334155"/>
          <path d="M 135 225 C 165 40, 195 40, 220 110 C 245 180, 275 180, 305 25" fill="none" stroke="#4F46E5" stroke-width="3.2"/>
          <circle cx="180" cy="70" r="4.5" fill="#059669"/><circle cx="260" cy="150" r="4.5" fill="#E11D48"/>
          <line x1="180" y1="70" x2="180" y2="130" stroke="#94A3B8" stroke-dasharray="4 3"/>
          <line x1="260" y1="150" x2="260" y2="130" stroke="#94A3B8" stroke-dasharray="4 3"/>
          <text x="392" y="148" font-family="sans-serif" font-size="13" font-weight="bold" fill="#1E293B">x</text>
          <text x="230" y="28" font-family="sans-serif" font-size="13" font-weight="bold" fill="#1E293B">y</text>
          <text x="205" y="146" font-family="sans-serif" font-size="12" fill="#475569">O</text>
          <text x="172" y="146" font-family="sans-serif" font-size="12" fill="#059669">-1</text>
          <text x="256" y="125" font-family="sans-serif" font-size="12" fill="#E11D48">1</text>
          <text x="290" y="52" font-family="sans-serif" font-size="13" font-weight="bold" fill="#4F46E5">y = f(x)</text>
        </svg>`
      ),
  },
  {
    label: "Mạch điện R-L-C (Vật lý)",
    subject: "Vật lý",
    url:
      "data:image/svg+xml;utf8," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="460" height="170" viewBox="0 0 460 170">
          <rect width="460" height="170" rx="16" fill="#F8FAFC"/>
          <line x1="40" y1="90" x2="115" y2="90" stroke="#1E293B" stroke-width="2.5"/>
          <rect x="115" y="74" width="70" height="32" rx="4" fill="#E0F2FE" stroke="#0369A1" stroke-width="2.2"/>
          <text x="144" y="95" font-family="sans-serif" font-size="15" font-weight="bold" fill="#075985">R</text>
          <line x1="185" y1="90" x2="225" y2="90" stroke="#1E293B" stroke-width="2.5"/>
          <path d="M 225 90 Q 235 62 245 90 Q 255 62 265 90 Q 275 62 285 90 Q 295 62 305 90" fill="none" stroke="#6D28D9" stroke-width="2.5"/>
          <text x="260" y="60" font-family="sans-serif" font-size="15" font-weight="bold" fill="#6B21A8">L</text>
          <line x1="305" y1="90" x2="352" y2="90" stroke="#1E293B" stroke-width="2.5"/>
          <line x1="352" y1="66" x2="352" y2="114" stroke="#047857" stroke-width="3"/>
          <line x1="366" y1="66" x2="366" y2="114" stroke="#047857" stroke-width="3"/>
          <text x="353" y="55" font-family="sans-serif" font-size="15" font-weight="bold" fill="#065F46">C</text>
          <line x1="366" y1="90" x2="420" y2="90" stroke="#1E293B" stroke-width="2.5"/>
          <circle cx="40" cy="90" r="5" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.5"/>
          <circle cx="420" cy="90" r="5" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.5"/>
          <text x="34" y="118" font-family="sans-serif" font-size="14" font-weight="bold" fill="#1E293B">A</text>
          <text x="414" y="118" font-family="sans-serif" font-size="14" font-weight="bold" fill="#1E293B">B</text>
          <text x="165" y="145" font-family="sans-serif" font-size="12" fill="#475569">Mạch xoay chiều R - L - C mắc nối tiếp</text>
        </svg>`
      ),
  },
  {
    label: "Cây chỉ mục B-Tree (Tin học)",
    subject: "Tin học",
    url:
      "data:image/svg+xml;utf8," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="460" height="200" viewBox="0 0 460 200">
          <rect width="460" height="200" rx="16" fill="#F8FAFC"/>
          <line x1="200" y1="58" x2="95" y2="125" stroke="#64748B" stroke-width="2"/>
          <line x1="230" y1="58" x2="230" y2="125" stroke="#64748B" stroke-width="2"/>
          <line x1="260" y1="58" x2="365" y2="125" stroke="#64748B" stroke-width="2"/>
          <rect x="175" y="24" width="110" height="36" rx="8" fill="#EEF2FF" stroke="#4F46E5" stroke-width="2"/>
          <line x1="230" y1="24" x2="230" y2="60" stroke="#4F46E5" stroke-width="1.5"/>
          <text x="195" y="47" font-family="monospace" font-size="14" font-weight="bold" fill="#312E81">25</text>
          <text x="248" y="47" font-family="monospace" font-size="14" font-weight="bold" fill="#312E81">50</text>
          <rect x="40" y="125" width="110" height="36" rx="8" fill="#D1FAE5" stroke="#059669" stroke-width="1.8"/>
          <text x="62" y="148" font-family="monospace" font-size="13" font-weight="bold" fill="#065F46">10 | 18</text>
          <rect x="175" y="125" width="110" height="36" rx="8" fill="#D1FAE5" stroke="#059669" stroke-width="1.8"/>
          <text x="197" y="148" font-family="monospace" font-size="13" font-weight="bold" fill="#065F46">30 | 42</text>
          <rect x="310" y="125" width="110" height="36" rx="8" fill="#D1FAE5" stroke="#059669" stroke-width="1.8"/>
          <text x="332" y="148" font-family="monospace" font-size="13" font-weight="bold" fill="#065F46">60 | 85</text>
          <text x="148" y="185" font-family="sans-serif" font-size="11" fill="#64748B">Cấu trúc cây B-Tree bậc 3 (O(log N))</text>
        </svg>`
      ),
  },
];

export function QuestionMediaGallery({
  urls,
  compact = false,
}: {
  urls?: string[] | null;
  compact?: boolean;
}) {
  const validUrls = (urls || []).map((u) => (u || "").trim()).filter(Boolean);
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!zoomUrl) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomUrl(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomUrl]);

  if (validUrls.length === 0) return null;

  if (compact) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E0F2FE] text-[#075985] border border-sky-200 text-[11px] font-semibold">
        <ImageIcon className="w-3 h-3" />
        {validUrls.length} hình
      </span>
    );
  }

  return (
    <>
      <div
        className={`grid gap-3 my-2 ${
          validUrls.length === 1 ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"
        }`}
      >
        {validUrls.map((url, idx) => {
          const isFailed = !!failedUrls[url];
          return (
            <div
              key={`${idx}-${url.slice(0, 40)}`}
              className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 flex flex-col items-center justify-center gap-2 relative group"
            >
              {isFailed ? (
                <div className="py-4 px-3 text-center space-y-1.5">
                  <ImageOff className="w-6 h-6 text-slate-400 mx-auto" />
                  <p className="text-xs font-medium text-slate-500">
                    Không tải được hình minh họa #{idx + 1}
                  </p>
                  {!url.startsWith("data:") && (
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-[11px] text-primary-600 hover:underline"
                    >
                      Mở liên kết gốc <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ) : (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={`Hình minh họa ${idx + 1}`}
                    onError={() =>
                      setFailedUrls((prev) => ({ ...prev, [url]: true }))
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      setZoomUrl(url);
                    }}
                    className="max-h-64 w-auto max-w-full rounded-lg object-contain cursor-zoom-in bg-white p-1 border border-slate-100 shadow-2xs"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setZoomUrl(url);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-primary-600 transition-colors"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                    {validUrls.length > 1
                      ? `Hình ${idx + 1} (Nhấn để phóng to)`
                      : "Hình minh họa (Nhấn để phóng to)"}
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>

      {zoomUrl && (
        <div
          className="fixed inset-0 !m-0 z-[130] bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setZoomUrl(null);
          }}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-white rounded-2xl p-3 shadow-2xl border border-slate-200 flex flex-col items-center gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomUrl(null)}
              aria-label="Đóng hình phóng to"
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-slate-900 text-white hover:bg-slate-700 flex items-center justify-center shadow-lg"
              title="Đóng (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomUrl}
              alt="Phóng to hình minh họa"
              className="max-h-[82vh] max-w-full object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </>
  );
}

const FORMULA_SNIPPETS: { label: string; snippet: string; title: string }[] = [
  {
    label: "Phân số",
    snippet: "$\\frac{a}{b}$",
    title: "Chèn phân số LaTeX",
  },
  {
    label: "Căn bậc 2",
    snippet: "$\\sqrt{x^2 + 1}$",
    title: "Chèn căn thức",
  },
  {
    label: "Tích phân",
    snippet: "$\\int_{0}^{1} f(x)\\,dx$",
    title: "Chèn tích phân xác định",
  },
  {
    label: "Hệ PT",
    snippet: "\n$$\\begin{cases} 2x + y = 5 \\\\ x - y = 1 \\end{cases}$$\n",
    title: "Chèn hệ phương trình hiển thị riêng dòng",
  },
  {
    label: "Hóa học",
    snippet: "$\\text{Fe}_2\\text{O}_3 + 3\\text{CO} \\xrightarrow{t^\\circ} 2\\text{Fe} + 3\\text{CO}_2$",
    title: "Chèn phương trình phản ứng hóa học",
  },
  {
    label: "Dao động",
    snippet: "$x = A\\cos(\\omega t + \\varphi)$",
    title: "Chèn phương trình dao động điều hòa",
  },
  {
    label: "Inline Code",
    snippet: "`db.questions.find()`",
    title: "Chèn tên hàm / lệnh ngắn",
  },
  {
    label: "Khối Code Python",
    snippet:
      "\n```python\ndef binary_search(arr, target):\n    left, right = 0, len(arr) - 1\n    while left <= right:\n        mid = (left + right) // 2\n        if arr[mid] == target:\n            return mid\n    return -1\n```\n",
    title: "Chèn khối mã nguồn Python có tô màu cú pháp",
  },
  {
    label: "Khối Code MongoDB",
    snippet:
      '\n```javascript\ndb.exam_attempts.aggregate([\n  { $match: { status: "SUBMITTED" } },\n  { $group: { _id: "$exam_id", avgScore: { $avg: "$total_score" } } }\n]);\n```\n',
    title: "Chèn khối truy vấn MongoDB / JavaScript",
  },
];

export function FormulaCodeToolbar({
  onInsert,
}: {
  onInsert: (snippet: string) => void;
}) {
  return (
    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
          <Sigma className="w-3.5 h-3.5 text-primary-600" />
          Chèn nhanh công thức KaTeX &amp; Code:
        </span>
        <span>
          Cú pháp: <code className="px-1 rounded bg-white border">$...$</code>{" "}
          (công thức),{" "}
          <code className="px-1 rounded bg-white border">`...`</code> (lệnh),{" "}
          <code className="px-1 rounded bg-white border">```python ... ```</code>
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {FORMULA_SNIPPETS.map((item) => {
          const isCode = item.label.includes("Code");
          return (
            <button
              key={item.label}
              type="button"
              title={item.title}
              onClick={() => onInsert(item.snippet)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                isCode
                  ? "bg-slate-800 text-emerald-300 border-slate-700 hover:bg-slate-900"
                  : "bg-white text-slate-700 border-slate-200 hover:border-primary-300 hover:bg-primary-50/50 hover:text-primary-800"
              }`}
            >
              {isCode && <Code2 className="w-3 h-3" />}
              + {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

async function compressImageFileToDataUrl(file: File): Promise<string> {
  if (file.type === "image/svg+xml" && file.size <= 150_000) {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Không đọc được file ảnh"));
      reader.readAsDataURL(file);
    });
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Không đọc được file ảnh"));
    reader.readAsDataURL(file);
  });

  return await new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 840;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const webp = canvas.toDataURL("image/webp", 0.82);
      resolve(webp.length < rawDataUrl.length ? webp : rawDataUrl);
    };
    img.onerror = () => reject(new Error("Tệp hình ảnh không hợp lệ"));
    img.src = rawDataUrl;
  });
}

export function MediaUrlsEditor({
  urls,
  onChange,
  onError,
}: {
  urls: string[];
  onChange: (nextUrls: string[]) => void;
  onError?: (msg: string) => void;
}) {
  const [urlInput, setUrlInput] = useState("");
  const [uploading, setUploading] = useState(false);

  const handleAddUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (
      !trimmed.startsWith("https://") &&
      !trimmed.startsWith("http://") &&
      !trimmed.startsWith("/") &&
      !trimmed.startsWith("data:image/")
    ) {
      onError?.("URL hình ảnh phải bắt đầu bằng https://, http:// hoặc /");
      return;
    }
    if (!urls.includes(trimmed)) {
      onChange([...urls, trimmed]);
    }
    setUrlInput("");
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      onError?.("Vui lòng chọn tệp hình ảnh (PNG, JPG, WebP, SVG)");
      return;
    }
    setUploading(true);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      if (compressed.length > 480_000) {
        onError?.("Ảnh sau nén vẫn lớn hơn 480KB, vui lòng chọn ảnh gọn hơn");
        return;
      }
      if (!urls.includes(compressed)) {
        onChange([...urls, compressed]);
      }
    } catch {
      onError?.("Không thể xử lý tệp hình ảnh đã chọn");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5">
          <ImageIcon className="w-3.5 h-3.5 text-primary-600" />
          Hình ảnh / Sơ đồ minh họa
        </label>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-500" />
            Mẫu nhanh:
          </span>
          {SAMPLE_DIAGRAMS.map((d) => (
            <button
              key={d.label}
              type="button"
              onClick={() => {
                if (!urls.includes(d.url)) onChange([...urls, d.url]);
              }}
              className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-primary-50 hover:text-primary-700 text-[11px] font-medium text-slate-600 transition-colors"
            >
              + {d.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAddUrl();
            }
          }}
          placeholder="Dán URL hình ảnh (https://...) rồi bấm Thêm..."
          className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-xs outline-none focus:border-primary-500"
        />
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleAddUrl}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm URL
          </button>

          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary-50 hover:bg-primary-100/80 text-primary-800 border border-primary-200 text-xs font-semibold cursor-pointer transition-colors">
            <Upload className="w-3.5 h-3.5" />
            {uploading ? "Đang nén..." : "Tải ảnh từ máy"}
            <input
              type="file"
              accept="image/*"
              onChange={handleUploadFile}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {urls.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          {urls.map((u, idx) => (
            <div
              key={`${idx}-${u.slice(0, 32)}`}
              className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center gap-3 justify-between"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={u}
                  alt={`Minh họa ${idx + 1}`}
                  className="w-14 h-14 rounded-lg object-contain bg-white border border-slate-200 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-700">
                    Hình minh họa #{idx + 1}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate max-w-[180px]">
                    {u.startsWith("data:image/")
                      ? `Ảnh nhúng trực tiếp (${Math.round(u.length / 1024)} KB)`
                      : u}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onChange(urls.filter((_, i) => i !== idx))}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                title="Gỡ hình minh họa này"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
