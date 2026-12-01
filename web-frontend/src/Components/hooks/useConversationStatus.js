import { useCallback, useEffect, useRef, useState } from "react";

const RAW_BASE =
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_API_URL ||
  (typeof window !== "undefined" &&
  (window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1")
    ? "http://127.0.0.1:8000"
    : "");

const NORMALIZED_HOST = String(RAW_BASE || "")
  .trim()
  .replace(/\/+$/, "")
  .replace(/\/api$/i, "");
const API_PREFIX = `${NORMALIZED_HOST}/api`;

const DEFAULT_STATUS = {
  is_muted: false,
  mute_duration_minutes: null,
  mute_expires_at: null,
  is_blocked_by_me: false,
  is_blocked_by_other: false,
  is_blocked: false,
  can_send: true,
  can_mute: true,
  can_unmute: false,
  can_block: true,
  can_unblock: false,
};

export const STATUS_TOAST_EVENT = "grainrise:messages-status-toast";

const ACTION_TOAST_COPY = {
  mute: {
    successTitle: "Conversation Muted",
    successMessage: "Conversation muted successfully.",
    errorTitle: "Mute Failed",
    errorMessage: "Failed to mute conversation. Please try again.",
  },
  unmute: {
    successTitle: "Conversation Unmuted",
    successMessage: "Conversation unmuted successfully.",
    errorTitle: "Unmute Failed",
    errorMessage: "Failed to unmute conversation. Please try again.",
  },
  block: {
    successTitle: "User Blocked",
    successMessage: "User blocked successfully.",
    errorTitle: "Block Failed",
    errorMessage: "Failed to block user. Please try again.",
  },
  unblock: {
    successTitle: "User Unblocked",
    successMessage: "User unblocked successfully.",
    errorTitle: "Unblock Failed",
    errorMessage: "Failed to unblock user. Please try again.",
  },
};

let toastSeq = 0;

function formatActionErrorMessage(actionKey, err) {
  const base =
    ACTION_TOAST_COPY[actionKey]?.errorMessage ||
    "Failed to update conversation status. Please try again.";
  const rawDetail = String(err?.message || "").trim();
  if (
    !rawDetail ||
    rawDetail === base ||
    /^Request failed \(\d+\)$/i.test(rawDetail) ||
    /^Failed to fetch$/i.test(rawDetail) ||
    /^NetworkError/i.test(rawDetail)
  ) {
    return base;
  }
  return `${base}\n${rawDetail}`;
}

function emitStatusToast({ type, title, message }) {
  if (typeof window === "undefined") return;
  toastSeq += 1;
  window.dispatchEvent(
    new CustomEvent(STATUS_TOAST_EVENT, {
      detail: {
        eventId: `ms-toast-${Date.now()}-${toastSeq}`,
        type,
        title,
        message,
      },
    })
  );
}

function getAuthToken() {
  if (typeof window === "undefined") return "";
  return (
    localStorage.getItem("grainrise_token") ||
    localStorage.getItem("access_token") ||
    ""
  );
}

async function statusApiRequest(endpoint, { method = "GET", body = null } = {}) {
  const token = getAuthToken();
  const headers = {
    Accept: "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  if (body !== null) {
    headers["Content-Type"] = "application/json";
  }

  const normalizedEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const res = await fetch(`${API_PREFIX}${normalizedEndpoint}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });

  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.toLowerCase().includes("application/json");
  const data = isJson ? await res.json().catch(() => ({})) : {};

  if (!res.ok || data?.success === false) {
    let message = data?.message || data?.detail;
    if (!message) {
      if (res.status === 404 && !isJson) {
        message =
          "Conversation status endpoint not found (404). Please ensure the backend server has been restarted with the latest routes.";
      } else {
        message = `Request failed (${res.status})`;
      }
    }
    const err = new Error(message);
    err.status = res.status;
    err.code = data?.code || (res.status === 404 && !isJson ? "ROUTE_NOT_FOUND" : undefined);
    throw err;
  }
  return data;
}

/**
 * Shared hook for managing `messages_status` (Mute/Unmute and Block/Unblock)
 * across all 7 GrainRise Messages interfaces.
 */
export default function useConversationStatus({
  participantType = null,
  participantId = null,
  threadId = null,
  branchId = null,
  enabled = true,
  onStatusChange = null,
} = {}) {
  const [status, setStatus] = useState(DEFAULT_STATUS);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const inFlightRef = useRef(false);

  const onStatusChangeRef = useRef(onStatusChange);
  onStatusChangeRef.current = onStatusChange;

  const hasTarget = Boolean(
    enabled && (threadId || (participantType && participantId))
  );

  const normalizedThreadId =
    threadId ||
    (participantType && participantId
      ? `${String(participantType).toLowerCase() === "retailer" ? "user" : String(participantType).toLowerCase()}_${participantId}`
      : "");

  const applyStatus = useCallback(
    (nextData) => {
      const merged = {
        ...DEFAULT_STATUS,
        ...(nextData || {}),
      };
      merged.is_blocked = Boolean(
        merged.is_blocked ||
          merged.is_blocked_by_me ||
          merged.is_blocked_by_other
      );
      merged.can_send = !merged.is_blocked;
      merged.can_mute = !merged.is_blocked;
      merged.can_unmute = !merged.is_blocked && Boolean(merged.is_muted);
      merged.can_block = !merged.is_blocked;
      merged.can_unblock = Boolean(merged.is_blocked_by_me);
      setStatus(merged);
      if (onStatusChangeRef.current) {
        onStatusChangeRef.current(merged, normalizedThreadId);
      }
      return merged;
    },
    [normalizedThreadId]
  );

  const buildPayload = useCallback(
    (extra = {}) => {
      const payload = { ...extra };
      if (threadId) payload.thread_id = threadId;
      if (participantType) payload.participant_type = participantType;
      if (participantId !== null && participantId !== undefined && participantId !== "") {
        payload.participant_id = participantId;
      }
      if (branchId !== null && branchId !== undefined && branchId !== "") {
        payload.branch_id = branchId;
      }
      return payload;
    },
    [threadId, participantType, participantId, branchId]
  );

  const refresh = useCallback(async () => {
    if (!hasTarget) {
      setStatus(DEFAULT_STATUS);
      setError("");
      return null;
    }

    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (threadId) qs.set("thread_id", String(threadId));
      if (participantType) qs.set("participant_type", String(participantType));
      if (participantId !== null && participantId !== undefined && participantId !== "") {
        qs.set("participant_id", String(participantId));
      }
      if (branchId !== null && branchId !== undefined && branchId !== "") {
        qs.set("branch_id", String(branchId));
      }
      const res = await statusApiRequest(`/messages/status/?${qs.toString()}`);
      return applyStatus(res?.data);
    } catch (err) {
      setError(err?.message || "Failed to load conversation status.");
      return null;
    } finally {
      setLoading(false);
    }
  }, [hasTarget, threadId, participantType, participantId, branchId, applyStatus]);

  useEffect(() => {
    setFeedback("");
    setError("");
    if (!hasTarget) {
      setStatus(DEFAULT_STATUS);
      return;
    }
    refresh();
  }, [hasTarget, threadId, participantType, participantId, branchId, refresh]);

  // Listen to real-time WebSocket status changes (instant bidirectional block enforcement)
  useEffect(() => {
    if (!hasTarget || typeof window === "undefined") return undefined;

    const handleRealtimeStatus = (event) => {
      const detail = event?.detail;
      if (!detail) return;
      const evtThreadId = detail.thread_id || "";
      if (
        evtThreadId &&
        normalizedThreadId &&
        evtThreadId !== normalizedThreadId
      ) {
        return;
      }
      if (detail.status && typeof detail.status === "object") {
        applyStatus(detail.status);
      } else if (detail.type === "conversation.blocked") {
        applyStatus({
          ...status,
          is_blocked: true,
          is_blocked_by_me: Boolean(detail.is_blocked_by_me),
          is_blocked_by_other: Boolean(detail.is_blocked_by_other),
          can_send: false,
        });
      } else {
        refresh();
      }
    };

    window.addEventListener(
      "grainrise:conversation-status-changed",
      handleRealtimeStatus
    );
    return () => {
      window.removeEventListener(
        "grainrise:conversation-status-changed",
        handleRealtimeStatus
      );
    };
  }, [hasTarget, normalizedThreadId, applyStatus, refresh, status]);

  // Auto-clear expired mute immediately on the client timer too
  useEffect(() => {
    if (!status.is_muted || !status.mute_expires_at) return undefined;
    const expiryMs = new Date(status.mute_expires_at).getTime();
    if (Number.isNaN(expiryMs)) return undefined;

    const delay = expiryMs - Date.now();
    if (delay <= 0) {
      applyStatus({
        ...status,
        is_muted: false,
        mute_duration_minutes: null,
        mute_expires_at: null,
      });
      return undefined;
    }

    // Cap setTimeout to 24h to avoid 32-bit overflow
    const safeDelay = Math.min(delay + 500, 24 * 60 * 60 * 1000);
    const timer = setTimeout(() => {
      refresh();
    }, safeDelay);
    return () => clearTimeout(timer);
  }, [status, applyStatus, refresh]);

  const mute = useCallback(
    async (durationMinutes) => {
      if (!hasTarget || inFlightRef.current) return false;
      if (status.is_blocked) {
        const msg = `${ACTION_TOAST_COPY.mute.errorMessage}\nCannot mute notifications while this conversation is blocked.`;
        setError("Cannot mute notifications while this conversation is blocked.");
        emitStatusToast({
          type: "error",
          title: ACTION_TOAST_COPY.mute.errorTitle,
          message: msg,
        });
        return false;
      }
      const mins = Number(durationMinutes);
      if (!Number.isInteger(mins) || mins <= 0) {
        const validationMsg = "Please enter a positive whole number of minutes.";
        setError(validationMsg);
        emitStatusToast({
          type: "error",
          title: ACTION_TOAST_COPY.mute.errorTitle,
          message: `${ACTION_TOAST_COPY.mute.errorMessage}\n${validationMsg}`,
        });
        return false;
      }
      inFlightRef.current = true;
      setActionLoading(true);
      setError("");
      setFeedback("");
      try {
        const res = await statusApiRequest("/messages/status/mute/", {
          method: "POST",
          body: buildPayload({ duration_minutes: mins }),
        });
        applyStatus(res?.data);
        setFeedback(ACTION_TOAST_COPY.mute.successMessage);
        emitStatusToast({
          type: "success",
          title: ACTION_TOAST_COPY.mute.successTitle,
          message: ACTION_TOAST_COPY.mute.successMessage,
        });
        return true;
      } catch (err) {
        const errMsg = formatActionErrorMessage("mute", err);
        setError(err?.message || ACTION_TOAST_COPY.mute.errorMessage);
        emitStatusToast({
          type: "error",
          title: ACTION_TOAST_COPY.mute.errorTitle,
          message: errMsg,
        });
        if (err?.code === "CONVERSATION_BLOCKED" || err?.code === "CONVERSATION_ALREADY_BLOCKED") {
          refresh();
        }
        return false;
      } finally {
        inFlightRef.current = false;
        setActionLoading(false);
      }
    },
    [hasTarget, status.is_blocked, buildPayload, applyStatus, refresh]
  );

  const unmute = useCallback(async () => {
    if (!hasTarget || inFlightRef.current) return false;
    if (status.is_blocked) {
      const msg = `${ACTION_TOAST_COPY.unmute.errorMessage}\nCannot unmute notifications while this conversation is blocked.`;
      setError("Cannot unmute notifications while this conversation is blocked.");
      emitStatusToast({
        type: "error",
        title: ACTION_TOAST_COPY.unmute.errorTitle,
        message: msg,
      });
      return false;
    }
    inFlightRef.current = true;
    setActionLoading(true);
    setError("");
    setFeedback("");
    try {
      const res = await statusApiRequest("/messages/status/unmute/", {
        method: "POST",
        body: buildPayload(),
      });
      applyStatus(res?.data);
      setFeedback(ACTION_TOAST_COPY.unmute.successMessage);
      emitStatusToast({
        type: "success",
        title: ACTION_TOAST_COPY.unmute.successTitle,
        message: ACTION_TOAST_COPY.unmute.successMessage,
      });
      return true;
    } catch (err) {
      const errMsg = formatActionErrorMessage("unmute", err);
      setError(err?.message || ACTION_TOAST_COPY.unmute.errorMessage);
      emitStatusToast({
        type: "error",
        title: ACTION_TOAST_COPY.unmute.errorTitle,
        message: errMsg,
      });
      if (err?.code === "CONVERSATION_BLOCKED" || err?.code === "CONVERSATION_ALREADY_BLOCKED") {
        refresh();
      }
      return false;
    } finally {
      inFlightRef.current = false;
      setActionLoading(false);
    }
  }, [hasTarget, status.is_blocked, buildPayload, applyStatus, refresh]);

  const block = useCallback(async () => {
    if (!hasTarget || inFlightRef.current) return false;
    if (status.is_blocked) {
      const msg = `${ACTION_TOAST_COPY.block.errorMessage}\nThis conversation is already blocked.`;
      setError("This conversation is already blocked.");
      emitStatusToast({
        type: "error",
        title: ACTION_TOAST_COPY.block.errorTitle,
        message: msg,
      });
      return false;
    }
    inFlightRef.current = true;
    setActionLoading(true);
    setError("");
    setFeedback("");
    try {
      const res = await statusApiRequest("/messages/status/block/", {
        method: "POST",
        body: buildPayload(),
      });
      applyStatus(res?.data);
      setFeedback(ACTION_TOAST_COPY.block.successMessage);
      emitStatusToast({
        type: "success",
        title: ACTION_TOAST_COPY.block.successTitle,
        message: ACTION_TOAST_COPY.block.successMessage,
      });
      return true;
    } catch (err) {
      const errMsg = formatActionErrorMessage("block", err);
      setError(err?.message || ACTION_TOAST_COPY.block.errorMessage);
      emitStatusToast({
        type: "error",
        title: ACTION_TOAST_COPY.block.errorTitle,
        message: errMsg,
      });
      if (err?.code === "CONVERSATION_BLOCKED" || err?.code === "CONVERSATION_ALREADY_BLOCKED") {
        refresh();
      }
      return false;
    } finally {
      inFlightRef.current = false;
      setActionLoading(false);
    }
  }, [hasTarget, status.is_blocked, buildPayload, applyStatus, refresh]);

  const unblock = useCallback(async () => {
    if (!hasTarget || inFlightRef.current) return false;
    if (!status.is_blocked_by_me) {
      const msg = `${ACTION_TOAST_COPY.unblock.errorMessage}\nYou cannot remove a block created by another participant.`;
      setError("You cannot remove a block created by another participant.");
      emitStatusToast({
        type: "error",
        title: ACTION_TOAST_COPY.unblock.errorTitle,
        message: msg,
      });
      return false;
    }
    inFlightRef.current = true;
    setActionLoading(true);
    setError("");
    setFeedback("");
    try {
      const res = await statusApiRequest("/messages/status/unblock/", {
        method: "POST",
        body: buildPayload(),
      });
      applyStatus(res?.data);
      setFeedback(ACTION_TOAST_COPY.unblock.successMessage);
      emitStatusToast({
        type: "success",
        title: ACTION_TOAST_COPY.unblock.successTitle,
        message: ACTION_TOAST_COPY.unblock.successMessage,
      });
      return true;
    } catch (err) {
      const errMsg = formatActionErrorMessage("unblock", err);
      setError(err?.message || ACTION_TOAST_COPY.unblock.errorMessage);
      emitStatusToast({
        type: "error",
        title: ACTION_TOAST_COPY.unblock.errorTitle,
        message: errMsg,
      });
      if (err?.code === "UNBLOCK_NOT_AUTHORIZED" || err?.code === "NOT_BLOCKED") {
        refresh();
      }
      return false;
    } finally {
      inFlightRef.current = false;
      setActionLoading(false);
    }
  }, [hasTarget, status.is_blocked_by_me, buildPayload, applyStatus, refresh]);

  return {
    status,
    loading,
    actionLoading,
    error,
    feedback,
    clearError: () => setError(""),
    clearFeedback: () => setFeedback(""),
    mute,
    unmute,
    block,
    unblock,
    refresh,
  };
}
