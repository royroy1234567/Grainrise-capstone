import { useState, useCallback, useRef } from "react";
import useApi from "../useApi";

const BASE_URL = "/warehouse/encoder/request-orders";

function sanitizeErrorMessage(err, fallback) {
  let msg = err?.data?.message || err?.data?.detail || err?.message || fallback;
  if (
    typeof msg === "string" &&
    (msg.trim().startsWith("<") ||
      msg.toLowerCase().includes("<!doctype") ||
      msg.toLowerCase().includes("<html") ||
      msg.toLowerCase().includes("<body"))
  ) {
    return err?.status
      ? `${fallback} (HTTP ${err.status})`
      : fallback;
  }
  return typeof msg === "string" && msg.trim() ? msg : fallback;
}

export default function useWarehouseRequestOrders() {
  const { request } = useApi();
  const [loading, setLoading] = useState(false);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [error, setError] = useState(null);
  const [forecastError, setForecastError] = useState(null);

  const forecastSeqRef = useRef(0);

  const fetchEligibleProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await request(`${BASE_URL}/eligible-products/`, {
        method: "GET",
        throwOnError: true,
      });
      const data = res?.data || res || {};
      const products = Array.isArray(data?.products) ? data.products : [];
      const branchInfo = data?.branch_info || {};
      return { products, branchInfo };
    } catch (err) {
      const msg = sanitizeErrorMessage(
        err,
        "Failed to retrieve eligible products."
      );
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [request]);

  const invalidatePendingForecasts = useCallback(() => {
    forecastSeqRef.current += 1;
    setForecastLoading(false);
    setForecastError(null);
  }, []);

  const fetchDemandForecast = useCallback(
    async (productId, supplierTarget, { forceRefresh = false } = {}) => {
      const seq = ++forecastSeqRef.current;
      setForecastLoading(true);
      setForecastError(null);
      try {
        const body = { product_id: productId };
        if (forceRefresh) {
          body.force_refresh = true;
        }
        if (supplierTarget && typeof supplierTarget === "object") {
          if (supplierTarget.supplierKey) {
            body.supplier_key = supplierTarget.supplierKey;
          }
          if (supplierTarget.supplierProfileId != null) {
            body.supplier_profile_id = supplierTarget.supplierProfileId;
          } else if (supplierTarget.externalContactId != null) {
            body.warehouse_nongrainrise_supplier_contact_id =
              supplierTarget.externalContactId;
          }
        } else if (
          typeof supplierTarget === "string" &&
          supplierTarget.includes(":")
        ) {
          body.supplier_key = supplierTarget;
        }

        const res = await request(`${BASE_URL}/forecast/`, {
          method: "POST",
          body,
          throwOnError: true,
        });

        // Ignore stale response if selection changed while request was in flight
        if (seq !== forecastSeqRef.current) {
          return { stale: true, data: null };
        }

        const data = res?.data || res || {};
        return { stale: false, data };
      } catch (err) {
        if (seq !== forecastSeqRef.current) {
          return { stale: true, data: null };
        }
        const msg = sanitizeErrorMessage(
          err,
          "Failed to generate demand forecast."
        );
        setForecastError(msg);
        throw err;
      } finally {
        if (seq === forecastSeqRef.current) {
          setForecastLoading(false);
        }
      }
    },
    [request]
  );

  const submitRequestOrder = useCallback(
    async ({
      productId,
      supplierKey = null,
      supplierProfileId = null,
      externalContactId = null,
      orderQuantity,
      targetArrivalDate,
      requiredByDate,
      notes,
      replacementFile,
      forecastData,
      forecastToken,
    }) => {
      setLoading(true);
      setError(null);
      try {
        const options = {
          method: "POST",
          throwOnError: true,
        };

        if (replacementFile instanceof File) {
          const fd = new FormData();
          fd.append("product_id", String(productId));
          if (supplierKey) {
            fd.append("supplier_key", String(supplierKey));
          }
          if (supplierProfileId != null) {
            fd.append("supplier_profile_id", String(supplierProfileId));
          } else if (externalContactId != null) {
            fd.append(
              "warehouse_nongrainrise_supplier_contact_id",
              String(externalContactId)
            );
          }
          fd.append("order_quantity", String(orderQuantity));
          fd.append("target_arrival_date", String(targetArrivalDate));
          fd.append("required_by_date", String(requiredByDate));
          if (notes) fd.append("notes", String(notes));
          if (forecastToken) {
            fd.append("forecast_token", String(forecastToken));
          }
          if (forecastData) {
            fd.append("forecast_data", JSON.stringify(forecastData));
          }
          fd.append("replacement_file", replacementFile);
          options.body = fd;
        } else {
          const payload = {
            product_id: productId,
            order_quantity: Number(orderQuantity),
            target_arrival_date: targetArrivalDate,
            required_by_date: requiredByDate,
            notes: notes || null,
            forecast_token: forecastToken || null,
            forecast_data: forecastData || null,
          };
          if (supplierKey) {
            payload.supplier_key = supplierKey;
          }
          if (supplierProfileId != null) {
            payload.supplier_profile_id = Number(supplierProfileId);
          } else if (externalContactId != null) {
            payload.warehouse_nongrainrise_supplier_contact_id =
              Number(externalContactId);
          }
          options.body = payload;
        }

        const res = await request(`${BASE_URL}/create/`, options);
        return res?.data || res;
      } catch (err) {
        const msg = sanitizeErrorMessage(
          err,
          "Failed to submit request order."
        );
        setError(msg);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [request]
  );

  return {
    fetchEligibleProducts,
    fetchDemandForecast,
    invalidatePendingForecasts,
    submitRequestOrder,
    loading,
    forecastLoading,
    error,
    forecastError,
  };
}
