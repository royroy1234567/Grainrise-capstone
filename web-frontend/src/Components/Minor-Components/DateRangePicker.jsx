import { useState, useRef, useEffect } from "react";
import { Calendar } from "lucide-react";

const DateRangePicker = ({
  onDateChange,
  startDate: controlledStartDate,
  endDate: controlledEndDate,
}) => {
  const [showPicker, setShowPicker] = useState(false);
  const [startDate, setStartDate] = useState(controlledStartDate || "");
  const [endDate, setEndDate] = useState(controlledEndDate || "");
  const dateRef = useRef(null);

  useEffect(() => {
    if (controlledStartDate !== undefined) {
      setStartDate(controlledStartDate || "");
    }
  }, [controlledStartDate]);

  useEffect(() => {
    if (controlledEndDate !== undefined) {
      setEndDate(controlledEndDate || "");
    }
  }, [controlledEndDate]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dateRef.current && !dateRef.current.contains(event.target)) {
        setShowPicker(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const isInvalidRange = Boolean(startDate && endDate && startDate > endDate);

  const handleStartDateChange = (e) => {
    setStartDate(e.target.value);
  };

  const handleEndDateChange = (e) => {
    setEndDate(e.target.value);
  };

  const handleApply = () => {
    if (isInvalidRange) return;
    onDateChange({ startDate, endDate });
    setShowPicker(false);
  };

  const handleReset = () => {
    setStartDate("");
    setEndDate("");
    onDateChange({ startDate: "", endDate: "" });
    setShowPicker(false);
  };

  const isFiltered = Boolean(startDate || endDate);

  const triggerLabel =
    startDate && endDate
      ? `${startDate} - ${endDate}`
      : startDate
      ? `From ${startDate}`
      : endDate
      ? `Until ${endDate}`
      : "Date Range";

  return (
    <div className="relative w-full sm:w-auto" ref={dateRef}>
      <button
        type="button"
        onClick={() => setShowPicker(!showPicker)}
        className={`flex h-10 w-full min-w-[140px] items-center justify-between gap-2 rounded-lg border bg-white px-3 text-sm font-medium text-slate-700 transition-colors sm:w-auto dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 ${
          isInvalidRange
            ? "cursor-pointer border-red-400 bg-red-50/40 text-red-700 dark:bg-red-950/30 dark:text-red-300"
            : isFiltered
            ? "cursor-pointer border-emerald-500 bg-emerald-50/60 text-emerald-800 hover:bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-200"
            : "cursor-pointer border-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
        }`}
      >
        <span>{triggerLabel}</span>
        <Calendar
          size={16}
          className={
            isInvalidRange
              ? "text-red-600"
              : isFiltered
              ? "text-emerald-700 dark:text-emerald-300"
              : "text-slate-500 dark:text-slate-400"
          }
        />
      </button>

      {showPicker && (
        <div className="absolute right-0 top-full z-30 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-4 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                From Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={handleStartDateChange}
                className={`w-full rounded border bg-white px-2 py-1.5 text-sm text-slate-700 focus:outline-none dark:bg-slate-800 dark:text-slate-100 ${
                  isInvalidRange
                    ? "border-red-400 focus:border-red-500 dark:border-red-500"
                    : "border-slate-300 focus:border-emerald-600 dark:border-slate-600"
                }`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                To Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={handleEndDateChange}
                className={`w-full rounded border bg-white px-2 py-1.5 text-sm text-slate-700 focus:outline-none dark:bg-slate-800 dark:text-slate-100 ${
                  isInvalidRange
                    ? "border-red-400 focus:border-red-500 dark:border-red-500"
                    : "border-slate-300 focus:border-emerald-600 dark:border-slate-600"
                }`}
              />
            </div>
            {isInvalidRange && (
              <p className="text-[11px] text-red-600 font-medium" role="alert">
                Start Date cannot be later than End Date.
              </p>
            )}
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={handleReset}
                className="flex-1 cursor-pointer rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Reset
              </button>
              <button
                type="button"
                disabled={isInvalidRange}
                onClick={handleApply}
                className="flex-1 px-3 py-1.5 text-xs font-medium text-white bg-[#0B5D1E] hover:bg-[#084b18] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DateRangePicker;
