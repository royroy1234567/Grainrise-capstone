import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  Search,
  ChevronDown,
  X,
  Check,
  Calendar,
  XCircle,
  Edit3,
  Loader2,
  AlertCircle,
  RefreshCw,
  Image as ImageIcon,
  Sparkles,
  CloudRain,
  Thermometer,
  FileText,
} from "lucide-react";
import Breadcrumbs from "../../../Components/Minor-Components/Breadcrumbs";
import SectionedTableCard from "../../../Components/Minor-Components/SectionedTableCard";
import Toast from "../../../Components/Modals/Toast";
import useToast from "../../../Components/hooks/useToast";
import useWarehouseOrderApproval from "../../../Components/hooks/Warehouse/useWarehouseOrderApproval";

// ─── Canonical Status Options ─────────────────────────────────────────────────
const STATUS_OPTIONS = [
  { value: "all", label: "Status" },
  { value: "requested", label: "Requested" },
  { value: "ordered", label: "Ordered" },
  { value: "partially_received", label: "Partially Received" },
  { value: "received", label: "Received" },
  { value: "declined", label: "Declined" },
];

const statusStyleMap = {
  requested: "bg-amber-100/80 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  ordered: "bg-sky-100 text-sky-700 border border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
  partially_received: "bg-purple-100 text-purple-700 border border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800",
  received: "bg-emerald-100 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
  declined: "bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
};

const getStatusLabel = (status) => {
  if (status === "partially_received") return "Partially Received";
  if (!status) return "";
  return status.charAt(0).toUpperCase() + status.slice(1);
};

// ─── Philippine Local Date Helpers (Asia/Manila) ──────────────────────────────
const PH_TIMEZONE = "Asia/Manila";

const getPhTodayIso = () => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: PH_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const map = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  return `${map.year}-${map.month}-${map.day}`;
};

const addDaysIso = (isoDate, days) => {
  if (!isoDate) return "";
  const [y, m, d] = String(isoDate).slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return "";
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().split("T")[0];
};

const getPhDaysFromToday = (days) => addDaysIso(getPhTodayIso(), days);
const getDaysAfter = (dateStr, days) => addDaysIso(dateStr, days);

const getDefaultMonthComparisonLabels = () => {
  const todayIso = getPhTodayIso();
  const [y, m] = todayIso.split("-").map(Number);
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const currentMonth = `${months[m - 1]} ${y}`;
  const nextMonth = m === 12 ? `${months[0]} ${y + 1}` : `${months[m]} ${y}`;
  return { currentMonth, nextMonth };
};

const resolveMediaUrl = (photoPath) => {
  if (!photoPath) return null;
  const trimmed = String(photoPath).trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("data:")
  ) {
    return trimmed;
  }
  let clean = trimmed.replace(/^\/+/, "");
  while (clean.startsWith("media/")) {
    clean = clean.slice(6);
  }
  const envBase = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/$/, "").replace(/\/api$/, "");
  const mediaPath = `/media/${clean}`;
  return envBase ? `${envBase}${mediaPath}` : mediaPath;
};

// ─── Modal Detail Row Sub-Component ───────────────────────────────────────────
function ModalDetailRow({ label, value, isBadge = false, badgeStyle = "", children }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 text-xs sm:text-sm">
      <span className="text-slate-500 dark:text-slate-400 font-medium shrink-0">{label}:</span>
      {children ? (
        <div className="text-right">{children}</div>
      ) : isBadge ? (
        <span
          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${badgeStyle}`}
        >
          {value}
        </span>
      ) : (
        <span className="font-semibold text-slate-800 dark:text-slate-100 text-right break-words max-w-[60%]">
          {value}
        </span>
      )}
    </div>
  );
}

// ─── Historical Demand (Last 12 Months) Sparkbar ──────────────────────────────
function HistoricalDemandBar({ data }) {
  const [hoveredIndex, setHoveredIndex] = useState(null);

  if (!data || data.length === 0) {
    return null;
  }

  const maxVal = Math.max(...data.map((d) => Number(d.total_sold || 0)), 1);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2">
      <div className="flex items-center justify-between text-xs border-b border-slate-100 dark:border-slate-800 pb-2">
        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <span className="inline-block w-2.5 h-2.5 rounded-sm bg-emerald-500" />
          Historical Demand (Last 12 Months)
        </span>
        <span className="text-[10px] text-slate-400 font-medium">Real Sales Only</span>
      </div>

      <div className="relative pt-3">
        {hoveredIndex !== null && data[hoveredIndex] && (
          <div className="pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 rounded-md bg-slate-800 px-2.5 py-1 text-[10px] font-semibold text-white shadow-md z-10 whitespace-nowrap">
            {data[hoveredIndex].month}: {Number(data[hoveredIndex].total_sold || 0).toLocaleString()} kg
          </div>
        )}
        <div className="flex items-end gap-1.5 h-24 pb-1">
          {data.map((item, i) => {
            const val = Number(item.total_sold || 0);
            const heightPct = Math.max(8, (val / maxVal) * 100);
            return (
              <div
                key={item.month_key || i}
                className="group flex flex-1 flex-col items-center gap-1 cursor-pointer"
                onMouseEnter={() => setHoveredIndex(i)}
                onMouseLeave={() => setHoveredIndex(null)}
              >
                <div
                  className="w-full rounded-t-sm bg-emerald-500 transition-all duration-200 group-hover:bg-emerald-600 group-hover:opacity-100 opacity-85"
                  style={{ height: `${heightPct}%`, minHeight: 4 }}
                />
                <span className="text-[9px] text-slate-400 truncate max-w-[36px] group-hover:text-slate-700 dark:group-hover:text-slate-200 font-medium">
                  {item.short_label || String(item.month || "").split(" ")[0]}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Sales This Month vs Forecasted Demand for Next Month Line Graph ───────────
function DemandComparisonLineChart({
  currentActual = 0,
  forecastedDemand = null,
  currentMonthLabel = null,
  nextMonthLabel = null,
}) {
  const [hoveredPoint, setHoveredPoint] = useState(null);
  const fallbackLabels = useMemo(() => getDefaultMonthComparisonLabels(), []);
  const currentMonth = currentMonthLabel || fallbackLabels.currentMonth;
  const nextMonth = nextMonthLabel || fallbackLabels.nextMonth;

  if (forecastedDemand == null && !currentActual) {
    return null;
  }

  const actualVal = Number(currentActual) || 0;
  const forecastVal = forecastedDemand != null ? Number(forecastedDemand) : 0;
  const maxVal = Math.max(actualVal, forecastVal, 10);

  const width = 340;
  const height = 130;
  const padding = { top: 20, right: 36, bottom: 26, left: 36 };
  const chartH = height - padding.top - padding.bottom;

  const x0 = padding.left + 24;
  const x1 = width - padding.right - 24;

  const getY = (val) => padding.top + chartH - (val / maxVal) * chartH;
  const y0 = getY(actualVal);
  const y1 = getY(forecastVal);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 tracking-tight uppercase">
          Sales This Month vs Forecasted Demand for Next Month
        </span>
        <span className="text-[9px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-800">
          AI Trajectory
        </span>
      </div>

      {/* Metric comparison bar */}
      <div className="flex items-center justify-between text-xs pt-1">
        <div>
          <span className="text-[10px] font-semibold text-slate-400 block">
            {currentMonth} (Actual)
          </span>
          <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tracking-tight">
            {actualVal.toLocaleString()} kg
          </span>
        </div>
        <div className="text-right">
          <span className="text-[10px] font-semibold text-slate-400 block">
            {nextMonth} (Forecast)
          </span>
          <span className="text-sm font-extrabold text-amber-600 dark:text-amber-400 tracking-tight">
            {forecastedDemand != null ? `${forecastVal.toLocaleString()} kg` : "—"}
          </span>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400 pt-0.5">
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-1 bg-emerald-500 rounded-full" />
          <span>Current Month Actual</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-0.5 border-t-2 border-dashed border-amber-500" />
          <span>Next Month Forecast Demand</span>
        </div>
      </div>

      <div className="relative pt-1">
        {hoveredPoint && (
          <div className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 rounded-md bg-slate-800 px-2.5 py-1 text-[10px] font-semibold text-white shadow-md z-10 whitespace-nowrap">
            {hoveredPoint.month}: {hoveredPoint.label} {hoveredPoint.val.toLocaleString()} kg
          </div>
        )}
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-32 overflow-visible">
          <line
            x1={padding.left}
            y1={padding.top + chartH / 2}
            x2={width - padding.right}
            y2={padding.top + chartH / 2}
            stroke="#f1f5f9"
            strokeDasharray="2,2"
          />
          <line
            x1={padding.left}
            y1={padding.top + chartH}
            x2={width - padding.right}
            y2={padding.top + chartH}
            stroke="#e2e8f0"
          />

          <line
            x1={x0}
            y1={y0}
            x2={x1}
            y2={y1}
            stroke="#f59e0b"
            strokeWidth="2.5"
            strokeDasharray="5,4"
            strokeLinecap="round"
          />

          <line
            x1={padding.left}
            y1={y0}
            x2={x0}
            y2={y0}
            stroke="#10b981"
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          <circle
            cx={x0}
            cy={y0}
            r={5}
            fill="#10b981"
            stroke="#ffffff"
            strokeWidth="2"
            className="cursor-pointer transition-all"
            onMouseEnter={() =>
              setHoveredPoint({ month: currentMonth, label: "Actual Sales:", val: actualVal })
            }
            onMouseLeave={() => setHoveredPoint(null)}
          />

          <circle
            cx={x1}
            cy={y1}
            r={5}
            fill="#ffffff"
            stroke="#f59e0b"
            strokeWidth="2.5"
            className="cursor-pointer transition-all"
            onMouseEnter={() =>
              setHoveredPoint({ month: nextMonth, label: "Forecasted Demand:", val: forecastVal })
            }
            onMouseLeave={() => setHoveredPoint(null)}
          />

          <text
            x={x0}
            y={Math.max(12, y0 - 8)}
            textAnchor="middle"
            className="text-[10px] fill-emerald-600 dark:fill-emerald-400 font-bold"
          >
            {actualVal.toLocaleString()} kg
          </text>

          <text
            x={x1}
            y={Math.max(12, y1 - 8)}
            textAnchor="middle"
            className="text-[10px] fill-amber-600 dark:fill-amber-400 font-bold"
          >
            {forecastedDemand != null ? `${forecastVal.toLocaleString()} kg` : "—"}
          </text>

          <text
            x={x0}
            y={height - 6}
            textAnchor="middle"
            className="text-[10px] fill-slate-500 dark:fill-slate-400 font-medium"
          >
            {currentMonth}
          </text>
          <text
            x={x1}
            y={height - 6}
            textAnchor="middle"
            className="text-[10px] fill-slate-500 dark:fill-slate-400 font-medium"
          >
            {nextMonth}
          </text>
        </svg>
      </div>
    </div>
  );
}

// ─── Saved Copernicus CDS Climate Forecast ────────────────────────────────────
function CDSClimateForecastCards({ climateData }) {
  if (!climateData || !Array.isArray(climateData.months) || climateData.months.length === 0) {
    return null;
  }

  const months = climateData.months.slice(0, 3);
  const maxRainfall = Math.max(...months.map((m) => Number(m.total_precipitation_mm || 0)), 1);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-3">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
        <div>
          <h4 className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-700 dark:text-slate-200">
            Copernicus CDS Climate Forecast
          </h4>
          <p className="text-[10px] text-slate-400 mt-0.5">
            {climateData.location || "Warehouse Branch"} • Upcoming 3 Months
          </p>
        </div>
        <span className="rounded-md bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 text-[9px] font-bold text-blue-700 dark:text-blue-300 uppercase tracking-wider">
          Copernicus CDS
        </span>
      </div>

      {/* Graph 1: Monthly Rainfall */}
      <div>
        <div className="flex items-center justify-between text-xs mb-1.5">
          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <CloudRain size={13} className="text-blue-500" />
            Monthly Rainfall
          </span>
          <span className="text-[10px] text-slate-400">Total mm</span>
        </div>

        <div className="flex items-end gap-2 h-18 pt-1 border-b border-slate-100 dark:border-slate-800 pb-1">
          {months.map((m, idx) => {
            const rain = Number(m.total_precipitation_mm || 0);
            const heightPct = Math.max(12, (rain / maxRainfall) * 100);
            return (
              <div key={idx} className="flex-1 flex flex-col items-center gap-1">
                <span className="text-[10px] font-bold text-blue-700 dark:text-blue-400">
                  {Math.round(rain)}
                </span>
                <div
                  className="w-full rounded-t-sm bg-blue-500/85 hover:bg-blue-600 transition-all"
                  style={{ height: `${heightPct}%`, minHeight: 6 }}
                />
                <span className="text-[9px] font-medium text-slate-400 truncate max-w-[48px]">
                  {m.short_month || (m.month ? m.month.split(" ")[0] : `M${idx + 1}`)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Graph 2: Average Monthly Temperature */}
      <div>
        <div className="flex items-center justify-between text-xs mb-1.5">
          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <Thermometer size={13} className="text-orange-500" />
            Average Monthly Temperature
          </span>
          <span className="text-[10px] text-slate-400">°C</span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {months.map((m, idx) => {
            const temp = Number(m.average_temperature_c || 0);
            return (
              <div
                key={idx}
                className="flex flex-col items-center justify-center rounded-xl border border-orange-100 dark:border-orange-900/50 bg-orange-50/50 dark:bg-orange-950/30 p-2 text-center"
              >
                <span className="text-[9px] font-medium text-slate-500 dark:text-slate-400">
                  {m.short_month || (m.month ? m.month.split(" ")[0] : `M${idx + 1}`)}
                </span>
                <span className="mt-0.5 text-xs font-extrabold text-orange-700 dark:text-orange-400">
                  {temp.toFixed(1)}°C
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Main Page Component ──────────────────────────────────────────────────────
export default function OrderApproval() {
  const { toasts, showToast, removeToast } = useToast();

  const {
    fetchOrders,
    fetchOrderDetail,
    editOrder,
    declineOrder,
    approveOrder,
    loading: listLoading,
    detailLoading,
    actionLoading,
    error: listError,
    detailError,
  } = useWarehouseOrderApproval();

  const [orders, setOrders] = useState([]);
  const [branches, setBranches] = useState([]);
  const [selectedBranch, setSelectedBranch] = useState("all");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateRange, setDateRange] = useState({ startDate: "", endDate: "" });
  const [tempDateRange, setTempDateRange] = useState({ startDate: "", endDate: "" });
  const [currentPage, setCurrentPage] = useState(1);

  // View Details modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedOrderSummary, setSelectedOrderSummary] = useState(null);
  const [orderDetail, setOrderDetail] = useState(null);
  const [photoLoadError, setPhotoLoadError] = useState(false);

  const modalBodyRef = useRef(null);

  // Edit mode state inside View Details modal
  const [isEditMode, setIsEditMode] = useState(false);
  const [editFormData, setEditFormData] = useState({
    ordered_quantity: "",
    expected_arrival_date: "",
    target_arrival_date: "",
    required_by_date: "",
  });

  // Decline modal state (strictly unstacked, NO X close button, NO outside-click dismiss)
  const [isDeclineModalOpen, setIsDeclineModalOpen] = useState(false);
  const [declineReason, setDeclineReason] = useState("");

  const [showDatePicker, setShowDatePicker] = useState(false);
  const dateRef = useRef(null);

  // ─── Load Orders ────────────────────────────────────────────────────────────
  const loadOrders = useCallback(async () => {
    try {
      const { orders: rows, branches: ownedBranches } = await fetchOrders({
        search,
        status: statusFilter,
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
        warehouseProfileId: selectedBranch,
      });
      setOrders(rows);
      if (ownedBranches.length > 0) {
        setBranches(ownedBranches);
      }
    } catch (err) {
      showToast({
        type: "error",
        title: "Load Error",
        message: err?.data?.message || err?.message || "Failed to load order approvals.",
      });
    }
  }, [fetchOrders, search, statusFilter, dateRange, selectedBranch, showToast]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dateRef.current && !dateRef.current.contains(e.target)) {
        setShowDatePicker(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleDateApply = () => {
    setDateRange(tempDateRange);
    setCurrentPage(1);
    setShowDatePicker(false);
  };

  const handleDateReset = () => {
    setTempDateRange({ startDate: "", endDate: "" });
    setDateRange({ startDate: "", endDate: "" });
    setCurrentPage(1);
    setShowDatePicker(false);
  };

  // ─── Modal Open / Close ─────────────────────────────────────────────────────
  const handleOpenModal = async (orderRow) => {
    const orderRef = orderRow.order_ref || orderRow.id;
    setSelectedOrderSummary(orderRow);
    setIsModalOpen(true);
    setIsEditMode(false);
    setOrderDetail(null);
    setPhotoLoadError(false);

    try {
      const detail = await fetchOrderDetail(orderRef);
      setOrderDetail(detail);
      setEditFormData({
        ordered_quantity: detail?.ordered_quantity ?? "",
        expected_arrival_date: detail?.expected_arrival_date || "",
        target_arrival_date: detail?.target_arrival_date || "",
        required_by_date: detail?.required_by_date || "",
      });
    } catch (err) {
      showToast({
        type: "error",
        title: "Detail Load Error",
        message: err?.data?.message || err?.message || "Failed to load order details.",
      });
    }
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedOrderSummary(null);
    setOrderDetail(null);
    setIsEditMode(false);
    setPhotoLoadError(false);
  };

  const handleRetryDetail = async () => {
    if (!selectedOrderSummary) return;
    const orderRef = selectedOrderSummary.order_ref || selectedOrderSummary.id;
    try {
      const detail = await fetchOrderDetail(orderRef);
      setOrderDetail(detail);
      setEditFormData({
        ordered_quantity: detail?.ordered_quantity ?? "",
        expected_arrival_date: detail?.expected_arrival_date || "",
        target_arrival_date: detail?.target_arrival_date || "",
        required_by_date: detail?.required_by_date || "",
      });
    } catch (err) {
      showToast({
        type: "error",
        title: "Detail Load Error",
        message: err?.data?.message || err?.message || "Failed to load order details.",
      });
    }
  };

  // ─── Edit Mode Actions (Scroll to Top) ──────────────────────────────────────
  const handleStartEdit = () => {
    if (!orderDetail || orderDetail.status !== "requested" || !orderDetail.can_manage) return;
    setEditFormData({
      ordered_quantity: orderDetail.ordered_quantity ?? "",
      expected_arrival_date: orderDetail.expected_arrival_date || "",
      target_arrival_date: orderDetail.target_arrival_date || "",
      required_by_date: orderDetail.required_by_date || "",
    });
    setIsEditMode(true);

    setTimeout(() => {
      if (modalBodyRef.current) {
        modalBodyRef.current.scrollTo({ top: 0, behavior: "smooth" });
      }
    }, 0);
  };

  const handleCancelEdit = () => {
    if (orderDetail) {
      setEditFormData({
        ordered_quantity: orderDetail.ordered_quantity ?? "",
        expected_arrival_date: orderDetail.expected_arrival_date || "",
        target_arrival_date: orderDetail.target_arrival_date || "",
        required_by_date: orderDetail.required_by_date || "",
      });
    }
    setIsEditMode(false);
  };

  const handleSaveEdit = async () => {
    if (!orderDetail) return;

    const cleanQtyStr = String(editFormData.ordered_quantity ?? "").trim().replace(/,/g, "");
    const qty = Number(cleanQtyStr);
    if (
      !cleanQtyStr ||
      !/^\d+(\.\d{1,2})?$/.test(cleanQtyStr) ||
      !Number.isFinite(qty) ||
      qty <= 0
    ) {
      showToast({
        type: "warning",
        title: "Invalid Order Quantity",
        message: "Order quantity must be a valid positive number (up to 2 decimal places).",
      });
      return;
    }

    if (
      orderDetail.supplier_source === "grainrise" &&
      orderDetail.miller_availability?.has_exact_match &&
      orderDetail.miller_availability.available_single_batch_max_kg > 0 &&
      qty > Number(orderDetail.miller_availability.available_single_batch_max_kg)
    ) {
      showToast({
        type: "warning",
        title: "Exceeds Miller Stock",
        message: `Order quantity (${qty.toLocaleString()} kg) exceeds the largest available active Miller batch (${Number(
          orderDetail.miller_availability.available_single_batch_max_kg
        ).toLocaleString()} kg).`,
      });
      return;
    }

    if (!editFormData.expected_arrival_date) {
      showToast({
        type: "warning",
        title: "Validation Error",
        message: "Expected Arrival Date is required.",
      });
      return;
    }

    if (!editFormData.target_arrival_date) {
      showToast({
        type: "warning",
        title: "Validation Error",
        message: "Target Arrival Date is required.",
      });
      return;
    }

    if (!editFormData.required_by_date) {
      showToast({
        type: "warning",
        title: "Validation Error",
        message: "Required By Date is required.",
      });
      return;
    }

    const minArrival = getPhDaysFromToday(3);
    if (editFormData.expected_arrival_date < minArrival) {
      showToast({
        type: "warning",
        title: "Invalid Arrival Date",
        message: `Expected Arrival Date must be at least 3 days from today (${minArrival} or later).`,
      });
      return;
    }

    if (editFormData.target_arrival_date < minArrival) {
      showToast({
        type: "warning",
        title: "Invalid Target Date",
        message: `Target Arrival Date must be at least 3 days from today (${minArrival} or later).`,
      });
      return;
    }

    const minRequired = getDaysAfter(editFormData.target_arrival_date, 4);
    if (editFormData.required_by_date < minRequired) {
      showToast({
        type: "warning",
        title: "Invalid Required By Date",
        message: `Required By Date must be at least 4 days after Target Arrival Date (${minRequired} or later).`,
      });
      return;
    }

    try {
      const updated = await editOrder(orderDetail.order_ref || orderDetail.id, {
        ordered_quantity: qty,
        expected_arrival_date: editFormData.expected_arrival_date,
        target_arrival_date: editFormData.target_arrival_date,
        required_by_date: editFormData.required_by_date,
      });
      setOrderDetail(updated);
      setIsEditMode(false);
      showToast({
        type: "success",
        title: "Order Updated",
        message: "Order adjustments saved successfully.",
      });
      loadOrders();
    } catch (err) {
      showToast({
        type: "error",
        title: "Update Failed",
        message: err?.message || "Failed to update order.",
      });
    }
  };

  // ─── Approve Action ─────────────────────────────────────────────────────────
  const handleApprove = async () => {
    if (!orderDetail) return;
    const orderRef = orderDetail.order_ref || orderDetail.id;
    try {
      const res = await approveOrder(orderRef);
      const isGrainrise = res?.approval?.supplier_source === "grainrise";
      showToast({
        type: "success",
        title: "Order Approved",
        message: isGrainrise
          ? `Order ${orderDetail.batch_no} approved and placed as Miller Online Order #${res.approval.miller_online_order_id}.`
          : `Order ${orderDetail.batch_no} approved successfully.`,
      });
      const refreshed = await fetchOrderDetail(orderRef);
      setOrderDetail(refreshed);
      loadOrders();
    } catch (err) {
      showToast({
        type: "error",
        title: "Approval Failed",
        message: err?.message || "Failed to approve order.",
      });
    }
  };

  // ─── Decline Modal Actions (Strictly Unstacked) ─────────────────────────────
  const handleOpenDeclineModal = () => {
    setDeclineReason("");
    setIsModalOpen(false);
    setIsDeclineModalOpen(true);
  };

  const handleCancelDecline = () => {
    setIsDeclineModalOpen(false);
    setDeclineReason("");
    setIsModalOpen(true);
  };

  const handleConfirmDecline = async () => {
    if (!orderDetail) return;
    const trimmed = declineReason.trim();
    if (!trimmed) {
      showToast({
        type: "warning",
        title: "Validation Error",
        message: "Declining reason is required.",
      });
      return;
    }

    try {
      await declineOrder(orderDetail.order_ref || orderDetail.id, trimmed);
      const batchLabel = orderDetail.batch_no;
      setIsDeclineModalOpen(false);
      setSelectedOrderSummary(null);
      setOrderDetail(null);
      setDeclineReason("");
      showToast({
        type: "success",
        title: "Order Declined",
        message: `Order ${batchLabel} has been declined.`,
      });
      loadOrders();
    } catch (err) {
      showToast({
        type: "error",
        title: "Decline Failed",
        message: err?.message || "Failed to decline order.",
      });
    }
  };

  // ─── Table Columns ──────────────────────────────────────────────────────────
  const columns = [
    { key: "variant", label: "Variant", width: "22%" },
    { key: "batch", label: "Batch No.", width: "22%" },
    { key: "supplier", label: "Supplier", width: "24%" },
    {
      key: "status",
      label: "Status",
      width: "18%",
      headerClassName: "text-center",
      cellClassName: "text-center",
      render: (row) => (
        <span
          className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${
            statusStyleMap[row.status] || "bg-gray-100 text-gray-700"
          }`}
        >
          {getStatusLabel(row.status)}
        </span>
      ),
    },
    {
      key: "action",
      label: "Action",
      width: "14%",
      headerClassName: "text-center",
      cellClassName: "text-center",
    },
  ];

  // ─── Pagination (10 per page) ───────────────────────────────────────────────
  const itemsPerPage = 10;
  const totalCount = orders.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * itemsPerPage;
  const paginated = orders.slice(startIndex, startIndex + itemsPerPage);
  const tableSections = useMemo(() => [{ rows: paginated }], [paginated]);

  const resolvedPhotoUrl = useMemo(
    () => resolveMediaUrl(orderDetail?.product_photo_url || orderDetail?.product_photo),
    [orderDetail?.product_photo_url, orderDetail?.product_photo]
  );

  const historicalDemandData = useMemo(
    () =>
      orderDetail?.historical_demand ||
      orderDetail?.forecast_support?.historical_demand ||
      [],
    [orderDetail]
  );

  const currentMonthActualSales = useMemo(
    () =>
      orderDetail?.current_month_sales ??
      orderDetail?.forecast_support?.current_month_sales ??
      0,
    [orderDetail]
  );

  const forecastedDemandQty = useMemo(
    () =>
      orderDetail?.forecast_support?.forecasted_demand_quantity ??
      orderDetail?.forecast_support?.baseline_forecast_quantity ??
      orderDetail?.forecast_support?.recommended_quantity ??
      null,
    [orderDetail]
  );

  const minDateFromToday = getPhDaysFromToday(3);

  return (
    <div className="space-y-6">
      {/* ── Global Floating Toasts ─────────────────────────────────────────── */}
      <Toast toasts={toasts} removeToast={removeToast} />

      {/* ── Breadcrumbs & Header ─────────────────────────────────────────────── */}
      <div className="space-y-1">
        <Breadcrumbs items={[{ label: "Management" }, { label: "Order Approval" }]} />
        <h2 className="text-[clamp(2rem,3vw,2.5rem)] font-bold tracking-[-0.03em] text-slate-900 dark:text-slate-100">
          Order Approval
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Review and approve supplier orders.
        </p>
      </div>

      {/* ── Filter Controls (Search + Branch [if multi] + Status + Date Range) ── */}
      <div className="flex flex-col sm:flex-row gap-3 mb-2 items-stretch sm:items-center justify-between">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          {/* Search Bar */}
          <div className="relative min-w-[240px] max-w-sm flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search variant, batch number, supplier"
              className="w-full pl-9 pr-8 py-2 border border-gray-200 dark:border-slate-700 rounded-lg text-sm focus:ring-1 focus:ring-emerald-500 outline-none bg-white dark:bg-slate-900 placeholder-gray-400 text-gray-700 dark:text-slate-200 h-[38px]"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setCurrentPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* Branch Filter (only rendered when authenticated Manager owns > 1 branch) */}
          {branches.length > 1 && (
            <div className="relative w-full sm:w-auto">
              <select
                value={selectedBranch}
                onChange={(e) => {
                  setSelectedBranch(e.target.value);
                  setCurrentPage(1);
                }}
                className="appearance-none border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-8 py-2 rounded-lg text-sm font-medium text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800 w-full sm:w-auto transition-colors cursor-pointer h-[38px] focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                <option value="all">All Branches</option>
                {branches.map((b) => (
                  <option key={b.warehouse_profile_id} value={String(b.warehouse_profile_id)}>
                    {b.business_name}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={16}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none"
              />
            </div>
          )}

          {/* Status Select Filter */}
          <div className="relative w-full sm:w-auto">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="appearance-none border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-8 py-2 rounded-lg text-sm font-medium text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800 w-full sm:w-auto transition-colors cursor-pointer h-[38px] focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown
              size={16}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none"
            />
          </div>

          {/* Date Range Picker Dropdown */}
          <div className="relative w-full sm:w-auto" ref={dateRef}>
            <button
              type="button"
              onClick={() => setShowDatePicker((prev) => !prev)}
              className={`flex items-center gap-2 border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 rounded-lg text-sm font-medium text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800 w-full sm:w-auto justify-center transition-colors cursor-pointer h-[38px] ${
                dateRange.startDate || dateRange.endDate
                  ? "border-emerald-500 text-emerald-700 dark:text-emerald-300 bg-emerald-50/40 dark:bg-emerald-950/30"
                  : ""
              }`}
            >
              <span>
                {dateRange.startDate || dateRange.endDate
                  ? `${dateRange.startDate || "..."} - ${dateRange.endDate || "..."}`
                  : "Date Range"}
              </span>
              <Calendar
                size={16}
                className={
                  dateRange.startDate || dateRange.endDate ? "text-emerald-600" : "text-gray-500"
                }
              />
            </button>

            {showDatePicker && (
              <div className="absolute top-full mt-2 left-0 sm:left-auto sm:right-0 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl shadow-lg p-4 z-20 w-64">
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-slate-300 mb-1">
                      Start Date
                    </label>
                    <input
                      type="date"
                      value={tempDateRange.startDate}
                      onChange={(e) =>
                        setTempDateRange((prev) => ({ ...prev, startDate: e.target.value }))
                      }
                      className="w-full px-2 py-1.5 border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded text-sm focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-slate-300 mb-1">
                      End Date
                    </label>
                    <input
                      type="date"
                      value={tempDateRange.endDate}
                      onChange={(e) =>
                        setTempDateRange((prev) => ({ ...prev, endDate: e.target.value }))
                      }
                      className="w-full px-2 py-1.5 border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded text-sm focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={handleDateReset}
                      className="flex-1 px-3 py-1.5 text-xs font-medium text-gray-700 dark:text-slate-200 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 rounded transition-colors cursor-pointer"
                    >
                      Reset
                    </button>
                    <button
                      type="button"
                      onClick={handleDateApply}
                      className="flex-1 px-3 py-1.5 text-xs font-medium text-white bg-[#0B5D1E] hover:bg-[#084b18] rounded transition-colors cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Total Badge */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-full text-xs font-semibold text-gray-700 dark:text-slate-200 self-start sm:self-center h-[38px]">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
          <span>{totalCount} {totalCount === 1 ? "order" : "orders"}</span>
        </div>
      </div>

      {/* ── API Error Banner (distinct from empty list) ─────────────────────── */}
      {listError && !listLoading && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" />
            <span>{listError}</span>
          </div>
          <button
            type="button"
            onClick={loadOrders}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer"
          >
            <RefreshCw size={12} /> Retry
          </button>
        </div>
      )}

      {/* ── SectionedTableCard ──────────────────────────────────────────────── */}
      <SectionedTableCard
        columns={columns}
        sections={tableSections}
        currentPage={safePage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
        onViewDetails={handleOpenModal}
        viewDetailsLabel="View Details"
        loading={listLoading}
        footerLabel={
          orders.length > 0
            ? `Showing ${(safePage - 1) * itemsPerPage + 1}–${Math.min(
                safePage * itemsPerPage,
                orders.length
              )} of ${orders.length} orders`
            : "Showing 0 orders"
        }
      />

      {/* ── Centered View Details Modal Overlay ─────────────────────────────── */}
      {isModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div
              className="relative w-full max-w-md sm:max-w-xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                    {orderDetail?.batch_no || selectedOrderSummary?.batch || "Order"}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    Order Approval Details
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                  aria-label="Close details"
                  title="Close details"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Scrollable Modal Body */}
              <div
                ref={modalBodyRef}
                className="px-6 py-4 overflow-y-auto max-h-[calc(90vh-75px)] space-y-4"
              >
                {detailLoading && !orderDetail ? (
                  <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                    <Loader2 size={32} className="animate-spin text-emerald-600 mb-2" />
                    <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                      Loading order details...
                    </p>
                  </div>
                ) : detailError ? (
                  <div className="py-6">
                    <div className="flex items-center gap-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-700 dark:text-rose-300">
                      <AlertCircle size={20} className="shrink-0 text-rose-500" />
                      <div className="flex-1">
                        <p className="font-semibold">Failed to load order details</p>
                        <p className="text-xs text-rose-600 dark:text-rose-400">{detailError}</p>
                      </div>
                      <button
                        type="button"
                        onClick={handleRetryDetail}
                        className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer"
                      >
                        <RefreshCw size={13} /> Retry
                      </button>
                    </div>
                  </div>
                ) : orderDetail ? (
                  <>
                    {/* ── SECTION 1 — INBOUND ORDER DETAILS ─────────────────── */}
                    <div className="space-y-1">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                        Inbound Order Details
                      </div>

                      <ModalDetailRow
                        label="Product Variant"
                        value={orderDetail.variant || "—"}
                      />

                      <ModalDetailRow label="Supplier">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            {orderDetail.supplier || "—"}
                          </span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              orderDetail.supplier_source === "grainrise"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
                                : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                            }`}
                          >
                            {orderDetail.supplier_source === "grainrise"
                              ? "GRAINRISE Miller"
                              : "Non-GRAINRISE"}
                          </span>
                        </div>
                      </ModalDetailRow>

                      <ModalDetailRow
                        label="Contact Number"
                        value={orderDetail.supplier_contact_number || "Not provided"}
                      />

                      <ModalDetailRow
                        label="Email"
                        value={orderDetail.supplier_email || "Not provided"}
                      />

                      {/* Product Photo */}
                      <div className="flex items-center justify-between gap-3 py-1.5 text-xs sm:text-sm">
                        <span className="text-slate-500 dark:text-slate-400 font-medium shrink-0">
                          Product Photo:
                        </span>
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center">
                          {resolvedPhotoUrl && !photoLoadError ? (
                            <img
                              src={resolvedPhotoUrl}
                              alt={orderDetail.variant || "Product photo"}
                              className="h-full w-full object-cover"
                              onError={() => setPhotoLoadError(true)}
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center text-slate-300 dark:text-slate-600">
                              <ImageIcon size={18} />
                              <span className="text-[8px] font-extrabold uppercase tracking-wider text-slate-400">
                                IMG
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Product Description & Saved Additional Instructions */}
                      <div className="flex items-start justify-between gap-3 py-1.5 text-xs sm:text-sm">
                        <span className="text-slate-500 dark:text-slate-400 font-medium shrink-0">
                          Product Description:
                        </span>
                        <span className="font-medium text-slate-700 dark:text-slate-200 text-right text-xs max-w-[60%] break-words whitespace-pre-line">
                          {orderDetail.product_description ? (
                            orderDetail.product_description
                          ) : (
                            <span className="italic text-slate-400">
                              No description provided
                            </span>
                          )}
                        </span>
                      </div>

                      {/* Order Quantity (kg) */}
                      {isEditMode ? (
                        <div className="flex items-center justify-between gap-3 py-1.5 text-xs sm:text-sm">
                          <span className="text-slate-700 dark:text-slate-200 font-bold shrink-0">
                            Order Quantity (kg) *:
                          </span>
                          <div className="flex items-center gap-1.5 max-w-[55%]">
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              value={editFormData.ordered_quantity}
                              onChange={(e) =>
                                setEditFormData((prev) => ({
                                  ...prev,
                                  ordered_quantity: e.target.value,
                                }))
                              }
                              className="w-full px-2.5 py-1 text-xs border border-emerald-500 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 bg-white dark:bg-slate-800 font-semibold text-slate-900 dark:text-slate-100 text-right"
                            />
                            <span className="text-xs font-semibold text-slate-500">kg</span>
                          </div>
                        </div>
                      ) : (
                        <ModalDetailRow
                          label="Order Quantity"
                          value={
                            orderDetail.ordered_quantity_formatted ||
                            `${orderDetail.ordered_quantity} kg`
                          }
                        />
                      )}

                      {/* Expected Arrival Date */}
                      {isEditMode ? (
                        <div className="flex items-center justify-between gap-3 py-1.5 text-xs sm:text-sm">
                          <span className="text-slate-700 dark:text-slate-200 font-bold shrink-0">
                            Expected Arrival Date *:
                          </span>
                          <div className="flex flex-col items-end">
                            <input
                              type="date"
                              min={minDateFromToday}
                              value={editFormData.expected_arrival_date}
                              onChange={(e) =>
                                setEditFormData((prev) => ({
                                  ...prev,
                                  expected_arrival_date: e.target.value,
                                }))
                              }
                              className="px-2.5 py-1 text-xs border border-emerald-500 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 bg-white dark:bg-slate-800 font-semibold text-slate-900 dark:text-slate-100"
                            />
                            <span className="text-[10px] text-slate-400 mt-0.5">
                              At least 3 days from today ({minDateFromToday})
                            </span>
                          </div>
                        </div>
                      ) : (
                        <ModalDetailRow
                          label="Expected Arrival Date"
                          value={orderDetail.expected_arrival_date_formatted || "—"}
                        />
                      )}

                      <ModalDetailRow
                        label="Created Date"
                        value={orderDetail.created_at_formatted || "—"}
                      />

                      <ModalDetailRow
                        label="Status"
                        value={getStatusLabel(orderDetail.status)}
                        isBadge={true}
                        badgeStyle={
                          statusStyleMap[orderDetail.status] || "bg-gray-100 text-gray-700"
                        }
                      />

                      {/* Linked Miller Online Order info for registered Miller orders */}
                      {orderDetail.supplier_source === "grainrise" &&
                        orderDetail.linked_online_order && (
                          <ModalDetailRow
                            label="Miller Online Order"
                            value={`#${orderDetail.linked_online_order.online_order_id} · ${orderDetail.linked_online_order.status}`}
                          />
                        )}
                    </div>

                    {/* Divider */}
                    <div className="border-t border-slate-100 dark:border-slate-800 pt-2" />

                    {/* ── SECTION 2 — DATE REQUIREMENTS ─────────────────────── */}
                    <div className="space-y-1">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                        Date Requirements
                      </div>

                      {/* Target Arrival Date */}
                      {isEditMode ? (
                        <div className="flex items-center justify-between gap-3 py-1.5 text-xs sm:text-sm">
                          <span className="text-slate-700 dark:text-slate-200 font-bold shrink-0">
                            Target Arrival Date *:
                          </span>
                          <div className="flex flex-col items-end">
                            <input
                              type="date"
                              min={minDateFromToday}
                              value={editFormData.target_arrival_date}
                              onChange={(e) =>
                                setEditFormData((prev) => ({
                                  ...prev,
                                  target_arrival_date: e.target.value,
                                }))
                              }
                              className="px-2.5 py-1 text-xs border border-emerald-500 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 bg-white dark:bg-slate-800 font-semibold text-slate-900 dark:text-slate-100"
                            />
                            <span className="text-[10px] text-slate-400 mt-0.5">
                              At least 3 days from today ({minDateFromToday})
                            </span>
                          </div>
                        </div>
                      ) : (
                        <ModalDetailRow
                          label="Target Arrival Date"
                          value={orderDetail.target_arrival_date_formatted || "—"}
                        />
                      )}

                      {/* Required By Date */}
                      {isEditMode ? (
                        <div className="flex items-center justify-between gap-3 py-1.5 text-xs sm:text-sm">
                          <span className="text-slate-700 dark:text-slate-200 font-bold shrink-0">
                            Required By Date *:
                          </span>
                          <div className="flex flex-col items-end">
                            <input
                              type="date"
                              min={
                                editFormData.target_arrival_date
                                  ? getDaysAfter(editFormData.target_arrival_date, 4)
                                  : getPhDaysFromToday(7)
                              }
                              value={editFormData.required_by_date}
                              onChange={(e) =>
                                setEditFormData((prev) => ({
                                  ...prev,
                                  required_by_date: e.target.value,
                                }))
                              }
                              className="px-2.5 py-1 text-xs border border-emerald-500 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 bg-white dark:bg-slate-800 font-semibold text-slate-900 dark:text-slate-100"
                            />
                            <span className="text-[10px] text-slate-400 mt-0.5">
                              {editFormData.target_arrival_date
                                ? `At least 4 days after target (${getDaysAfter(
                                    editFormData.target_arrival_date,
                                    4
                                  )})`
                                : "At least 4 days after Target Arrival Date"}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <ModalDetailRow
                          label="Required By Date"
                          value={orderDetail.required_by_date_formatted || "—"}
                        />
                      )}

                      <ModalDetailRow
                        label="Requested By"
                        value={orderDetail.requested_by || "Not Specified"}
                      />
                    </div>

                    {/* ── SECTION 3 — DECLINED REASON (Only if status == 'declined') ── */}
                    {orderDetail.status === "declined" && (
                      <>
                        <div className="border-t border-slate-100 dark:border-slate-800 pt-2" />
                        <div className="space-y-2">
                          <div className="text-[11px] font-extrabold uppercase tracking-wider text-rose-500 mb-1 flex items-center gap-1.5">
                            <XCircle size={13} /> Declining Reason
                          </div>
                          <div className="bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800 rounded-xl p-3 space-y-2">
                            <div className="text-xs">
                              <span className="font-bold text-rose-800 dark:text-rose-300">
                                Reason for Declining:
                              </span>
                              <p className="mt-1 text-slate-700 dark:text-slate-200 leading-relaxed font-medium whitespace-pre-line">
                                {orderDetail.declined_reason || "No reason specified."}
                              </p>
                            </div>
                            {orderDetail.declined_at && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-rose-200/50 dark:border-rose-900">
                                Declined on:{" "}
                                <span className="font-semibold text-slate-700 dark:text-slate-200">
                                  {orderDetail.declined_at}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </>
                    )}

                    {/* ── SECTION 3 — PROCUREMENT RECEIVING (partially_received / received) ── */}
                    {(orderDetail.status === "partially_received" ||
                      orderDetail.status === "received") &&
                      orderDetail.procurement_receiving && (
                        <>
                          <div className="border-t border-slate-100 dark:border-slate-800 pt-2" />
                          <div className="space-y-2.5">
                            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                              Procurement Receiving
                            </div>

                            <ModalDetailRow
                              label="Total Received"
                              value={orderDetail.procurement_receiving.total_received || "0 kg"}
                            />

                            <ModalDetailRow
                              label="Payment Status"
                              value={orderDetail.procurement_receiving.payment_status || "Pending"}
                              isBadge={true}
                              badgeStyle={
                                orderDetail.procurement_receiving.payment_status?.toLowerCase() ===
                                "paid"
                                  ? "bg-emerald-100 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
                                  : "bg-amber-100 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
                              }
                            />

                            <ModalDetailRow
                              label="Paid By"
                              value={orderDetail.procurement_receiving.paid_by || "Pending"}
                            />

                            <ModalDetailRow
                              label="Receiving Records"
                              value={String(
                                orderDetail.procurement_receiving.records_count ??
                                  orderDetail.procurement_receiving.records?.length ??
                                  0
                              )}
                            />

                            {Array.isArray(orderDetail.procurement_receiving.records) &&
                              orderDetail.procurement_receiving.records.length > 0 && (
                                <div className="mt-3 space-y-1.5">
                                  <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                    Receiving Records ({orderDetail.procurement_receiving.records.length}):
                                  </div>
                                  <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                                    <table className="w-full text-[11px] text-left">
                                      <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700 font-bold">
                                        <tr>
                                          <th className="px-2.5 py-1.5">Ref No.</th>
                                          <th className="px-2.5 py-1.5 text-right">Good</th>
                                          <th className="px-2.5 py-1.5 text-right">Bad</th>
                                          <th className="px-2.5 py-1.5">Received By</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {orderDetail.procurement_receiving.records.map((r, idx) => (
                                          <tr
                                            key={r.receiving_id || idx}
                                            className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50"
                                          >
                                            <td className="px-2.5 py-1.5 font-semibold text-slate-800 dark:text-slate-100">
                                              {r.reference_no}
                                            </td>
                                            <td className="px-2.5 py-1.5 text-right font-medium text-emerald-700 dark:text-emerald-400">
                                              {r.good}
                                            </td>
                                            <td className="px-2.5 py-1.5 text-right font-medium text-rose-600 dark:text-rose-400">
                                              {r.bad}
                                            </td>
                                            <td className="px-2.5 py-1.5 text-slate-600 dark:text-slate-300 font-medium">
                                              {r.received_by}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              )}
                          </div>
                        </>
                      )}

                    {/* ── SECTION 3 — DEMAND FORECASTING SUPPORT (Only if 'requested') ── */}
                    {orderDetail.status === "requested" && (
                      <>
                        <div className="border-t border-slate-100 dark:border-slate-800 pt-2" />
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-400 flex items-center gap-1.5">
                              <Sparkles size={13} className="text-emerald-600 dark:text-emerald-400" />
                              Demand Forecasting Support
                            </div>
                            <span className="text-[10px] text-slate-400 font-medium">
                              Saved Snapshot
                            </span>
                          </div>

                          {orderDetail.forecast_support ? (
                            <div className="space-y-3">
                              {/* 1. Recommended Order Quantity Metric Card */}
                              <div className="bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800 rounded-xl p-3 flex items-center justify-between">
                                <div>
                                  <p className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200">
                                    Recommended Order Quantity
                                  </p>
                                  <p className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80">
                                    Computed by AI Demand Forecasting
                                  </p>
                                </div>
                                <div className="text-base font-extrabold text-emerald-800 dark:text-emerald-300">
                                  {orderDetail.forecast_support.recommended_quantity_formatted ||
                                    `${orderDetail.forecast_support.recommended_quantity} kg`}
                                </div>
                              </div>

                              {/* 2. Historical Demand (Last 12 Months) */}
                              {historicalDemandData.length > 0 && (
                                <HistoricalDemandBar data={historicalDemandData} />
                              )}

                              {/* 3. Sales This Month vs Forecasted Demand for Next Month */}
                              <DemandComparisonLineChart
                                currentActual={currentMonthActualSales}
                                forecastedDemand={forecastedDemandQty}
                                currentMonthLabel={orderDetail.forecast_support.current_month_label}
                                nextMonthLabel={orderDetail.forecast_support.next_month_label}
                              />

                              {/* 4. Saved Copernicus CDS Climate Forecast */}
                              {orderDetail.forecast_support.climate_snapshot && (
                                <CDSClimateForecastCards
                                  climateData={orderDetail.forecast_support.climate_snapshot}
                                />
                              )}

                              {/* 5. Forecast Guide & Market Insights */}
                              {orderDetail.forecast_support.explanation && (
                                <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-3 bg-slate-50 dark:bg-slate-800/60 space-y-1.5">
                                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                                    <FileText size={14} className="text-slate-500" />
                                    Forecast Guide &amp; Market Insights
                                  </div>
                                  <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-h-48 overflow-y-auto whitespace-pre-line pr-1 font-normal">
                                    {orderDetail.forecast_support.explanation}
                                  </div>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-500 dark:text-slate-400 italic text-center">
                              No demand forecasting snapshot recorded for this request.
                            </div>
                          )}
                        </div>
                      </>
                    )}

                    {/* ── BOTTOM ACTIONS (Only for 'requested' purchase requests) ── */}
                    {orderDetail.status === "requested" && orderDetail.can_manage && (
                      <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
                        {isEditMode ? (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={handleCancelEdit}
                              disabled={actionLoading}
                              className="px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={handleSaveEdit}
                              disabled={actionLoading}
                              className="px-4 py-2 text-xs font-semibold text-white bg-[#0B5D1E] hover:bg-[#084b18] rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                            >
                              {actionLoading ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <Check size={14} />
                              )}
                              Save Changes
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={handleStartEdit}
                              className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                            >
                              <Edit3 size={14} /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={handleOpenDeclineModal}
                              className="px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800 rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                            >
                              <XCircle size={14} /> Decline
                            </button>
                            <button
                              type="button"
                              onClick={handleApprove}
                              disabled={actionLoading}
                              className="px-4 py-2 text-xs font-semibold text-white bg-[#0B5D1E] hover:bg-[#084b18] rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                            >
                              {actionLoading ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <Check size={14} />
                              )}
                              Approve
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : null}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ── Declining Reason Modal (Strictly unstacked, NO X button, NO backdrop close) ── */}
      {isDeclineModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-[9995] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div
              className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div>
                <h3 className="font-bold text-gray-900 dark:text-slate-100 text-base">
                  Declining Reason
                </h3>
                <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                  Please specify why this order request is being declined.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Reason for declining *:
                </label>
                <textarea
                  rows={4}
                  maxLength={2000}
                  value={declineReason}
                  onChange={(e) => setDeclineReason(e.target.value)}
                  placeholder="Enter reason for declining this order request..."
                  className="w-full p-3 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-rose-500 focus:border-rose-500 resize-none"
                />
                <div className="text-right text-[10px] text-slate-400">
                  {declineReason.length} / 2000
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleCancelDecline}
                  disabled={actionLoading}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDecline}
                  disabled={actionLoading}
                  className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {actionLoading ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <XCircle size={14} />
                  )}
                  Confirm Decline
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
