import { Fragment, useEffect, useMemo, useState } from "react";
import { AlertCircle, Building2, FileText, Loader2, RefreshCw, Search } from "lucide-react";

import Breadcrumbs from "../../../Components/Minor-Components/Breadcrumbs";
import Dropdown from "../../../Components/Minor-Components/Dropdown";
import PaginationControls from "../../../Components/Minor-Components/PaginationControls";
import SortByDropdown from "../../../Components/Minor-Components/SortByDropdown";
import MillerCurrentContractDetailsModal from "../../../Components/Modals/Miller/MillerCurrentContractDetailsModal";
import useMillerContracts from "../../../Components/hooks/Miller/useMillerContracts";
import useMillerCurrentContracts from "../../../Components/hooks/Miller/useMillerCurrentContracts";
import groupRowsByDate from "../../../utils/groupRowsByDate";

const PAGE_SIZE = 10;

const PRODUCT_TYPE_OPTIONS = [
  { value: "", label: "All Types" },
  { value: "unmilled_palay", label: "Unmilled Palay" },
  { value: "milled_rice", label: "Milled Rice" },
];

const MONTH_OPTIONS = [
  { value: "", label: "All Months" },
  { value: "1", label: "January" },
  { value: "2", label: "February" },
  { value: "3", label: "March" },
  { value: "4", label: "April" },
  { value: "5", label: "May" },
  { value: "6", label: "June" },
  { value: "7", label: "July" },
  { value: "8", label: "August" },
  { value: "9", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

const SORT_OPTIONS = [
  { value: "newest", label: "Newest First" },
  { value: "oldest", label: "Oldest First" },
  { value: "fulfillment", label: "Fulfillment Date" },
];

const formatPeso = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
};

const formatDate = (value) => {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-PH", {
    year: "numeric",
    month: "short",
    day: "2-digit",
  }).format(parsed);
};

const formatQuantity = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0 kg";
  return `${new Intl.NumberFormat("en-PH", { maximumFractionDigits: 2 }).format(num)} kg`;
};

const productTypeLabel = (value) => {
  if (value === "unmilled_palay") return "Unmilled Palay";
  if (value === "milled_rice") return "Milled Rice";
  return String(value || "—")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
};

export default function MillerContractsHistory() {
  const { branches, loadBranches } = useMillerContracts();
  const {
    contracts,
    isContractsLoading,
    contractsError,
    selectedContract,
    isContractLoading,
    contractError,
    loadContracts,
    loadContractDetails,
    clearSelectedContract,
  } = useMillerCurrentContracts();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [branchId, setBranchId] = useState("");
  const [productType, setProductType] = useState("");
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [currentPage, setCurrentPage] = useState(1);

  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [activeContractId, setActiveContractId] = useState(null);

  useEffect(() => {
    loadBranches();
  }, [loadBranches]);

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === debouncedSearch) return undefined;
    const timer = window.setTimeout(() => setDebouncedSearch(trimmed), 250);
    return () => window.clearTimeout(timer);
  }, [search, debouncedSearch]);

  const queryFilters = useMemo(
    () => ({
      search: debouncedSearch,
      status: "completed",
      productType,
      year,
      month,
      sortBy,
      branchId,
    }),
    [debouncedSearch, productType, year, month, sortBy, branchId]
  );

  useEffect(() => {
    loadContracts(queryFilters).catch(() => {});
  }, [queryFilters, loadContracts]);

  const completedContracts = useMemo(() => {
    const list = Array.isArray(contracts) ? contracts : [];
    const seen = new Set();
    const out = [];
    for (const row of list) {
      if (!row?.contract_id || seen.has(row.contract_id)) continue;
      if (String(row.contract_status || "").toLowerCase() !== "completed") continue;
      seen.add(row.contract_id);
      out.push(row);
    }
    return out;
  }, [contracts]);

  const branchOptions = useMemo(() => {
    if (!Array.isArray(branches) || branches.length <= 1) return [];
    return [
      { value: "", label: "All Branches" },
      ...branches.map((b) => ({
        value: String(b.supplier_profile_id),
        label: b.business_name || `Branch #${b.supplier_profile_id}`,
      })),
    ];
  }, [branches]);

  const yearOptions = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const years = new Set([currentYear]);
    completedContracts.forEach((c) => {
      const src = c.completed_at || c.updated_at || c.created_at;
      if (!src) return;
      const d = new Date(src);
      if (!Number.isNaN(d.getTime())) years.add(d.getFullYear());
    });
    return [
      { value: "", label: "All Years" },
      ...Array.from(years)
        .sort((a, b) => b - a)
        .map((y) => ({ value: String(y), label: String(y) })),
    ];
  }, [completedContracts]);

  const totalPages = Math.max(1, Math.ceil(completedContracts.length / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safeCurrentPage - 1) * PAGE_SIZE;
    return completedContracts.slice(start, start + PAGE_SIZE);
  }, [completedContracts, safeCurrentPage]);

  const showBranchColumn = branchOptions.length > 0;
  const colSpan = showBranchColumn ? 10 : 9;

  const hasActiveFilters = Boolean(
    search.trim() || branchId || productType || year || month
  );

  const handleClearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setBranchId("");
    setProductType("");
    setYear("");
    setMonth("");
    setSortBy("newest");
    setCurrentPage(1);
  };

  const handleViewDetails = async (contractId) => {
    setActiveContractId(contractId);
    clearSelectedContract();
    setDetailModalOpen(true);
    try {
      await loadContractDetails(contractId);
    } catch {
      // Modal renders contractError with Retry action
    }
  };

  const handleRetryDetails = async () => {
    if (!activeContractId) return;
    try {
      await loadContractDetails(activeContractId);
    } catch {
      // Handled by hook
    }
  };

  const handleCloseModal = () => {
    setDetailModalOpen(false);
    setActiveContractId(null);
    clearSelectedContract();
  };

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="space-y-1">
        <Breadcrumbs items={[{ label: "History" }, { label: "Contracts History" }]} />
        <h1 className="text-[clamp(2rem,3vw,2.5rem)] font-extrabold tracking-[-0.03em] text-slate-900 dark:text-slate-100">
          Contracts History
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Review completed Farmer–Miller supply contracts, signatures, and downloadable PDF copies across your authorized branches.
        </p>
      </div>

      {/* SINGLE-ROW DESKTOP SEARCH & FILTERS */}
      <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center">
        <div className="relative w-full min-w-[200px] xl:flex-1">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search Contract ID, Farmer, farm, product, or rice variety"
            className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#0B5D1E] focus:ring-1 focus:ring-[#0B5D1E] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 xl:shrink-0 xl:flex-nowrap">
          {showBranchColumn && (
            <div className="min-w-[136px] flex-1 sm:flex-none sm:w-40">
              <Dropdown
                value={branchId}
                onChange={(val) => {
                  setBranchId(val);
                  setCurrentPage(1);
                }}
                options={branchOptions}
                placeholder="All Branches"
              />
            </div>
          )}

          <div className="min-w-[124px] flex-1 sm:flex-none sm:w-36">
            <Dropdown
              value={productType}
              onChange={(val) => {
                setProductType(val);
                setCurrentPage(1);
              }}
              options={PRODUCT_TYPE_OPTIONS}
              placeholder="All Types"
            />
          </div>

          <div className="min-w-[100px] flex-1 sm:flex-none sm:w-28">
            <Dropdown
              value={year}
              onChange={(val) => {
                setYear(val);
                setCurrentPage(1);
              }}
              options={yearOptions}
              placeholder="Year"
            />
          </div>

          <div className="min-w-[116px] flex-1 sm:flex-none sm:w-32">
            <Dropdown
              value={month}
              onChange={(val) => {
                setMonth(val);
                setCurrentPage(1);
              }}
              options={MONTH_OPTIONS}
              placeholder="Month"
            />
          </div>

          <div className="min-w-[136px] flex-1 sm:flex-none sm:w-auto">
            <SortByDropdown
              value={sortBy}
              onChange={(val) => {
                setSortBy(val);
                setCurrentPage(1);
              }}
              options={SORT_OPTIONS}
              placeholder="Sort By"
            />
          </div>

          <button
            type="button"
            onClick={() => loadContracts(queryFilters).catch(() => {})}
            disabled={isContractsLoading}
            title="Refresh Contracts History"
            aria-label="Refresh Contracts History"
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw size={14} className={isContractsLoading ? "animate-spin" : ""} />
            <span className="xl:hidden 2xl:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* ERROR */}
      {contractsError && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
          <AlertCircle size={17} />
          <span>{contractsError}</span>
          <button
            type="button"
            onClick={() => loadContracts(queryFilters).catch(() => {})}
            className="ml-auto rounded-md border border-red-300 bg-white px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* TABLE CONTAINER */}
      <section className="w-full overflow-hidden rounded-[14px] border border-slate-200 bg-white shadow-[0_6px_18px_rgba(15,23,42,0.06)] dark:border-slate-700 dark:bg-slate-900">
        {isContractsLoading && completedContracts.length === 0 ? (
          <div className="flex min-h-[220px] items-center justify-center p-8 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 size={20} className="animate-spin text-[#0B5D1E]" />
            <span className="ml-2.5">Loading completed contracts...</span>
          </div>
        ) : completedContracts.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-[#0B5D1E] dark:bg-emerald-950/60 dark:text-emerald-300">
              <FileText size={20} />
            </div>
            <p className="text-base font-bold text-slate-800 dark:text-slate-100">
              No completed contracts found.
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">
              {hasActiveFilters
                ? "No completed contracts match your current search or filter criteria."
                : "Completed Farmer–Miller supply contracts for your authorized Miller branches will appear here."}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="mt-4 inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <>
            <div className={`overflow-x-auto transition-opacity ${isContractsLoading ? "opacity-60" : ""}`}>
              <table className="w-full min-w-[1040px] border-collapse text-[13px]">
                <thead>
                  <tr className="bg-[#EDEDED] text-left text-[11px] font-bold tracking-[0.03em] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <th className="whitespace-nowrap px-4 py-3">Contract ID</th>
                    <th className="whitespace-nowrap px-4 py-3">Completed Date</th>
                    <th className="px-4 py-3">Farmer &amp; Farm</th>
                    {showBranchColumn && <th className="whitespace-nowrap px-4 py-3">Branch</th>}
                    <th className="px-4 py-3">Product &amp; Variety</th>
                    <th className="whitespace-nowrap px-4 py-3 text-center">Quantity</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right">Agreed Price</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right">Total Value</th>
                    <th className="whitespace-nowrap px-4 py-3">Status</th>
                    <th className="whitespace-nowrap px-4 py-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {groupRowsByDate(
                    paginatedRows,
                    (r) => r.completed_at || r.updated_at || r.created_at
                  ).map((section) => (
                    <Fragment key={section.label}>
                      <tr className="border-y border-emerald-100/70 bg-[#F0FDF4] dark:border-emerald-900/40 dark:bg-emerald-950/30">
                        <td
                          colSpan={colSpan}
                          className="px-4 py-1.5 text-center text-[12px] font-semibold text-emerald-700 dark:text-emerald-300"
                        >
                          {section.label}
                        </td>
                      </tr>
                      {section.rows.map((item) => (
                        <tr
                          key={item.contract_id}
                          className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-800/50"
                        >
                          <td className="whitespace-nowrap px-4 py-3 align-middle font-semibold text-[#0B5D1E] dark:text-emerald-400">
                            {item.contract_code || `CON-${item.contract_id}`}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 align-middle font-medium text-slate-700 dark:text-slate-300">
                            {formatDate(item.completed_at || item.updated_at || item.created_at)}
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {item.farmer_name || "Farmer"}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {item.farm_name || "Registered Farm"}
                            </div>
                          </td>
                          {showBranchColumn && (
                            <td className="whitespace-nowrap px-4 py-3 align-middle">
                              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                <Building2 size={11} />
                                {item.business_name || `Branch #${item.supplier_profile_id}`}
                              </span>
                            </td>
                          )}
                          <td className="px-4 py-3 align-middle">
                            <div className="font-semibold text-slate-800 dark:text-slate-100">
                              {item.rice_variety || "—"}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {productTypeLabel(item.product_type)}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-center align-middle font-medium text-slate-700 dark:text-slate-300">
                            {formatQuantity(item.contracted_quantity_kg)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right align-middle font-medium text-slate-700 dark:text-slate-300">
                            {formatPeso(item.agreed_price_per_kg)}/kg
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right align-middle font-semibold text-slate-900 dark:text-slate-100">
                            {formatPeso(item.total_contract_value)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 align-middle">
                            <span className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                              Completed
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-center align-middle">
                            <button
                              type="button"
                              onClick={() => handleViewDetails(item.contract_id)}
                              className="cursor-pointer rounded-md border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-emerald-400 hover:text-[#0B5D1E] dark:border-slate-600 dark:text-slate-300 dark:hover:border-emerald-500 dark:hover:text-emerald-300"
                            >
                              View Details
                            </button>
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <PaginationControls
                currentPage={safeCurrentPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
                pageLabel={`Showing ${(safeCurrentPage - 1) * PAGE_SIZE + 1}–${Math.min(
                  safeCurrentPage * PAGE_SIZE,
                  completedContracts.length
                )} of ${completedContracts.length} completed contracts`}
                className="border-t border-slate-100 dark:border-slate-800"
              />
            )}
          </>
        )}
      </section>

      {/* READ-ONLY DETAILS MODAL WITH AUTHENTIC SIGNATURES + PDF */}
      <MillerCurrentContractDetailsModal
        open={detailModalOpen}
        contract={selectedContract}
        isLoading={isContractLoading}
        contractError={contractError}
        onClose={handleCloseModal}
        onRetryDetails={handleRetryDetails}
      />
    </div>
  );
}
