import { Search, X } from "lucide-react";
import { splitHighlightedText } from "../../utils/chatMessageSearch";

export function HighlightedMessageText({ text, query }) {
  const segments = splitHighlightedText(text, query);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.match ? (
          <mark
            key={idx}
            className="rounded bg-amber-200 px-0.5 text-slate-900"
          >
            {seg.text}
          </mark>
        ) : (
          <span key={idx}>{seg.text}</span>
        )
      )}
    </>
  );
}

export function ConversationSearchBar({
  query,
  onChange,
  onClear,
  matchCount,
  totalCount,
}) {
  const hasQuery = Boolean(String(query || "").trim());

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/90 px-4 py-2.5">
      <div className="relative min-w-0 flex-1">
        <Search
          size={14}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Search messages in this conversation..."
          aria-label="Search messages in this conversation"
          autoFocus
          className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-8 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#0B5D1E] focus:ring-1 focus:ring-[#0B5D1E]"
        />
        {query && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Clear search text"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {hasQuery && (
        <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#0B5D1E] border border-emerald-200">
          {matchCount} {matchCount === 1 ? "match" : "matches"}
          {typeof totalCount === "number" ? ` of ${totalCount}` : ""}
        </span>
      )}

      <button
        type="button"
        onClick={onClear}
        className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
      >
        Close
      </button>
    </div>
  );
}

export function ConversationSearchEmptyState({ query, onClear }) {
  return (
    <div className="flex h-full min-h-[220px] flex-col items-center justify-center p-6 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <Search size={18} />
      </div>
      <p className="text-sm font-semibold text-slate-700">
        No matching messages found
      </p>
      <p className="mt-1 max-w-xs text-xs text-slate-500">
        No messages in this conversation match &ldquo;{query}&rdquo;.
      </p>
      <button
        type="button"
        onClick={onClear}
        className="mt-3 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
      >
        Clear search
      </button>
    </div>
  );
}
