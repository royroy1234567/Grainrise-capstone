import { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Search,
  Calendar,
  ChevronDown,
  X,
  XCircle,
  Check,
  Loader2,
  AlertCircle,
  AlertTriangle,
  ImageIcon,
  RefreshCw,
} from "lucide-react";
import Breadcrumbs from "../../Components/Minor-Components/Breadcrumbs";
import SectionedTableCard from "../../Components/Minor-Components/SectionedTableCard";
import Toast from "../../Components/Modals/Toast";
import useToast from "../../Components/hooks/useToast";
import useFarmerMillerOrders from "../../Components/hooks/Farmer/useFarmerMillerOrders";

// ─── Modal Detail Row Sub-Component ───────────────────────────────────────────
function ModalDetailRow({ label, value, children }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 text-xs sm:text-sm">
      <span className="text-slate-500 font-medium shrink-0">{label}:</span>
      {children ? (
        <div className="text-right">{children}</div>
      ) : (
        <span className="font-semibold text-slate-800 text-right break-words max-w-[60%]">
          {value || "—"}
        </span>
      )}
    </div>
  );
}

const SORT_OPTIONS = [
  { value: "newest", label: "Newest First" },
  { value: "oldest", label: "Oldest First" },
  { value: "highest_qty", label: "Highest Quantity" },
  { value: "lowest_qty", label: "Lowest Quantity" },
];

export default function FarmerMillerOrders() {
  const { toasts, showToast, removeToast } = useToast();

  const {
    orders,
    pagination,
    isLoading,
    error,
    orderDetail,
    detailLoading,
    detailError,
    loadOrders,
    loadOrderDetail,
    confirmOrder,
    rejectOrder,
    setOrderDetail,
  } = useFarmerMillerOrders();

  // Filters State
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortOption, setSortOption] = useState("newest");
  const [dateRange, setDateRange] = useState({ startDate: "", endDate: "" });
  const [tempDateRange, setTempDateRange] = useState({ startDate: "", endDate: "" });
  const [showDatePicker, setShowDatePicker] = useState(false);
  const dateRef = useRef(null);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);

  // Modal State: null | 'details' | 'reject' | 'confirm' | 'warning'
  // Strictly enforces only ONE modal visible at a time (never stacked).
  const [activeModal, setActiveModal] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);

  // Secondary Modals Form State
  const [rejectReason, setRejectReason] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [terms, setTerms] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Warning Modal State (Inventory conflict/shortage)
  const [warningData, setWarningData] = useState({
    title: "",
    reason: "",
    product_name: "",
    requested_quantity: 0,
    available_quantity: 0,
    shortage: 0,
    isShortage: false,
  });

  // Modal body ref for scroll
  const modalBodyRef = useRef(null);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Fetch orders when filters change
  useEffect(() => {
    loadOrders({
      search: debouncedSearch,
      startDate: dateRange.startDate,
      endDate: dateRange.endDate,
      sort: sortOption,
      page: currentPage,
      pageSize: 10,
    });
  }, [debouncedSearch, dateRange, sortOption, currentPage, loadOrders]);

  // Close date picker dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (dateRef.current && !dateRef.current.contains(e.target)) {
        setShowDatePicker(false);
      }
    };
    if (showDatePicker) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [showDatePicker]);

  // Date Filter Handlers
  const handleDateApply = () => {
    setDateRange({ ...tempDateRange });
    setCurrentPage(1);
    setShowDatePicker(false);
  };

  const handleDateReset = () => {
    setTempDateRange({ startDate: "", endDate: "" });
    setDateRange({ startDate: "", endDate: "" });
    setCurrentPage(1);
    setShowDatePicker(false);
  };

  // View Details Modal Open
  const handleOpenDetails = async (row) => {
    setSelectedOrder(row);
    setActiveModal("details");
    await loadOrderDetail(row.inbound_order_id);
  };

  // Close All Modals
  const handleCloseAllModals = () => {
    setActiveModal(null);
    setSelectedOrder(null);
    setOrderDetail(null);
    setRejectReason("");
    setSellingPrice("");
    setTerms("");
    setWarningData({
      title: "",
      reason: "",
      product_name: "",
      requested_quantity: 0,
      available_quantity: 0,
      shortage: 0,
      isShortage: false,
    });
  };

  // Return to Details from Secondary Modals
  const handleBackToDetails = () => {
    setActiveModal("details");
  };

  // Open Reject Modal
  const handleOpenRejectModal = () => {
    setRejectReason("");
    setActiveModal("reject");
  };

  // Open Confirm Modal
  const handleOpenConfirmModal = () => {
    setSellingPrice("");
    setTerms("");
    setActiveModal("confirm");
  };

  // Confirm Reject Action
  const handleConfirmReject = async () => {
    const trimmed = rejectReason.trim();
    if (!trimmed) {
      showToast({
        type: "warning",
        title: "Validation Error",
        message: "Rejection reason is required and cannot be empty.",
      });
      return;
    }

    if (!orderDetail?.inbound_order_id) return;

    setSubmitting(true);
    try {
      await rejectOrder(orderDetail.inbound_order_id, { reason: trimmed });
      showToast({
        type: "success",
        title: "Order Rejected",
        message: `Order #${orderDetail.batch_no} was successfully declined.`,
      });
      handleCloseAllModals();
      loadOrders({
        search: debouncedSearch,
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
        sort: sortOption,
        page: currentPage,
        pageSize: 10,
      });
    } catch (err) {
      showToast({
        type: "error",
        title: "Rejection Failed",
        message: err.message || "Failed to decline the order.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Confirm Order Action
  const handleConfirmOrder = async () => {
    const trimmedPrice = String(sellingPrice).trim();
    if (!trimmedPrice) {
      showToast({
        type: "warning",
        title: "Validation Error",
        message: "Selling price per KG is required.",
      });
      return;
    }

    const numericPrice = Number(trimmedPrice);
    if (isNaN(numericPrice) || numericPrice <= 0) {
      showToast({
        type: "warning",
        title: "Validation Error",
        message: "Selling price must be a valid positive number greater than 0.",
      });
      return;
    }

    // Verify maximum 2 decimal places
    if (trimmedPrice.includes(".")) {
      const parts = trimmedPrice.split(".");
      if (parts[1] && parts[1].length > 2) {
        showToast({
          type: "warning",
          title: "Validation Error",
          message: "Selling price cannot exceed 2 decimal places.",
        });
        return;
      }
    }

    if (!orderDetail?.inbound_order_id) return;

    setSubmitting(true);
    try {
      const res = await confirmOrder(orderDetail.inbound_order_id, {
        farmer_selling_price_per_kg: numericPrice,
        farmer_terms: terms.trim(),
      });
      showToast({
        type: "success",
        title: "Order Confirmed",
        message:
          res?.message ||
          `Order #${orderDetail.batch_no} has been confirmed successfully.`,
      });
      handleCloseAllModals();
      loadOrders({
        search: debouncedSearch,
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
        sort: sortOption,
        page: currentPage,
        pageSize: 10,
      });
      // Notify other modules to refresh inventory state
      window.dispatchEvent(new Event("grainrise_inventory_updated"));
    } catch (err) {
      const invVal = err?.inventory_validation;
      if (invVal) {
        // Validation failed: close confirmation modal and show warning modal (strictly unstacked)
        setWarningData({
          title:
            invVal.error_type === "insufficient_stock"
              ? "Insufficient Inventory"
              : "Inventory Conflict",
          reason: invVal.reason || err.message,
          product_name:
            invVal.product_name || orderDetail?.product_name || "Unknown Product",
          requested_quantity:
            invVal.requested_quantity ?? orderDetail?.ordered_quantity ?? 0,
          available_quantity: invVal.available_quantity ?? 0,
          shortage: invVal.shortage ?? 0,
          isShortage:
            invVal.error_type === "insufficient_stock" ||
            (invVal.shortage !== undefined && Number(invVal.shortage) > 0),
        });
        setActiveModal("warning");
      } else {
        showToast({
          type: "error",
          title: "Confirmation Failed",
          message: err.message || "Failed to confirm the order.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Resolved Product Photo URL
  const resolvedPhotoUrl = useMemo(() => {
    const photo = orderDetail?.product_photo;
    if (!photo) return null;
    const path = String(photo).trim();
    if (
      path.startsWith("http://") ||
      path.startsWith("https://") ||
      path.startsWith("//") ||
      path.startsWith("data:")
    ) {
      return path;
    }
    const clean = path.replace(/^\/?(media\/)?/, "");
    const backendBase = (
      import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"
    ).replace(/\/$/, "");
    return `${backendBase}/media/${clean}`;
  }, [orderDetail?.product_photo]);

  // Table Columns
  const columns = [
    {
      key: "miller_branch_name",
      label: "Miller Branch Name",
      width: "22%",
    },
    {
      key: "miller_address",
      label: "Address",
      width: "32%",
    },
    {
      key: "product_name",
      label: "Product Name Ordered",
      width: "22%",
    },
    {
      key: "ordered_quantity",
      label: "Quantity (kg)",
      width: "12%",
      render: (row) =>
        row.ordered_quantity_formatted || `${row.ordered_quantity} kg`,
    },
    {
      key: "action",
      label: "Actions",
      width: "12%",
      headerClassName: "text-center",
      cellClassName: "text-center",
    },
  ];

  const tableSections = useMemo(() => [{ rows: orders }], [orders]);

  return (
    <div className="space-y-6">
      {/* ── Global Floating Toasts ─────────────────────────────────────────── */}
      <Toast toasts={toasts} removeToast={removeToast} />

      {/* ── Breadcrumbs & Header ─────────────────────────────────────────────── */}
      <div className="space-y-1">
        <Breadcrumbs
          items={[{ label: "Business" }, { label: "Miller Orders" }]}
        />
        <h2 className="text-[clamp(2rem,3vw,2.5rem)] font-bold tracking-[-0.03em] text-slate-900">
          Miller Orders
        </h2>
        <p className="text-sm text-slate-500">
          Review and respond to approved inbound order requests from millers.
        </p>
      </div>

      {/* ── Filter Controls (Search + Date Range + Sort + Total Badge) ──────── */}
      <div className="flex flex-col sm:flex-row gap-3 mb-2 items-stretch sm:items-center justify-between">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          {/* Search Bar */}
          <div className="relative min-w-[240px] max-w-sm flex-1">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              size={16}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search branch, product, address..."
              className="w-full pl-9 pr-8 py-2 border border-gray-200 rounded-lg text-sm focus:ring-1 focus:ring-emerald-500 outline-none bg-white placeholder-gray-400 text-gray-700 h-[38px]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* Date Range Picker Dropdown */}
          <div className="relative w-full sm:w-auto" ref={dateRef}>
            <button
              type="button"
              onClick={() => setShowDatePicker((prev) => !prev)}
              className={`flex items-center gap-2 border border-gray-200 bg-white px-3 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 w-full sm:w-auto justify-center transition-colors cursor-pointer h-[38px] ${
                dateRange.startDate
                  ? "border-emerald-500 text-emerald-700 bg-emerald-50/40"
                  : ""
              }`}
            >
              <span>
                {dateRange.startDate
                  ? `${dateRange.startDate} - ${dateRange.endDate || "..."}`
                  : "Date Range"}
              </span>
              <Calendar
                size={16}
                className={
                  dateRange.startDate ? "text-emerald-600" : "text-gray-500"
                }
              />
            </button>

            {showDatePicker && (
              <div className="absolute top-full mt-2 left-0 sm:left-auto sm:right-0 bg-white border border-gray-200 rounded-xl shadow-lg p-4 z-20 w-64">
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Start Date
                    </label>
                    <input
                      type="date"
                      value={tempDateRange.startDate}
                      onChange={(e) =>
                        setTempDateRange((prev) => ({
                          ...prev,
                          startDate: e.target.value,
                        }))
                      }
                      className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      End Date
                    </label>
                    <input
                      type="date"
                      value={tempDateRange.endDate}
                      onChange={(e) =>
                        setTempDateRange((prev) => ({
                          ...prev,
                          endDate: e.target.value,
                        }))
                      }
                      className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={handleDateReset}
                      className="flex-1 px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded transition-colors cursor-pointer"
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

          {/* Sort Select Filter */}
          <div className="relative w-full sm:w-auto">
            <select
              value={sortOption}
              onChange={(e) => {
                setSortOption(e.target.value);
                setCurrentPage(1);
              }}
              className="appearance-none border border-gray-200 bg-white pl-3 pr-8 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 w-full sm:w-auto transition-colors cursor-pointer h-[38px] focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              {SORT_OPTIONS.map((opt) => (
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
        </div>

        {/* Total Orders Badge */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 border border-gray-200 rounded-full text-xs font-semibold text-gray-700 self-start sm:self-center h-[38px]">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
          <span>{pagination.total || orders.length} orders</span>
        </div>
      </div>

      {/* ── Order Table ────────────────────────────────────────────────────── */}
      <SectionedTableCard
        columns={columns}
        sections={tableSections}
        currentPage={currentPage}
        totalPages={pagination.total_pages || 1}
        onPageChange={setCurrentPage}
        onViewDetails={handleOpenDetails}
        viewDetailsLabel="View Details"
        isLoading={isLoading}
        loadingMessage="Loading miller orders..."
        emptyStateTitle="No Miller Orders Found"
        emptyStateDescription="There are currently no approved miller orders assigned to your farm."
        footerLabel={
          orders.length > 0
            ? `Showing ${(currentPage - 1) * 10 + 1}–${Math.min(
                currentPage * 10,
                pagination.total || orders.length
              )} of ${pagination.total || orders.length} orders`
            : "Showing 0 orders"
        }
      />

      {/* =========================================================================
          VIEW DETAILS MODAL (Strictly single, unstacked, no outside-click dismiss)
      ========================================================================= */}
      {activeModal === "details" &&
        createPortal(
          <div className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div
              className="relative w-full max-w-md sm:max-w-xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header: Batch Number & Top X only */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                    {orderDetail?.batch_no || selectedOrder?.batch_no || "Order Details"}
                  </h2>
                  <p className="text-xs text-slate-500 font-medium">
                    Inbound Order Details
                  </p>
                </div>

                {/* X Button: Only way to dismiss */}
                <button
                  type="button"
                  onClick={handleCloseAllModals}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                  aria-label="Close"
                  title="Close"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Modal Body */}
              <div
                ref={modalBodyRef}
                className="px-6 py-4 overflow-y-auto max-h-[calc(90vh-130px)] space-y-4"
              >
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
                        onClick={() =>
                          loadOrderDetail(
                            orderDetail?.inbound_order_id || selectedOrder?.inbound_order_id
                          )
                        }
                        className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer"
                      >
                        <RefreshCw size={13} /> Retry
                      </button>
                    </div>
                  </div>
                ) : orderDetail ? (
                  <>
                    {/* ── SECTION 1 — ORDER INFORMATION ─────────────────── */}
                    <div className="space-y-1">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                        Order Information
                      </div>

                      {/* Product Photo */}
                      <div className="flex items-center justify-between gap-3 py-1.5 text-xs sm:text-sm">
                        <span className="text-slate-500 font-medium shrink-0">
                          Product Photo:
                        </span>
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center">
                          {resolvedPhotoUrl ? (
                            <img
                              src={resolvedPhotoUrl}
                              alt={orderDetail.product_name || "Product photo"}
                              className="h-full w-full object-cover"
                              onError={(e) => {
                                e.currentTarget.style.display = "none";
                              }}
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

                      {/* Product Name */}
                      <ModalDetailRow
                        label="Product Name"
                        value={orderDetail.product_name}
                      />

                      {/* Quantity (kg) */}
                      <ModalDetailRow
                        label="Quantity (kg)"
                        value={
                          orderDetail.ordered_quantity_formatted ||
                          `${orderDetail.ordered_quantity} kg`
                        }
                      />

                      {/* Selling Price / Terms: N/A before Farmer confirmation */}
                      <ModalDetailRow
                        label="Selling Price / Terms"
                        value={
                          orderDetail.farmer_selling_price_per_kg
                            ? `₱${Number(
                                orderDetail.farmer_selling_price_per_kg
                              ).toFixed(2)}/kg ${
                                orderDetail.farmer_terms
                                  ? `(${orderDetail.farmer_terms})`
                                  : ""
                              }`
                            : "N/A before Farmer confirmation"
                        }
                      />

                      {/* Target Arrival Date */}
                      <ModalDetailRow
                        label="Target Arrival Date"
                        value={orderDetail.target_arrival_date}
                      />

                      {/* Required By Date */}
                      <ModalDetailRow
                        label="Required By Date"
                        value={orderDetail.required_by_date}
                      />
                    </div>

                    {/* Divider */}
                    <div className="border-t border-slate-100 pt-2" />

                    {/* ── SECTION 2 — MILLER INFORMATION ───────────────── */}
                    <div className="space-y-1">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                        Miller Information
                      </div>

                      {/* Miller Branch Name */}
                      <ModalDetailRow
                        label="Miller Branch Name"
                        value={orderDetail.miller_branch_name}
                      />

                      {/* Complete Address */}
                      <ModalDetailRow
                        label="Complete Address"
                        value={orderDetail.miller_address}
                      />

                      {/* Owner Name */}
                      <ModalDetailRow
                        label="Owner Name"
                        value={orderDetail.miller_owner_name}
                      />
                    </div>
                  </>
                ) : null}
              </div>

              {/* Actions Footer: Reject (bottom left) & Confirm (bottom right) */}
              {orderDetail && (
                <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50/50 shrink-0">
                  <button
                    type="button"
                    onClick={handleOpenRejectModal}
                    disabled={submitting}
                    className="px-4 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                  >
                    <XCircle size={14} />
                    Reject
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenConfirmModal}
                    disabled={submitting}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0B5D1E] hover:bg-[#084b18] rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                  >
                    <Check size={14} />
                    Confirm
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* =========================================================================
          REJECT REASON MODAL (Strictly unstacked, Top X returns to View Details)
      ========================================================================= */}
      {activeModal === "reject" &&
        createPortal(
          <div className="fixed inset-0 z-[9995] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div
              className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header with Top X returning to View Details */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-bold text-gray-900 text-base">
                    Reject Reason
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Please provide a reason for declining this order.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleBackToDetails}
                  disabled={submitting}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                  aria-label="Return to View Details"
                  title="Return to View Details"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Form Input */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Reason for rejecting *:
                </label>
                <textarea
                  rows={4}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Enter reason for declining this order..."
                  className="w-full p-3 border border-slate-300 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-rose-500 focus:border-rose-500 resize-none"
                />
              </div>

              {/* Action */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleConfirmReject}
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <XCircle size={14} />
                  )}
                  Confirm Reject
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* =========================================================================
          FARMER CONFIRMATION MODAL (Strictly unstacked, Top X returns to View Details)
      ========================================================================= */}
      {activeModal === "confirm" &&
        createPortal(
          <div className="fixed inset-0 z-[9995] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div
              className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header with Top X returning to View Details */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-bold text-gray-900 text-base">
                    Farmer Confirmation
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Provide your selling price and any terms for this order.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleBackToDetails}
                  disabled={submitting}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                  aria-label="Return to View Details"
                  title="Return to View Details"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Form Inputs */}
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Selling Price per KG (₱) *:
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                      ₱
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={sellingPrice}
                      onChange={(e) => setSellingPrice(e.target.value)}
                      placeholder="0.00"
                      className="w-full pl-7 pr-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:border-emerald-600"
                    />
                  </div>
                  <p className="text-[10px] text-slate-400">
                    Required, positive numeric value with at most 2 decimal places.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Terms & Conditions (Optional):
                  </label>
                  <textarea
                    rows={3}
                    value={terms}
                    onChange={(e) => setTerms(e.target.value)}
                    placeholder="Enter any terms, conditions, or payment notes..."
                    className="w-full p-3 border border-slate-300 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:border-emerald-600 resize-none"
                  />
                </div>
              </div>

              {/* Action */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleConfirmOrder}
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0B5D1E] hover:bg-[#084b18] rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Check size={14} />
                  )}
                  Confirm Order
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* =========================================================================
          WARNING MODAL — INVALID OR INSUFFICIENT INVENTORY
          (Strictly unstacked, Top X returns to View Details, No bottom Close button, No outside-click dismiss)
      ========================================================================= */}
      {activeModal === "warning" &&
        createPortal(
          <div className="fixed inset-0 z-[9995] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div
              className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in duration-200 border-t-4 border-amber-500"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header with Top X returning to View Details */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                    <AlertTriangle size={20} />
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900 text-base">
                      {warningData.title || "Inventory Warning"}
                    </h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Order confirmation blocked due to inventory status.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleBackToDetails}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                  aria-label="Return to View Details"
                  title="Return to View Details"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Warning Reason Banner */}
              <div className="p-3 bg-amber-50/80 border border-amber-200/80 rounded-xl text-xs text-amber-900 font-medium leading-relaxed">
                {warningData.reason}
              </div>

              {/* Insufficient Stock Breakdown / Product Status Details */}
              {warningData.isShortage ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-200/60 pb-1.5">
                    <span className="text-slate-500 font-medium">Product Name:</span>
                    <span className="font-bold text-slate-800 text-right max-w-[60%] break-words">
                      {warningData.product_name}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-slate-200/60 pb-1.5">
                    <span className="text-slate-500 font-medium">Requested Quantity (kg):</span>
                    <span className="font-bold text-slate-800">
                      {Number(warningData.requested_quantity || 0).toLocaleString()} kg
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-slate-200/60 pb-1.5">
                    <span className="text-slate-500 font-medium">Available Quantity (kg):</span>
                    <span className="font-bold text-emerald-700">
                      {Number(warningData.available_quantity || 0).toLocaleString()} kg
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-0.5">
                    <span className="text-rose-600 font-bold">Shortage (kg):</span>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-700 border border-rose-200">
                      {Number(warningData.shortage || 0).toLocaleString()} kg
                    </span>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-200/60 pb-1.5">
                    <span className="text-slate-500 font-medium">Product Name:</span>
                    <span className="font-bold text-slate-800 text-right max-w-[60%] break-words">
                      {warningData.product_name}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-slate-200/60 pb-1.5">
                    <span className="text-slate-500 font-medium">Requested Quantity (kg):</span>
                    <span className="font-bold text-slate-800">
                      {Number(warningData.requested_quantity || 0).toLocaleString()} kg
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Available Quantity (kg):</span>
                    <span className="font-bold text-slate-500">
                      {Number(warningData.available_quantity || 0).toLocaleString()} kg
                    </span>
                  </div>
                </div>
              )}

              {/* Informative Help Notice */}
              <div className="pt-2 text-[11px] text-slate-500 italic">
                Inventory was not deducted and the order status was not changed. Click the top X to return to order details.
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
