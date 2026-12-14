import { useState, useCallback } from "react";
import useApi from "../useApi";

const BASE_URL = "/warehouse/encoder/dashboard";

function sanitizeErrorMessage(err, fallback) {
  let msg = err?.data?.message || err?.message || fallback;
  if (
    typeof msg === "string" &&
    (msg.trim().startsWith("<") ||
      msg.toLowerCase().includes("<!doctype") ||
      msg.toLowerCase().includes("<html") ||
      msg.toLowerCase().includes("<body"))
  ) {
    return fallback;
  }
  return typeof msg === "string" ? msg : fallback;
}

export default function useWarehouseEncoderDashboard() {
  const { request } = useApi();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await request(`${BASE_URL}/`, {
        method: "GET",
        throwOnError: true,
      });
      const data = res?.data !== undefined ? res.data : res;
      return data || null;
    } catch (err) {
      const msg = sanitizeErrorMessage(
        err,
        "Failed to load warehouse encoder dashboard data. Please try again."
      );
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [request]);

  const fetchClimateSnapshot = useCallback(async () => {
    try {
      const res = await request(`${BASE_URL}/climate-snapshot/`, {
        method: "GET",
        throwOnError: true,
      });
      const data = res?.data !== undefined ? res.data : res;
      return data?.weekly_cds_snapshot || null;
    } catch {
      return null;
    }
  }, [request]);

  return {
    fetchDashboardData,
    fetchClimateSnapshot,
    loading,
    error,
  };
}
