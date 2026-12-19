import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Info,
  BarChart3,
  TrendingUp,
  BookOpen,
  Image as ImageIcon,
  CloudRain,
  Thermometer,
  Loader2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import Breadcrumbs from "../../../Components/Minor-Components/Breadcrumbs";
import Dropdown from "../../../Components/Minor-Components/Dropdown";
import CustomTextbox from "../../../Components/Minor-Components/CustomTextbox";
import CustomGreenButton from "../../../Components/Minor-Components/CustomGreenButton";
import RichTextEditor from "../../../Components/Minor-Components/RichTextEditor";
import Toast from "../../../Components/Modals/Toast";
import useWarehouseRequestOrders from "../../../Components/hooks/WarehouseEncoder/useWarehouseRequestOrders";

// ─── Philippine Local Date Helpers (Asia/Manila) ─────────────────────────────
const PH_TIMEZONE = "Asia/Manila";

const getPhNowParts = () => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: PH_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());

  const map = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  const hour = map.hour === "24" ? "00" : map.hour;
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    mm: map.month,
    dd: map.day,
    yyyy: map.year,
    hh: hour,
    min: map.minute,
  };
};

const addDaysToIsoDate = (isoDateStr, days) => {
  if (!isoDateStr) return "";
  const [y, m, d] = isoDateStr.split("-").map(Number);
  if (!y || !m || !d) return "";
  const utcDate = new Date(Date.UTC(y, m - 1, d + days));
  return utcDate.toISOString().split("T")[0];
};

const getPhTodayDateString = () => {
  const { yyyy, mm, dd } = getPhNowParts();
  return `${yyyy}-${mm}-${dd}`;
};

const getPhDaysFromToday = (days) => addDaysToIsoDate(getPhTodayDateString(), days);

const getDaysAfter = (dateStr, days) => addDaysToIsoDate(dateStr, days);

const formatDisplayExpiryDate = (dateStr) => {
  if (!dateStr) return null;
  if (typeof dateStr === "string" && /[a-zA-Z]/.test(dateStr)) {
    return dateStr;
  }
  const clean = String(dateStr).slice(0, 10);
  const [y, m, d] = clean.split("-").map(Number);
  if (!y || !m || !d) return null;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[m - 1]} ${d}, ${y}`;
};

const getMonthComparisonLabels = () => {
  const { year, month } = getPhNowParts();
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const currentMonth = `${months[month - 1]} ${year}`;
  const nextMonthIdx = month === 12 ? 0 : month;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = `${months[nextMonthIdx]} ${nextYear}`;
  return { currentMonth, nextMonth };
};

// ─── Media Resolver ───────────────────────────────────────────────────────────
const getBaseServerUrl = () => {
  const envUrl = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/$/, "");
  if (!envUrl) return "";
  return envUrl.replace(/\/api$/, "");
};

const resolveProductImageUrl = (imagePath) => {
  if (!imagePath || typeof imagePath !== "string") return null;
  const trimmed = imagePath.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }
  const base = getBaseServerUrl();
  let cleanPath = trimmed.replace(/^\/+/, "");
  while (cleanPath.startsWith("media/")) {
    cleanPath = cleanPath.slice(6);
  }
  const mediaPath = `/media/${cleanPath}`;
  return base ? `${base}${mediaPath}` : mediaPath;
};

// ─── Client Warehouse Batch Number Preview Helper ─────────────────────────────
// Approved format: XXX - XX - SUPPLIER_INITIALS - MMDDYYYY - HHMM (Asia/Manila)
const extractSupplierInitials = (supplierName) => {
  const words = String(supplierName || "").match(/[A-Za-z]+/g) || [];
  if (words.length >= 2) {
    return words
      .map((w) => w[0])
      .join("")
      .toUpperCase()
      .slice(0, 10);
  }
  if (words.length === 1) {
    const token = words[0].toUpperCase();
    return token.length >= 2 ? token.slice(0, 2) : token.padEnd(2, "X");
  }
  return "SP";
};

const computeWarehouseBatchPreview = (productName, warehouseName, supplierName) => {
  if (!productName || !supplierName) return "";
  const cleanP = String(productName).replace(/[^a-zA-Z]/g, "").toUpperCase();
  const xxx = (cleanP.slice(0, 3) || "RCE").padEnd(3, "X");

  const cleanB = String(warehouseName || "Warehouse").replace(/[^a-zA-Z]/g, "").toUpperCase();
  const xx = (cleanB.slice(0, 2) || "WH").padEnd(2, "X");

  const supInit = extractSupplierInitials(supplierName);
  const { mm, dd, yyyy, hh, min } = getPhNowParts();

  return `${xxx} - ${xx} - ${supInit} - ${mm}${dd}${yyyy} - ${hh}${min}`;
};

// ─── Plain-Text Length Helper for RichTextEditor Notes ────────────────────────
const getPlainTextLength = (html) => {
  if (!html) return 0;
  return String(html)
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\u00a0/g, " ")
    .trim().length;
};

// ─── Section wrapper card ─────────────────────────────────────────────────────
function FormSection({ title, children }) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-[0_4px_14px_rgba(15,23,42,0.06)]">
      <h2 className="mb-6 text-[15px] font-extrabold uppercase tracking-[0.06em] text-slate-800 dark:text-slate-100">
        {title}
      </h2>
      {children}
    </div>
  );
}

// ─── Right Panel Card ─────────────────────────────────────────────────────────
function SideCard({ children, className = "" }) {
  return (
    <div
      className={`rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-[0_4px_14px_rgba(15,23,42,0.06)] ${className}`}
    >
      {children}
    </div>
  );
}

function EmptyChartState({ icon: Icon, message }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-6 text-center">
      <Icon size={28} className="text-slate-300 dark:text-slate-600" strokeWidth={1.5} />
      <p className="max-w-[230px] text-xs leading-relaxed text-slate-400 dark:text-slate-400">
        {message}
      </p>
    </div>
  );
}

// ─── Historical Demand Sparkbar ───────────────────────────────────────────────
function HistoricalDemandBar({ data, hasSelection }) {
  const [hoveredIndex, setHoveredIndex] = useState(null);

  if (!hasSelection) {
    return (
      <EmptyChartState
        icon={BarChart3}
        message="Select a product variant and supplier to view historical demand."
      />
    );
  }

  if (!data || data.length === 0) {
    return (
      <EmptyChartState
        icon={BarChart3}
        message="No historical sales recorded for this product in the last 12 months."
      />
    );
  }

  const maxVal = Math.max(...data.map((d) => Number(d.total_sold || 0)), 1);

  return (
    <div className="relative mt-4">
      {hoveredIndex !== null && data[hoveredIndex] && (
        <div className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 rounded-md bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white shadow-md z-10 whitespace-nowrap">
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
  const fallbackLabels = useMemo(() => getMonthComparisonLabels(), []);
  const currentMonth = currentMonthLabel || fallbackLabels.currentMonth;
  const nextMonth = nextMonthLabel || fallbackLabels.nextMonth;

  if (forecastedDemand == null && !currentActual) {
    return (
      <EmptyChartState
        icon={TrendingUp}
        message="Select an eligible product to view current sales and projected demand."
      />
    );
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
    <div className="mt-3 space-y-2">
      {/* Metric comparison bar */}
      <div className="flex items-center justify-between text-xs border-b border-slate-100 dark:border-slate-800 pb-2">
        <div>
          <span className="text-[11px] font-semibold text-slate-400 block">
            {currentMonth} (Actual)
          </span>
          <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 tracking-tight">
            {actualVal.toLocaleString()} kg
          </span>
        </div>
        <div className="text-right">
          <span className="text-[11px] font-semibold text-slate-400 block">
            {nextMonth} (Forecast)
          </span>
          <span className="text-base font-extrabold text-amber-600 dark:text-amber-400 tracking-tight">
            {forecastedDemand != null ? `${forecastVal.toLocaleString()} kg` : "—"}
          </span>
        </div>
      </div>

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
          <div className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 rounded-md bg-slate-800 px-2.5 py-1 text-[10px] font-semibold text-white shadow-md z-10 whitespace-nowrap">
            {hoveredPoint.month}: {hoveredPoint.label} {hoveredPoint.val.toLocaleString()} kg
          </div>
        )}
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-32 overflow-visible">
          {/* Subtle grid lines */}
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

          {/* Forecast trajectory: Dashed yellow line connecting current actual to next month forecast */}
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

          {/* Current month solid green indicator segment */}
          <line
            x1={padding.left}
            y1={y0}
            x2={x0}
            y2={y0}
            stroke="#10b981"
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {/* Point 1: Current Month Actual (Solid green) */}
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

          {/* Point 2: Next Month Forecast (Dashed yellow dot) */}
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

          {/* Value labels directly on SVG */}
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

          {/* X axis dynamic month labels */}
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

// ─── CDS Climate Graphs (Reused from Stored Regional Dataset) ─────────────────
function CDSClimateForecastCards({ climateData, hasSelection }) {
  if (!hasSelection || !climateData) {
    return (
      <SideCard>
        <h3 className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
          Copernicus CDS Climate Forecast (3 Months)
        </h3>
        <EmptyChartState
          icon={CloudRain}
          message="Climate forecast will appear here after selecting an eligible product."
        />
      </SideCard>
    );
  }

  if (!climateData.available || !Array.isArray(climateData.months) || climateData.months.length === 0) {
    return (
      <SideCard>
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
          <h3 className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-700 dark:text-slate-200">
            Copernicus CDS Climate Forecast (3 Months)
          </h3>
          <span className="rounded-md bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 text-[9px] font-bold text-blue-700 dark:text-blue-300 uppercase tracking-wider">
            Copernicus CDS
          </span>
        </div>
        <EmptyChartState
          icon={CloudRain}
          message={
            climateData.reason ||
            "Stored 3-month Copernicus CDS regional climate data is currently unavailable for this branch."
          }
        />
      </SideCard>
    );
  }

  const months = climateData.months.slice(0, 3);
  const maxRainfall = Math.max(...months.map((m) => Number(m.total_precipitation_mm || 0)), 1);

  return (
    <SideCard className="space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
        <div>
          <h3 className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-700 dark:text-slate-200">
            Copernicus CDS Climate Forecast
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {climateData.location || "Warehouse Branch"} • Upcoming 3 Months
          </p>
        </div>
        <span className="rounded-md bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 text-[9px] font-bold text-blue-700 dark:text-blue-300 uppercase tracking-wider">
          Copernicus CDS
        </span>
      </div>

      {/* Graph 1: Monthly Rainfall */}
      <div>
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <CloudRain size={13} className="text-blue-500" />
            Monthly Rainfall
          </span>
          <span className="text-[10px] text-slate-400">Total mm</span>
        </div>

        <div className="flex items-end gap-2 h-20 pt-2 border-b border-slate-100 dark:border-slate-800 pb-1">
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
        <div className="flex items-center justify-between text-xs mb-2">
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
                <span className="mt-0.5 text-sm font-extrabold text-orange-700 dark:text-orange-400">
                  {temp.toFixed(1)}°C
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </SideCard>
  );
}

// ─── Main Page Component ──────────────────────────────────────────────────────
export default function WarehouseEncoderNewRequest() {
  const {
    fetchEligibleProducts,
    fetchDemandForecast,
    invalidatePendingForecasts,
    submitRequestOrder,
    loading: submitLoading,
    forecastLoading,
  } = useWarehouseRequestOrders();

  // Master product data
  const [eligibleProducts, setEligibleProducts] = useState([]);
  const [branchInfo, setBranchInfo] = useState({ business_name: "" });
  const [pageLoading, setPageLoading] = useState(true);
  const [pageLoadError, setPageLoadError] = useState(null);

  // Form selections (ONLY 2 dropdowns: Product Variant + Select Supplier)
  const [selectedVariant, setSelectedVariant] = useState("");
  const [selectedSupplier, setSelectedSupplier] = useState("");
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [productImage, setProductImage] = useState(null);
  const [imageError, setImageError] = useState(false);

  // Quantities & Dates
  const [orderQty, setOrderQty] = useState("");
  const [arrivalDate, setArrivalDate] = useState("");
  const [requiredDate, setRequiredDate] = useState("");
  const [notes, setNotes] = useState("");
  const [notesEditorKey, setNotesEditorKey] = useState(0);

  // Replacement Attachment (optional)
  const [replacementFile, setReplacementFile] = useState(null);
  const [replacementPreview, setReplacementPreview] = useState(null);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef(null);

  // Demand Forecast State
  const [forecastData, setForecastData] = useState(null);
  const [forecastError, setForecastError] = useState(null);
  const lastRequestedKeyRef = useRef("");

  // UI Toast
  const [toast, setToast] = useState(null);

  // 1. Initial Load of Eligible Products
  const loadProducts = useCallback(async () => {
    setPageLoading(true);
    setPageLoadError(null);
    try {
      const { products, branchInfo: bInfo } = await fetchEligibleProducts();
      setEligibleProducts(products);
      if (bInfo) setBranchInfo(bInfo);
      setPageLoadError(null);
    } catch (err) {
      const statusSuffix = err?.status ? ` (HTTP ${err.status})` : "";
      const rawMsg =
        err?.data?.message ||
        err?.data?.detail ||
        err?.message ||
        "Failed to retrieve eligible products for supply request.";
      const cleanMsg =
        typeof rawMsg === "string" &&
        !rawMsg.trim().startsWith("<") &&
        !rawMsg.toLowerCase().includes("<!doctype")
          ? rawMsg
          : `Failed to retrieve eligible products for supply request${statusSuffix}.`;
      setEligibleProducts([]);
      setPageLoadError({
        status: err?.status || null,
        message: cleanMsg,
      });
      setToast({
        type: "error",
        title: "Load Error",
        message: cleanMsg,
      });
    } finally {
      setPageLoading(false);
    }
  }, [fetchEligibleProducts]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  // Cleanup object URLs
  useEffect(() => {
    return () => {
      if (replacementPreview) URL.revokeObjectURL(replacementPreview);
    };
  }, [replacementPreview]);

  const getItemSupplierKey = (item) => {
    if (!item) return "";
    if (item.supplier_key) return String(item.supplier_key);
    if (item.supplier_profile_id != null) return `miller:${item.supplier_profile_id}`;
    if (item.warehouse_nongrainrise_supplier_contact_id != null) {
      return `external:${item.warehouse_nongrainrise_supplier_contact_id}`;
    }
    return "";
  };

  // 2. Build Product Variant Options (Grouped by product_name)
  const productVariantOptions = useMemo(() => {
    const uniqueNames = Array.from(new Set(eligibleProducts.map((p) => p.product_name)));
    return uniqueNames.map((name) => {
      const matches = eligibleProducts.filter((p) => p.product_name === name);
      const conditionTag = matches[0]?.eligibility_reason || "Eligible";
      return {
        label: `${name} (${conditionTag})`,
        value: name,
      };
    });
  }, [eligibleProducts]);

  // 3. Filtered Suppliers for Selected Product Variant
  const availableSuppliers = useMemo(() => {
    if (!selectedVariant) return [];
    const matching = eligibleProducts.filter((p) => p.product_name === selectedVariant);
    return matching.map((item) => {
      const key = getItemSupplierKey(item);
      const isGrainrise =
        item.supplier_source === "grainrise" || item.supplier_profile_id != null;
      const baseName =
        item.supplier_display_name ||
        `Supplier #${item.supplier_profile_id ?? item.warehouse_nongrainrise_supplier_contact_id}`;
      return {
        label: `${baseName} (${isGrainrise ? "GRAINRISE Miller" : "Non-GRAINRISE"})`,
        value: key,
        productId: item.product_id,
        item,
      };
    });
  }, [eligibleProducts, selectedVariant]);

  const supplierDropdownOptions = useMemo(
    () => availableSuppliers.map((s) => ({ label: s.label, value: s.value })),
    [availableSuppliers]
  );

  // 4. Handle Product Variant Selection
  const handleVariantChange = (variantName) => {
    invalidatePendingForecasts();
    setSelectedVariant(variantName);
    setImageError(false);
    setForecastData(null);
    setForecastError(null);
    lastRequestedKeyRef.current = "";

    const matches = eligibleProducts.filter((p) => p.product_name === variantName);
    if (matches.length === 1) {
      // Single eligible supplier -> auto-select
      const only = matches[0];
      setSelectedSupplier(getItemSupplierKey(only));
      setSelectedProductId(only.product_id);
      setSelectedProduct(only);
      setProductImage(only.product_image);
    } else {
      // Multiple eligible suppliers -> clear supplier for manual selection
      setSelectedSupplier("");
      setSelectedProductId(null);
      setSelectedProduct(null);
      setProductImage(null);
    }
  };

  // 5. Handle Supplier Selection
  const handleSupplierChange = (supplierKey) => {
    invalidatePendingForecasts();
    setSelectedSupplier(supplierKey);
    setImageError(false);
    setForecastData(null);
    setForecastError(null);
    lastRequestedKeyRef.current = "";

    const match = eligibleProducts.find(
      (p) =>
        p.product_name === selectedVariant &&
        getItemSupplierKey(p) === String(supplierKey)
    );

    if (match) {
      setSelectedProductId(match.product_id);
      setSelectedProduct(match);
      setProductImage(match.product_image);
    } else {
      setSelectedProductId(null);
      setSelectedProduct(null);
      setProductImage(null);
    }
  };

  // 6. Trigger Demand Forecasting on Valid Product + Supplier Selection
  const triggerForecast = useCallback(
    async (prodId, supplierKey, { forceRefresh = false } = {}) => {
      if (!prodId || !supplierKey) return;
      const forecastKey = `${prodId}_${supplierKey}`;
      if (!forceRefresh && lastRequestedKeyRef.current === forecastKey) {
        return;
      }

      lastRequestedKeyRef.current = forecastKey;
      setForecastError(null);
      setForecastData(null);

      const keyStr = String(supplierKey);
      const supplierTarget = keyStr.startsWith("miller:")
        ? { supplierKey: keyStr, supplierProfileId: Number(keyStr.slice(7)) }
        : keyStr.startsWith("external:")
        ? { supplierKey: keyStr, externalContactId: Number(keyStr.slice(9)) }
        : { supplierKey: keyStr };

      try {
        const result = await fetchDemandForecast(prodId, supplierTarget, { forceRefresh });
        if (result?.stale || !result?.data) {
          return;
        }
        setForecastData({
          ...result.data,
          targetProductId: prodId,
          targetSupplierKey: keyStr,
        });
      } catch (err) {
        const msg =
          err?.data?.message || err?.message || "Failed to generate demand forecast.";
        setForecastError(msg);
        setForecastData(null);
        lastRequestedKeyRef.current = "";
      }
    },
    [fetchDemandForecast]
  );

  useEffect(() => {
    if (selectedProductId && selectedSupplier) {
      triggerForecast(selectedProductId, selectedSupplier);
    } else {
      invalidatePendingForecasts();
      setForecastData(null);
      setForecastError(null);
      lastRequestedKeyRef.current = "";
    }
  }, [selectedProductId, selectedSupplier, triggerForecast, invalidatePendingForecasts]);

  // 7. Computed Batch Number Preview (regenerates on product or supplier change)
  const batchNumberPreview = useMemo(() => {
    if (!selectedProduct || !selectedSupplier) return "";
    if (
      forecastData?.batch_number_preview &&
      forecastData.targetProductId === selectedProductId &&
      String(forecastData.targetSupplierKey) === String(selectedSupplier)
    ) {
      return forecastData.batch_number_preview;
    }
    return computeWarehouseBatchPreview(
      selectedProduct.product_name,
      branchInfo.business_name || branchInfo.organization_name || "WH",
      selectedProduct.supplier_display_name
    );
  }, [
    forecastData,
    selectedProduct,
    selectedProductId,
    selectedSupplier,
    branchInfo.business_name,
    branchInfo.organization_name,
  ]);

  // 8. Replacement Attachment Handling
  const ACCEPTED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
  const MAX_FILE_SIZE = 10 * 1024 * 1024;

  const handleReplacementSelect = (file) => {
    if (!file) return;
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      setToast({
        type: "error",
        title: "Invalid File",
        message: "Only PNG, JPG, JPEG, and WEBP image files are accepted.",
      });
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setToast({
        type: "error",
        title: "File Too Large",
        message: "Maximum allowed file size is 10MB.",
      });
      return;
    }

    if (replacementPreview) URL.revokeObjectURL(replacementPreview);
    const objectUrl = URL.createObjectURL(file);
    setReplacementFile(file);
    setReplacementPreview(objectUrl);
    setImageError(false);
  };

  const handleRestoreOriginal = () => {
    if (replacementPreview) URL.revokeObjectURL(replacementPreview);
    setReplacementFile(null);
    setReplacementPreview(null);
    setImageError(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleReplacementSelect(e.dataTransfer.files[0]);
    }
  };

  // 9. Active Product Image Preview
  const activeImageUrl = useMemo(() => {
    if (replacementPreview) return replacementPreview;
    return resolveProductImageUrl(productImage);
  }, [replacementPreview, productImage]);

  // 10. Forecast Values & Completeness Validation
  const recommendedQty = forecastData?.forecast?.recommended_quantity ?? null;
  const forecastedDemandQty =
    forecastData?.forecast?.baseline_forecast_quantity ?? recommendedQty;
  const historicalData = forecastData?.historical_demand ?? null;
  const currentActual = forecastData?.current_month_sales?.total_actual_sales ?? 0;
  const currentMonthLabel =
    forecastData?.forecast?.forecast_series?.current_month?.month ||
    forecastData?.current_month_sales?.month ||
    null;
  const nextMonthLabel =
    forecastData?.forecast?.forecast_series?.next_month?.month || null;
  const cdsClimate = forecastData?.cds_climate ?? null;
  const forecastExplanation = forecastData?.forecast?.explanation ?? null;
  const activeMillerMatch =
    forecastData?.miller_match || selectedProduct?.miller_match || null;

  const isMillerUnavailable =
    selectedProduct?.supplier_source === "grainrise" &&
    activeMillerMatch?.resolution_status === "out_of_stock";

  const isForecastValid = useMemo(() => {
    if (forecastLoading) return false;
    if (forecastError) return false;
    if (!forecastData || !forecastData.forecast || !forecastData.forecast_token) return false;

    if (forecastData.targetProductId !== selectedProductId) return false;
    if (String(forecastData.targetSupplierKey) !== String(selectedSupplier)) return false;

    const f = forecastData.forecast;
    const recQty = Number(f.recommended_quantity);
    if (!recQty || isNaN(recQty) || recQty <= 0) return false;
    if (f.baseline_forecast_quantity === undefined || f.baseline_forecast_quantity === null) {
      return false;
    }
    if (!f.forecast_series) return false;
    if (!f.explanation || !String(f.explanation).trim()) return false;

    return true;
  }, [forecastLoading, forecastError, forecastData, selectedProductId, selectedSupplier]);

  const minArrivalDateStr = getPhDaysFromToday(3);
  const minRequiredDateStr = arrivalDate
    ? getDaysAfter(arrivalDate, 4)
    : getPhDaysFromToday(7);

  // 11. Form Validation & Final Submission
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!selectedProductId || !selectedSupplier || !selectedProduct) {
      setToast({
        type: "error",
        title: "Selection Required",
        message: "Please select an eligible product variant and supplier.",
      });
      return;
    }

    if (isMillerUnavailable) {
      setToast({
        type: "error",
        title: "Supplier Stock Unavailable",
        message:
          activeMillerMatch?.allocation_note ||
          "The selected registered GRAINRISE Miller has no available non-expired stock for this variant.",
      });
      return;
    }

    const cleanOrderQty = String(orderQty ?? "").trim().replace(/,/g, "");
    const orderNum = Number(cleanOrderQty);
    if (
      !cleanOrderQty ||
      !/^\d+(\.\d{1,2})?$/.test(cleanOrderQty) ||
      !Number.isFinite(orderNum) ||
      orderNum <= 0
    ) {
      setToast({
        type: "error",
        title: "Invalid Order Quantity",
        message: "Please enter a valid positive order quantity (up to 2 decimal places).",
      });
      return;
    }

    if (
      selectedProduct.supplier_source === "grainrise" &&
      activeMillerMatch &&
      (activeMillerMatch.resolution_status === "unambiguous" ||
        activeMillerMatch.resolution_status === "multiple_matches") &&
      activeMillerMatch.available_stock_kg != null
    ) {
      const availStock = Number(activeMillerMatch.available_stock_kg);
      if (Number.isFinite(availStock) && orderNum > availStock) {
        setToast({
          type: "error",
          title: "Exceeds Available Miller Stock",
          message: `Requested quantity (${orderNum.toLocaleString()} kg) exceeds available stock (${availStock.toLocaleString()} kg) at ${selectedProduct.supplier_display_name}.`,
        });
        return;
      }
    }

    const minArrival = getPhDaysFromToday(3);
    if (!arrivalDate || arrivalDate < minArrival) {
      setToast({
        type: "error",
        title: "Invalid Arrival Date",
        message: `Target Arrival Date must be at least 3 days from today (${minArrival} or later).`,
      });
      return;
    }

    const minRequired = getDaysAfter(arrivalDate, 4);
    if (!requiredDate || requiredDate < minRequired) {
      setToast({
        type: "error",
        title: "Invalid Required By Date",
        message: `Required By Date must be at least 4 days after Target Arrival Date (${minRequired} or later).`,
      });
      return;
    }

    const plainNotesLen = getPlainTextLength(notes);
    if (plainNotesLen > 500) {
      setToast({
        type: "error",
        title: "Notes Too Long",
        message: `Additional instructions must not exceed 500 characters (currently ${plainNotesLen}).`,
      });
      return;
    }

    if (forecastLoading) {
      setToast({
        type: "error",
        title: "Forecasting In Progress",
        message: "Please wait for demand forecasting to complete before submitting.",
      });
      return;
    }

    if (!isForecastValid || !forecastData || !forecastData.forecast) {
      setToast({
        type: "error",
        title: "Forecast Required",
        message: "Demand forecasting must be completed before submitting this request.",
      });
      return;
    }

    try {
      const keyStr = String(selectedSupplier || "");
      const isMiller = keyStr.startsWith("miller:");
      const supplierProfileId = isMiller ? Number(keyStr.slice(7)) : null;
      const externalContactId = keyStr.startsWith("external:")
        ? Number(keyStr.slice(9))
        : null;

      const res = await submitRequestOrder({
        productId: selectedProductId,
        supplierKey: keyStr,
        supplierProfileId,
        externalContactId,
        orderQuantity: orderNum,
        targetArrivalDate: arrivalDate,
        requiredByDate: requiredDate,
        notes: notes || null,
        replacementFile: replacementFile || null,
        forecastToken: forecastData.forecast_token,
        forecastData: {
          ...forecastData.forecast,
          forecast_month: forecastData.forecast_month || forecastData.forecast.forecast_month,
          climate_snapshot:
            forecastData.cds_climate ?? forecastData.forecast.climate_snapshot,
        },
      });

      const batchNo = res?.batch_no || batchNumberPreview;
      setToast({
        type: "success",
        title: "Supply Request Submitted",
        message: `Order request for ${selectedVariant} (${orderNum.toLocaleString()} kg) submitted successfully with batch ${batchNo}.`,
      });

      // Reset form fields
      invalidatePendingForecasts();
      setSelectedVariant("");
      setSelectedSupplier("");
      setSelectedProductId(null);
      setSelectedProduct(null);
      setProductImage(null);
      setOrderQty("");
      setArrivalDate("");
      setRequiredDate("");
      setNotes("");
      setNotesEditorKey((k) => k + 1);
      handleRestoreOriginal();
      setForecastData(null);
      setForecastError(null);
      lastRequestedKeyRef.current = "";

      // Refresh eligible products (submitted variant is now excluded due to ongoing request)
      loadProducts();
    } catch (err) {
      setToast({
        type: "error",
        title: "Submission Failed",
        message:
          err?.data?.message ||
          err?.message ||
          "Failed to submit request order. Please try again.",
      });
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="space-y-1">
        <Breadcrumbs items={[{ label: "Management" }, { label: "Request Orders" }]} />
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="text-[clamp(1.75rem,3vw,2.25rem)] font-extrabold tracking-[-0.03em] text-slate-900 dark:text-slate-100">
              New Request
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Create a new supply request for the selected product variant and supplier.
            </p>
          </div>
          {branchInfo.business_name && (
            <div className="flex items-center gap-2 self-start sm:self-auto rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{branchInfo.business_name}</span>
              {branchInfo.municipality && (
                <span className="text-emerald-600 dark:text-emerald-400">
                  ({branchInfo.municipality}
                  {branchInfo.province ? `, ${branchInfo.province}` : ""})
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Two-column layout ────────────────────────────────────────────────── */}
      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        {/* ── LEFT: Form panels ─────────────────────────────────────────────── */}
        <div className="flex flex-col gap-4">
          {/* Product Details */}
          <FormSection title="Product Details">
            {pageLoading ? (
              <div className="flex items-center justify-center py-8 text-slate-400 gap-2">
                <Loader2 size={18} className="animate-spin text-emerald-600" />
                <span className="text-xs">Loading eligible products…</span>
              </div>
            ) : pageLoadError ? (
              <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-center text-xs text-rose-800 dark:text-rose-200 space-y-2">
                <div className="flex items-center justify-center gap-1.5 font-bold text-rose-700 dark:text-rose-300">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>
                    Unable to load eligible products
                    {pageLoadError.status ? ` (HTTP ${pageLoadError.status})` : ""}
                  </span>
                </div>
                <p className="text-rose-700/85 dark:text-rose-300/85">
                  {pageLoadError.message}
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={loadProducts}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition cursor-pointer"
                  >
                    <RefreshCw size={12} />
                    Retry
                  </button>
                </div>
              </div>
            ) : productVariantOptions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-4 text-center text-xs text-amber-800 dark:text-amber-200 space-y-1">
                <p className="font-bold">No eligible products for reordering</p>
                <p className="text-amber-700/80 dark:text-amber-300/80">
                  Products are only selectable when out of stock (0 kg), low stock (&lt;200 kg), near expiry (&le;45 days), expired, or archived without healthy active stock, and when no ongoing request already exists for that variant in your branch.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* ONLY TWO DROPDOWNS: Product Variant and Select Supplier */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <Dropdown
                    label="Product Variant *"
                    placeholder="Select Variant"
                    options={productVariantOptions}
                    value={selectedVariant}
                    onChange={handleVariantChange}
                  />
                  <Dropdown
                    label="Select Supplier *"
                    placeholder={
                      !selectedVariant
                        ? "Select product first"
                        : supplierDropdownOptions.length === 0
                        ? "No eligible suppliers"
                        : "Select Supplier"
                    }
                    options={supplierDropdownOptions}
                    value={selectedSupplier}
                    onChange={handleSupplierChange}
                    disabled={!selectedVariant || supplierDropdownOptions.length === 0}
                  />
                </div>

                {/* Compact Horizontal Metadata Row */}
                {selectedProduct && (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                      {/* 0. Supplier Source Badge */}
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          selectedProduct.supplier_source === "grainrise" ||
                          selectedProduct.supplier_profile_id != null
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
                            : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                        }`}
                      >
                        {selectedProduct.supplier_source === "grainrise" ||
                        selectedProduct.supplier_profile_id != null
                          ? "GRAINRISE Miller"
                          : "Non-GRAINRISE"}
                      </span>

                      <span className="text-slate-300 dark:text-slate-600 select-none">·</span>

                      {/* 1. Current Stock */}
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {Number(selectedProduct.stock_quantity ?? 0).toLocaleString()} kg
                      </span>

                      <span className="text-slate-300 dark:text-slate-600 select-none">·</span>

                      {/* 2. Stock condition */}
                      <span className="text-slate-700 dark:text-slate-300">
                        {selectedProduct.stock_condition ||
                          selectedProduct.eligibility_reason ||
                          "Low Stock"}
                      </span>

                      {/* 3. Expiry date */}
                      {(selectedProduct.expiry_date_display || selectedProduct.expiry_date) && (
                        <>
                          <span className="text-slate-300 dark:text-slate-600 select-none">·</span>
                          <span className="text-slate-600 dark:text-slate-300">
                            Expiry:{" "}
                            {selectedProduct.expiry_date_display ||
                              formatDisplayExpiryDate(selectedProduct.expiry_date)}
                          </span>
                        </>
                      )}

                      {/* 4. Expiry status badge */}
                      {selectedProduct.expiry_status === "Expired" && (
                        <>
                          <span className="text-slate-300 dark:text-slate-600 select-none">·</span>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800">
                            Expired
                          </span>
                        </>
                      )}
                      {selectedProduct.expiry_status === "Near Expiry" && (
                        <>
                          <span className="text-slate-300 dark:text-slate-600 select-none">·</span>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
                            Near Expiry
                          </span>
                        </>
                      )}
                      {selectedProduct.expiry_status === "Incoming" && (
                        <>
                          <span className="text-slate-300 dark:text-slate-600 select-none">·</span>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800">
                            Incoming
                          </span>
                        </>
                      )}
                    </div>

                    {/* Registered Miller server-side availability / allocation notice */}
                    {selectedProduct.supplier_source === "grainrise" && activeMillerMatch && (
                      <>
                        {activeMillerMatch.resolution_status === "unambiguous" &&
                          activeMillerMatch.available_stock_kg != null && (
                            <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 size={13} className="shrink-0" />
                              <span>
                                Registered Miller Available Stock:{" "}
                                <strong>
                                  {Number(activeMillerMatch.available_stock_kg).toLocaleString()} kg
                                </strong>
                              </span>
                            </div>
                          )}
                        {activeMillerMatch.resolution_status === "out_of_stock" && (
                          <div className="flex items-start gap-2 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-[11px] text-rose-700 dark:text-rose-300">
                            <AlertCircle size={14} className="shrink-0 mt-0.5" />
                            <span>{activeMillerMatch.allocation_note}</span>
                          </div>
                        )}
                        {(activeMillerMatch.resolution_status === "multiple_matches" ||
                          activeMillerMatch.resolution_status === "no_exact_catalog_match") &&
                          activeMillerMatch.allocation_note && (
                            <div className="flex items-start gap-2 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                              <Info size={14} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                              <span>{activeMillerMatch.allocation_note}</span>
                            </div>
                          )}
                      </>
                    )}
                  </div>
                )}

                <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <Info size={13} strokeWidth={2} className="shrink-0 text-emerald-500" />
                  Selecting a product and supplier automatically initiates AI and Copernicus CDS demand forecasting.
                </p>
              </div>
            )}
          </FormSection>

          {/* Order Setup */}
          <FormSection title="Order Setup">
            <div className="grid gap-4 sm:grid-cols-2">
              <CustomTextbox
                label="Batch Number (auto-generated)"
                value={batchNumberPreview}
                readOnly
                disabled
                className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed"
                placeholder="XXX - XX - SUPPLIER - MMDDYYYY - HHMM"
              />
              <CustomTextbox
                label="Order Quantity (kg) *"
                type="number"
                placeholder="Enter quantity to order"
                value={orderQty}
                onChange={(e) => setOrderQty(e.target.value)}
                min="0.01"
                step="any"
              />
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              Specify the requested procurement quantity in kilograms. Must be greater than 0.
            </p>
          </FormSection>

          {/* Target Dates */}
          <FormSection title="Target Dates">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <CustomTextbox
                  label="Target Arrival Date *"
                  type="date"
                  min={minArrivalDateStr}
                  value={arrivalDate}
                  onChange={(e) => setArrivalDate(e.target.value)}
                />
                <p className="mt-1 text-[10px] text-slate-400">
                  At least 3 days from today ({minArrivalDateStr}).
                </p>
              </div>
              <div>
                <CustomTextbox
                  label="Required By Date *"
                  type="date"
                  min={minRequiredDateStr}
                  value={requiredDate}
                  onChange={(e) => setRequiredDate(e.target.value)}
                />
                <p className="mt-1 text-[10px] text-slate-400">
                  At least 4 days after Target Arrival Date.
                </p>
              </div>
            </div>
          </FormSection>

          {/* Attachment */}
          <FormSection title="ATTACHMENT">
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
              Displays current stock product photo. You may optionally upload a replacement photo for this inbound order request without modifying the original product image.
            </p>

            <div
              onDrop={onDrop}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              className={`relative flex flex-col items-center justify-center gap-3.5 rounded-2xl border-2 border-dashed p-6 text-center transition ${
                dragging
                  ? "border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30"
                  : "border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 hover:border-emerald-300 hover:bg-slate-50 dark:hover:bg-slate-800/70"
              }`}
            >
              {/* Current / Replacement Image Preview */}
              <div className="relative h-32 w-32 shrink-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs flex items-center justify-center">
                {activeImageUrl && !imageError ? (
                  <img
                    src={activeImageUrl}
                    alt={selectedVariant || "Product preview"}
                    onError={() => setImageError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-slate-400 select-none py-4">
                    <ImageIcon size={32} className="text-slate-300 dark:text-slate-600 mb-1" />
                    <span className="text-[10px] font-bold text-slate-400 tracking-wider">
                      IMG
                    </span>
                  </div>
                )}

                {replacementFile ? (
                  <span className="absolute bottom-1.5 left-1.5 rounded-md bg-amber-500/95 px-2 py-0.5 text-[9px] font-bold text-white shadow-xs">
                    Replacement
                  </span>
                ) : selectedProduct ? (
                  <span className="absolute bottom-1.5 left-1.5 rounded-md bg-slate-900/60 px-2 py-0.5 text-[9px] font-bold text-white shadow-xs">
                    Original
                  </span>
                ) : null}
              </div>

              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Drag/drop replacement or click to browse
                </p>
                <p className="text-[11px] text-slate-400">
                  PNG, JPG, JPEG, WEBP · Max 10MB
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      handleReplacementSelect(e.target.files[0]);
                    }
                  }}
                />
                <CustomGreenButton
                  text={replacementFile ? "Change Replacement" : "Browse Photo"}
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-1.5 text-xs shadow-xs"
                />

                {replacementFile && (
                  <button
                    type="button"
                    onClick={handleRestoreOriginal}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3.5 py-1.5 text-xs font-bold text-rose-600 dark:text-rose-300 transition hover:bg-rose-100 hover:text-rose-700 cursor-pointer shadow-xs"
                  >
                    <RefreshCw size={12} />
                    Restore Original
                  </button>
                )}
              </div>

              {replacementFile && (
                <div className="mt-1 flex items-center gap-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800 px-3 py-1.5 text-[11px] text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="font-medium truncate max-w-[200px] sm:max-w-xs">
                    {replacementFile.name}
                  </span>
                  <span className="text-slate-400 text-[10px]">
                    ({(replacementFile.size / 1024).toFixed(0)} KB)
                  </span>
                </div>
              )}
            </div>
          </FormSection>

          {/* Notes */}
          <FormSection title="Notes">
            <div className="w-full">
              <label className="mb-2 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Additional Instructions for Supplier (Optional)
              </label>
              <RichTextEditor
                key={notesEditorKey}
                onChange={(html) => setNotes(html)}
                placeholder="Add special packaging, delivery, or quality instructions for the supplier…"
                maxLength={500}
                minHeight={120}
              />
            </div>
          </FormSection>

          {/* Submit Button */}
          <CustomGreenButton
            type="submit"
            text={
              submitLoading
                ? "Submitting Request…"
                : forecastLoading
                ? "Forecasting in progress…"
                : forecastError && selectedProductId && selectedSupplier
                ? "Forecast Failed (Retry Required)"
                : "Submit Order Request"
            }
            disabled={
              submitLoading ||
              forecastLoading ||
              !selectedProductId ||
              !selectedSupplier ||
              isMillerUnavailable ||
              !orderQty ||
              Number(orderQty) <= 0 ||
              !arrivalDate ||
              !requiredDate ||
              !isForecastValid
            }
            className="w-full py-3.5 text-base font-bold rounded-2xl disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          />
        </div>

        {/* ── RIGHT: Demand Intelligence Panel (5 Sections) ─────────────────── */}
        <div className="flex flex-col gap-4">
          {/* A. Recommended Quantity for the Upcoming Month */}
          <div className="rounded-2xl bg-[#0B5D1E] p-5 text-white shadow-[0_8px_24px_rgba(11,93,30,0.25)] relative overflow-hidden">
            <div className="flex items-center justify-between">
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/70">
                Recommended Quantity for the Upcoming Month
              </h3>
              {forecastLoading && (
                <Loader2 size={16} className="animate-spin text-white/80" />
              )}
            </div>

            <p className="mt-3 text-[2.25rem] font-extrabold leading-none tracking-tight">
              {forecastLoading ? (
                <span className="text-xl font-normal text-white/70">
                  Analyzing market…
                </span>
              ) : recommendedQty != null ? (
                `${Number(recommendedQty).toLocaleString()} kg`
              ) : (
                "— kg"
              )}
            </p>

            <p className="mt-2 text-[11px] leading-relaxed text-white/70">
              Synthesized by GrainRise AI from historical sales, inventory condition, 3-month Copernicus CDS climate forecast, regional competition, and Philippine rice importation data.
            </p>

            {forecastError && (
              <div className="mt-3 flex items-center justify-between rounded-lg bg-red-900/40 p-2 text-xs text-rose-200">
                <span>{forecastError}</span>
                <button
                  type="button"
                  onClick={() =>
                    triggerForecast(selectedProductId, selectedSupplier, {
                      forceRefresh: true,
                    })
                  }
                  className="ml-2 flex items-center gap-1 font-bold underline hover:text-white shrink-0"
                >
                  <RefreshCw size={12} /> Retry
                </button>
              </div>
            )}
          </div>

          {/* B. Historical Demand (Last 12 Months) */}
          <SideCard>
            <div className="flex items-center justify-between">
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                Historical Demand (Last 12 Months)
              </h3>
              {historicalData && historicalData.length > 0 && (
                <span className="text-[10px] text-slate-400 font-medium">
                  {historicalData.length} active{" "}
                  {historicalData.length === 1 ? "month" : "months"}
                </span>
              )}
            </div>
            {forecastLoading ? (
              <div className="flex items-center justify-center py-8 text-slate-400 gap-2">
                <Loader2 size={16} className="animate-spin text-emerald-600" />
                <span className="text-xs">Loading sales history…</span>
              </div>
            ) : (
              <HistoricalDemandBar
                data={historicalData}
                hasSelection={Boolean(selectedProductId && selectedSupplier)}
              />
            )}
          </SideCard>

          {/* C. Sales This Month vs. Forecasted Demand for Next Month */}
          <SideCard>
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
              SALES THIS MONTH VS FORECASTED DEMAND FOR NEXT MONTH
            </h3>
            {forecastLoading ? (
              <div className="flex items-center justify-center py-8 text-slate-400 gap-2">
                <Loader2 size={16} className="animate-spin text-emerald-600" />
                <span className="text-xs">Projecting demand…</span>
              </div>
            ) : (
              <DemandComparisonLineChart
                currentActual={currentActual}
                forecastedDemand={forecastedDemandQty}
                currentMonthLabel={currentMonthLabel}
                nextMonthLabel={nextMonthLabel}
              />
            )}
          </SideCard>

          {/* D. Copernicus CDS Climate Forecast (3 Months) */}
          {forecastLoading ? (
            <SideCard>
              <div className="flex items-center justify-center py-8 text-slate-400 gap-2">
                <Loader2 size={16} className="animate-spin text-blue-600" />
                <span className="text-xs">Loading regional Copernicus CDS forecast…</span>
              </div>
            </SideCard>
          ) : (
            <CDSClimateForecastCards
              climateData={cdsClimate}
              hasSelection={Boolean(selectedProductId && selectedSupplier)}
            />
          )}

          {/* E. Forecast Guide */}
          <SideCard className="border-amber-100 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30">
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-200 dark:bg-amber-900/70 text-amber-800 dark:text-amber-200">
                <BookOpen size={16} strokeWidth={2} />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-amber-900 dark:text-amber-200">
                  Forecast Guide
                </h3>
                {forecastLoading ? (
                  <div className="flex items-center gap-2 py-3 text-xs text-amber-800 dark:text-amber-300">
                    <Loader2 size={14} className="animate-spin text-amber-700 dark:text-amber-400" />
                    <span>Generating market intelligence breakdown…</span>
                  </div>
                ) : forecastExplanation ? (
                  <div className="mt-2 space-y-2.5 text-[11px] leading-relaxed text-amber-900/90 dark:text-amber-100/90">
                    {forecastExplanation
                      .split(/\n\s*\n/)
                      .map((para) => para.trim())
                      .filter(Boolean)
                      .map((para, pIdx) => (
                        <p key={pIdx}>{para}</p>
                      ))}
                  </div>
                ) : (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-amber-800/80 dark:text-amber-200/80">
                    Select an eligible product variant and supplier to generate the detailed Forecast Guide explaining sales patterns, Copernicus CDS climate effects, local competition, and Philippine rice importation pressures.
                  </p>
                )}
              </div>
            </div>
          </SideCard>
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <Toast
          isOpen={Boolean(toast)}
          type={toast.type}
          title={toast.title}
          message={toast.message}
          duration={toast.duration || 4500}
          onClose={() => setToast(null)}
        />
      )}
    </form>
  );
}
