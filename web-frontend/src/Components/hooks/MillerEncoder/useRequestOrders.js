import { useState, useCallback } from "react";
import useApi from "../useApi";

const BASE_URL = "/miller-employees/encoder/request-orders";

export default function useRequestOrders() {
  const { request } = useApi();
  const [loading, setLoading] = useState(false);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [error, setError] = useState(null);
  const [forecastError, setForecastError] = useState(null);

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
      const msg =
        err?.data?.message || err?.message || "Failed to retrieve eligible products.";
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [request]);

  const fetchDemandForecast = useCallback(
    async (productId, supplierTarget) => {
      setForecastLoading(true);
      setForecastError(null);
      try {
        const body = { product_id: productId };
        if (supplierTarget && typeof supplierTarget === "object") {
          if (supplierTarget.supplierKey) {
            body.supplier_key = supplierTarget.supplierKey;
          }
          if (supplierTarget.farmProfileId != null) {
            body.farm_profile_id = supplierTarget.farmProfileId;
          } else if (supplierTarget.supplierId != null) {
            body.supplier_id = supplierTarget.supplierId;
          }
        } else if (typeof supplierTarget === "string" && supplierTarget.includes(":")) {
          body.supplier_key = supplierTarget;
        } else if (supplierTarget != null && supplierTarget !== "") {
          body.supplier_id = supplierTarget;
        }

        const res = await request(`${BASE_URL}/forecast/`, {
          method: "POST",
          body,
          throwOnError: true,
        });
        const data = res?.data || res || {};
        return data;
      } catch (err) {
        const msg =
          err?.data?.message || err?.message || "Failed to generate demand forecast.";
        setForecastError(msg);
        throw err;
      } finally {
        setForecastLoading(false);
      }
    },
    [request]
  );

  const fetchFarmerInventoryProducts = useCallback(
    async (farmProfileId) => {
      if (!farmProfileId) return [];
      try {
        const res = await request(
          `${BASE_URL}/farmer-products/?farm_profile_id=${encodeURIComponent(farmProfileId)}`,
          {
            method: "GET",
            throwOnError: true,
          }
        );
        const data = res?.data || res || {};
        return Array.isArray(data?.products) ? data.products : [];
      } catch (err) {
        const msg =
          err?.data?.message ||
          err?.message ||
          "Failed to retrieve Farmer Inventory products.";
        setError(msg);
        throw err;
      }
    },
    [request]
  );

  const submitRequestOrder = useCallback(
    async ({
      productId,
      supplierId = null,
      farmProfileId = null,
      farmProductId = null,
      supplierKey = null,
      orderQuantity,
      stockQuantity,
      targetArrivalDate,
      requiredByDate,
      notes,
      replacementFile,
      forecastData,
    }) => {
      setLoading(true);
      setError(null);
      try {
        let options = {
          method: "POST",
          throwOnError: true,
        };

        if (replacementFile instanceof File) {
          const fd = new FormData();
          fd.append("product_id", String(productId));
          if (supplierKey) {
            fd.append("supplier_key", String(supplierKey));
          }
          if (farmProfileId != null) {
            fd.append("farm_profile_id", String(farmProfileId));
            if (farmProductId != null) {
              fd.append("farm_product_id", String(farmProductId));
            }
          } else if (supplierId != null) {
            fd.append("supplier_id", String(supplierId));
          }
          fd.append("order_quantity", String(orderQuantity));
          if (stockQuantity !== undefined && stockQuantity !== null) {
            fd.append("stock_quantity", String(stockQuantity));
          }
          fd.append("target_arrival_date", String(targetArrivalDate));
          fd.append("required_by_date", String(requiredByDate));
          if (notes) fd.append("notes", String(notes));
          if (forecastData) {
            fd.append("forecast_data", JSON.stringify(forecastData));
          }
          fd.append("replacement_file", replacementFile);

          options.body = fd;
        } else {
          const payload = {
            product_id: productId,
            order_quantity: Number(orderQuantity),
            stock_quantity: stockQuantity !== "" ? Number(stockQuantity) : null,
            target_arrival_date: targetArrivalDate,
            required_by_date: requiredByDate,
            notes: notes || null,
            forecast_data: forecastData || null,
          };
          if (supplierKey) {
            payload.supplier_key = supplierKey;
          }
          if (farmProfileId != null) {
            payload.farm_profile_id = Number(farmProfileId);
            if (farmProductId != null) {
              payload.farm_product_id = Number(farmProductId);
            }
          } else if (supplierId != null) {
            payload.supplier_id = Number(supplierId);
          }
          options.body = payload;
        }

        const res = await request(`${BASE_URL}/create/`, options);
        return res?.data || res;
      } catch (err) {
        const msg =
          err?.data?.message || err?.message || "Failed to submit request order.";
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
    fetchFarmerInventoryProducts,
    fetchDemandForecast,
    submitRequestOrder,
    loading,
    forecastLoading,
    error,
    forecastError,
  };
}

