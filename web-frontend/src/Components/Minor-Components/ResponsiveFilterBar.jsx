import { useEffect, useRef, useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";

export default function ResponsiveFilterBar({
  search,
  filters,
  action,
  activeFilterCount = 0,
  onReset,
  className = "",
}) {
  const [isOpen, setIsOpen] = useState(false);
  const sheetRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event) => {
      if (event.key === "Escape") setIsOpen(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div className={className}>
      <div className="hidden items-center gap-2.5 md:flex">
        {search}
        <div className="flex flex-wrap items-center gap-2.5">{filters}</div>
        {action && <div className="ml-auto shrink-0">{action}</div>}
      </div>

      <div className="flex items-center gap-2 md:hidden">
        <div className="min-w-0 flex-1">{search}</div>
        {filters ? (
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label="Open filters"
            aria-expanded={isOpen}
            className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <SlidersHorizontal size={17} />
            {activeFilterCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[9px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>
        ) : null}
        {action && <div className="shrink-0">{action}</div>}
      </div>

      {isOpen && (
        <div
          className="fixed inset-0 z-[9999] flex items-end bg-slate-950/55 md:hidden"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsOpen(false);
          }}
        >
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="Filter options"
            className="app-modal-scroll-area max-h-[82dvh] w-full overflow-y-auto rounded-t-2xl border-t border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-700">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Filters</h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Refine the current results.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close filters"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X size={17} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filters}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4 dark:border-slate-700">
              {typeof onReset === "function" && (
                <button
                  type="button"
                  onClick={onReset}
                  className="h-11 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className={`${typeof onReset === "function" ? "" : "col-span-2"} h-11 rounded-lg bg-emerald-700 text-sm font-bold text-white hover:bg-emerald-800`}
              >
                View Results
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
