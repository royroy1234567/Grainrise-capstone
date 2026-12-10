import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import groupRowsByDate from "../../utils/groupRowsByDate";
import { createPortal } from "react-dom";
import { AlertCircle, ChevronLeft, ChevronRight, ImageIcon, Loader2, X } from "lucide-react";
import Breadcrumbs from "../../Components/Minor-Components/Breadcrumbs";
import Tabs from "../../Components/Minor-Components/Tabs";
import SortByDropdown from "../../Components/Minor-Components/SortByDropdown";
import FarmerContractHistoryDetailsModal from "../../Components/Modals/FarmerContractHistoryDetailsModal";
import POSSalesReceiptModal from "../../Components/Modals/MillerSales/POSSalesReceiptModal";
import useFarmerTransactionHistory from "../../Components/hooks/Farmer/useFarmerTransactionHistory";
import { translations, useLanguagePreference } from "../../lib/translations";

const PAGE_SIZE = 10;
const money = (value) => Number(value || 0).toLocaleString("en-PH", { style: "currency", currency: "PHP" });
const dateText = (value) => (value ? new Date(value).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "2-digit" }) : "—");
const label = (value) => String(value || "—").replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());

function groupTransactions(rows) {
  const groups = new Map();

  rows.forEach((row) => {
    const reference = row.reference_no || row.referenceNo || row.transaction_code || row.transaction_id || "—";
    const current = groups.get(String(reference)) || { ...row, reference_no: reference, items: [], quantity_sold_kg: 0, amount: 0 };

    if (Array.isArray(row.items)) {
      current.items.push(...row.items);
      current.quantity_sold_kg += Number(row.total_quantity_kg ?? row.quantity_sold_kg ?? row.quantity_kg ?? 0);
      current.amount += Number(row.total_amount ?? row.amount ?? 0);
      current.transaction_date = current.transaction_date || row.transaction_date || row.created_at || row.date;
      current.payment_method = current.payment_method || row.payment_method;
      groups.set(String(reference), current);
      return;
    }

    const quantity = Number(row.quantity_sold_kg ?? row.quantity_kg ?? row.quantity ?? 0);
    const amount = Number(row.total_payment ?? row.amount ?? row.total_amount ?? row.line_total ?? 0);
    current.items.push({ ...row, quantity_kg: quantity, line_total: amount });
    current.quantity_sold_kg += quantity;
    current.amount += amount;
    current.transaction_date = current.transaction_date || row.created_at || row.date;
    current.payment_method = current.payment_method || row.payment_method;
    groups.set(String(reference), current);
  });

  return [...groups.values()];
}

function State({ children, error }) {
  return (
    <div className={`flex min-h-[150px] items-center justify-center rounded-xl border border-dashed p-8 text-center ${error ? "border-red-200 bg-red-50 text-red-700" : "border-slate-300 bg-white text-slate-500"}`}>
      {children}
    </div>
  );
}

function Pager({ pagination, page, onChange, t }) {
  const totalPages = Math.max(1, Number(pagination?.total_pages || 1));

  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-500">
      <span>
        {pagination?.total || 0} {t.transactionHistory.transactions}
      </span>
      <div className="flex items-center gap-2">
        <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)} className="rounded border p-1.5 disabled:opacity-40">
          <ChevronLeft size={16} />
        </button>
        <span>
          {t.transactionHistory.page} {page} of {totalPages}
        </span>
        <button type="button" disabled={page >= totalPages} onClick={() => onChange(page + 1)} className="rounded border p-1.5 disabled:opacity-40">
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

function ModalDetailRow({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 text-xs sm:text-sm border-b border-slate-50 last:border-b-0">
      <span className="text-slate-500 font-medium shrink-0">{label}:</span>
      <span className="text-slate-900 font-semibold text-right truncate max-w-[280px]" title={value || "N/A"}>
        {value || "N/A"}
      </span>
    </div>
  );
}

export default function FarmerTransactionHistory() {
  const [language] = useLanguagePreference();
  const t = translations[language]?.farmer ?? translations.en.farmer;

  const SORTS = [
    { value: "date-desc", label: t.transactionHistory.newestFirst },
    { value: "date-asc", label: t.transactionHistory.oldestFirst },
    { value: "amount-desc", label: t.transactionHistory.amountHighToLow },
    { value: "amount-asc", label: t.transactionHistory.amountLowToHigh },
  ];

  const MILLER_ORDERS_SORTS = [
    { value: "newest", label: "Newest First" },
    { value: "oldest", label: "Oldest First" },
    { value: "highest_qty", label: "Highest Quantity" },
    { value: "lowest_qty", label: "Lowest Quantity" },
  ];

  const PAYMENT_METHODS = [
    { value: "", label: t.transactionHistory.allPaymentMethods },
    "Cash",
    "GCash",
    "Bank Transfer",
    "Cheque",
    "Other",
  ];

  const {
    posTransactions,
    posPagination,
    contractHistory,
    contractPagination,
    selectedContract,
    millerOrders,
    millerPagination,
    selectedMillerOrder,
    isLoadingPos,
    isLoadingContracts,
    isLoadingContractDetails,
    isLoadingMillerOrders,
    isLoadingMillerOrderDetails,
    error,
    millerOrdersError,
    loadPosTransactions,
    loadContractHistory,
    loadContractDetails,
    loadMillerOrders,
    loadMillerOrderDetail,
    clearSelectedContract,
    clearSelectedMillerOrder,
    clearError,
  } = useFarmerTransactionHistory();

  const [activeTab, setActiveTab] = useState("pos");
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [sortBy, setSortBy] = useState("date-desc");
  const [page, setPage] = useState(1);
  const [contractPage, setContractPage] = useState(1);
  const [receipt, setReceipt] = useState(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [contractOpen, setContractOpen] = useState(false);

  // Miller Orders Tab Filters & Modal State
  const [millerSearch, setMillerSearch] = useState("");
  const [millerStartDate, setMillerStartDate] = useState("");
  const [millerEndDate, setMillerEndDate] = useState("");
  const [millerSort, setMillerSort] = useState("newest");
  const [millerPage, setMillerPage] = useState(1);
  const [millerModalOpen, setMillerModalOpen] = useState(false);

  const fetchReceipt = useCallback(async (transaction) => {
    setReceiptLoading(true);
    setReceipt({ loading: true });

    try {
      if (transaction.receipt) {
        setReceipt(transaction.receipt);
        return;
      }

      const base = (import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
      const token = localStorage.getItem("grainrise_token") || localStorage.getItem("access_token") || "";
      const response = await fetch(`${base}/api/farmer/pos/receipt/${encodeURIComponent(transaction.reference_no)}/`, {
        headers: {
          Accept: "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Receipt not found.");
      setReceipt(data.receipt || data);
    } catch (err) {
      clearError();
      setReceipt({ error: err.message });
    } finally {
      setReceiptLoading(false);
    }
  }, [clearError]);

  // Load POS Transactions
  useEffect(() => {
    if (activeTab !== "pos") return;

    const timer = setTimeout(() => {
      loadPosTransactions({ search, startDate, endDate, paymentMethod, sortBy, page, pageSize: PAGE_SIZE }).catch(() => {});
    }, 250);

    return () => clearTimeout(timer);
  }, [activeTab, search, startDate, endDate, paymentMethod, sortBy, page, loadPosTransactions]);

  // Load Contract History
  useEffect(() => {
    if (activeTab === "contracts") loadContractHistory();
  }, [activeTab, loadContractHistory]);

  // Load Miller Orders History
  useEffect(() => {
    if (activeTab !== "miller_orders") return;

    const timer = setTimeout(() => {
      loadMillerOrders({
        search: millerSearch,
        startDate: millerStartDate,
        endDate: millerEndDate,
        sort: millerSort,
        page: millerPage,
        pageSize: PAGE_SIZE,
      }).catch(() => {});
    }, 250);

    return () => clearTimeout(timer);
  }, [activeTab, millerSearch, millerStartDate, millerEndDate, millerSort, millerPage, loadMillerOrders]);

  const grouped = useMemo(() => groupTransactions(posTransactions), [posTransactions]);
  const contracts = useMemo(
    () =>
      contractHistory.filter((item) =>
        [
          item.contract_code,
          item.buyer_name,
          item.business_name,
          item.rice_variety,
          item.product_type,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(search.trim().toLowerCase())
      ),
    [contractHistory, search]
  );

  const paginatedContracts = useMemo(() => {
    const start = (contractPage - 1) * PAGE_SIZE;
    return contracts.slice(start, start + PAGE_SIZE);
  }, [contracts, contractPage]);

  const setTab = (tab) => {
    setActiveTab(tab);
    setSearch("");
    setStartDate("");
    setEndDate("");
    setPaymentMethod("");
    setSortBy("date-desc");
    setPage(1);
    setContractPage(1);
    setMillerSearch("");
    setMillerStartDate("");
    setMillerEndDate("");
    setMillerSort("newest");
    setMillerPage(1);
    clearError();
  };

  const handleOpenMillerOrderDetails = async (item) => {
    setMillerModalOpen(true);
    await loadMillerOrderDetail(item.inbound_order_id);
  };

  const activeError = activeTab === "miller_orders" ? millerOrdersError : error;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <Breadcrumbs items={[{ label: t.transactionHistory.business }, { label: t.transactionHistory.title }]} />
        <h1 className="mt-2 text-[clamp(2rem,3vw,2.5rem)] font-extrabold tracking-[-0.03em] text-slate-900">{t.transactionHistory.title}</h1>
        <p className="text-sm text-slate-500">{t.transactionHistory.subtitle}</p>
      </div>

      <Tabs
        tabs={[
          { id: "pos", label: t.transactionHistory.posTransactions },
          { id: "contracts", label: t.transactionHistory.contractHistory },
          { id: "miller_orders", label: t.transactionHistory.millerOrders || "Miller Orders" },
        ]}
        activeTab={activeTab}
        onTabChange={setTab}
      />

      {/* ── Filters Section ──────────────────────────────────────────────── */}
      {activeTab === "miller_orders" ? (
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <label className="flex-1 text-xs font-medium text-slate-600">
            {t.transactionHistory.search}
            <input
              value={millerSearch}
              onChange={(e) => {
                setMillerSearch(e.target.value);
                setMillerPage(1);
              }}
              placeholder="Search product name, batch, miller branch, or address..."
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </label>

          <label className="text-xs font-medium text-slate-600">
            {t.transactionHistory.from}
            <input
              type="date"
              value={millerStartDate}
              onChange={(e) => { setMillerStartDate(e.target.value); setMillerPage(1); }}
              className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </label>

          <label className="text-xs font-medium text-slate-600">
            {t.transactionHistory.to}
            <input
              type="date"
              value={millerEndDate}
              onChange={(e) => { setMillerEndDate(e.target.value); setMillerPage(1); }}
              className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </label>

          <SortByDropdown
            value={millerSort}
            onChange={(value) => { setMillerSort(value); setMillerPage(1); }}
            options={MILLER_ORDERS_SORTS}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <label className="flex-1 text-xs font-medium text-slate-600">
            {t.transactionHistory.search}
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
                setContractPage(1);
              }}
              placeholder={t.transactionHistory.searchPlaceholder}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </label>

          {activeTab === "pos" && (
            <>
              <label className="text-xs font-medium text-slate-600">
                {t.transactionHistory.from}
                <input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1); }} className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-medium text-slate-600">
                {t.transactionHistory.to}
                <input type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1); }} className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-medium text-slate-600">
                {t.transactionHistory.paymentMethod}
                <select value={paymentMethod} onChange={(e) => { setPaymentMethod(e.target.value); setPage(1); }} className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm">
                  {PAYMENT_METHODS.map((method) =>
                    typeof method === "string" ? (
                      <option key={method} value={method}>{method}</option>
                    ) : (
                      <option key={method.value} value={method.value}>{method.label}</option>
                    )
                  )}
                </select>
              </label>
              <SortByDropdown value={sortBy} onChange={(value) => { setSortBy(value); setPage(1); }} options={SORTS} />
            </>
          )}
        </div>
      )}

      {activeError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle size={17} />{activeError}
          <button type="button" className="ml-auto underline" onClick={() => setTab(activeTab)}>{t.transactionHistory.retry}</button>
        </div>
      )}

      {/* ── Table Sections ──────────────────────────────────────────────── */}
      {activeTab === "pos" ? (
        <section className="w-full overflow-hidden rounded-[14px] border border-slate-200 bg-white shadow-[0_6px_18px_rgba(15,23,42,0.06)]">
          {isLoadingPos ? (
            <State>
              <Loader2 className="animate-spin" size={20} />
              <span className="ml-2">{t.transactionHistory.loadingPosHistory}</span>
            </State>
          ) : grouped.length === 0 ? (
            <State>
              <div>
                <p className="font-semibold text-slate-700">{t.transactionHistory.noPosTransactionsFound}</p>
                <p className="mt-1 text-sm">{t.transactionHistory.posHistoryDescription}</p>
              </div>
            </State>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1100px] table-fixed border-collapse text-[13px]">
                  <colgroup>
                    <col className="w-[16%]" />
                    <col className="w-[15%]" />
                    <col className="w-[22%]" />
                    <col className="w-[12%]" />
                    <col className="w-[12%]" />
                    <col className="w-[11%]" />
                    <col className="w-[12%]" />
                  </colgroup>
                  <thead>
                    <tr className="bg-[#EDEDED] text-left text-[11px] font-bold tracking-[0.03em] text-slate-600">
                      <th className="whitespace-nowrap px-4 py-3">{t.transactionHistory.referenceNo}</th>
                      <th className="whitespace-nowrap px-4 py-3">{t.transactionHistory.transactionDate}</th>
                      <th className="px-4 py-3">{t.transactionHistory.products}</th>
                      <th className="whitespace-nowrap px-4 py-3 text-center">{t.transactionHistory.quantity}</th>
                      <th className="whitespace-nowrap px-4 py-3 text-center">{t.transactionHistory.payment}</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right">{t.transactionHistory.totalPayment}</th>
                      <th className="whitespace-nowrap px-4 py-3 text-center">{t.transactionHistory.action}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groupRowsByDate(grouped, (r) => r.transaction_date).map((section) => (
                      <Fragment key={section.label}>
                        <tr className="bg-[#F0FDF4] border-y border-emerald-100/70">
                          <td colSpan={7} className="px-4 py-1.5 text-center text-[12px] font-semibold text-emerald-700">
                            {section.label}
                          </td>
                        </tr>
                        {section.rows.map((item) => (
                          <tr key={item.reference_no} className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50/70">
                            <td className="truncate px-4 py-3 align-middle text-[13px] font-medium text-slate-700" title={item.reference_no}>{item.reference_no}</td>
                            <td className="whitespace-nowrap px-4 py-3 align-middle text-[13px] font-medium text-slate-700">{dateText(item.transaction_date)}</td>
                            <td className="px-4 py-3 align-middle text-[13px] font-medium text-slate-700">
                              <div className="line-clamp-2" title={item.items.map((line) => line.product_name || line.product_type).filter(Boolean).join(", ")}>
                                {item.items.map((line) => line.product_name || line.product_type).filter(Boolean).join(", ") || t.transactionHistory.notAvailable}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-center align-middle text-[13px] font-medium text-slate-700">
                              {Number(item.quantity_sold_kg || 0).toLocaleString("en-PH")} {t.transactionHistory.kg}
                            </td>
                            <td className="px-4 py-3 text-center align-middle text-[13px] font-medium text-slate-700">
                              <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize text-slate-700">
                                {label(item.payment_method)}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right align-middle text-[13px] font-medium text-slate-700">{money(item.amount)}</td>
                            <td className="whitespace-nowrap px-4 py-3 text-center align-middle">
                              <button type="button" onClick={() => fetchReceipt(item)} className="cursor-pointer rounded-md border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700">
                                {t.transactionHistory.viewDetails}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager pagination={posPagination} page={page} onChange={setPage} t={t} />
            </>
          )}
        </section>
      ) : activeTab === "contracts" ? (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {isLoadingContracts ? (
            <State><Loader2 className="animate-spin" /></State>
          ) : contracts.length === 0 ? (
            <State>
              <div>
                <p className="font-semibold text-slate-700">{t.transactionHistory.noContractHistoryFound}</p>
                <p className="mt-1 text-sm">{t.transactionHistory.contractHistoryDescription}</p>
              </div>
            </State>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] border-collapse text-[13px]">
                  <thead className="bg-[#EDEDED] text-left text-[11px] font-bold tracking-[0.03em] text-slate-600">
                    <tr>
                      <th className="whitespace-nowrap px-4 py-3">{t.transactionHistory.contract}</th>
                      <th className="whitespace-nowrap px-4 py-3">Completed Date</th>
                      <th className="whitespace-nowrap px-4 py-3">Miller / Buyer</th>
                      <th className="px-4 py-3">Product &amp; Variety</th>
                      <th className="whitespace-nowrap px-4 py-3 text-center">{t.transactionHistory.quantity}</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right">Agreed Price</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right">Total Value</th>
                      <th className="whitespace-nowrap px-4 py-3">{t.transactionHistory.status}</th>
                      <th className="whitespace-nowrap px-4 py-3 text-center">{t.transactionHistory.action}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groupRowsByDate(paginatedContracts, (r) => r.completion_date || r.transaction_date).map((section) => (
                      <Fragment key={section.label}>
                        <tr className="bg-[#F0FDF4] border-y border-emerald-100/70">
                          <td colSpan={9} className="px-4 py-1.5 text-center text-[12px] font-semibold text-emerald-700">
                            {section.label}
                          </td>
                        </tr>
                        {section.rows.map((item) => (
                          <tr key={item.contract_id} className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50/70">
                            <td className="whitespace-nowrap px-4 py-3 align-middle text-[13px] font-semibold text-[#0B5D1E]">
                              {item.contract_code}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 align-middle text-[13px] font-medium text-slate-700">
                              {dateText(item.completion_date || item.transaction_date)}
                            </td>
                            <td className="px-4 py-3 align-middle text-[13px] font-medium text-slate-800">
                              {item.buyer_name}
                            </td>
                            <td className="px-4 py-3 align-middle text-[13px] text-slate-700">
                              <div className="font-semibold text-slate-800">{item.rice_variety || "—"}</div>
                              <div className="text-[11px] text-slate-500">{label(item.product_type)}</div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-center align-middle text-[13px] font-medium text-slate-700">
                              {Number(item.contracted_quantity_kg || 0).toLocaleString("en-PH")} {t.transactionHistory.kg}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right align-middle text-[13px] font-medium text-slate-700">
                              {money(item.agreed_price_per_kg)}/kg
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right align-middle text-[13px] font-semibold text-slate-800">
                              {money(item.total_contract_value ?? item.amount)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 align-middle">
                              <span className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
                                {label(item.transaction_status || "completed")}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-center align-middle">
                              <button
                                type="button"
                                className="cursor-pointer rounded-md border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700"
                                onClick={async () => {
                                  setContractOpen(true);
                                  await loadContractDetails(item.contract_id);
                                }}
                              >
                                {t.transactionHistory.viewDetails}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager pagination={{ ...contractPagination, total: contracts.length, total_pages: Math.max(1, Math.ceil(contracts.length / PAGE_SIZE)) }} page={contractPage} onChange={setContractPage} t={t} />
            </>
          )}
        </section>
      ) : (
        /* ── MILLER ORDERS HISTORY TAB ──────────────────────────────────── */
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {isLoadingMillerOrders ? (
            <State>
              <Loader2 className="animate-spin" size={20} />
              <span className="ml-2">Loading Miller Orders history…</span>
            </State>
          ) : millerOrders.length === 0 ? (
            <State>
              <div>
                <p className="font-semibold text-slate-700">No Miller Orders History Found</p>
                <p className="mt-1 text-sm text-slate-500">Confirmed and declined miller orders will appear here.</p>
              </div>
            </State>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[13px]">
                  <colgroup>
                    <col className="w-[22%]" />
                    <col className="w-[30%]" />
                    <col className="w-[24%]" />
                    <col className="w-[12%]" />
                    <col className="w-[12%]" />
                  </colgroup>
                  <thead className="bg-[#EDEDED] text-left text-[11px] font-bold tracking-[0.03em] text-slate-600">
                    <tr>
                      <th className="whitespace-nowrap px-4 py-3">Miller Branch Name</th>
                      <th className="px-4 py-3">Address</th>
                      <th className="px-4 py-3">Product Name Ordered</th>
                      <th className="whitespace-nowrap px-4 py-3 text-center">Quantity (kg)</th>
                      <th className="whitespace-nowrap px-4 py-3 text-center">{t.transactionHistory.action}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groupRowsByDate(millerOrders, (r) => r.updated_at || r.order_date || r.created_at).map((section) => (
                      <Fragment key={section.label}>
                        <tr className="bg-[#F0FDF4] border-y border-emerald-100/70">
                          <td colSpan={5} className="px-4 py-1.5 text-center text-[12px] font-semibold text-emerald-700">
                            {section.label}
                          </td>
                        </tr>
                        {section.rows.map((item) => (
                          <tr key={item.inbound_order_id} className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50/70">
                        <td className="px-4 py-3 align-middle text-[13px] font-medium text-slate-700">
                          <div className="font-semibold text-slate-900">{item.miller_branch_name}</div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span className="text-[11px] text-slate-400 font-normal">#{item.batch_no}</span>
                            {item.payment_status && item.payment_status !== "N/A" && (
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  item.payment_status === "Paid"
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : item.payment_status === "Partially Paid"
                                    ? "bg-teal-50 text-teal-700 border border-teal-200"
                                    : item.payment_status === "Payment Requested"
                                    ? "bg-amber-50 text-amber-700 border border-amber-200"
                                    : "bg-slate-100 text-slate-600 border border-slate-200"
                                }`}
                              >
                                {item.payment_status}
                                {Number(item.total_paid_amount || 0) > 0
                                  ? ` • ${money(item.total_paid_amount)}`
                                  : ""}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-middle text-[13px] font-medium text-slate-600">
                          <div className="line-clamp-2" title={item.miller_address}>
                            {item.miller_address}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-middle text-[13px] font-medium text-slate-700">
                          <div className="line-clamp-2" title={item.product_name}>
                            {item.product_name}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-center align-middle text-[13px] font-medium text-slate-700">
                          {item.ordered_quantity_formatted || `${Number(item.ordered_quantity || 0).toLocaleString()} kg`}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-center align-middle">
                          <button
                            type="button"
                            onClick={() => handleOpenMillerOrderDetails(item)}
                            className="cursor-pointer rounded-md border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700"
                          >
                            {t.transactionHistory.viewDetails}
                          </button>
                        </td>
                      </tr>
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager pagination={millerPagination} page={millerPage} onChange={setMillerPage} t={t} />
            </>
          )}
        </section>
      )}

      {/* POS Receipt Modal */}
      <POSSalesReceiptModal isOpen={Boolean(receipt) && !receiptLoading && !receipt?.error} receiptData={receipt} onClose={() => setReceipt(null)} receiptContextLabel="GrainRise Farmer POS" />

      {/* Contract Details Modal */}
      <FarmerContractHistoryDetailsModal open={contractOpen} contract={selectedContract} isLoading={isLoadingContractDetails} onClose={() => { setContractOpen(false); clearSelectedContract(); }} />

      {/* ── MILLER ORDERS VIEW DETAILS MODAL (STRICTLY READ-ONLY) ──────── */}
      {millerModalOpen && selectedMillerOrder && createPortal(
        <div className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div
            className="relative w-full max-w-md sm:max-w-xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header: Batch Number & Status Indicator & Top X Only */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                    {selectedMillerOrder.batch_no || "Order Details"}
                  </h2>
                  {selectedMillerOrder.status === "farmer_confirmed" ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Farmer Confirmed
                    </span>
                  ) : selectedMillerOrder.status === "received" ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Received
                    </span>
                  ) : selectedMillerOrder.status === "partially_received" || selectedMillerOrder.status === "partially received" ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      Partially Received
                    </span>
                  ) : selectedMillerOrder.status === "farmer_declined" ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      Farmer Declined
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                      {label(selectedMillerOrder.status)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Inbound Order Details
                </p>
              </div>

              {/* Top X button: Only way to dismiss modal */}
              <button
                type="button"
                onClick={() => {
                  setMillerModalOpen(false);
                  clearSelectedMillerOrder();
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                aria-label="Close"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body: Scrollable, Read-Only */}
            <div className="px-6 py-4 overflow-y-auto max-h-[calc(90vh-90px)] space-y-4">
              {isLoadingMillerOrderDetails ? (
                <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                  <Loader2 size={32} className="animate-spin text-emerald-600 mb-2" />
                  <p className="text-sm font-medium text-slate-600">Loading order details...</p>
                </div>
              ) : (
                <>
                  {/* Declined Order Reason Banner if available */}
                  {selectedMillerOrder.status === "farmer_declined" && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-800">
                      <div className="font-bold text-rose-900 mb-1 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-rose-600" />
                        Declined Order
                      </div>
                      {selectedMillerOrder.rejection_reason ? (
                        <p className="text-rose-700">
                          <span className="font-semibold">Reason:</span> {selectedMillerOrder.rejection_reason}
                        </p>
                      ) : (
                        <p className="text-rose-600 italic">
                          This order was declined by the farmer.
                        </p>
                      )}
                    </div>
                  )}

                  {/* ── SECTION 1 — ORDER INFORMATION ─────────────────── */}
                  <div className="space-y-1">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                      Order Information
                    </div>

                    {/* Product Photo */}
                    <div className="flex items-center justify-between gap-3 py-1.5 text-xs sm:text-sm">
                      <span className="text-slate-500 font-medium shrink-0">Product Photo:</span>
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center">
                        {selectedMillerOrder.product_photo ? (
                          <img
                            src={selectedMillerOrder.product_photo}
                            alt={selectedMillerOrder.product_name || "Product photo"}
                            className="h-full w-full object-cover"
                            onError={(e) => { e.currentTarget.style.display = "none"; }}
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center text-slate-300">
                            <ImageIcon size={18} />
                            <span className="text-[8px] font-extrabold uppercase tracking-wider text-slate-400">IMG</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Product Name */}
                    <ModalDetailRow label="Product Name" value={selectedMillerOrder.product_name} />

                    {/* Quantity (kg) */}
                    <ModalDetailRow
                      label="Quantity (kg)"
                      value={selectedMillerOrder.ordered_quantity_formatted || `${selectedMillerOrder.ordered_quantity} kg`}
                    />

                    {/* Selling Price per KG */}
                    <ModalDetailRow
                      label="Selling Price per KG"
                      value={
                        selectedMillerOrder.farmer_selling_price_per_kg
                          ? `₱${Number(selectedMillerOrder.farmer_selling_price_per_kg).toFixed(2)}/kg`
                          : "N/A"
                      }
                    />

                    {/* Terms & Conditions */}
                    <ModalDetailRow
                      label="Terms & Conditions"
                      value={selectedMillerOrder.farmer_terms || "N/A"}
                    />

                    {/* Target Arrival Date */}
                    <ModalDetailRow label="Target Arrival Date" value={selectedMillerOrder.target_arrival_date} />

                    {/* Required By Date */}
                    <ModalDetailRow label="Required By Date" value={selectedMillerOrder.required_by_date} />
                  </div>

                  {/* Divider */}
                  <div className="border-t border-slate-100 pt-2" />

                  {/* ── SECTION 2 — MILLER INFORMATION ───────────────── */}
                  <div className="space-y-1">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                      Miller Information
                    </div>

                    <ModalDetailRow label="Miller Branch Name" value={selectedMillerOrder.miller_branch_name} />
                    <ModalDetailRow label="Complete Address" value={selectedMillerOrder.miller_address} />
                    <ModalDetailRow label="Miller Owner" value={selectedMillerOrder.miller_owner_name} />
                  </div>

                  {/* Divider */}
                  {selectedMillerOrder.status !== "farmer_declined" && (
                    <>
                      <div className="border-t border-slate-100 pt-2" />

                      {/* ── SECTION 3 — RECEIVING & PAYMENT HISTORY ──────── */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                            Receiving &amp; Payment History
                          </div>
                          {selectedMillerOrder.payment_status && (
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                selectedMillerOrder.payment_status === "Paid"
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : selectedMillerOrder.payment_status === "Partially Paid"
                                  ? "bg-teal-50 text-teal-700 border border-teal-200"
                                  : selectedMillerOrder.payment_status === "Payment Requested"
                                  ? "bg-amber-50 text-amber-700 border border-amber-200"
                                  : "bg-slate-100 text-slate-600 border border-slate-200"
                              }`}
                            >
                              {selectedMillerOrder.payment_status}
                            </span>
                          )}
                        </div>

                        {Array.isArray(selectedMillerOrder.payment_records) &&
                        selectedMillerOrder.payment_records.length > 0 ? (
                          <div className="space-y-2.5">
                            {selectedMillerOrder.payment_records.map((rec) => (
                              <div
                                key={rec.receiving_id}
                                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/70">
                                  <span className="text-xs font-bold text-slate-800">
                                    {rec.receiving_reference_no}
                                  </span>
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                      rec.is_paid
                                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                        : rec.status_raw === "request_to_pay"
                                        ? "bg-amber-50 text-amber-700 border border-amber-200"
                                        : "bg-slate-100 text-slate-600 border border-slate-200"
                                    }`}
                                  >
                                    {rec.payment_status}
                                  </span>
                                </div>
                                <ModalDetailRow
                                  label="Accepted Quantity"
                                  value={rec.received_good_formatted}
                                />
                                <ModalDetailRow
                                  label="Unit Price"
                                  value={`₱${Number(rec.price_per_kg || 0).toFixed(2)}/kg`}
                                />
                                <ModalDetailRow
                                  label="Payable Amount"
                                  value={money(rec.amount)}
                                />
                                <ModalDetailRow
                                  label="Payment Date"
                                  value={rec.is_paid ? rec.paid_at_formatted : "N/A"}
                                />
                                <ModalDetailRow
                                  label="Payment Method"
                                  value={rec.is_paid ? rec.payment_method : "N/A"}
                                />
                                <ModalDetailRow
                                  label="Payment Reference"
                                  value={rec.is_paid ? rec.payment_reference_id : "N/A"}
                                />
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500 italic py-1">
                            No receiving or payment records yet.
                          </p>
                        )}
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
