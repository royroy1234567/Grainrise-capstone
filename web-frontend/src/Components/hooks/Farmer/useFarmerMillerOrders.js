import { useState, useCallback } from "react";
import useApi from "../useApi";

export default function useFarmerMillerOrders() {
  const { request } = useApi();

  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    total_pages: 1,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const [orderDetail, setOrderDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);

  const loadOrders = useCallback(
    async ({
      search = "",
      startDate = "",
      endDate = "",
      sort = "newest",
      page = 1,
      pageSize = 10,
    } = {}) => {
      setIsLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (search && search.trim()) params.append("search", search.trim());
      if (startDate) params.append("start_date", startDate);
      if (endDate) params.append("end_date", endDate);
      if (sort) params.append("sort", sort);
      if (page) params.append("page", String(page));
      if (pageSize) params.append("page_size", String(pageSize));

      const queryString = params.toString() ? `?${params.toString()}` : "";

      try {
        const res = await request(`/farmer/miller-orders/${queryString}`, {
          method: "GET",
        });

        if (res?.success) {
          setOrders(res.data || []);
          if (res.pagination) {
            setPagination(res.pagination);
          }
        } else {
          const msg = res?.message || "Failed to load miller orders.";
          setError(msg);
        }
      } catch (err) {
        const msg = err?.data?.message || err?.message || "Unable to retrieve orders.";
        setError(msg);
      } finally {
        setIsLoading(false);
      }
    },
    [request]
  );

  const loadOrderDetail = useCallback(
    async (orderId) => {
      if (!orderId) return;
      setDetailLoading(true);
      setDetailError(null);

      try {
        const res = await request(`/farmer/miller-orders/${orderId}/`, {
          method: "GET",
        });

        if (res?.success && res.data) {
          setOrderDetail(res.data);
          return res.data;
        } else {
          const msg = res?.message || "Failed to load order detail.";
          setDetailError(msg);
          return null;
        }
      } catch (err) {
        const msg = err?.data?.message || err?.message || "Unable to retrieve order details.";
        setDetailError(msg);
        return null;
      } finally {
        setDetailLoading(false);
      }
    },
    [request]
  );

  const confirmOrder = useCallback(
    async (orderId, { farmer_selling_price_per_kg, farmer_terms }) => {
      const res = await request(`/farmer/miller-orders/${orderId}/confirm/`, {
        method: "POST",
        body: JSON.stringify({
          farmer_selling_price_per_kg,
          farmer_terms,
        }),
      });

      if (!res?.success) {
        const payload = res?.data || res;
        let msg = payload?.message || res?.error;
        if (!msg || msg.includes("Request failed with status 403")) {
          msg = "Access denied. You do not have permission to confirm this order.";
        } else if (msg.includes("Request failed with status 401")) {
          msg = "Your session has expired or authentication is required. Please sign in again.";
        }
        const error = new Error(msg);
        error.status = res?.status;
        error.code = payload?.code;
        error.inventory_validation = payload?.inventory_validation;
        error.data = payload;
        throw error;
      }

      return res;
    },
    [request]
  );

  const rejectOrder = useCallback(
    async (orderId, { reason }) => {
      const res = await request(`/farmer/miller-orders/${orderId}/reject/`, {
        method: "POST",
        body: JSON.stringify({
          reason,
        }),
      });

      if (!res?.success) {
        const payload = res?.data || res;
        let msg = payload?.message || res?.error;
        if (!msg || msg.includes("Request failed with status 403")) {
          msg = "Access denied. You do not have permission to decline this order.";
        } else if (msg.includes("Request failed with status 401")) {
          msg = "Your session has expired or authentication is required. Please sign in again.";
        }
        const error = new Error(msg);
        error.status = res?.status;
        error.data = payload;
        throw error;
      }

      return res;
    },
    [request]
  );

  return {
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
  };
}
