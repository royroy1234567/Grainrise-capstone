/**
 * Shared local-date grouping utility matching the Miller Procurement Receiving History
 * date separator standard ("Today", "Yesterday", "Month Day, Year") for SectionedTableCard.
 *
 * Uses local calendar date (Asia/Manila / browser local time, NOT UTC toISOString())
 * and preserves the caller's existing row sort order (respecting Newest & Oldest).
 */

function toLocalDateKey(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function extractDateKey(rawValue) {
  if (!rawValue) return "";
  if (rawValue instanceof Date && !Number.isNaN(rawValue.getTime())) {
    return toLocalDateKey(rawValue);
  }
  const str = String(rawValue).trim();
  if (!str) return "";

  // Direct YYYY-MM-DD prefix (e.g. "2026-07-16" or "2026-07-16T08:30:00+08:00")
  const isoMatch = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) {
    // If full ISO timestamp with explicit timezone offset/Z, convert to local calendar date
    if (str.includes("T") && (str.endsWith("Z") || /[+-]\d{2}:?\d{2}$/.test(str))) {
      const parsedTz = new Date(str);
      if (!Number.isNaN(parsedTz.getTime())) {
        return toLocalDateKey(parsedTz);
      }
    }
    return isoMatch[1];
  }

  // Human-readable dates (e.g. "July 16, 2026", "Jul 16, 2026 · 10:30 AM", "07/16/2026")
  const cleaned = str.split("·")[0].split("|")[0].trim();
  const parsed = new Date(cleaned);
  if (!Number.isNaN(parsed.getTime())) {
    return toLocalDateKey(parsed);
  }
  return "";
}

export function formatDateSeparatorLabel(dateKey, fallbackLabel = "Undated") {
  if (!dateKey || dateKey === "__undated__") return fallbackLabel;

  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const todayKey = toLocalDateKey(today);
  const yesterdayKey = toLocalDateKey(yesterday);

  if (dateKey === todayKey) return "Today";
  if (dateKey === yesterdayKey) return "Yesterday";

  const parts = dateKey.split("-");
  if (parts.length === 3) {
    const localDate = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (!Number.isNaN(localDate.getTime())) {
      return localDate.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      });
    }
  }
  return dateKey;
}

const DEFAULT_DATE_FIELDS = [
  "raw_received_date",
  "raw_received_at",
  "raw_date",
  "paid_at",
  "payment_date",
  "expense_date",
  "deadline",
  "due_date",
  "completed_at",
  "delivered_at",
  "assigned_at",
  "ordered_at",
  "order_date",
  "transaction_date",
  "created_at",
  "date",
  "dateStr",
  "rawDate",
  "dateLabel",
];

function defaultDateGetter(row) {
  if (!row || typeof row !== "object") return "";
  for (const field of DEFAULT_DATE_FIELDS) {
    if (row[field]) return row[field];
  }
  return "";
}

/**
 * Group an already-filtered, already-paginated array of rows into SectionedTableCard sections
 * with emerald date separator labels ("Today", "Yesterday", "Month Day, Year").
 */
export function groupRowsByDate(rows, getDateValue = defaultDateGetter, fallbackLabel = "Undated") {
  if (!Array.isArray(rows) || rows.length === 0) return [];

  const groups = {};
  const order = [];

  for (const row of rows) {
    const rawVal = typeof getDateValue === "function" ? getDateValue(row) : row?.[getDateValue];
    const key = extractDateKey(rawVal) || "__undated__";
    if (!groups[key]) {
      groups[key] = [];
      order.push(key);
    }
    groups[key].push(row);
  }

  return order.map((key) => ({
    label: formatDateSeparatorLabel(key, fallbackLabel),
    rows: groups[key],
  }));
}

export default groupRowsByDate;
