import { useState, useCallback } from "react";
import useApi from "../useApi";

const BASE_URL = "/warehouse/order-approval";

function sanitizeErrorMessage(err, fallback) {
  const msg = err?.data?.message || err?.data?.detail || err?.message || fallback;
  if (
    typeof msg === "string" &&
    (msg.trim().startsWith("<") ||
      msg.toLowerCase().includes("<!doctype") ||
      msg.toLowerCase().includes("<html") ||
      msg.toLowerCase().includes("<body"))
  ) {
    return err?.status ? `${fallback} (HTTP ${err.status})` : fallback;
  }
  return typeof msg === "string" && msg.trim() ? msg : fallback;
}

export default function useWarehouseOrderApproval() {
  const { request } = useApi();
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);
  const [detailError, setDetailError] = useState(null);

  const fetchOrders = useCallback(
    async (params = {}) => {
      setLoading(true);
      setError(null);
      try {
        const queryParams = new URLSearchParams();
        if (params.search) queryParams.append("search", params.search);
        if (params.status && params.status !== "all") {
          queryParams.append("status", params.status);
        }
        if (params.startDate) queryParams.append("start_date", params.startDate);
        if (params.endDate) queryParams.append("end_date", params.endDate);
        if (params.warehouseProfileId && params.warehouseProfileId !== "all") {
          queryParams.append("warehouse_profile_id", String(params.warehouseProfileId));
        }

        const qs = queryParams.toString();
        const url = `${BASE_URL}/${qs ? `?${qs}` : ""}`;

        const res = await request(url, {
          method: "GET",
          throwOnError: true,
        });

        const orders = Array.isArray(res?.orders)
          ? res.orders
          : Array.isArray(res)
            ? res
            : [];
        const branches = Array.isArray(res?.branches) ? res.branches : [];
        return { orders, branches };
      } catch (err) {
        const msg = sanitizeErrorMessage(err, "Failed to load order approvals.");
        setError(msg);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [request]
  );

  const fetchOrderDetail = useCallback(
    async (orderRef) => {
      if (!orderRef) return null;
      setDetailLoading(true);
      setDetailError(null);
      try {
        const res = await request(`${BASE_URL}/${encodeURIComponent(orderRef)}/`, {
          method: "GET",
          throwOnError: true,
        });
        return res?.order !== undefined ? res.order : res;
      } catch (err) {
        const msg = sanitizeErrorMessage(err, "Failed to load order details.");
        setDetailError(msg);
        throw err;
      } finally {
        setDetailLoading(false);
      }
    },
    [request]
  );

  const editOrder = useCallback(
    async (orderRef, payload) => {
      setActionLoading(true);
      try {
        const res = await request(`${BASE_URL}/${encodeURIComponent(orderRef)}/edit/`, {
          method: "POST",
          body: payload,
          throwOnError: true,
        });
        return res?.order !== undefined ? res.order : res;
      } catch (err) {
        const msg = sanitizeErrorMessage(err, "Failed to update order.");
        throw new Error(msg);
      } finally {
        setActionLoading(false);
      }
    },
    [request]
  );

  const declineOrder = useCallback(
    async (orderRef, reason) => {
      setActionLoading(true);
      try {
        const res = await request(`${BASE_URL}/${encodeURIComponent(orderRef)}/decline/`, {
          method: "POST",
          body: { reason },
          throwOnError: true,
        });
        return res;
      } catch (err) {
        const msg = sanitizeErrorMessage(err, "Failed to decline order.");
        throw new Error(msg);
      } finally {
        setActionLoading(false);
      }
    },
    [request]
  );

  const approveOrder = useCallback(
    async (orderRef) => {
      setActionLoading(true);
      try {
        const res = await request(`${BASE_URL}/${encodeURIComponent(orderRef)}/approve/`, {
          method: "POST",
          body: {},
          throwOnError: true,
        });
        return res;
      } catch (err) {
        const msg = sanitizeErrorMessage(err, "Failed to approve order.");
        throw new Error(msg);
      } finally {
        setActionLoading(false);
      }
    },
    [request]
  );

  return {
    fetchOrders,
    fetchOrderDetail,
    editOrder,
    declineOrder,
    approveOrder,
    loading,
    detailLoading,
    actionLoading,
    error,
    detailError,
  };
}
