import { useState, useEffect, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Building2,
  MapPin,
  Mail,
  Phone,
  User,
  Star,
  Search,
  X,
  ChevronDown,
  AlertCircle,
  Image as ImageIcon,
  Sprout,
} from "lucide-react";
import Breadcrumbs from "../../../Components/Minor-Components/Breadcrumbs";
import SectionedTableCard from "../../../Components/Minor-Components/SectionedTableCard";
import useApi from "../../../Components/hooks/useApi";
import ReceivingHistoryDetailsModal from "../../../Components/Modals/MillerProcurement/ReceivingHistoryDetailsModal";

const resolvePhotoUrl = (raw) => {
  if (!raw) return null;
  const trimmed = String(raw).trim();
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
  const clean = trimmed.replace(/^\/?(media\/)?/, "");
  const backendBase = (
    import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"
  ).replace(/\/$/, "");
  return `${backendBase}/media/${clean}`;
};

const formatDate = (dateStr) => {
  if (!dateStr) return "—";
  try {
    const cleanStr = String(dateStr).split("T")[0].split(" ")[0].trim();
    const parts = cleanStr.split("-");
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const monthIndex = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const monthNames = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
      ];
      if (monthIndex >= 0 && monthIndex < 12 && !isNaN(day) && !isNaN(year)) {
        return `${monthNames[monthIndex]} ${day}, ${year}`;
      }
    }
  } catch {}
  return String(dateStr);
};

const ORDER_STATUS_STYLES = {
  requested: "bg-slate-100 text-slate-700 border border-slate-200",
  ordered: "bg-amber-100 text-amber-800 border border-amber-200",
  farmer_confirmed: "bg-emerald-100 text-emerald-800 border border-emerald-200",
  partially_received: "bg-sky-100 text-sky-800 border border-sky-200",
  "partially received": "bg-sky-100 text-sky-800 border border-sky-200",
  received: "bg-emerald-100 text-emerald-800 border border-emerald-200",
};

export default function GrainriseFarmerDetails() {
  const navigate = useNavigate();
  const { farmProfileId } = useParams();
  const { request } = useApi();

  const [farmer, setFarmer] = useState(null);
  const [activeOrders, setActiveOrders] = useState([]);
  const [purchaseHistory, setPurchaseHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Tab State: "active" | "history"
  const [activeTab, setActiveTab] = useState("active");

  // Search, Sort & Pagination State
  const [activeSearch, setActiveSearch] = useState("");
  const [activeSort, setActiveSort] = useState("newest");
  const [activePage, setActivePage] = useState(1);

  const [historySearch, setHistorySearch] = useState("");
  const [historySort, setHistorySort] = useState("newest");
  const [historyPage, setHistoryPage] = useState(1);

  const itemsPerPage = 10;

  // Modals
  const [selectedActiveOrder, setSelectedActiveOrder] = useState(null);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [selectedHistoryDetail, setSelectedHistoryDetail] = useState(null);
  const [historyDetailLoading, setHistoryDetailLoading] = useState(false);

  const fetchFarmerDetails = useCallback(async () => {
    if (!farmProfileId) return;
    try {
      setLoading(true);
      setLoadError("");
      const res = await request(`/miller/suppliers/grainrise/${farmProfileId}/`, {
        method: "GET",
        throwOnError: true,
      });
      const data = res?.data ?? res;
      if (data && typeof data === "object") {
        setFarmer(data);
        setActiveOrders(Array.isArray(data.active_orders) ? data.active_orders : []);
        setPurchaseHistory(Array.isArray(data.purchase_history) ? data.purchase_history : []);
      } else {
        setLoadError("Registered farmer details could not be loaded.");
      }
    } catch (err) {
      console.error("Failed to load registered farmer details:", err);
      setLoadError(err?.message || "Failed to load registered farmer details.");
    } finally {
      setLoading(false);
    }
  }, [request, farmProfileId]);

  useEffect(() => {
    fetchFarmerDetails();
  }, [fetchFarmerDetails]);

  const handleOpenHistoryDetails = async (row) => {
    setIsHistoryModalOpen(true);
    setSelectedHistoryDetail(null);
    setHistoryDetailLoading(true);
    try {
      const recId = row.receiving_id || row.id;
      const res = await request(
        `/miller/suppliers/grainrise/receiving-history/${recId}/`,
        { method: "GET", throwOnError: true }
      );
      const data = res?.data ?? res;
      if (data && typeof data === "object") {
        setSelectedHistoryDetail(data);
      }
    } catch (err) {
      console.warn("Failed to retrieve receiving detail:", err);
      setSelectedHistoryDetail(row);
    } finally {
      setHistoryDetailLoading(false);
    }
  };

  const handleCloseHistoryModal = () => {
    setIsHistoryModalOpen(false);
    setSelectedHistoryDetail(null);
  };

  // Filter & Sort Active Orders
  const filteredActiveOrders = useMemo(() => {
    const q = activeSearch.trim().toLowerCase();
    let list = activeOrders;
    if (q) {
      list = list.filter(
        (o) =>
          (o.batch_no || "").toLowerCase().includes(q) ||
          (o.product_name || "").toLowerCase().includes(q) ||
          (o.branch_name || "").toLowerCase().includes(q) ||
          (o.status_label || o.status || "").toLowerCase().includes(q)
      );
    }
    const sorted = [...list];
    if (activeSort === "oldest") {
      sorted.sort((a, b) => (a.inbound_order_id || 0) - (b.inbound_order_id || 0));
    } else if (activeSort === "qty_desc") {
      sorted.sort((a, b) => Number(b.ordered_quantity || 0) - Number(a.ordered_quantity || 0));
    } else if (activeSort === "batch_asc") {
      sorted.sort((a, b) => (a.batch_no || "").localeCompare(b.batch_no || ""));
    } else {
      sorted.sort((a, b) => (b.inbound_order_id || 0) - (a.inbound_order_id || 0));
    }
    return sorted;
  }, [activeOrders, activeSearch, activeSort]);

  const totalActiveCount = filteredActiveOrders.length;
  const totalActivePages = Math.max(1, Math.ceil(totalActiveCount / itemsPerPage));
  const paginatedActiveOrders = useMemo(() => {
    const start = (activePage - 1) * itemsPerPage;
    return filteredActiveOrders.slice(start, start + itemsPerPage);
  }, [filteredActiveOrders, activePage]);

  // Filter & Sort Procurement History
  const filteredPurchaseHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    let list = purchaseHistory;
    if (q) {
      list = list.filter(
        (h) =>
          (h.receiving_reference_no || "").toLowerCase().includes(q) ||
          (h.batch_no || "").toLowerCase().includes(q) ||
          (h.product_name || "").toLowerCase().includes(q) ||
          (h.branch_name || "").toLowerCase().includes(q)
      );
    }
    const sorted = [...list];
    if (historySort === "oldest") {
      sorted.sort((a, b) => (a.receiving_id || 0) - (b.receiving_id || 0));
    } else if (historySort === "ref_asc") {
      sorted.sort((a, b) =>
        (a.receiving_reference_no || "").localeCompare(b.receiving_reference_no || "")
      );
    } else {
      sorted.sort((a, b) => (b.receiving_id || 0) - (a.receiving_id || 0));
    }
    return sorted;
  }, [purchaseHistory, historySearch, historySort]);

  const totalHistoryCount = filteredPurchaseHistory.length;
  const totalHistoryPages = Math.max(1, Math.ceil(totalHistoryCount / itemsPerPage));
  const paginatedPurchaseHistory = useMemo(() => {
    const start = (historyPage - 1) * itemsPerPage;
    return filteredPurchaseHistory.slice(start, start + itemsPerPage);
  }, [filteredPurchaseHistory, historyPage]);

  const activeColumns = useMemo(
    () => [
      {
        key: "batch_no",
        label: "Batch Number",
        width: "22%",
        render: (row) => (
          <div>
            <div className="text-[13px] font-semibold text-slate-800">{row.batch_no || "—"}</div>
            {row.branch_name && (
              <div className="text-[11px] text-slate-400">{row.branch_name}</div>
            )}
          </div>
        ),
      },
      {
        key: "product_name",
        label: "Product",
        width: "26%",
        render: (row) => (
          <span className="text-[13px] font-medium text-slate-700">
            {row.product_name || "—"}
          </span>
        ),
      },
      {
        key: "ordered_quantity",
        label: "Ordered Quantity",
        width: "14%",
        render: (row) => (
          <span className="text-[13px] font-medium text-slate-700">
            {row.ordered_quantity != null
              ? `${Number(row.ordered_quantity).toLocaleString()} kg`
              : "—"}
          </span>
        ),
      },
      {
        key: "expected_arrival_date",
        label: "Expected Arrival",
        width: "14%",
        render: (row) => (
          <span className="text-[13px] font-medium text-slate-700">
            {formatDate(row.expected_arrival_date)}
          </span>
        ),
      },
      {
        key: "status",
        label: "Status",
        width: "12%",
        headerClassName: "text-center",
        cellClassName: "text-center",
        render: (row) => {
          const key = String(row.status || "").toLowerCase();
          return (
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                ORDER_STATUS_STYLES[key] || "bg-slate-100 text-slate-700 border border-slate-200"
              }`}
            >
              {row.status_label || row.status || "—"}
            </span>
          );
        },
      },
      {
        key: "action",
        label: "Action",
        width: "12%",
        headerClassName: "text-center",
        cellClassName: "text-center",
      },
    ],
    []
  );

  const historyColumns = useMemo(
    () => [
      {
        key: "receiving_reference_no",
        label: "Receiving Reference No.",
        width: "24%",
        render: (row) => (
          <div>
            <div className="text-[13px] font-semibold text-slate-800">
              {row.receiving_reference_no || "—"}
            </div>
            {row.branch_name && (
              <div className="text-[11px] text-slate-400">{row.branch_name}</div>
            )}
          </div>
        ),
      },
      {
        key: "product_name",
        label: "Product",
        width: "24%",
        render: (row) => (
          <span className="text-[13px] font-medium text-slate-700">
            {row.product_name || "—"}
          </span>
        ),
      },
      {
        key: "received_date",
        label: "Received Date",
        width: "16%",
        render: (row) => (
          <span className="text-[13px] font-medium text-slate-700">
            {row.received_date || formatDate(row.received_at)}
          </span>
        ),
      },
      {
        key: "total_received",
        label: "Total Received",
        width: "12%",
        render: (row) => (
          <span className="text-[13px] font-medium text-slate-700">
            {row.total_received != null
              ? `${Number(row.total_received).toLocaleString()} kg`
              : "—"}
          </span>
        ),
      },
      {
        key: "total_price",
        label: "Total Payable",
        width: "12%",
        render: (row) => (
          <span className="text-[13px] font-bold text-emerald-800">
            {row.total_price != null
              ? `₱${Number(row.total_price).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}`
              : "—"}
          </span>
        ),
      },
      {
        key: "action",
        label: "Action",
        width: "12%",
        headerClassName: "text-center",
        cellClassName: "text-center",
      },
    ],
    []
  );

  const farmName = farmer?.farm_name || "Farmer Details";
  const farmerName = farmer?.farmer_name || "—";
  const addressDisplay = farmer?.address || "No address specified";
  const email = farmer?.email || "";
  const phone = farmer?.contact_number || "";
  const riceVariety = farmer?.rice_variety || "";
  const farmArea = farmer?.farm_area_hectares;
  const avgRating =
    farmer?.avg_rating != null && !isNaN(Number(farmer.avg_rating))
      ? Number(farmer.avg_rating)
      : null;

  return (
    <div className="space-y-6">
      {/* Breadcrumbs */}
      <Breadcrumbs
        items={[
          { label: "Management" },
          { label: "Supplier Management", path: "/miller-manager/suppliers" },
          { label: "Farmer Details" },
        ]}
      />

      {/* Back Navigation */}
      <button
        type="button"
        onClick={() => navigate("/miller-manager/suppliers")}
        className="flex items-center gap-2 text-xs font-semibold text-gray-500 hover:text-emerald-700 transition cursor-pointer"
      >
        <ArrowLeft size={14} /> Back to Supplier Management
      </button>

      {/* Page Header */}
      <div className="space-y-1">
        <h2 className="text-[clamp(2rem,3vw,2.5rem)] font-bold tracking-[-0.03em] text-slate-900">
          Farmer Details
        </h2>
        <p className="text-sm text-slate-500">
          View registered GRAINRISE farm profile, active inbound purchases, and procurement history for your branches.
        </p>
      </div>

      {/* Error State */}
      {!loading && loadError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle size={20} className="text-rose-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-rose-900">Unable to load farmer details</h3>
              <p className="text-xs text-rose-700 mt-1">{loadError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={fetchFarmerDetails}
            className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          {/* Green Hero Strip */}
          <div className="bg-[#0B5D1E] rounded-2xl p-6 text-white shadow-md flex flex-col md:flex-row md:items-start justify-between gap-6">
            <div className="space-y-3 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-2xl font-extrabold tracking-tight">
                  {loading ? "Loading..." : farmName}
                </h3>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-400/20 text-emerald-200 border border-emerald-400/30">
                  Registered Farmer
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-white/90 font-medium">
                <span className="flex items-center gap-1.5" title="Registered Farmer">
                  <User size={14} className="text-amber-400 shrink-0" />
                  <span>Farmer: {farmerName}</span>
                </span>

                {phone && (
                  <span className="flex items-center gap-1.5" title="Contact Number">
                    <Phone size={14} className="text-amber-400 shrink-0" />
                    <span>{phone}</span>
                  </span>
                )}

                {email && (
                  <span className="flex items-center gap-1.5" title="Email">
                    <Mail size={14} className="text-amber-400 shrink-0" />
                    <span>{email}</span>
                  </span>
                )}

                <span className="flex items-center gap-1.5" title="Average Rating">
                  <Star size={14} className="text-amber-400 shrink-0 fill-amber-400" />
                  <span>
                    {avgRating != null
                      ? `${avgRating.toFixed(1)} / 5.0 (${farmer?.rating_count || 0})`
                      : "No ratings yet"}
                  </span>
                </span>

                {(riceVariety || farmArea != null) && (
                  <span className="flex items-center gap-1.5" title="Farm Profile">
                    <Sprout size={14} className="text-amber-400 shrink-0" />
                    <span>
                      {[
                        riceVariety ? `Variety: ${riceVariety}` : null,
                        farmArea != null ? `${Number(farmArea).toLocaleString()} ha` : null,
                      ]
                        .filter(Boolean)
                        .join(" • ")}
                    </span>
                  </span>
                )}

                <span className="flex items-center gap-1.5 w-full sm:w-auto" title="Address">
                  <MapPin size={14} className="text-amber-400 shrink-0" />
                  <span className="truncate max-w-xl">{addressDisplay}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Segmented Tabs */}
          <div className="flex items-center gap-6 border-b border-gray-200 text-sm font-semibold">
            <button
              type="button"
              onClick={() => {
                setActiveTab("active");
                setActivePage(1);
              }}
              className={`flex items-center gap-2 pb-3 transition relative cursor-pointer ${
                activeTab === "active"
                  ? "text-[#0B5D1E] border-b-2 border-[#0B5D1E] font-bold"
                  : "text-gray-500 hover:text-gray-800"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Active Purchase</span>
              <span className="text-xs text-gray-400">({activeOrders.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("history");
                setHistoryPage(1);
              }}
              className={`flex items-center gap-2 pb-3 transition relative cursor-pointer ${
                activeTab === "history"
                  ? "text-[#0B5D1E] border-b-2 border-[#0B5D1E] font-bold"
                  : "text-gray-500 hover:text-gray-800"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              <span>Procurement History</span>
              <span className="text-xs text-gray-400">({purchaseHistory.length})</span>
            </button>
          </div>

          {/* Tab Content: Active Purchase */}
          {activeTab === "active" && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-3 mb-2 items-stretch sm:items-center justify-between">
                <div className="flex flex-wrap items-center gap-2 flex-1">
                  <div className="relative min-w-[240px] max-w-sm flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                    <input
                      type="text"
                      value={activeSearch}
                      onChange={(e) => {
                        setActiveSearch(e.target.value);
                        setActivePage(1);
                      }}
                      placeholder="Search batch number, product, branch"
                      className="w-full pl-9 pr-8 py-2 border border-gray-200 rounded-lg text-sm focus:ring-1 focus:ring-emerald-500 outline-none bg-white placeholder-gray-400 text-gray-700 h-[38px]"
                    />
                    {activeSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSearch("");
                          setActivePage(1);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>

                  <div className="relative">
                    <select
                      value={activeSort}
                      onChange={(e) => {
                        setActiveSort(e.target.value);
                        setActivePage(1);
                      }}
                      className="appearance-none border border-gray-200 bg-white pl-3 pr-8 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer h-[38px] focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    >
                      <option value="newest">Newest First</option>
                      <option value="oldest">Oldest First</option>
                      <option value="qty_desc">Highest Quantity</option>
                      <option value="batch_asc">Batch No. A–Z</option>
                    </select>
                    <ChevronDown
                      size={16}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none"
                    />
                  </div>
                </div>

                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 border border-gray-200 rounded-full text-xs font-semibold text-gray-700 self-start sm:self-center h-[38px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  <span>{filteredActiveOrders.length} active orders</span>
                </div>
              </div>

              {loading ? (
                <div className="w-full rounded-[14px] border border-slate-200 bg-white p-12 text-center shadow-xs">
                  <div className="flex justify-center items-center gap-2 text-slate-500 text-sm">
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-emerald-700" />
                    <span>Loading active purchases...</span>
                  </div>
                </div>
              ) : (
                <SectionedTableCard
                  columns={activeColumns}
                  sections={[{ rows: paginatedActiveOrders }]}
                  currentPage={activePage}
                  totalPages={totalActivePages}
                  onPageChange={setActivePage}
                  onViewDetails={setSelectedActiveOrder}
                  viewDetailsLabel="View Details"
                  footerLabel={
                    totalActiveCount === 0
                      ? "Showing 0 orders"
                      : `Showing ${(activePage - 1) * itemsPerPage + 1}-${Math.min(
                          activePage * itemsPerPage,
                          totalActiveCount
                        )} of ${totalActiveCount} orders`
                  }
                  emptyStateTitle="No active purchases"
                  emptyStateDescription="There are currently no active inbound orders from this registered farmer for your branches."
                />
              )}
            </div>
          )}

          {/* Tab Content: Procurement History */}
          {activeTab === "history" && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-3 mb-2 items-stretch sm:items-center justify-between">
                <div className="flex flex-wrap items-center gap-2 flex-1">
                  <div className="relative min-w-[240px] max-w-sm flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                    <input
                      type="text"
                      value={historySearch}
                      onChange={(e) => {
                        setHistorySearch(e.target.value);
                        setHistoryPage(1);
                      }}
                      placeholder="Search reference no., batch, product name"
                      className="w-full pl-9 pr-8 py-2 border border-gray-200 rounded-lg text-sm focus:ring-1 focus:ring-emerald-500 outline-none bg-white placeholder-gray-400 text-gray-700 h-[38px]"
                    />
                    {historySearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setHistorySearch("");
                          setHistoryPage(1);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>

                  <div className="relative">
                    <select
                      value={historySort}
                      onChange={(e) => {
                        setHistorySort(e.target.value);
                        setHistoryPage(1);
                      }}
                      className="appearance-none border border-gray-200 bg-white pl-3 pr-8 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer h-[38px] focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    >
                      <option value="newest">Newest First</option>
                      <option value="oldest">Oldest First</option>
                      <option value="ref_asc">Reference No. A–Z</option>
                    </select>
                    <ChevronDown
                      size={16}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none"
                    />
                  </div>
                </div>

                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 border border-gray-200 rounded-full text-xs font-semibold text-gray-700 self-start sm:self-center h-[38px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  <span>{filteredPurchaseHistory.length} receiving records</span>
                </div>
              </div>

              {loading ? (
                <div className="w-full rounded-[14px] border border-slate-200 bg-white p-12 text-center shadow-xs">
                  <div className="flex justify-center items-center gap-2 text-slate-500 text-sm">
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-emerald-700" />
                    <span>Loading procurement history...</span>
                  </div>
                </div>
              ) : (
                <SectionedTableCard
                  columns={historyColumns}
                  sections={[{ rows: paginatedPurchaseHistory }]}
                  currentPage={historyPage}
                  totalPages={totalHistoryPages}
                  onPageChange={setHistoryPage}
                  onViewDetails={handleOpenHistoryDetails}
                  viewDetailsLabel="View Details"
                  footerLabel={
                    totalHistoryCount === 0
                      ? "Showing 0 records"
                      : `Showing ${(historyPage - 1) * itemsPerPage + 1}-${Math.min(
                          historyPage * itemsPerPage,
                          totalHistoryCount
                        )} of ${totalHistoryCount} records`
                  }
                  emptyStateTitle="No procurement history"
                  emptyStateDescription="No completed receiving records were found for this registered farmer under your branches."
                />
              )}
            </div>
          )}
        </>
      )}

      {/* Active Order View Details Modal */}
      {selectedActiveOrder &&
        createPortal(
          <div className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/60 backdrop-blur-xs px-4">
            <div
              className="bg-white w-full max-w-lg rounded-2xl shadow-2xl p-6 space-y-5 animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                <div>
                  <h3 className="font-bold text-gray-900 text-lg">
                    Inbound Order Details
                  </h3>
                  <p className="text-xs text-gray-500">
                    Batch: {selectedActiveOrder.batch_no || "—"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedActiveOrder(null)}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition cursor-pointer"
                  aria-label="Close modal"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Product Photo */}
              <div className="w-full h-44 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center">
                {selectedActiveOrder.product_photo ? (
                  <img
                    src={resolvePhotoUrl(selectedActiveOrder.product_photo)}
                    alt={selectedActiveOrder.product_name}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.target.style.display = "none";
                      e.target.nextElementSibling?.classList.remove("hidden");
                    }}
                  />
                ) : null}
                <div
                  className={`flex flex-col items-center gap-1.5 text-gray-400 ${
                    selectedActiveOrder.product_photo ? "hidden" : ""
                  }`}
                >
                  <ImageIcon size={30} />
                  <span className="text-xs font-medium">No product photo uploaded</span>
                </div>
              </div>

              {/* Order Info Fields */}
              <div className="space-y-2 bg-slate-50/80 p-4 rounded-xl border border-slate-100 text-xs text-slate-700">
                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-500 font-medium">Batch Number:</span>
                  <span className="font-bold text-slate-900">
                    {selectedActiveOrder.batch_no || "—"}
                  </span>
                </div>

                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-500 font-medium">Product:</span>
                  <span className="font-semibold text-slate-900 text-right max-w-[65%]">
                    {selectedActiveOrder.product_name || "—"}
                  </span>
                </div>

                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-500 font-medium">Registered Farm:</span>
                  <span className="font-medium text-slate-800">{farmName}</span>
                </div>

                {selectedActiveOrder.branch_name && (
                  <div className="flex justify-between py-1 border-b border-slate-200/60">
                    <span className="text-slate-500 font-medium">Miller Branch:</span>
                    <span className="font-medium text-slate-800 flex items-center gap-1">
                      <Building2 size={12} className="text-slate-400" />
                      {selectedActiveOrder.branch_name}
                    </span>
                  </div>
                )}

                <div className="py-1 border-b border-slate-200/60">
                  <span className="text-slate-500 font-medium block mb-1">Product Description:</span>
                  <span className="font-normal text-slate-700 leading-relaxed">
                    {selectedActiveOrder.product_description || "No description provided."}
                  </span>
                </div>

                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-500 font-medium">Ordered Quantity:</span>
                  <span className="font-bold text-slate-900">
                    {selectedActiveOrder.ordered_quantity != null
                      ? `${Number(selectedActiveOrder.ordered_quantity).toLocaleString()} kg`
                      : "—"}
                  </span>
                </div>

                {selectedActiveOrder.farmer_selling_price_per_kg != null && (
                  <div className="flex justify-between py-1 border-b border-slate-200/60">
                    <span className="text-slate-500 font-medium">Selling Price:</span>
                    <span className="font-semibold text-emerald-800">
                      ₱{Number(selectedActiveOrder.farmer_selling_price_per_kg).toFixed(2)} / kg
                    </span>
                  </div>
                )}

                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-500 font-medium">Expected Arrival Date:</span>
                  <span className="font-medium text-slate-900">
                    {formatDate(selectedActiveOrder.expected_arrival_date)}
                  </span>
                </div>

                <div className="flex justify-between py-1 items-center">
                  <span className="text-slate-500 font-medium">Status:</span>
                  <span
                    className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                      ORDER_STATUS_STYLES[String(selectedActiveOrder.status || "").toLowerCase()] ||
                      "bg-slate-100 text-slate-700 border border-slate-200"
                    }`}
                  >
                    {selectedActiveOrder.status_label || selectedActiveOrder.status || "—"}
                  </span>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Receiving History View Details Modal */}
      <ReceivingHistoryDetailsModal
        isOpen={isHistoryModalOpen}
        onClose={handleCloseHistoryModal}
        detail={selectedHistoryDetail}
        isLoading={historyDetailLoading}
      />
    </div>
  );
}
