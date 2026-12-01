import React, { useEffect, useRef, useState } from "react";
import {
  Ban,
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  Loader2,
  MoreVertical,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import Toast from "../Modals/Toast";
import useToast from "../hooks/useToast";
import { STATUS_TOAST_EVENT } from "../hooks/useConversationStatus";

const processedToastEventIds = new Set();

const MUTE_PRESETS = [
  { label: "15 minutes", minutes: 15 },
  { label: "1 hour", minutes: 60 },
  { label: "8 hours", minutes: 480 },
  { label: "24 hours", minutes: 1440 },
  { label: "7 days", minutes: 10080 },
];

function formatMuteExpiry(isoString) {
  if (!isoString) return "";
  try {
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return "";
    return dt.toLocaleString("en-PH", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

/**
 * Compact header pill indicating an active Mute status (visible to setter only).
 */
export function ConversationMutedBadge({ status, className = "" }) {
  if (!status?.is_muted || status?.is_blocked) return null;
  const until = formatMuteExpiry(status.mute_expires_at);
  return (
    <span
      title={until ? `Muted until ${until}` : "Notifications muted"}
      className={`inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-medium text-amber-800 ${className}`}
    >
      <BellOff className="w-3 h-3 shrink-0" />
      <span>Muted</span>
    </span>
  );
}

/**
 * Thread-list unread/mute indicator:
 * - Unmuted with unread > 0: renders the prominent green notification badge.
 * - Muted: suppresses the green notification alert badge while preserving the
 *   actual unread count in a quiet muted indicator alongside a BellOff icon.
 */
export function ThreadUnreadIndicator({
  unread = 0,
  isMuted = false,
  selected = false,
  className = "",
}) {
  const count = Number(unread || 0);
  if (!isMuted) {
    if (count <= 0 || selected) return null;
    return (
      <span
        className={`flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#0B5D1E] px-1.5 text-[10px] font-bold text-white ${className}`}
      >
        {count > 99 ? "99+" : count}
      </span>
    );
  }

  return (
    <span
      title={
        count > 0
          ? `Notifications muted (${count} unread)`
          : "Notifications muted"
      }
      className={`inline-flex shrink-0 items-center gap-1 text-slate-400 ${className}`}
    >
      <BellOff className="w-3.5 h-3.5 shrink-0 text-amber-600" />
      {count > 0 && !selected && (
        <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-slate-200 px-1 text-[9px] font-semibold text-slate-600">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </span>
  );
}

/**
 * Replaces / overlays the composer area when a conversation is blocked in either direction.
 * Only shows the Unblock button when `status.is_blocked_by_me` is true (setter-only unblock).
 */
export function BlockedConversationBanner({
  status,
  onUnblock,
  loading = false,
  participantName = "this participant",
  className = "",
}) {
  if (!status?.is_blocked) return null;

  const byMe = Boolean(status.is_blocked_by_me);
  const byOther = Boolean(status.is_blocked_by_other);

  let title = "Conversation blocked";
  let description = "You can no longer send messages to this conversation.";
  if (byMe && byOther) {
    title = "Both participants have blocked this conversation";
    description =
      "Messaging is disabled. Unblocking removes your block only; messaging will remain disabled until the other participant also unblocks.";
  } else if (byMe) {
    title = `You blocked ${participantName}`;
    description =
      "You cannot send or receive new messages while blocked. Previous messages remain preserved.";
  } else if (byOther) {
    title = "Messaging unavailable";
    description =
      "You can no longer send messages to this conversation. Previous messages remain preserved.";
  }

  return (
    <div
      role="status"
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-red-900 ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-red-900">{title}</p>
          <p className="text-xs text-red-700 mt-0.5 leading-relaxed">
            {description}
          </p>
        </div>
      </div>

      {byMe && typeof onUnblock === "function" && (
        <button
          type="button"
          onClick={onUnblock}
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white border border-red-300 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors disabled:opacity-50 shrink-0"
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5" />
          )}
          <span>Unblock</span>
        </button>
      )}
    </div>
  );
}

/**
 * Shared Conversation Settings Menu (Mute/Unmute & Block/Unblock)
 * designed to sit unobtrusively inside every GrainRise chat header.
 */
export default function ConversationSettingsMenu({
  status,
  actionLoading = false,
  error = "",
  onMute,
  onUnmute,
  onBlock,
  onUnblock,
  participantName = "this participant",
  buttonClassName = "",
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("menu"); // "menu" | "mute" | "confirm-block"
  const [customMinutes, setCustomMinutes] = useState("");
  const [localError, setLocalError] = useState("");
  const containerRef = useRef(null);
  const { toasts, showToast, removeToast } = useToast();

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const handleStatusToast = (event) => {
      const detail = event?.detail;
      if (!detail || !detail.message) return;

      if (detail.eventId) {
        if (processedToastEventIds.has(detail.eventId)) return;
        processedToastEventIds.add(detail.eventId);
        if (processedToastEventIds.size > 30) {
          const oldest = processedToastEventIds.values().next().value;
          processedToastEventIds.delete(oldest);
        }
      }

      showToast({
        type: detail.type || "info",
        title: detail.title,
        message: detail.message,
        duration: 4000,
      });
    };

    window.addEventListener(STATUS_TOAST_EVENT, handleStatusToast);
    return () => {
      window.removeEventListener(STATUS_TOAST_EVENT, handleStatusToast);
    };
  }, [showToast]);

  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
        setMode("menu");
        setLocalError("");
      }
    };
    const handleEsc = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        setMode("menu");
        setLocalError("");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  const closeAll = () => {
    setOpen(false);
    setMode("menu");
    setCustomMinutes("");
    setLocalError("");
  };

  const handleMuteSelect = async (minutes) => {
    setLocalError("");
    const ok = await onMute?.(minutes);
    if (ok) closeAll();
  };

  const handleCustomMuteSubmit = async (e) => {
    e.preventDefault();
    const parsed = Number(customMinutes);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      setLocalError("Enter a positive whole number of minutes (e.g., 30).");
      return;
    }
    if (parsed > 525600) {
      setLocalError("Duration cannot exceed 525,600 minutes (1 year).");
      return;
    }
    await handleMuteSelect(parsed);
  };

  const handleUnmute = async () => {
    setLocalError("");
    const ok = await onUnmute?.();
    if (ok) closeAll();
  };

  const handleConfirmBlock = async () => {
    setLocalError("");
    const ok = await onBlock?.();
    if (ok) closeAll();
  };

  const handleUnblock = async () => {
    setLocalError("");
    const ok = await onUnblock?.();
    if (ok) closeAll();
  };

  const isBlocked = Boolean(
    status?.is_blocked || status?.is_blocked_by_me || status?.is_blocked_by_other
  );
  const isBlockedByMe = Boolean(status?.is_blocked_by_me);

  // Immediately close any stale open menu/dialog if the conversation becomes blocked
  useEffect(() => {
    if (isBlocked) {
      setMode("menu");
      setCustomMinutes("");
      setLocalError("");
      if (!isBlockedByMe) {
        setOpen(false);
      }
    }
  }, [isBlocked, isBlockedByMe]);

  const muteUntilLabel = formatMuteExpiry(status?.mute_expires_at);

  // Blocked participant (who did NOT create a block) has NO conversation settings actions.
  // Keep Toast portal mounted so notifications remain visible.
  if (isBlocked && !isBlockedByMe) {
    return toasts.length > 0 ? (
      <Toast toasts={toasts} removeToast={removeToast} />
    ) : null;
  }

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          setMode("menu");
          setLocalError("");
        }}
        title="Conversation settings"
        aria-label="Conversation settings"
        aria-expanded={open}
        className={
          buttonClassName ||
          "p-2 rounded-lg text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition-colors"
        }
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-1.5 w-72 rounded-xl border border-gray-200 bg-white shadow-xl z-50 overflow-hidden text-left"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-gray-100 bg-gray-50/70">
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-600">
              {!isBlocked && mode === "mute"
                ? "Mute Notifications"
                : !isBlocked && mode === "confirm-block"
                  ? "Confirm Block"
                  : "Conversation Settings"}
            </span>
            <button
              type="button"
              onClick={closeAll}
              aria-label="Close settings menu"
              className="p-1 rounded-md text-gray-400 hover:text-gray-700 hover:bg-gray-200/60"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {(localError || error) && (
            <div className="mx-3 mt-2.5 rounded-lg bg-red-50 border border-red-200 px-2.5 py-2 text-xs text-red-700">
              {localError || error}
            </div>
          )}

          {/* Blocked state: Blocker sees ONLY read-only status + Unblock */}
          {isBlocked && isBlockedByMe && (
            <div className="p-2.5 space-y-2">
              <div className="rounded-lg bg-red-50/80 border border-red-200/80 p-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-red-900">
                  <ShieldAlert className="w-3.5 h-3.5 text-red-600 shrink-0" />
                  <span>Conversation blocked</span>
                </div>
                <p className="text-[11px] text-red-700 mt-0.5 leading-relaxed">
                  {status?.is_blocked_by_other
                    ? "Both participants have blocked this conversation. You can only remove your own block."
                    : "Messaging and other settings are disabled while this block is active."}
                </p>
              </div>

              <button
                type="button"
                role="menuitem"
                disabled={actionLoading}
                onClick={handleUnblock}
                className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-emerald-700 hover:bg-emerald-50 transition-colors disabled:opacity-50"
              >
                {actionLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-emerald-800">
                    Unblock {participantName}
                  </p>
                  <p className="text-[11px] text-emerald-600">
                    Remove your block on this conversation
                  </p>
                </div>
              </button>
            </div>
          )}

          {/* Normal Main Menu (when NOT blocked) */}
          {!isBlocked && mode === "menu" && (
            <div className="p-2 space-y-1">
              {status?.is_muted ? (
                <div className="rounded-lg bg-amber-50/70 border border-amber-200/80 p-2.5 mb-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                    <BellOff className="w-3.5 h-3.5 text-amber-600" />
                    <span>Notifications muted</span>
                  </div>
                  {muteUntilLabel && (
                    <p className="text-[11px] text-amber-700 mt-0.5">
                      Until {muteUntilLabel}
                    </p>
                  )}
                  <div className="flex items-center gap-1.5 mt-2">
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={handleUnmute}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-white border border-amber-300 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition-colors disabled:opacity-50"
                    >
                      {actionLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Bell className="w-3.5 h-3.5" />
                      )}
                      <span>Unmute</span>
                    </button>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => setMode("mute")}
                      className="inline-flex items-center justify-center rounded-md px-2 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 transition-colors"
                    >
                      Change
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  disabled={actionLoading}
                  onClick={() => setMode("mute")}
                  className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors disabled:opacity-50"
                >
                  <BellOff className="w-4 h-4 text-amber-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-gray-800">
                      Mute notifications
                    </p>
                    <p className="text-[11px] text-gray-500">
                      Silence alerts while still receiving messages
                    </p>
                  </div>
                </button>
              )}

              <div className="border-t border-gray-100 my-1" />

              <button
                type="button"
                role="menuitem"
                disabled={actionLoading}
                onClick={() => setMode("confirm-block")}
                  className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                >
                  <Ban className="w-4 h-4 text-red-600 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-red-700">
                    Block {participantName}
                  </p>
                  <p className="text-[11px] text-red-500">
                    Stop new messages from both sides
                  </p>
                </div>
              </button>
            </div>
          )}

          {/* Mute Duration Selector (only when NOT blocked) */}
          {!isBlocked && mode === "mute" && (
            <div className="p-3 space-y-2.5">
              <p className="text-xs text-gray-600">
                Choose how long to silence notifications for this conversation:
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {MUTE_PRESETS.map((preset) => (
                  <button
                    key={preset.minutes}
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleMuteSelect(preset.minutes)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-amber-50 hover:border-amber-300 hover:text-amber-900 transition-colors disabled:opacity-50"
                  >
                    <Clock className="w-3 h-3 text-gray-400" />
                    <span>{preset.label}</span>
                  </button>
                ))}
              </div>

              <form onSubmit={handleCustomMuteSubmit} className="pt-2 border-t border-gray-100 space-y-1.5">
                <label className="block text-[11px] font-medium text-gray-600">
                  Custom duration (minutes)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="1"
                    max="525600"
                    step="1"
                    value={customMinutes}
                    onChange={(e) => {
                      setCustomMinutes(e.target.value);
                      setLocalError("");
                    }}
                    placeholder="e.g. 45"
                    className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                  <button
                    type="submit"
                    disabled={actionLoading || !customMinutes}
                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50 shrink-0"
                  >
                    {actionLoading ? "..." : "Mute"}
                  </button>
                </div>
              </form>

              <button
                type="button"
                onClick={() => {
                  setMode("menu");
                  setLocalError("");
                }}
                className="w-full text-center text-xs font-medium text-gray-500 hover:text-gray-800 pt-1"
              >
                Back
              </button>
            </div>
          )}

          {/* Block Confirmation (only when NOT blocked) */}
          {!isBlocked && mode === "confirm-block" && (
            <div className="p-3.5 space-y-3">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-gray-900">
                    Block {participantName}?
                  </p>
                  <p className="text-[11px] text-gray-600 mt-1 leading-relaxed">
                    Neither you nor {participantName} will be able to send new
                    messages in this conversation. Your previous messages will
                    remain visible.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => {
                    setMode("menu");
                    setLocalError("");
                  }}
                  className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={handleConfirmBlock}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {actionLoading && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>Confirm Block</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {toasts.length > 0 && <Toast toasts={toasts} removeToast={removeToast} />}
    </div>
  );
}
