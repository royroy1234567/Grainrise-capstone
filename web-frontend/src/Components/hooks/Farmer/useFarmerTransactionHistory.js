import { useCallback, useState } from "react";
import useApi from "../useApi";

const emptyPagination = { page: 1, limit: 10, total: 0, total_pages: 1 };

const normalizeContractHistoryRow = (row) => {
  const buyerName =
    row.business_name ||
    row.organization_name ||
    row.miller_name ||
    row.buyer_name ||
    "Miller / Buyer";
  const contractedQty = Number(row.contracted_quantity_kg ?? row.quantity_sold_kg ?? 0);
  const agreedPrice = Number(row.agreed_price_per_kg ?? 0);
  const totalValue = Number(row.total_contract_value ?? row.amount ?? contractedQty * agreedPrice);
  const completionDate =
    row.completed_at ||
    row.updated_at ||
    row.fulfillment_date ||
    row.created_at ||
    row.transaction_date ||
    null;

  return {
    ...row,
    transaction_id: row.contract_id ?? row.transaction_id,
    contract_id: row.contract_id,
    contract_code: row.contract_code || `CTR-${row.contract_id}`,
    buyer_name: buyerName,
    quantity_sold_kg: contractedQty,
    contracted_quantity_kg: contractedQty,
    agreed_price_per_kg: agreedPrice,
    amount: totalValue,
    total_contract_value: totalValue,
    contract_date: row.contract_start_date || row.created_at || null,
    transaction_date: completionDate,
    completion_date: completionDate,
    transaction_status: String(row.contract_status || "completed").toLowerCase(),
  };
};

const listFrom = (payload) => {
  if (Array.isArray(payload)) return payload;
  return payload?.transactions || payload?.sales || payload?.results || payload?.data || [];
};

const paginationFrom = (payload, fallbackPage, fallbackLimit, count) => {
  const p = payload?.pagination || payload?.meta || payload || {};
  const total = Number(p.total ?? p.count ?? count);
  return {
    page: Number(p.page ?? p.current_page ?? fallbackPage),
    limit: Number(p.limit ?? p.page_size ?? p.per_page ?? fallbackLimit),
    total: Number.isFinite(total) ? total : count,
    total_pages: Number(p.total_pages ?? p.num_pages ?? Math.max(1, Math.ceil(total / fallbackLimit))),
  };
};

export default function useFarmerTransactionHistory() {
  const { request } = useApi();
  const [posTransactions, setPosTransactions] = useState([]);
  const [posPagination, setPosPagination] = useState(emptyPagination);
  const [posSummary, setPosSummary] = useState({});
  const [contractHistory, setContractHistory] = useState([]);
  const [contractPagination, setContractPagination] = useState(emptyPagination);
  const [selectedContract, setSelectedContract] = useState(null);
  const [millerOrders, setMillerOrders] = useState([]);
  const [millerPagination, setMillerPagination] = useState(emptyPagination);
  const [selectedMillerOrder, setSelectedMillerOrder] = useState(null);
  const [isLoadingPos, setIsLoadingPos] = useState(false);
  const [isLoadingContracts, setIsLoadingContracts] = useState(false);
  const [isLoadingContractDetails, setIsLoadingContractDetails] = useState(false);
  const [isLoadingMillerOrders, setIsLoadingMillerOrders] = useState(false);
  const [isLoadingMillerOrderDetails, setIsLoadingMillerOrderDetails] = useState(false);
  const [error, setError] = useState("");
  const [millerOrdersError, setMillerOrdersError] = useState("");

  const loadPosTransactions = useCallback(async (filters = {}) => {
    setIsLoadingPos(true);
    setError("");
    try {
      const params = new URLSearchParams();
      const names = {
        search: "search", startDate: "start_date", endDate: "end_date",
        paymentMethod: "payment_method", sortBy: "sort", page: "page", pageSize: "page_size",
      };
      Object.entries(names).forEach(([key, name]) => {
        if (filters[key] !== undefined && filters[key] !== "") params.set(name, filters[key]);
      });
      const payload = await request(`/farmer/transaction-history/pos/?${params.toString()}`, { throwOnError: true });
      const rows = listFrom(payload);
      setPosTransactions(rows);
      setPosPagination(paginationFrom(payload, filters.page || 1, filters.pageSize || 10, rows.length));
      setPosSummary(payload?.summary || {});
      return rows;
    } catch (err) {
      setPosTransactions([]);
      setPosPagination({ ...emptyPagination, page: filters.page || 1 });
      setError(err?.message || "Unable to load POS transaction history.");
      throw err;
    } finally {
      setIsLoadingPos(false);
    }
  }, [request]);

  const loadContractHistory = useCallback(async () => {
    setIsLoadingContracts(true);
    setError("");
    try {
      const payload = await request("/farmer/contracts/current/?status=completed&sortBy=newest", {
        throwOnError: true,
      });
      const rawRows = listFrom(payload);
      const seen = new Set();
      const rows = [];
      for (const item of rawRows) {
        if (!item?.contract_id || seen.has(item.contract_id)) continue;
        if (String(item.contract_status || "").toLowerCase() !== "completed") continue;
        seen.add(item.contract_id);
        rows.push(normalizeContractHistoryRow(item));
      }
      setContractHistory(rows);
      setContractPagination({
        page: 1,
        limit: 10,
        total: rows.length,
        total_pages: Math.max(1, Math.ceil(rows.length / 10)),
      });
      return rows;
    } catch (err) {
      setContractHistory([]);
      setContractPagination(emptyPagination);
      setError(err?.message || "Unable to load completed contract history.");
      return [];
    } finally {
      setIsLoadingContracts(false);
    }
  }, [request]);

  const loadContractDetails = useCallback(async (id) => {
    if (!id) {
      setSelectedContract(null);
      return null;
    }
    setIsLoadingContractDetails(true);
    setError("");
    try {
      const payload = await request(`/farmer/contracts/current/${encodeURIComponent(id)}/`, {
        throwOnError: true,
      });
      const detail = payload?.contract || payload?.data || null;
      setSelectedContract(detail);
      return detail;
    } catch (err) {
      setSelectedContract(null);
      setError(err?.message || "Unable to load contract details.");
      return null;
    } finally {
      setIsLoadingContractDetails(false);
    }
  }, [request]);

  const loadMillerOrders = useCallback(async (filters = {}) => {
    setIsLoadingMillerOrders(true);
    setMillerOrdersError("");
    try {
      const params = new URLSearchParams();
      if (filters.search && filters.search.trim()) params.append("search", filters.search.trim());
      if (filters.startDate) params.append("start_date", filters.startDate);
      if (filters.endDate) params.append("end_date", filters.endDate);
      if (filters.sort) params.append("sort", filters.sort);
      if (filters.page) params.append("page", String(filters.page));
      if (filters.pageSize) params.append("page_size", String(filters.pageSize));

      const queryString = params.toString() ? `?${params.toString()}` : "";
      const payload = await request(`/farmer/miller-orders/history/${queryString}`, { throwOnError: true });
      const rows = payload?.data || [];
      setMillerOrders(rows);
      if (payload?.pagination) {
        setMillerPagination(payload.pagination);
      }
      return rows;
    } catch (err) {
      setMillerOrders([]);
      setMillerPagination({ ...emptyPagination, page: filters.page || 1 });
      const msg = err?.data?.message || err?.message || "Unable to load Miller Orders history.";
      setMillerOrdersError(msg);
      throw err;
    } finally {
      setIsLoadingMillerOrders(false);
    }
  }, [request]);

  const loadMillerOrderDetail = useCallback(async (orderId) => {
    if (!orderId) return null;
    setIsLoadingMillerOrderDetails(true);
    try {
      const payload = await request(`/farmer/miller-orders/${orderId}/`, { throwOnError: true });
      const detail = payload?.data || null;
      setSelectedMillerOrder(detail);
      return detail;
    } catch (err) {
      setSelectedMillerOrder(null);
      throw err;
    } finally {
      setIsLoadingMillerOrderDetails(false);
    }
  }, [request]);

  return {
    posTransactions, posPagination, posSummary, contractHistory, contractPagination,
    selectedContract, millerOrders, millerPagination, selectedMillerOrder,
    isLoadingPos, isLoadingPosSummary: false, isLoadingContracts,
    isLoadingContractDetails, isLoadingMillerOrders, isLoadingMillerOrderDetails,
    error, millerOrdersError,
    loadPosTransactions, loadPosSummary: async () => ({}),
    loadContractHistory, loadContractDetails, loadMillerOrders, loadMillerOrderDetail,
    clearSelectedContract: () => setSelectedContract(null),
    clearSelectedMillerOrder: () => setSelectedMillerOrder(null),
    clearError: () => { setError(""); setMillerOrdersError(""); },
  };
}
