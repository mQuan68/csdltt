// frontend/src/components/RichText.tsx
"use client";

import React, { useState } from "react";
import katex from "katex";
import { Copy, Check, Code2 } from "lucide-react";

interface RichTextProps {
  text?: string | null;
  inline?: boolean;
  className?: string;
}

const MONGO_OPERATORS = new Set([
  "match",
  "group",
  "unwind",
  "lookup",
  "project",
  "bucket",
  "facet",
  "sample",
  "sort",
  "limit",
  "skip",
  "set",
  "unset",
  "inc",
  "push",
  "pull",
  "in",
  "nin",
  "gt",
  "gte",
  "lt",
  "lte",
  "ne",
  "eq",
  "or",
  "and",
  "not",
  "elemMatch",
  "text",
  "search",
  "meta",
  "jsonSchema",
  "cond",
  "divide",
  "multiply",
  "sum",
  "avg",
  "min",
  "max",
  "round",
  "first",
  "addToSet",
  "natural",
  "toString",
]);

const CODE_TOKEN_REGEX =
  /(\/\*[\s\S]*?\*\/|(?:#|--|\/\/).*$)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\$[a-zA-Z_][a-zA-Z0-9_]*)|\b(SELECT|FROM|WHERE|JOIN|LEFT|RIGHT|INNER|ON|GROUP|BY|ORDER|HAVING|LIMIT|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|INDEX|AND|OR|NOT|IN|AS|DISTINCT|COUNT|SUM|AVG|MIN|MAX|ASC|DESC|NULL|IS|def|return|if|elif|else|for|while|break|continue|import|from|class|try|except|finally|with|lambda|yield|True|False|None|const|let|var|function|async|await|new|typeof|true|false|null|undefined|void|int|float|double|char|bool|string|public|private|static)\b|\b(db|find|findOne|insertOne|insertMany|updateOne|updateMany|deleteOne|deleteMany|aggregate|createIndex|explain|sort|skip|limit|count_documents|print|len|range|enumerate|map|filter)\b|\b(\d+(?:\.\d+)?)\b/gm;

function renderHighlightedLine(line: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  CODE_TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = CODE_TOKEN_REGEX.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const [full, comment, str, mongoOp, keyword, builtin, num] = match;
    const key = `${match.index}-${full.length}`;
    if (comment !== undefined) {
      nodes.push(
        <span key={key} className="text-slate-400 italic">
          {full}
        </span>
      );
    } else if (str !== undefined) {
      nodes.push(
        <span key={key} className="text-emerald-300">
          {full}
        </span>
      );
    } else if (mongoOp !== undefined) {
      nodes.push(
        <span key={key} className="text-amber-300 font-semibold">
          {full}
        </span>
      );
    } else if (keyword !== undefined) {
      nodes.push(
        <span key={key} className="text-sky-300 font-semibold">
          {full}
        </span>
      );
    } else if (builtin !== undefined) {
      nodes.push(
        <span key={key} className="text-purple-300">
          {full}
        </span>
      );
    } else if (num !== undefined) {
      nodes.push(
        <span key={key} className="text-orange-300">
          {full}
        </span>
      );
    } else {
      nodes.push(full);
    }
    lastIndex = match.index + full.length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }
  return nodes.length > 0 ? nodes : [line];
}

function CodeBlockView({
  language,
  code,
}: {
  language: string;
  code: string;
}) {
  const [copied, setCopied] = useState(false);
  const trimmed = code.replace(/^\r?\n/, "").replace(/\r?\n\s*$/, "");
  const lines = trimmed.split(/\r?\n/);
  const label = (language || "code").toUpperCase();

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(trimmed);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Bỏ qua nếu trình duyệt chặn clipboard
    }
  };

  return (
    <div className="my-2.5 rounded-xl border border-slate-800 bg-slate-900 text-slate-100 overflow-hidden shadow-2xs text-left font-normal">
      <div className="px-3.5 py-1.5 bg-slate-800/90 border-b border-slate-700/80 flex items-center justify-between gap-2 text-[11px] font-mono text-slate-300">
        <span className="inline-flex items-center gap-1.5 font-semibold tracking-wider text-sky-300">
          <Code2 className="w-3.5 h-3.5" />
          {label}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
          title="Sao chép đoạn mã"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-400" />
              <span className="text-emerald-300">Đã chép</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Sao chép</span>
            </>
          )}
        </button>
      </div>
      <div className="p-3.5 overflow-x-auto text-xs font-mono leading-relaxed">
        {lines.length > 1 ? (
          <div className="table w-full border-collapse">
            {lines.map((line, i) => (
              <div key={i} className="table-row">
                <span className="table-cell select-none pr-3 text-right text-slate-500 w-7">
                  {i + 1}
                </span>
                <span className="table-cell whitespace-pre">
                  {renderHighlightedLine(line)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <pre className="whitespace-pre m-0">{renderHighlightedLine(trimmed)}</pre>
        )}
      </div>
    </div>
  );
}

function renderKatexSafe(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      displayMode,
      throwOnError: false,
      strict: "ignore",
      output: "htmlAndMathml",
    });
  } catch {
    return expr;
  }
}

const INLINE_SEGMENT_REGEX =
  /`([^`\n]+)`|\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?!\$)(?!\s)((?:\\.|[^\\\n$])+?)(?<!\s)\$(?!\d)/g;

function renderInlineAndMath(
  segment: string,
  inlineMode: boolean,
  keyPrefix: string
): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let lastIdx = 0;
  INLINE_SEGMENT_REGEX.lastIndex = 0;
  let m: RegExpExecArray | null;

  while ((m = INLINE_SEGMENT_REGEX.exec(segment)) !== null) {
    const [full, inlineCode, blockDollar, blockBracket, inlineParen, singleDollar] =
      m;

    // Tránh nhận nhầm toán tử MongoDB ($match, $group...) viết liền văn bản thường là công thức Toán
    if (singleDollar !== undefined) {
      const firstWord = singleDollar.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s/)?.[1];
      if (firstWord && MONGO_OPERATORS.has(firstWord)) {
        continue;
      }
    }

    if (m.index > lastIdx) {
      out.push(segment.slice(lastIdx, m.index));
    }

    const nodeKey = `${keyPrefix}-${m.index}`;

    if (inlineCode !== undefined) {
      out.push(
        <code
          key={nodeKey}
          className="px-1.5 py-0.5 mx-0.5 rounded-md bg-slate-100 text-[#9F1239] border border-slate-200/90 font-mono text-[0.88em] break-words"
        >
          {inlineCode}
        </code>
      );
    } else if (blockDollar !== undefined || blockBracket !== undefined) {
      const expr = (blockDollar ?? blockBracket) || "";
      const html = renderKatexSafe(expr, !inlineMode);
      out.push(
        inlineMode ? (
          <span
            key={nodeKey}
            className="inline-block align-middle mx-1"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : (
          <span
            key={nodeKey}
            className="block my-2 overflow-x-auto py-1 text-center"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )
      );
    } else {
      const expr = (inlineParen ?? singleDollar) || "";
      const html = renderKatexSafe(expr, false);
      out.push(
        <span
          key={nodeKey}
          className="inline-block align-middle mx-0.5 max-w-full overflow-x-auto"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }

    lastIdx = m.index + full.length;
  }

  if (lastIdx < segment.length) {
    out.push(segment.slice(lastIdx));
  }

  return out;
}

const FENCED_CODE_REGEX = /```([a-zA-Z0-9_+#-]*)[ \t]*\r?\n?([\s\S]*?)```/g;

export default function RichText({
  text,
  inline = false,
  className = "",
}: RichTextProps) {
  if (!text) return null;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  FENCED_CODE_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  let blockIdx = 0;

  while ((match = FENCED_CODE_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(
        ...renderInlineAndMath(
          text.slice(lastIndex, match.index),
          inline,
          `seg-${blockIdx}`
        )
      );
    }
    const lang = match[1] || "";
    const codeBody = match[2] || "";

    if (inline) {
      nodes.push(
        <code
          key={`fenced-inline-${blockIdx}`}
          className="px-2 py-0.5 mx-1 rounded-md bg-slate-800 text-emerald-300 font-mono text-xs whitespace-pre-wrap"
        >
          {codeBody.trim()}
        </code>
      );
    } else {
      nodes.push(
        <CodeBlockView
          key={`fenced-block-${blockIdx}`}
          language={lang}
          code={codeBody}
        />
      );
    }

    lastIndex = match.index + match[0].length;
    blockIdx += 1;
  }

  if (lastIndex < text.length) {
    nodes.push(
      ...renderInlineAndMath(text.slice(lastIndex), inline, `seg-${blockIdx}`)
    );
  }

  if (inline) {
    return <span className={className}>{nodes}</span>;
  }

  return (
    <div className={`whitespace-pre-line break-words ${className}`}>
      {nodes}
    </div>
  );
}
