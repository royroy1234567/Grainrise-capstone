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
        className={`flex items-center gap-2 border border-gray-200 bg-white px-3 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 w-full sm:w-auto justify-center transition-colors cursor-pointer ${
          isInvalidRange
            ? "border-red-400 text-red-700 bg-red-50/40"
            : isFiltered
            ? "border-emerald-500 text-emerald-700 bg-emerald-50/40"
            : ""
        }`}
      >
        <span>{triggerLabel}</span>
        <Calendar
          size={16}
          className={
            isInvalidRange
              ? "text-red-600"
              : isFiltered
              ? "text-emerald-600"
              : "text-gray-500"
          }
        />
      </button>

      {showPicker && (
        <div className="absolute top-full mt-2 right-0 bg-white border border-gray-200 rounded-xl shadow-lg p-4 z-30 w-64">
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                From Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={handleStartDateChange}
                className={`w-full px-2 py-1.5 border rounded text-sm focus:outline-none ${
                  isInvalidRange
                    ? "border-red-400 focus:border-red-500"
                    : "border-gray-300 focus:border-emerald-600"
                }`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                To Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={handleEndDateChange}
                className={`w-full px-2 py-1.5 border rounded text-sm focus:outline-none ${
                  isInvalidRange
                    ? "border-red-400 focus:border-red-500"
                    : "border-gray-300 focus:border-emerald-600"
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
                className="flex-1 px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors cursor-pointer"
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
