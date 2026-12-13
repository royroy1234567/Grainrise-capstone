import { ChevronDown } from "lucide-react";

export default function FilterSelect({
  children,
  className = "",
  wrapperClassName = "",
  minWidth = "min-w-[140px]",
  ...selectProps
}) {
  return (
    <div className={`relative w-full sm:w-auto ${wrapperClassName}`}>
      <select
        {...selectProps}
        className={`h-10 w-full ${minWidth} appearance-none rounded-lg border border-slate-200 bg-white px-3 pr-9 text-sm font-medium text-slate-700 outline-none transition hover:bg-slate-50 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 ${className}`}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400"
        size={16}
      />
    </div>
  );
}
