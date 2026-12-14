import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

export default function FilterDropdown({
  label,
  options = [],
  value,
  onChange,
  className = "",
  minWidth = "min-w-[140px]",
  disabled = false,
  emptyValueUsesPlaceholder = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectedOption = options.find(
    (option) => (typeof option === "string" ? option : option.value) === value,
  );
  const selectedLabel =
    typeof selectedOption === "string"
      ? selectedOption
      : selectedOption?.label || selectedOption?.value;
  const displayLabel =
    value === "" && emptyValueUsesPlaceholder ? label : selectedLabel || label;
  const handleSelect = (optionValue) => {
    if (disabled) return;
    onChange?.(optionValue);
    setIsOpen(false);
  };

  const handleTriggerKeyDown = (event) => {
    if (disabled) return;
    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setIsOpen(true);
      requestAnimationFrame(() => {
        menuRef.current?.querySelector('[role="option"]')?.focus();
      });
    }
  };

  const handleMenuKeyDown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setIsOpen(false);
      dropdownRef.current?.querySelector("button")?.focus();
      return;
    }

    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;

    event.preventDefault();
    const menuOptions = Array.from(
      menuRef.current?.querySelectorAll('[role="option"]') || [],
    );
    if (!menuOptions.length) return;

    const currentIndex = menuOptions.indexOf(document.activeElement);
    let nextIndex = currentIndex;
    if (event.key === "ArrowDown") nextIndex = (currentIndex + 1) % menuOptions.length;
    if (event.key === "ArrowUp") nextIndex = (currentIndex - 1 + menuOptions.length) % menuOptions.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = menuOptions.length - 1;
    menuOptions[nextIndex]?.focus();
  };

  return (
    <div className={`relative w-full sm:w-auto ${className}`} ref={dropdownRef}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => !disabled && setIsOpen((open) => !open)}
        onKeyDown={handleTriggerKeyDown}
        className={`flex h-10 w-full items-center justify-between gap-2 rounded-lg border px-3 text-sm font-medium transition-colors sm:w-auto ${minWidth} ${
          disabled
            ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-500"
            : "cursor-pointer border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        } ${isOpen ? "ring-1 ring-emerald-500" : ""}`}
      >
        <span className="min-w-0 truncate text-left">{displayLabel}</span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`shrink-0 text-slate-500 transition-transform duration-200 dark:text-slate-400 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen && !disabled && (
        <div
          role="listbox"
          ref={menuRef}
          onKeyDown={handleMenuKeyDown}
          className="app-dropdown-scroll-area absolute left-0 top-full z-[999] mt-2 max-h-60 w-max min-w-full max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900 sm:min-w-[180px]"
        >
          {options.length > 0 ? (
            <div className="flex flex-col gap-0.5">
              {options.map((option, index) => {
                const optionValue = typeof option === "string" ? option : option.value;
                const optionLabel =
                  typeof option === "string" ? option : option.label || option.value;
                const isSelected = optionValue === value;

                return (
                  <button
                    key={optionValue ?? index}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(optionValue)}
                    className={`w-full cursor-pointer rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors sm:text-sm ${
                      isSelected
                        ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200"
                        : "text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                    }`}
                  >
                    {optionLabel}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="px-3 py-2 text-center text-xs italic text-slate-400">
              No options available
            </div>
          )}
        </div>
      )}
    </div>
  );
}
