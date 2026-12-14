import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  Package,
  BadgeDollarSign,
  AlertTriangle,
  XCircle,
  ArrowRight,
  History,
  CloudRain,
  Thermometer,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  Loader2,
  RefreshCw,
  AlertCircle,
  Info,
  Sparkles,
  X,
  Clock,
  Building2,
  Calendar,
} from "lucide-react";
import Breadcrumbs from "../../../Components/Minor-Components/Breadcrumbs";
import DashboardExportControls from "../../../Components/Minor-Components/DashboardExportControls";
import Toast from "../../../Components/Modals/Toast";
import useToast from "../../../Components/hooks/useToast";
import {
  downloadCsv,
  generateDashboardPdf,
  formatReportDate,
  formatReportTime,
} from "../../../lib/dashboardExportUtils";
import KPICard from "../../../Components/Graphs/KPICard";
import DistributionCard from "../../../Components/Graphs/PieChartCard";
import CategoryBarCard from "../../../Components/Graphs/BarGraphsCard";
import RecentActivityCard from "../../../Components/Graphs/RecentActivityCard";
import PendingReviewsCard from "../../../Components/Graphs/PendingReviewsCard";
import useWarehouseEncoderDashboard from "../../../Components/hooks/WarehouseEncoder/useWarehouseEncoderDashboard";

// ─── Risk Badge Style Helper ──────────────────────────────────────────────────
const RISK_STYLES = {
  LOW: {
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
    dot: "bg-emerald-500",
    icon: ShieldCheck,
  },
  MODERATE: {
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    dot: "bg-amber-500",
    icon: ShieldAlert,
  },
  HIGH: {
    badge: "bg-rose-100 text-rose-800 border-rose-200",
    dot: "bg-rose-500",
    icon: ShieldAlert,
  },
};

const WAREHOUSE_ENCODER_CSV_DATASETS = [
  { id: "kpi", label: "Inventory KPIs", icon: Package },
  { id: "inventory_status", label: "Inventory Status Breakdown", icon: AlertTriangle },
  { id: "climate", label: "Copernicus Climate Outlook", icon: CloudRain },
  { id: "shelf_health", label: "AI Moisture & Shelf Health", icon: Sparkles },
  { id: "recent_activity", label: "Recent Inventory Activity", icon: History },
  { id: "pending_reviews", label: "Pending Order Requests", icon: CheckCircle2 },
];

const PENDING_STATUS_BADGES = {
  requested: "bg-amber-100 text-amber-800 border-amber-200",
  pending: "bg-amber-100 text-amber-800 border-amber-200",
  approved: "bg-emerald-100 text-emerald-800 border-emerald-200",
  ordered: "bg-blue-100 text-blue-800 border-blue-200",
  "in transit": "bg-orange-100 text-orange-800 border-orange-200",
  transit: "bg-orange-100 text-orange-800 border-orange-200",
  "ready to receive": "bg-emerald-100 text-emerald-800 border-emerald-200",
  "partially received": "bg-amber-100 text-amber-800 border-amber-200",
  partially_received: "bg-amber-100 text-amber-800 border-amber-200",
  declined: "bg-rose-100 text-rose-800 border-rose-200",
  received: "bg-emerald-100 text-emerald-800 border-emerald-200",
};

function getPendingStatusBadge(status) {
  const key = String(status || "").trim().toLowerCase();
  return PENDING_STATUS_BADGES[key] || "bg-slate-100 text-slate-700 border-slate-200";
}

function RequestDetailsModal({ requestItem, onClose, onOpenOrderHistory }) {
  useEffect(() => {
    if (!requestItem) return undefined;
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [requestItem, onClose]);

  if (!requestItem) return null;

  const supplierTypeLabel =
    requestItem.supplier_source === "grainrise_miller"
      ? "Registered GrainRise Miller"
      : "External Non-GrainRise Supplier";

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="warehouse-request-details-title"
      onClick={onClose}
    >
      <div
        className="dark-readable-graph w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h3
              id="warehouse-request-details-title"
              className="text-base font-extrabold tracking-tight text-slate-900"
            >
              Order Request Details
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {requestItem.reference_no || "Warehouse Purchase Request"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close request details"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto px-5 py-4 space-y-4 text-sm">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Product Variant
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                {requestItem.product_name || requestItem.category}
              </p>
            </div>
            {requestItem.status && (
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-bold capitalize ${getPendingStatusBadge(
                  requestItem.status
                )}`}
              >
                {String(requestItem.status).replace(/_/g, " ")}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Building2 size={12} /> Supplier
              </p>
              <p className="mt-1 text-xs font-bold text-slate-800">
                {requestItem.supplier_name || requestItem.name}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">{supplierTypeLabel}</p>
              {requestItem.supplier_contact_person && (
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Contact: {requestItem.supplier_contact_person}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Package size={12} /> Quantity & Reference
              </p>
              <p className="mt-1 text-xs font-bold text-slate-800">
                {requestItem.quantity_display || `${requestItem.ordered_quantity ?? 0} kg`}
              </p>
              {requestItem.batch_no && (
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Batch: {requestItem.batch_no}
                </p>
              )}
              {requestItem.purchase_request_id != null && (
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Request ID: #{requestItem.purchase_request_id}
                </p>
              )}
              {requestItem.online_order_id != null && (
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Miller Order ID: #{requestItem.online_order_id}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Calendar size={12} /> Schedule Dates
              </p>
              {requestItem.created_date_display && (
                <p className="mt-1 text-xs text-slate-700">
                  <span className="font-semibold">Requested:</span>{" "}
                  {requestItem.created_date_display}
                </p>
              )}
              {requestItem.expected_arrival_display && (
                <p className="mt-0.5 text-xs text-slate-700">
                  <span className="font-semibold">Expected Arrival:</span>{" "}
                  {requestItem.expected_arrival_display}
                </p>
              )}
              {requestItem.target_arrival_display && (
                <p className="mt-0.5 text-xs text-slate-700">
                  <span className="font-semibold">Target Arrival:</span>{" "}
                  {requestItem.target_arrival_display}
                </p>
              )}
              {requestItem.required_by_display && (
                <p className="mt-0.5 text-xs text-slate-700">
                  <span className="font-semibold">Required By:</span>{" "}
                  {requestItem.required_by_display}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Clock size={12} /> Fulfillment Info
              </p>
              {requestItem.requested_by_name && (
                <p className="mt-1 text-xs text-slate-700">
                  <span className="font-semibold">Requested By:</span>{" "}
                  {requestItem.requested_by_name}
                </p>
              )}
              {requestItem.receiving_reference_no ? (
                <p className="mt-0.5 text-xs text-slate-700">
                  <span className="font-semibold">Receiving Ref:</span>{" "}
                  {requestItem.receiving_reference_no}
                </p>
              ) : (
                <p className="mt-1 text-xs text-slate-500">Not yet received</p>
              )}
              {requestItem.total_received != null && (
                <p className="mt-0.5 text-xs text-slate-700">
                  <span className="font-semibold">Received Qty:</span>{" "}
                  {Number(requestItem.total_received).toLocaleString()} kg
                </p>
              )}
            </div>
          </div>

          {requestItem.product_description && (
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Product Description
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {requestItem.product_description}
              </p>
            </div>
          )}

          {requestItem.declined_reason && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <p className="font-bold">Declined Reason</p>
              <p className="mt-0.5 leading-relaxed">{requestItem.declined_reason}</p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/70 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={onOpenOrderHistory}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B5D1E] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#084b18] cursor-pointer"
          >
            View in Order History
            <ArrowRight size={13} />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function WarehouseEncoderDashboard() {
  const navigate = useNavigate();
  const { fetchDashboardData, fetchClimateSnapshot, loading, error } =
    useWarehouseEncoderDashboard();

  const [dashboardData, setDashboardData] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(() => new Date());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const pollTimerRef = useRef(null);
  const pollAttemptsRef = useRef(0);

  const { toasts, showToast, removeToast } = useToast();

  const clearSnapshotPoll = useCallback(() => {
    if (pollTimerRef.current) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const loadData = useCallback(
    async (isManual = false) => {
      clearSnapshotPoll();
      pollAttemptsRef.current = 0;
      if (isManual) setIsRefreshing(true);
      try {
        const data = await fetchDashboardData();
        if (data) {
          setDashboardData(data);
          setLastUpdated(new Date());
        }
        if (isManual) {
          showToast({
            type: "success",
            title: "Dashboard Refreshed",
            message: "Warehouse inventory and climate dashboard data updated.",
          });
        }
      } catch {
        if (isManual) {
          showToast({
            type: "error",
            title: "Refresh Failed",
            message: "Unable to refresh warehouse encoder dashboard data.",
          });
        }
      } finally {
        if (isManual) setIsRefreshing(false);
      }
    },
    [clearSnapshotPoll, fetchDashboardData, showToast]
  );

  useEffect(() => {
    loadData();
    return () => clearSnapshotPoll();
  }, [loadData, clearSnapshotPoll]);

  // Lightweight background polling while initial/expired AI snapshot finishes saving in DB
  const weeklySnapshot = dashboardData?.weekly_cds_snapshot || null;
  const isSnapshotGenerating = Boolean(weeklySnapshot?.is_generating);

  useEffect(() => {
    clearSnapshotPoll();
    if (!isSnapshotGenerating) return undefined;

    let cancelled = false;
    const scheduleNext = () => {
      if (cancelled || pollAttemptsRef.current >= 16) return;
      pollTimerRef.current = window.setTimeout(async () => {
        pollAttemptsRef.current += 1;
        const latest = await fetchClimateSnapshot();
        if (cancelled) return;
        if (latest) {
          setDashboardData((prev) =>
            prev ? { ...prev, weekly_cds_snapshot: latest } : prev
          );
          if (!latest.is_generating) {
            return;
          }
        }
        scheduleNext();
      }, 2500);
    };

    scheduleNext();
    return () => {
      cancelled = true;
      clearSnapshotPoll();
    };
  }, [isSnapshotGenerating, fetchClimateSnapshot, clearSnapshotPoll]);

  // Clean error message preventing raw HTML from rendering in UI
  const displayError = useMemo(() => {
    if (!error) return null;
    if (
      typeof error === "string" &&
      (error.trim().startsWith("<") ||
        error.toLowerCase().includes("<!doctype") ||
        error.toLowerCase().includes("<html") ||
        error.toLowerCase().includes("<body"))
    ) {
      return "Failed to load dashboard data. Please try again.";
    }
    return typeof error === "string" ? error : "Failed to load dashboard data.";
  }, [error]);

  // Current date & Last Updated time for header
  const formattedDate = useMemo(
    () =>
      lastUpdated.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      }),
    [lastUpdated]
  );
  const formattedTime = useMemo(
    () =>
      lastUpdated.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }),
    [lastUpdated]
  );
  const currentYearLabel = useMemo(() => String(lastUpdated.getFullYear()), [lastUpdated]);

  // ─── Extract Data ───────────────────────────────────────────────────────────
  const branchInfo = dashboardData?.branch || {};
  const kpis = dashboardData?.kpis || {};
  const invStatusItems = dashboardData?.inventory_status || [];
  const invOverviewItems = dashboardData?.inventory_overview || [];
  const lowStockItems = dashboardData?.low_stock_distributions || [];
  const recentActivityItems = dashboardData?.recent_activity || [];
  const pendingOrders = dashboardData?.pending_orders || {
    pending_count: 0,
    items: [],
  };

  // Attach actual Details handler to pending order requests
  const pendingReviewItems = useMemo(
    () =>
      (pendingOrders.items || []).map((item) => ({
        ...item,
        onDetails: (clicked) => setSelectedRequest(clicked),
      })),
    [pendingOrders.items]
  );

  // ─── Top KPI Metrics with Clickable Navigation ──────────────────────────────
  const kpiMetrics = useMemo(
    () => [
      {
        title: "Product Variants",
        value: kpis.product_variants?.value ?? "0",
        footer: kpis.product_variants?.footer ?? "Registered products",
        tone: "neutral",
        icon: <Package size={18} strokeWidth={2.2} />,
        onClick: () => navigate("/warehouse-encoder/stock"),
      },
      {
        title: "Inventory Value",
        value: kpis.inventory_value?.value ?? "₱0",
        footer: kpis.inventory_value?.footer ?? "Inventory value",
        tone: "success",
        icon: <BadgeDollarSign size={18} strokeWidth={2.2} />,
        onClick: () => navigate("/warehouse-encoder/stock"),
      },
      {
        title: "Low Stock Products",
        value: kpis.low_stock_products?.value ?? "0",
        footer: kpis.low_stock_products?.footer ?? "Needs restocking",
        tone: "warning",
        icon: <AlertTriangle size={18} strokeWidth={2.2} />,
        onClick: () => navigate("/warehouse-encoder/stock?filter=low-stock"),
      },
      {
        title: "Out of Stock",
        value: kpis.out_of_stock?.value ?? "0",
        footer: kpis.out_of_stock?.footer ?? "No available stock",
        tone: "danger",
        variant: "solid",
        icon: <XCircle size={18} strokeWidth={2.2} />,
        onClick: () => navigate("/warehouse-encoder/stock?filter=no-stock"),
      },
    ],
    [kpis, navigate]
  );

  // ─── Climate Months Preparation (No Fabricated Defaults) ────────────────────
  const climateMonths = useMemo(() => {
    if (!weeklySnapshot || weeklySnapshot.available === false) return [];
    const rawMonths = weeklySnapshot.climate_data?.months || [];
    if (
      Array.isArray(weeklySnapshot.rainfall_data) &&
      weeklySnapshot.rainfall_data.length > 0
    ) {
      return weeklySnapshot.rainfall_data.map((r, idx) => {
        const t = (weeklySnapshot.temperature_data || [])[idx] || {};
        const cm = rawMonths[idx] || {};
        return {
          month: r.month,
          short_month: r.short_month || String(r.month || "").split(" ")[0],
          rainfall_mm: Number(r.rainfall_mm ?? 0),
          temperature_c:
            t.temperature_c !== undefined && t.temperature_c !== null
              ? Number(t.temperature_c)
              : cm.average_temperature_c !== undefined &&
                  cm.average_temperature_c !== null
                ? Number(cm.average_temperature_c)
                : null,
          wind_kmh:
            cm.average_wind_speed_kmh !== undefined &&
            cm.average_wind_speed_kmh !== null
              ? Number(cm.average_wind_speed_kmh)
              : null,
        };
      });
    }
    return rawMonths.slice(0, 3).map((m) => ({
      month: m.month,
      short_month:
        m.short_month || (m.month ? String(m.month).split(" ")[0] : `M${m.lead_month}`),
      rainfall_mm: Number(m.total_precipitation_mm ?? 0),
      temperature_c:
        m.average_temperature_c !== undefined && m.average_temperature_c !== null
          ? Number(m.average_temperature_c)
          : null,
      wind_kmh:
        m.average_wind_speed_kmh !== undefined && m.average_wind_speed_kmh !== null
          ? Number(m.average_wind_speed_kmh)
          : null,
    }));
  }, [weeklySnapshot]);

  const maxRainfall = useMemo(() => {
    if (climateMonths.length === 0) return 100;
    const maxVal = Math.max(...climateMonths.map((m) => m.rainfall_mm));
    return maxVal > 0 ? maxVal : 100;
  }, [climateMonths]);

  const rawRiskLevel = weeklySnapshot?.shelf_health_risk_level
    ? String(weeklySnapshot.shelf_health_risk_level).toUpperCase()
    : null;
  const riskConfig =
    (rawRiskLevel && RISK_STYLES[rawRiskLevel]) || RISK_STYLES.MODERATE;
  const RiskIcon = riskConfig.icon;

  const climateLocation =
    weeklySnapshot?.climate_data?.location ||
    weeklySnapshot?.location_name ||
    branchInfo.location_label ||
    "Branch Location Not Set";

  const branchDisplayName =
    branchInfo.business_name || branchInfo.organization_name || "Warehouse Branch";

  const forecastRangeLabel = useMemo(() => {
    if (climateMonths.length >= 2) {
      return `${climateMonths[0].month} → ${
        climateMonths[climateMonths.length - 1].month
      }`;
    }
    if (climateMonths.length === 1) {
      return climateMonths[0].month;
    }
    return "3-Month Seasonal Forecast";
  }, [climateMonths]);

  const statusBreakdownWithPct = useMemo(() => {
    const total = invStatusItems.reduce(
      (sum, item) => sum + Math.max(Number(item.value) || 0, 0),
      0
    );
    return invStatusItems.map((item) => {
      const count = Math.max(Number(item.value) || 0, 0);
      const pct = total > 0 ? ((count / total) * 100).toFixed(1) : "0.0";
      return { ...item, count, percentText: `${pct}%` };
    });
  }, [invStatusItems]);

  const csvDatasets = WAREHOUSE_ENCODER_CSV_DATASETS;

  // ─── Export CSV (Pure client-side from displayed data; never triggers CDS/AI) ──
  const handleExportCsv = (section = "all") => {
    try {
      const rows = [];
      const exportDate = new Date();
      const dateStr = exportDate.toISOString().split("T")[0];
      const filename = `grainrise-warehouse-encoder-dashboard-${section}-${dateStr}.csv`;

      rows.push(["GRAINRISE WAREHOUSE ENCODER INVENTORY & STORAGE REPORT"]);
      rows.push(["Warehouse Branch", branchDisplayName]);
      rows.push(["Branch Location", climateLocation]);
      rows.push([
        "Generated At",
        `${formatReportDate(exportDate)} ${formatReportTime(exportDate)}`,
      ]);
      rows.push([]);

      if (section === "kpi" || section === "all") {
        rows.push(["KEY INVENTORY INDICATORS (KPIS)"]);
        rows.push(["Metric", "Value", "Description"]);
        rows.push([
          "Product Variants",
          kpiMetrics[0]?.value ?? "0",
          "Registered warehouse products",
        ]);
        rows.push([
          "Inventory Value",
          kpiMetrics[1]?.value ?? "₱0",
          "Total warehouse inventory value",
        ]);
        rows.push([
          "Low Stock Products",
          kpiMetrics[2]?.value ?? "0",
          "Products requiring restocking (< 200 kg)",
        ]);
        rows.push([
          "Out of Stock",
          kpiMetrics[3]?.value ?? "0",
          "Products with zero available inventory",
        ]);
        rows.push([]);
      }

      if (section === "inventory_status" || section === "all") {
        rows.push(["INVENTORY STATUS BREAKDOWN"]);
        rows.push(["Status", "Product Count", "Share (%)"]);
        statusBreakdownWithPct.forEach((item) => {
          rows.push([item.label, item.count, item.percentText]);
        });
        rows.push([]);

        rows.push(["INVENTORY OVERVIEW BY PRODUCT VARIANT"]);
        rows.push(["Product Variant", "Stock Quantity (kg)"]);
        invOverviewItems.forEach((item) => {
          rows.push([item.label, item.value]);
        });
        rows.push([]);

        rows.push(["LOW STOCK DISTRIBUTIONS BY PRODUCT VARIANT"]);
        rows.push(["Product Variant", "Low Stock Quantity (kg)"]);
        lowStockItems.forEach((item) => {
          rows.push([item.label, item.value]);
        });
        rows.push([]);
      }

      if (section === "climate" || section === "all") {
        rows.push(["COPERNICUS CDS 3-MONTH CLIMATE OUTLOOK"]);
        rows.push(["Location", climateLocation]);
        rows.push(["Forecast Range", forecastRangeLabel]);
        rows.push([
          "Snapshot Status",
          weeklySnapshot?.is_stale
            ? "Stale Snapshot"
            : weeklySnapshot?.available === false
              ? "Unavailable"
              : "Active 7-Day Snapshot",
        ]);
        rows.push([
          "Month",
          "Projected Rainfall (mm)",
          "Projected Average Temperature (°C)",
          "Projected Wind Speed (km/h)",
        ]);
        climateMonths.forEach((m) => {
          rows.push([
            m.month,
            m.rainfall_mm,
            m.temperature_c !== null ? m.temperature_c.toFixed(1) : "N/A",
            m.wind_kmh !== null ? m.wind_kmh.toFixed(1) : "N/A",
          ]);
        });
        rows.push([]);
      }

      if (section === "shelf_health" || section === "all") {
        rows.push(["AI MOISTURE & SHELF HEALTH INSIGHT"]);
        rows.push(["Risk Level", rawRiskLevel || "Unavailable"]);
        rows.push([
          "Disclaimer",
          "Climate Advisory Guidance: This insight evaluates regional Copernicus CDS weather conditions and current branch inventory. It is not an indoor electronic moisture sensor measurement.",
        ]);
        rows.push(["AI Storage Advisory", weeklySnapshot?.explanation || "Unavailable"]);
        rows.push([]);
        rows.push(["RECOMMENDED STORAGE ACTIONS"]);
        rows.push(["#", "Recommended Action"]);
        const actions = Array.isArray(weeklySnapshot?.recommended_actions)
          ? weeklySnapshot.recommended_actions
          : [];
        if (actions.length > 0) {
          actions.forEach((act, idx) => {
            rows.push([idx + 1, act]);
          });
        } else {
          rows.push(["—", "No recommended actions available yet."]);
        }
        rows.push([]);
      }

      if (section === "recent_activity" || section === "all") {
        rows.push(["RECENT INVENTORY ACTIVITY"]);
        rows.push([
          "Event",
          "Reference",
          "Product",
          "Quantity",
          "Supplier",
          "Status",
          "Date",
        ]);
        recentActivityItems.forEach((a) => {
          rows.push([
            a.title || "—",
            a.reference_no || "—",
            a.product_name || "—",
            a.quantity_display || "—",
            a.supplier_name || "—",
            a.status || "—",
            a.time || "—",
          ]);
        });
        rows.push([]);
      }

      if (section === "pending_reviews" || section === "all") {
        rows.push(["PENDING ORDER REQUESTS"]);
        rows.push(["Total Pending Count", pendingOrders.pending_count ?? 0]);
        rows.push([
          "Reference",
          "Supplier",
          "Product Variant",
          "Ordered Quantity",
          "Status",
          "Date",
        ]);
        (pendingOrders.items || []).forEach((p) => {
          rows.push([
            p.reference_no || "—",
            p.supplier_name || p.name || "—",
            p.product_name || p.category || "—",
            p.quantity_display || "—",
            p.status || "—",
            p.created_date_display || p.date || "—",
          ]);
        });
        rows.push([]);
      }

      downloadCsv(filename, rows);
      showToast({
        type: "success",
        title: "Report Exported",
        message: "Warehouse Encoder CSV report downloaded successfully.",
      });
    } catch (err) {
      console.error("CSV Export error:", err);
      showToast({
        type: "error",
        title: "Export Failed",
        message: "Failed to generate CSV export.",
      });
    }
  };

  // ─── Export PDF (Pure client-side from displayed data; never triggers CDS/AI) ──
  const handleExportPdf = () => {
    try {
      const actions = Array.isArray(weeklySnapshot?.recommended_actions)
        ? weeklySnapshot.recommended_actions
        : [];
      const advisoryText = weeklySnapshot?.explanation
        ? `Climate Advisory Guidance: This insight evaluates regional Copernicus CDS weather conditions and current branch inventory. It is not an indoor electronic moisture sensor measurement.\n\n${weeklySnapshot.explanation}`
        : weeklySnapshot?.status_message ||
          "AI moisture and shelf health assessment is currently unavailable.";

      const pdfSections = [
        {
          title: "Inventory Stock Distribution",
          type: "table",
          headers: ["Status Category", "Product Count", "Share (%)"],
          colWidths: [72, 55, 55],
          rows: statusBreakdownWithPct.map((item) => [
            item.label,
            String(item.count),
            item.percentText,
          ]),
        },
        {
          title: "Inventory Overview by Product Variant",
          type: "table",
          headers: ["Product Variant", "Active Stock (kg)"],
          colWidths: [112, 70],
          rows:
            invOverviewItems.length > 0
              ? invOverviewItems.map((item) => [
                  item.label,
                  `${Number(item.value).toLocaleString()} kg`,
                ])
              : [["No active inventory records", "—"]],
        },
        {
          title: `3-Month Seasonal Climate Outlook (${climateLocation})`,
          type: "table",
          headers: [
            "Month",
            "Projected Rainfall (mm)",
            "Avg Temperature (°C)",
            "Wind Speed (km/h)",
          ],
          colWidths: [52, 46, 44, 40],
          rows:
            climateMonths.length > 0
              ? climateMonths.map((m) => [
                  m.month,
                  `${m.rainfall_mm} mm`,
                  m.temperature_c !== null ? `${m.temperature_c.toFixed(1)}°C` : "N/A",
                  m.wind_kmh !== null ? `${m.wind_kmh.toFixed(1)} km/h` : "N/A",
                ])
              : [["Regional climate forecast unavailable", "—", "—", "—"]],
        },
        {
          title: `AI Moisture & Shelf Health Insight${
            rawRiskLevel ? ` [${rawRiskLevel} RISK]` : ""
          }`,
          type: "text",
          text: advisoryText,
        },
      ];

      if (actions.length > 0) {
        pdfSections.push({
          title: "Recommended Storage Actions",
          type: "list",
          items: actions,
        });
      }

      pdfSections.push({
        title: "Recent Inventory Activity",
        type: "table",
        headers: ["Activity", "Product & Qty", "Supplier", "Date"],
        colWidths: [42, 56, 52, 32],
        rows:
          recentActivityItems.length > 0
            ? recentActivityItems.map((a) => [
                a.title || "—",
                `${a.product_name || "—"} (${a.quantity_display || "—"})`,
                a.supplier_name || "—",
                a.time || "—",
              ])
            : [["No recent inventory activity", "—", "—", "—"]],
      });

      pdfSections.push({
        title: `Pending Order Requests (${pendingOrders.pending_count ?? 0} Total)`,
        type: "table",
        headers: ["Reference", "Supplier", "Product Variant", "Status", "Date"],
        colWidths: [38, 46, 42, 30, 26],
        rows:
          (pendingOrders.items || []).length > 0
            ? pendingOrders.items.map((p) => [
                p.reference_no || "—",
                p.supplier_name || p.name || "—",
                p.product_name || p.category || "—",
                p.status || "—",
                p.created_date_display || p.date || "—",
              ])
            : [["No pending order requests", "—", "—", "—", "—"]],
      });

      generateDashboardPdf({
        title: "GRAINRISE AGRICULTURAL PLATFORM",
        subtitle: "Warehouse Encoder Inventory & Shelf Health Report",
        metadata: [
          { label: "Account Role", value: "Warehouse Encoder" },
          { label: "Warehouse Branch", value: branchDisplayName },
          { label: "Location", value: climateLocation },
          {
            label: "Climate Source",
            value: "Copernicus CDS Regional Climate Dataset",
          },
        ],
        kpis: [
          { title: "PRODUCT VARIANTS", value: kpiMetrics[0]?.value ?? "0" },
          { title: "INVENTORY VALUE", value: kpiMetrics[1]?.value ?? "₱0" },
          { title: "LOW STOCK", value: kpiMetrics[2]?.value ?? "0" },
          { title: "OUT OF STOCK", value: kpiMetrics[3]?.value ?? "0" },
        ],
        sections: pdfSections,
        filename: `grainrise-warehouse-encoder-report-${
          new Date().toISOString().split("T")[0]
        }.pdf`,
      });
      showToast({
        type: "success",
        title: "Report Exported",
        message: "Warehouse Encoder PDF report downloaded successfully.",
      });
    } catch (err) {
      console.error("PDF Export error:", err);
      showToast({
        type: "error",
        title: "Export Failed",
        message: "Failed to generate PDF report.",
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* ── Page Header ─────────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <Breadcrumbs items={[{ label: "Main" }, { label: "Dashboard" }]} />
          <h1 className="text-[clamp(2rem,3vw,2.5rem)] font-extrabold tracking-[-0.03em] text-slate-900">
            Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Last Updated: Today · {formattedTime}
          </p>
        </div>

        <DashboardExportControls
          formattedDate={formattedDate}
          onRefresh={() => loadData(true)}
          isRefreshing={isRefreshing || loading}
          refreshTitle="Refresh Warehouse Inventory & Climate Data"
          csvDatasets={csvDatasets}
          onExportCsv={handleExportCsv}
          onExportPdf={handleExportPdf}
        />
      </div>

      {/* ── Error Banner if Fetch Fails ──────────────────────────────────────── */}
      {displayError && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <div className="flex items-center gap-2">
            <AlertCircle size={18} className="shrink-0 text-rose-500" />
            <span>{displayError}</span>
          </div>
          <button
            type="button"
            onClick={() => loadData(true)}
            className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer"
          >
            <RefreshCw size={13} /> Retry
          </button>
        </div>
      )}

      {/* ── Loading State or Dashboard Content ──────────────────────────────── */}
      {loading && !dashboardData ? (
        <div className="dark-readable-graph rounded-2xl border border-slate-200 bg-white p-16 text-center shadow-[0_6px_18px_rgba(15,23,42,0.06)]">
          <Loader2
            size={36}
            className="animate-spin text-emerald-600 mx-auto mb-3"
          />
          <p className="text-base font-bold text-slate-800">
            Loading Warehouse Dashboard...
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Retrieving branch inventory KPIs and weekly climate snapshot.
          </p>
        </div>
      ) : (
        <>
          {/* ── KPI Row ──────────────────────────────────────────────────────── */}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {kpiMetrics.map((metric) => (
              <KPICard key={metric.title} {...metric} />
            ))}
          </div>

          {/* ── Charts Row ───────────────────────────────────────────────────── */}
          <div className="grid gap-4 lg:grid-cols-3">
            {/* Inventory Status donut */}
            <DistributionCard
              title="Inventory Status"
              totalLabel="Current Inventory Status"
              items={invStatusItems}
              donutSize={160}
              holeSize={60}
            />

            {/* Inventory Overview bar chart */}
            <CategoryBarCard
              title="Inventory Overview"
              items={invOverviewItems}
              seriesLabel={currentYearLabel}
              barColor="#0F9D2A"
              height={160}
              showLegend={true}
            />

            {/* Low Stock Distributions bar chart */}
            <CategoryBarCard
              title="Low Stock Distributions"
              items={lowStockItems}
              seriesLabel={currentYearLabel}
              barColor="#E0AC1C"
              height={160}
              showLegend={true}
            />
          </div>

          {/* ── NEW: WEEKLY 3-MONTH CDS SNAPSHOT & AI SHELF HEALTH ROW ─────────── */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* ── Left Card: 3-Month Climate Forecast ────────────────────────── */}
            <article className="dark-readable-graph w-full overflow-hidden rounded-[14px] border border-slate-200 bg-white shadow-[0_6px_18px_rgba(15,23,42,0.06)] flex flex-col justify-between">
              <header className="border-b border-slate-100 px-4 py-3 sm:px-5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-[17px] font-bold leading-tight tracking-[-0.02em] text-slate-900">
                    3-Month Climate Forecast
                  </h3>
                  <p className="text-[11px] font-medium text-slate-400 mt-0.5 truncate">
                    {climateLocation} • {forecastRangeLabel}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {weeklySnapshot?.is_stale && (
                    <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 uppercase tracking-wide">
                      Stale
                    </span>
                  )}
                  <div className="flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50/80 px-2.5 py-1 text-[10px] font-bold text-blue-700 uppercase tracking-wider">
                    <CloudRain size={12} className="text-blue-600" />
                    <span>Copernicus CDS</span>
                  </div>
                </div>
              </header>

              <div className="p-4 sm:p-5 space-y-4 flex-1">
                {climateMonths.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center text-slate-400">
                    <CloudRain size={28} className="mb-2 text-slate-300" />
                    <p className="text-xs font-semibold text-slate-500">
                      Climate forecast data is currently unavailable.
                    </p>
                    {weeklySnapshot?.status_message && (
                      <p className="mt-1 max-w-sm text-[11px] text-slate-400">
                        {weeklySnapshot.status_message}
                      </p>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Graph 1: Monthly Rainfall */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[12px] font-bold text-slate-700 flex items-center gap-1.5">
                          <CloudRain size={14} className="text-blue-500" />
                          Monthly Rainfall
                        </span>
                        <span className="text-[11px] font-medium text-slate-400">
                          Total mm
                        </span>
                      </div>

                      <div className="flex items-end gap-3 h-24 pt-2 border-b border-slate-100 pb-2">
                        {climateMonths.map((m, idx) => {
                          const heightPct = Math.max(
                            12,
                            (m.rainfall_mm / maxRainfall) * 100
                          );
                          return (
                            <div
                              key={m.month || idx}
                              className="flex-1 flex flex-col items-center gap-1"
                            >
                              <span className="text-[11px] font-bold text-blue-700">
                                {Math.round(m.rainfall_mm)} mm
                              </span>
                              <div
                                className="w-full rounded-t-sm bg-blue-500/85 hover:bg-blue-600 transition-all cursor-pointer"
                                style={{
                                  height: `${heightPct}%`,
                                  minHeight: 6,
                                }}
                                title={`${m.month}: ${m.rainfall_mm} mm${
                                  m.wind_kmh !== null
                                    ? ` · Wind ${m.wind_kmh.toFixed(1)} km/h`
                                    : ""
                                }`}
                              />
                              <span className="text-[10px] font-semibold text-slate-500 truncate max-w-[65px]">
                                {m.short_month}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Graph 2: Average Monthly Temperature */}
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[12px] font-bold text-slate-700 flex items-center gap-1.5">
                          <Thermometer size={14} className="text-orange-500" />
                          Average Monthly Temperature
                        </span>
                        <span className="text-[11px] font-medium text-slate-400">
                          Mean °C
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5">
                        {climateMonths.map((m, idx) => (
                          <div
                            key={m.month || idx}
                            className="flex flex-col items-center justify-center rounded-xl border border-orange-100 bg-orange-50/50 p-2.5 text-center"
                          >
                            <span className="text-[10px] font-semibold text-slate-500">
                              {m.short_month}
                            </span>
                            <span className="mt-0.5 text-base font-extrabold text-orange-700 tracking-tight">
                              {m.temperature_c !== null
                                ? `${m.temperature_c.toFixed(1)}°C`
                                : "—"}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <footer className="border-t border-slate-100 bg-slate-50/50 px-4 py-2.5 sm:px-5 flex items-center justify-between text-[11px] text-slate-400">
                <span>Weekly Snapshot · Valid for 7 days</span>
                <span className="font-medium text-slate-500">
                  Auto-refreshes weekly
                </span>
              </footer>
            </article>

            {/* ── Right Card: AI Moisture & Shelf Health Insight ─────────────── */}
            <article className="dark-readable-graph w-full overflow-hidden rounded-[14px] border border-slate-200 bg-white shadow-[0_6px_18px_rgba(15,23,42,0.06)] flex flex-col justify-between">
              <header className="border-b border-slate-100 px-4 py-3 sm:px-5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100">
                    <Sparkles size={14} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[17px] font-bold leading-tight tracking-[-0.02em] text-slate-900 truncate">
                      AI Moisture & Shelf Health Insight
                    </h3>
                    <p className="text-[11px] font-medium text-slate-400 mt-0.5">
                      Climate-Driven Storage Risk Guidance
                    </p>
                  </div>
                </div>

                {rawRiskLevel && (
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-extrabold tracking-wide uppercase shrink-0 ${riskConfig.badge}`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${riskConfig.dot}`}
                    />
                    <RiskIcon size={13} />
                    <span>{rawRiskLevel} RISK</span>
                  </div>
                )}
              </header>

              <div className="p-4 sm:p-5 space-y-3.5 flex-1 overflow-y-auto max-h-[360px]">
                {/* Advisory Disclaimer Notice */}
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-2.5 text-xs text-amber-800">
                  <Info size={15} className="text-amber-600 shrink-0 mt-0.5" />
                  <p className="leading-relaxed text-[11.5px]">
                    <span className="font-bold">Climate Advisory Guidance:</span>{" "}
                    This insight evaluates regional Copernicus CDS weather
                    conditions and current branch inventory. It is not an indoor
                    electronic moisture sensor measurement.
                  </p>
                </div>

                {/* Stale / Generating status notice when applicable */}
                {weeklySnapshot?.is_stale && weeklySnapshot?.status_message && (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-200/80 bg-amber-50/40 px-3 py-1.5 text-[11px] font-medium text-amber-800">
                    <AlertTriangle size={13} className="shrink-0 text-amber-600" />
                    <span>{weeklySnapshot.status_message}</span>
                  </div>
                )}

                {/* Explanation text */}
                <div className="space-y-2.5 text-xs sm:text-[12.5px] leading-relaxed text-slate-600">
                  {weeklySnapshot?.explanation ? (
                    weeklySnapshot.explanation
                      .split(/\n\s*\n/)
                      .filter(Boolean)
                      .map((para, pIdx) => (
                        <p key={pIdx} className="text-slate-700">
                          {para.trim()}
                        </p>
                      ))
                  ) : isSnapshotGenerating ? (
                    <div className="flex items-center gap-2.5 rounded-xl border border-emerald-100 bg-emerald-50/40 p-3 text-xs text-emerald-800">
                      <Loader2
                        size={15}
                        className="animate-spin text-emerald-600 shrink-0"
                      />
                      <span>
                        Generating branch-specific AI moisture and shelf health
                        advisory from the regional Copernicus CDS dataset...
                      </span>
                    </div>
                  ) : (
                    <p className="text-slate-500 italic">
                      {weeklySnapshot?.status_message ||
                        "Storage health advisory is currently unavailable because regional climate data could not be matched to this branch."}
                    </p>
                  )}
                </div>

                {/* Practical Recommended Actions */}
                {Array.isArray(weeklySnapshot?.recommended_actions) &&
                  weeklySnapshot.recommended_actions.length > 0 && (
                    <div className="pt-2 border-t border-slate-100">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 block mb-2">
                        Recommended Storage Actions:
                      </span>
                      <ul className="space-y-1.5">
                        {weeklySnapshot.recommended_actions.map(
                          (action, aIdx) => (
                            <li
                              key={aIdx}
                              className="flex items-start gap-2 text-[11.5px] text-slate-700 leading-snug"
                            >
                              <CheckCircle2
                                size={13}
                                className="text-emerald-600 shrink-0 mt-0.5"
                              />
                              <span>{action}</span>
                            </li>
                          )
                        )}
                      </ul>
                    </div>
                  )}
              </div>

              <footer className="border-t border-slate-100 bg-slate-50/50 px-4 py-2.5 sm:px-5 flex items-center justify-between text-[11px] text-slate-400">
                <span>GrainRise AI Preservation Engine</span>
                <span className="font-medium text-slate-500">
                  Stored in 7-day snapshot
                </span>
              </footer>
            </article>
          </div>

          {/* ── Activity + Pending Row ───────────────────────────────────────── */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Recent Inventory Activity */}
            <div className="flex flex-col gap-3">
              <RecentActivityCard
                title="Recent Inventory Activity"
                items={recentActivityItems}
                showConnector={true}
                emptyMessage="No recent warehouse purchase requests or receiving activity yet."
              />
              {/* View History CTA */}
              <button
                type="button"
                onClick={() => navigate("/warehouse-encoder/orders")}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-semibold text-emerald-700 shadow-sm transition hover:bg-emerald-50 cursor-pointer"
              >
                <History size={14} strokeWidth={2.5} />
                View History
                <ArrowRight size={13} strokeWidth={2.5} />
              </button>
            </div>

            {/* Pending Order Requests */}
            <div className="flex flex-col gap-3">
              <PendingReviewsCard
                title="Pending Order Requests"
                items={pendingReviewItems}
                viewAllLabel="View Requests →"
                onViewAll={() =>
                  navigate("/warehouse-encoder/orders?status=pending")
                }
                emptyMessage="No pending warehouse purchase requests at the moment."
              />
              {/* Badge showing total pending count */}
              <div className="flex items-center justify-between rounded-xl border border-amber-100 bg-amber-50 px-4 py-2.5 text-sm">
                <span className="font-semibold text-amber-700">
                  {pendingOrders.pending_count} awaiting approval
                </span>
                <button
                  type="button"
                  onClick={() =>
                    navigate("/warehouse-encoder/orders?status=pending")
                  }
                  className="inline-flex items-center gap-1 text-[12px] font-bold text-emerald-700 transition hover:text-emerald-800 cursor-pointer"
                >
                  View Requests
                  <ArrowRight size={13} strokeWidth={2.5} />
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Pending Order Request Details Modal */}
      <RequestDetailsModal
        requestItem={selectedRequest}
        onClose={() => setSelectedRequest(null)}
        onOpenOrderHistory={() => {
          setSelectedRequest(null);
          navigate("/warehouse-encoder/orders?status=pending");
        }}
      />

      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  );
}
