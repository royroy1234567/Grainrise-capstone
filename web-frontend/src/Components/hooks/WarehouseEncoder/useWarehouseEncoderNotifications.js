import { useCallback, useEffect, useState } from "react";
import useApi from "../useApi";

const BASE_URL = "/warehouse/encoder/notifications";

const ALLOWED_PREFIXES = [
  "/warehouse-encoder/dashboard",
  "/warehouse-encoder/stock",
  "/warehouse-encoder/orders",
  "/warehouse-encoder/requests",
  "/warehouse-encoder/profile",
];

function resolveAuthorizedActionUrl(rawUrl) {
  const candidate = String(rawUrl || "").trim();
  if (candidate.startsWith("/") && !candidate.startsWith("//")) {
    const pathOnly = candidate.split("?")[0];
    if (
      ALLOWED_PREFIXES.some(
        (prefix) => pathOnly === prefix || pathOnly.startsWith(`${prefix}/`)
      )
    ) {
      return candidate;
    }
  }
  return "/warehouse-encoder/stock";
}

const useWarehouseEncoderNotifications = ({ enabled = true } = {}) => {
  const { request } = useApi();

  const [notifications, setNotifications] = useState([]);
  const [unseenCount, setUnseenCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState("");

  // =========================================================
  // LOAD NOTIFICATIONS (optional status: 'all' | 'seen' | 'unseen')
  // =========================================================
  const loadNotifications = useCallback(
    async ({ limit = 50, offset = 0, status = "" } = {}) => {
      if (!enabled) {
        setNotifications([]);
        setUnseenCount(0);
        return [];
      }

      setIsLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          limit: String(limit),
          offset: String(offset),
        });
        const cleanStatus = String(status || "").trim().toLowerCase();
        if (cleanStatus === "seen" || cleanStatus === "unseen") {
          params.set("status", cleanStatus);
        }

        const response = await request(`${BASE_URL}/?${params.toString()}`, {
          method: "GET",
          throwOnError: true,
        });

        const items = Array.isArray(response?.notifications)
          ? response.notifications
          : [];
        const count = Number(response?.unseen_count || 0);

        setNotifications(items);
        setUnseenCount(count);
        return items;
      } catch (err) {
        const message =
          err?.data?.message ||
          err?.message ||
          "Unable to load notifications.";
        setError(message);
        return [];
      } finally {
        setIsLoading(false);
      }
    },
    [enabled, request]
  );

  // =========================================================
  // REFRESH NOTIFICATIONS
  // =========================================================
  const refreshNotifications = useCallback(
    async (options) => loadNotifications(options),
    [loadNotifications]
  );

  // =========================================================
  // LOAD UNSEEN COUNT
  // =========================================================
  const loadUnseenCount = useCallback(async () => {
    if (!enabled) {
      setUnseenCount(0);
      return 0;
    }

    try {
      const response = await request(`${BASE_URL}/?limit=1`, {
        method: "GET",
        throwOnError: true,
      });
      const count = Number(response?.unseen_count || 0);
      setUnseenCount(count);
      return count;
    } catch {
      return 0;
    }
  }, [enabled, request]);

  // =========================================================
  // INITIAL LOAD
  // =========================================================
  useEffect(() => {
    if (!enabled) {
      setNotifications([]);
      setUnseenCount(0);
      return;
    }
    loadNotifications().catch(() => {});
  }, [enabled, loadNotifications]);

  // =========================================================
  // MARK INDIVIDUAL NOTIFICATION AS SEEN
  // =========================================================
  const markAsSeen = useCallback(
    async (notificationId) => {
      if (!enabled || !notificationId) {
        return null;
      }

      setIsUpdating(true);
      setError("");

      try {
        const response = await request(`${BASE_URL}/${notificationId}/seen/`, {
          method: "POST",
          body: {},
          throwOnError: true,
        });

        const updatedNotification = response?.notification || null;

        setNotifications((current) =>
          current.map((item) => {
            const currentId = item?.notification_id || item?.id;
            if (String(currentId) !== String(notificationId)) {
              return item;
            }
            return (
              updatedNotification || {
                ...item,
                status: "seen",
                is_seen: true,
                is_read: true,
              }
            );
          })
        );

        if (response?.unseen_count !== undefined) {
          setUnseenCount(Number(response.unseen_count));
        } else {
          setUnseenCount((prev) => Math.max(0, prev - 1));
        }

        return response;
      } catch (err) {
        const message =
          err?.data?.message ||
          err?.message ||
          "Unable to mark notification as seen.";
        setError(message);
        throw err;
      } finally {
        setIsUpdating(false);
      }
    },
    [enabled, request]
  );

  // =========================================================
  // OPEN NOTIFICATION (preserve original seen_by/seen_at if already seen)
  // =========================================================
  const openNotification = useCallback(
    async (item) => {
      const notificationId = item?.notification_id || item?.id;
      const targetPath = resolveAuthorizedActionUrl(item?.action_url);

      if (!notificationId) {
        return { targetPath };
      }

      const isUnseen = item?.status === "unseen" || !item?.is_seen;
      if (isUnseen) {
        try {
          const res = await markAsSeen(notificationId);
          const updatedTarget = res?.notification?.action_url
            ? resolveAuthorizedActionUrl(res.notification.action_url)
            : targetPath;
          return { targetPath: updatedTarget };
        } catch {
          // Proceed to authorized destination even if mark-seen request fails
        }
      }

      return { targetPath };
    },
    [markAsSeen]
  );

  return {
    notifications,
    unseenCount,
    unreadCount: unseenCount,
    isLoading,
    isUpdating,
    error,
    loadNotifications,
    refreshNotifications,
    loadUnseenCount,
    markAsSeen,
    markAsRead: markAsSeen,
    openNotification,
  };
};

export default useWarehouseEncoderNotifications;
