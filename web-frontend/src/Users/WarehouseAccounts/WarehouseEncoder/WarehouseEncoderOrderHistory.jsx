import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import {
  X,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import Breadcrumbs from "../../../Components/Minor-Components/Breadcrumbs";
import SearchFilter from "../../../Components/Minor-Components/SearchFilter";
import DateRangePicker from "../../../Components/Minor-Components/DateRangePicker";
import SortByDropdown from "../../../Components/Minor-Components/SortByDropdown";
import SectionedTableCard from "../../../Components/Minor-Components/SectionedTableCard";
import useWarehouseOrderHistory from "../../../Components/hooks/WarehouseEncoder/useWarehouseOrderHistory";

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

// ─── Philippine Local Date Helpers (Asia/Manila) ──────────────────────────────
const PH_TIMEZONE = "Asia/Manila";

const getPhIsoDate = (offsetDays = 0) => {
  const now = new Date();
  if (offsetDays !== 0) {
    now.setDate(now.getDate() + offsetDays);
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: PH_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const map = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  return `${map.year}-${map.month}-${map.day}`;
};

// ─── Status Styling (Replicated from MillerEncoderOrderHistory) ───────────────
const statusStyles = {
  approved: "bg-emerald-100 text-emerald-700",
  requested: "bg-amber-100 text-amber-700",
  ordered: "bg-blue-100 text-blue-700",
  received: "bg-blue-100 text-blue-700",
  partially_received: "bg-amber-100 text-amber-700",
  "partially received": "bg-amber-100 text-amber-700",
  "forwarded to logistics": "bg-sky-100 text-sky-700",
  transit: "bg-orange-100 text-orange-700",
  "in transit": "bg-orange-100 text-orange-700",
  delivered: "bg-emerald-100 text-emerald-700",
  paid: "bg-emerald-100 text-emerald-700",
  "partially paid": "bg-amber-100 text-amber-700",
  "request to pay": "bg-sky-100 text-sky-700",
  unpaid: "bg-rose-100 text-rose-700",
  declined: "bg-rose-100 text-rose-700",
  pending: "bg-amber-100 text-amber-700",
  completed: "bg-emerald-100 text-emerald-700",
  cancelled: "bg-rose-100 text-rose-700",
  "in process": "bg-slate-100 text-slate-600",
};

const getStatusBadgeClass = (status) => {
  if (!status) return statusStyles["in process"];
  const key = String(status).trim().toLowerCase();
  return statusStyles[key] || "bg-slate-100 text-slate-600";
};

const SOURCE_FILTER_OPTIONS = [
  { value: "all", label: "All Sources" },
  { value: "grainrise", label: "GRAINRISE Millers" },
  { value: "non_grainrise", label: "Non-GRAINRISE" },
];

const SORT_OPTIONS = [
  { value: "date-desc", label: "Order Date (Newest First)" },
  { value: "date-asc", label: "Order Date (Oldest First)" },
  { value: "variant-asc", label: "Variant (A-Z)" },
  { value: "variant-desc", label: "Variant (Z-A)" },
  { value: "qty-desc", label: "Stock Quantity (High to Low)" },
  { value: "qty-asc", label: "Stock Quantity (Low to High)" },
];

const PENDING_STATUS_KEYS = new Set(["requested", "ordered", "partially_received"]);

const URL_STATUS_LABELS = {
  pending: "Pending Requests",
  requested: "Requested",
  ordered: "Ordered",
  partially_received: "Partially Received",
  received: "Received",
  declined: "Declined",
};

const ROWS_PER_PAGE = 10;

// ─── Table Configuration (Exact 6 columns matching Miller reference) ──────────
const COLUMNS = [
  {
    key: "batchId",
    label: "Batch ID",
    render: (row) => (
      <span className="text-[13px] font-medium text-slate-700">{row.batchId || "—"}</span>
    ),
  },
  {
    key: "variant",
    label: "Variant",
    render: (row) => (
      <span className="text-[13px] font-medium text-slate-700">{row.variant || "—"}</span>
    ),
  },
  {
    key: "stockQty",
    label: "Stock Qty (kg)",
    render: (row) => (
      <span className="text-[13px] font-medium text-slate-700">{row.stockQty || "—"}</span>
    ),
  },
  {
    key: "supplier",
    label: "Supplier",
    render: (row) => (
      <div className="flex flex-col items-start gap-0.5">
        <span className="text-[13px] font-medium text-slate-700">{row.supplier || "—"}</span>
        <span
          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            row.supplier_source === "grainrise"
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
              : "bg-slate-100 text-slate-600 border border-slate-200"
          }`}
        >
          {row.supplier_source === "grainrise" ? "GRAINRISE Miller" : "Non-GRAINRISE"}
        </span>
      </div>
    ),
  },
  {
    key: "status",
    label: "Status",
    render: (row) => (
      <span
        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${getStatusBadgeClass(
          row.status
        )}`}
      >
        {row.status || "Requested"}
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

// ─── Section Header Helpers ───────────────────────────────────────────────────
const formatSectionLabel = (dateStr) => {
  if (!dateStr || dateStr === "undated") return "Other Orders";
  const todayIso = getPhIsoDate(0);
  const yesterdayIso = getPhIsoDate(-1);

  if (dateStr === todayIso) return "Today";
  if (dateStr === yesterdayIso) return "Yesterday";

  const [y, m, d] = String(dateStr).split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
};

const groupByDate = (rows, sortBy) => {
  const map = new Map();
  rows.forEach((row) => {
    const key = row.date || (row.created_at ? String(row.created_at).slice(0, 10) : "undated");
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  });

  const entries = [...map.entries()];
  if (sortBy === "date-asc") {
    entries.sort(([a], [b]) => a.localeCompare(b));
  } else if (sortBy === "date-desc") {
    entries.sort(([a], [b]) => b.localeCompare(a));
  }
  // For variant/quantity sorts, preserve first-seen section order from the sorted slice

  return entries.map(([date, sectionRows]) => ({
    label: formatSectionLabel(date),
    rows: sectionRows,
  }));
};

const applyFilters = (rows, { search, dateRange, sortBy, sourceFilter, urlStatusFilter }) => {
  let result = [...rows];

  // Deep-link URL status filter (e.g. ?status=pending from Dashboard View Requests)
  if (urlStatusFilter && urlStatusFilter !== "all") {
    if (urlStatusFilter === "pending") {
      result = result.filter((r) =>
        PENDING_STATUS_KEYS.has(String(r.status_key || r.status || "").toLowerCase().replace(/\s+/g, "_"))
      );
    } else {
      result = result.filter(
        (r) =>
          String(r.status_key || r.status || "")
            .toLowerCase()
            .replace(/\s+/g, "_") === urlStatusFilter
      );
    }
  }

  // Supplier source filter
  if (sourceFilter && sourceFilter !== "all") {
    result = result.filter((r) => (r.supplier_source || "non_grainrise") === sourceFilter);
  }

  // Search (Batch ID, product variant, supplier name)
  if (search.trim()) {
    const q = search.trim().toLowerCase();
    result = result.filter(
      (r) =>
        (r.batchId && r.batchId.toLowerCase().includes(q)) ||
        (r.variant && r.variant.toLowerCase().includes(q)) ||
        (r.supplier && r.supplier.toLowerCase().includes(q))
    );
  }

  // Date range
  if (dateRange.startDate) {
    result = result.filter((r) => r.date && r.date >= dateRange.startDate);
  }
  if (dateRange.endDate) {
    result = result.filter((r) => r.date && r.date <= dateRange.endDate);
  }

  // Sort
  if (sortBy === "variant-asc") {
    result.sort((a, b) => (a.variant || "").localeCompare(b.variant || ""));
  } else if (sortBy === "variant-desc") {
    result.sort((a, b) => (b.variant || "").localeCompare(a.variant || ""));
  } else if (sortBy === "qty-desc") {
    result.sort((a, b) => (Number(b.ordered_quantity) || 0) - (Number(a.ordered_quantity) || 0));
  } else if (sortBy === "qty-asc") {
    result.sort((a, b) => (Number(a.ordered_quantity) || 0) - (Number(b.ordered_quantity) || 0));
  } else if (sortBy === "date-asc") {
    result.sort((a, b) => (a.created_at || a.date || "").localeCompare(b.created_at || b.date || ""));
  } else {
    // Default: Order Date (Newest First)
    result.sort((a, b) => (b.created_at || b.date || "").localeCompare(a.created_at || a.date || ""));
  }

  return result;
};

// ─── Modal Detail Row Sub-Component (Exact Miller styling) ────────────────────
function ModalDetailRow({ label, value, isBadge = false, badgeStyle = "", children }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 text-xs sm:text-sm">
      <span className="text-slate-500 font-medium shrink-0">{label}:</span>
      {children ? (
        <div className="text-right">{children}</div>
      ) : isBadge ? (
        <span
          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${badgeStyle}`}
        >
          {value}
        </span>
      ) : (
        <span className="font-semibold text-slate-800 text-right break-words max-w-[60%]">
          {value}
        </span>
      )}
    </div>
  );
}

export default function WarehouseEncoderOrderHistory() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    fetchOrderHistory,
    fetchOrderDetail,
    loading,
    detailLoading,
    error,
    detailError,
  } = useWarehouseOrderHistory();

  const [orders, setOrders] = useState([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [urlStatusFilter, setUrlStatusFilter] = useState("all");
  const [dateRange, setDateRange] = useState({ startDate: "", endDate: "" });
  const [sortBy, setSortBy] = useState("date-desc");
  const [currentPage, setCurrentPage] = useState(1);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedOrderSummary, setSelectedOrderSummary] = useState(null);
  const [orderDetail, setOrderDetail] = useState(null);
  const [imgError, setImgError] = useState(false);

  const deepLinkOpenedRef = useRef(null);

  // ─── Fetch Order History on Mount ──────────────────────────────────────────
  const loadOrders = useCallback(async () => {
    try {
      const data = await fetchOrderHistory();
      setOrders(data);
      setHasLoaded(true);
    } catch {
      // Error state handled inside hook
    }
  }, [fetchOrderHistory]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  // ─── Sync URL Query Params from Dashboard & Notifications ──────────────────
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const statusParam = (params.get("status") || "").trim().toLowerCase().replace(/\s+/g, "_");
    if (!statusParam || statusParam === "all") {
      setUrlStatusFilter("all");
    } else if (URL_STATUS_LABELS[statusParam]) {
      setUrlStatusFilter(statusParam);
      setCurrentPage(1);
    } else {
      setUrlStatusFilter("all");
    }
  }, [location.search]);

  // ─── View Details Modal Actions ────────────────────────────────────────────
  const handleViewDetails = useCallback(
    async (row) => {
      const orderRef = row?.order_ref || row?.id;
      if (!orderRef) return;
      setSelectedOrderSummary(row);
      setOrderDetail(null);
      setImgError(false);
      setIsModalOpen(true);

      try {
        const detail = await fetchOrderDetail(orderRef);
        setOrderDetail(detail);
      } catch {
        // Error state handled inside hook
      }
    },
    [fetchOrderDetail]
  );

  // Auto-open specific request if navigated with ?order=<ref> or ?request=<id>
  useEffect(() => {
    if (!hasLoaded || orders.length === 0) return;
    const params = new URLSearchParams(location.search);
    const targetRef = (params.get("order") || params.get("request") || "").trim();
    if (!targetRef || deepLinkOpenedRef.current === targetRef) return;

    const matched = orders.find(
      (o) =>
        String(o.order_ref) === targetRef ||
        String(o.id) === targetRef ||
        String(o.purchase_request_id || "") === targetRef
    );
    if (matched) {
      deepLinkOpenedRef.current = targetRef;
      handleViewDetails(matched);
    }
  }, [hasLoaded, orders, location.search, handleViewDetails]);

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedOrderSummary(null);
    setOrderDetail(null);
    setImgError(false);
  };

  const handleRetryDetail = async () => {
    const orderRef = selectedOrderSummary?.order_ref || selectedOrderSummary?.id;
    if (!orderRef) return;
    setImgError(false);
    try {
      const detail = await fetchOrderDetail(orderRef);
      setOrderDetail(detail);
    } catch {
      // Handled by hook
    }
  };

  // ─── Handle Filters & Pagination ───────────────────────────────────────────
  const handleSearch = (v) => {
    setSearch(v);
    setCurrentPage(1);
  };
  const handleSource = (v) => {
    setSourceFilter(v);
    setCurrentPage(1);
  };
  const handleDate = (v) => {
    setDateRange(v);
    setCurrentPage(1);
  };
  const handleSort = (v) => {
    setSortBy(v);
    setCurrentPage(1);
  };

  const handleClearUrlStatus = () => {
    setUrlStatusFilter("all");
    setCurrentPage(1);
    const params = new URLSearchParams(location.search);
    params.delete("status");
    const qs = params.toString();
    navigate(`${location.pathname}${qs ? `?${qs}` : ""}`, { replace: true });
  };

  const filtered = useMemo(
    () => applyFilters(orders, { search, dateRange, sortBy, sourceFilter, urlStatusFilter }),
    [orders, search, dateRange, sortBy, sourceFilter, urlStatusFilter]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / ROWS_PER_PAGE));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const pageSlice = filtered.slice(
    (currentPage - 1) * ROWS_PER_PAGE,
    currentPage * ROWS_PER_PAGE
  );
  const sections = useMemo(() => groupByDate(pageSlice, sortBy), [pageSlice, sortBy]);

  const footerLabel =
    filtered.length > 0
      ? `Showing ${(currentPage - 1) * ROWS_PER_PAGE + 1}–${Math.min(
          currentPage * ROWS_PER_PAGE,
          filtered.length
        )} of ${filtered.length} records`
      : "Showing 0 records";

  const resolvedPhotoUrl = useMemo(() => {
    if (imgError) return null;
    return resolveProductImageUrl(orderDetail?.product_photo_url || orderDetail?.product_photo);
  }, [orderDetail?.product_photo_url, orderDetail?.product_photo, imgError]);

  const receivingRecords = orderDetail?.procurement_receiving?.records || [];

  return (
    <div className="space-y-5">
      {/* ── Page Header ─────────────────────────────────────────────────────── */}
      <div className="space-y-1">
        <Breadcrumbs
          items={[
            { label: "Management" },
            { label: "Order History" },
          ]}
        />
        <h1 className="text-[clamp(1.75rem,3vw,2.25rem)] font-extrabold tracking-[-0.03em] text-slate-900">
          Order History
        </h1>
        <p className="text-sm text-slate-500">Review warehouse transaction history.</p>
      </div>

      {/* ── Error Banner if List Fetch Fails ─────────────────────────────────── */}
      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <div className="flex items-center gap-2">
            <AlertCircle size={18} className="shrink-0 text-rose-500" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadOrders}
            className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer shrink-0"
          >
            <RefreshCw size={13} /> Retry
          </button>
        </div>
      )}

      {/* ── Toolbar (Strict Miller Reference Controls) ───────────────────────── */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[200px] max-w-sm">
          <SearchFilter
            onSearch={handleSearch}
            placeholder="Search batch ID, variant, or supplier"
          />
        </div>
        <SortByDropdown
          value={sourceFilter}
          onChange={handleSource}
          options={SOURCE_FILTER_OPTIONS}
        />
        <DateRangePicker
          onDateChange={handleDate}
          startDate={dateRange.startDate}
          endDate={dateRange.endDate}
        />
        <SortByDropdown value={sortBy} onChange={handleSort} options={SORT_OPTIONS} />
      </div>

      {/* ── Active Deep-Link Filter Indicator (e.g. from Dashboard View Requests) */}
      {urlStatusFilter !== "all" && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs text-amber-800">
          <span className="font-semibold">
            Filtered by: {URL_STATUS_LABELS[urlStatusFilter] || urlStatusFilter}
          </span>
          <button
            type="button"
            onClick={handleClearUrlStatus}
            className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 border border-amber-200 hover:bg-amber-100/60 transition cursor-pointer"
          >
            <X size={12} /> Show All Orders
          </button>
        </div>
      )}

      {/* ── Table / Loading / Failure Fallback ──────────────────────────────── */}
      {loading && orders.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-[0_6px_18px_rgba(15,23,42,0.06)]">
          <Loader2 size={32} className="animate-spin text-emerald-600 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-700">Loading order history...</p>
          <p className="text-xs text-slate-400 mt-1">
            Retrieving warehouse orders from database.
          </p>
        </div>
      ) : error && !hasLoaded ? (
        <div className="rounded-2xl border border-rose-200 bg-white p-12 text-center shadow-[0_6px_18px_rgba(15,23,42,0.06)]">
          <AlertCircle size={32} className="text-rose-500 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-800">Unable to load order history</p>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">{error}</p>
          <button
            type="button"
            onClick={loadOrders}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#0B5D1E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#094a18] transition cursor-pointer"
          >
            <RefreshCw size={13} /> Retry Loading
          </button>
        </div>
      ) : (
        <SectionedTableCard
          columns={COLUMNS}
          sections={sections}
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          footerLabel={footerLabel}
          onViewDetails={handleViewDetails}
          viewDetailsLabel="View Details"
          emptyStateTitle="No orders found"
          emptyStateDescription="No matching orders were found. Try adjusting your search or date filters."
        />
      )}

      {/* ── Centered Read-Only Order Details Modal (Close ONLY via X) ────────── */}
      {isModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div
              className="relative w-full max-w-md sm:max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                    {orderDetail?.batch_no || selectedOrderSummary?.batchId || "Order"}
                  </h2>
                  <p className="text-xs text-slate-500 font-medium">Order Details</p>
                </div>

                {/* X Button: Only way to close */}
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                  aria-label="Close details"
                  title="Close details"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Modal Body */}
              <div className="px-6 py-4 overflow-y-auto max-h-[calc(90vh-75px)] space-y-4">
                {detailLoading && !orderDetail ? (
                  <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                    <Loader2 size={32} className="animate-spin text-emerald-600 mb-2" />
                    <p className="text-sm font-medium text-slate-600">
                      Loading order details...
                    </p>
                  </div>
                ) : detailError ? (
                  <div className="py-6">
                    <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                      <AlertCircle size={20} className="shrink-0 text-rose-500" />
                      <div className="flex-1">
                        <p className="font-semibold">Failed to load order details</p>
                        <p className="text-xs text-rose-600">{detailError}</p>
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
                        value={orderDetail.variant || "In Process"}
                      />

                      <ModalDetailRow
                        label="Supplier"
                        value={orderDetail.supplier_name || "In Process"}
                      />

                      <ModalDetailRow
                        label="Supplier Source"
                        value={
                          orderDetail.supplier_source === "grainrise"
                            ? "GRAINRISE Miller"
                            : "Non-GRAINRISE"
                        }
                        isBadge={true}
                        badgeStyle={
                          orderDetail.supplier_source === "grainrise"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }
                      />

                      {/* Product Photo */}
                      <div className="flex items-center justify-between gap-3 py-1.5 text-xs sm:text-sm">
                        <span className="text-slate-500 font-medium shrink-0">
                          Product Photo:
                        </span>
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center">
                          {resolvedPhotoUrl ? (
                            <img
                              src={resolvedPhotoUrl}
                              alt={orderDetail.variant || "Product photo"}
                              className="h-full w-full object-cover"
                              onError={() => setImgError(true)}
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center text-slate-300">
                              <ImageIcon size={18} />
                              <span className="text-[8px] font-extrabold uppercase tracking-wider text-slate-400">
                                IMG
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Product Description */}
                      <div className="flex items-start justify-between gap-3 py-1.5 text-xs sm:text-sm">
                        <span className="text-slate-500 font-medium shrink-0">
                          Product Description:
                        </span>
                        <span className="font-medium text-slate-700 text-right text-xs max-w-[60%] break-words">
                          {orderDetail.product_description ? (
                            orderDetail.product_description
                          ) : (
                            <span className="italic text-slate-400">
                              No description provided
                            </span>
                          )}
                        </span>
                      </div>

                      <ModalDetailRow
                        label="Order Quantity"
                        value={orderDetail.ordered_quantity_formatted || "In Process"}
                      />

                      <ModalDetailRow
                        label="Expected Arrival Date"
                        value={
                          orderDetail.expected_arrival_date_formatted || "In Process"
                        }
                      />

                      <ModalDetailRow
                        label="Created Date"
                        value={orderDetail.created_at_formatted || "In Process"}
                      />

                      <ModalDetailRow
                        label="Last Updated"
                        value={orderDetail.updated_at_formatted || "In Process"}
                      />

                      <ModalDetailRow
                        label="Procurement Status"
                        value={
                          orderDetail.procurement_status ||
                          orderDetail.status ||
                          "In Process"
                        }
                        isBadge={true}
                        badgeStyle={getStatusBadgeClass(
                          orderDetail.procurement_status || orderDetail.status
                        )}
                      />

                      {orderDetail.supplier_source === "grainrise" &&
                        orderDetail.miller_fulfillment_status && (
                          <ModalDetailRow
                            label="Miller Fulfillment"
                            value={orderDetail.miller_fulfillment_status}
                            isBadge={true}
                            badgeStyle={getStatusBadgeClass(
                              orderDetail.miller_fulfillment_status
                            )}
                          />
                        )}
                    </div>

                    {/* Divider */}
                    <div className="border-t border-slate-100 pt-3" />

                    {/* ── SECTION 2 — DATE REQUIREMENTS ─────────────────────── */}
                    <div className="space-y-1">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                        Date Requirements
                      </div>

                      <ModalDetailRow
                        label="Target Arrival Date"
                        value={
                          orderDetail.date_requirements?.target_arrival_date_formatted ||
                          "In Process"
                        }
                      />

                      <ModalDetailRow
                        label="Required By Date"
                        value={
                          orderDetail.date_requirements?.required_by_date_formatted ||
                          "In Process"
                        }
                      />

                      <ModalDetailRow
                        label="Set By"
                        value={orderDetail.date_requirements?.set_by || "In Process"}
                      />

                      <ModalDetailRow
                        label="Adjusted By"
                        value={
                          orderDetail.date_requirements?.adjusted_by || "Not Adjusted"
                        }
                      />
                    </div>

                    {/* Divider */}
                    <div className="border-t border-slate-100 pt-3" />

                    {/* ── SECTION 3 — PROCUREMENT RECEIVING ─────────────────── */}
                    <div className="space-y-1">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                        Procurement Receiving
                      </div>

                      <ModalDetailRow
                        label="Product Code"
                        value={
                          orderDetail.procurement_receiving?.product_code ||
                          "In Process"
                        }
                      />

                      <ModalDetailRow
                        label="Receiving Reference No."
                        value={
                          orderDetail.procurement_receiving?.receiving_reference_no ||
                          "In Process"
                        }
                      />

                      <ModalDetailRow
                        label="Total Received"
                        value={
                          orderDetail.procurement_receiving?.total_received ||
                          "In Process"
                        }
                      />

                      <ModalDetailRow
                        label="Received Good"
                        value={
                          orderDetail.procurement_receiving?.received_good ||
                          "In Process"
                        }
                      />

                      <ModalDetailRow
                        label="Received Bad"
                        value={
                          orderDetail.procurement_receiving?.received_bad ||
                          "In Process"
                        }
                      />

                      <ModalDetailRow
                        label="Price per kg"
                        value={
                          orderDetail.procurement_receiving?.price_per_kg ||
                          "In Process"
                        }
                      />

                      <ModalDetailRow
                        label="Total Price"
                        value={
                          orderDetail.procurement_receiving?.total_price ||
                          "In Process"
                        }
                      />

                      <ModalDetailRow
                        label="Payment Status"
                        value={
                          orderDetail.procurement_receiving?.payment_status ||
                          "In Process"
                        }
                        isBadge={true}
                        badgeStyle={
                          (orderDetail.procurement_receiving?.payment_status ||
                            "In Process") === "In Process"
                            ? "bg-slate-100 text-slate-600 border border-slate-200"
                            : getStatusBadgeClass(
                                orderDetail.procurement_receiving?.payment_status
                              )
                        }
                      />

                      {/* Multi-Record Breakdown Table when 2+ receiving records exist */}
                      {receivingRecords.length > 1 && (
                        <div className="pt-3">
                          <div className="text-[11px] font-bold text-slate-500 mb-1.5">
                            Receiving Records ({receivingRecords.length})
                          </div>
                          <div className="overflow-x-auto rounded-lg border border-slate-200">
                            <table className="w-full border-collapse text-[11px]">
                              <thead>
                                <tr className="bg-slate-50 text-left text-[10px] font-extrabold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                                  <th className="px-2.5 py-2">Ref No.</th>
                                  <th className="px-2.5 py-2">Code</th>
                                  <th className="px-2.5 py-2 text-right">Good / Bad</th>
                                  <th className="px-2.5 py-2 text-right">Price/kg</th>
                                  <th className="px-2.5 py-2 text-right">Total</th>
                                  <th className="px-2.5 py-2 text-right">Payment</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {receivingRecords.map((rec) => (
                                  <tr key={rec.receiving_id} className="bg-white">
                                    <td className="px-2.5 py-2 font-semibold text-slate-700 whitespace-nowrap">
                                      {rec.receiving_reference_no}
                                    </td>
                                    <td className="px-2.5 py-2 text-slate-600 whitespace-nowrap">
                                      {rec.product_code}
                                    </td>
                                    <td className="px-2.5 py-2 text-right text-slate-700 whitespace-nowrap">
                                      {rec.received_good} / {rec.received_bad}
                                    </td>
                                    <td className="px-2.5 py-2 text-right text-slate-700 whitespace-nowrap">
                                      {rec.price_per_kg}
                                    </td>
                                    <td className="px-2.5 py-2 text-right font-semibold text-slate-800 whitespace-nowrap">
                                      {rec.total_price}
                                    </td>
                                    <td className="px-2.5 py-2 text-right whitespace-nowrap">
                                      <span
                                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${getStatusBadgeClass(
                                          rec.payment_status
                                        )}`}
                                      >
                                        {rec.payment_status}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* ── SECTION 4 — DECLINING REASON (Declined Orders Only) ─ */}
                    {orderDetail.status_key === "declined" && (
                      <>
                        <div className="border-t border-slate-100 pt-3" />
                        <div className="space-y-2">
                          <div className="text-[11px] font-extrabold uppercase tracking-wider text-rose-500">
                            Declining Reason
                          </div>
                          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-bold text-rose-700">
                                Declined By:{" "}
                                {orderDetail.declined_info?.declined_by_label ||
                                  "Warehouse Manager"}
                              </span>
                              {orderDetail.declined_info?.declined_at_formatted && (
                                <span className="text-rose-500 font-medium">
                                  {orderDetail.declined_info.declined_at_formatted}
                                </span>
                              )}
                            </div>
                            <p className="text-xs sm:text-sm text-rose-900 leading-relaxed whitespace-pre-wrap break-words">
                              {orderDetail.declined_info?.reason ? (
                                orderDetail.declined_info.reason
                              ) : (
                                <span className="italic text-rose-600/80">
                                  No declining reason was recorded for this order.
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                      </>
                    )}
                  </>
                ) : null}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
