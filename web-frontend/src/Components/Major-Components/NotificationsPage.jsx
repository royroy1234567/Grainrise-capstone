import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Bell,
  CheckCheck,
  ChevronRight,
  Inbox,
} from "lucide-react";
import "./NotificationsPage.css";

const isNotificationRead = (item, usesDatabaseNotifications) =>
  usesDatabaseNotifications
    ? Boolean(item?.is_seen || item?.is_read || item?.status === "seen")
    : Boolean(item?.read);

export default function NotificationsPage({
  notifications = [],
  badgeCount = 0,
  usesDatabaseNotifications = false,
  isLoading = false,
  isUpdating = false,
  error = "",
  showMarkAllAsRead = true,
  showSeenFilter = true,
  isOpen = true,
  formatTime,
  onClose,
  onMarkAllAsRead,
  onNotificationView,
}) {
  const [isVisible, setIsVisible] = useState(false);
  const [filter, setFilter] = useState("all");
  useEffect(() => {
    const animationFrame = window.requestAnimationFrame(() => {
      setIsVisible(isOpen);
    });

    return () => window.cancelAnimationFrame(animationFrame);
  }, [isOpen]);

  const unreadNotifications = notifications.filter(
    (item) => !isNotificationRead(item, usesDatabaseNotifications)
  );
  const seenNotifications = notifications.filter(
    (item) => isNotificationRead(item, usesDatabaseNotifications)
  );
  const unseenCount = usesDatabaseNotifications
    ? Math.max(Number(badgeCount || 0), 0)
    : unreadNotifications.length;
  const visibleNotifications =
    filter === "unseen"
      ? unreadNotifications
      : filter === "seen"
        ? seenNotifications
        : notifications;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobile-notifications-title"
      aria-hidden={!isOpen}
      className={`dark-readable-mobile-notifications fixed inset-0 z-[60] flex flex-col bg-[#f7f9fc] text-slate-900 transition-[transform,opacity] duration-300 ease-in-out motion-reduce:duration-0 sm:hidden ${
        isVisible ? "translate-x-0 opacity-100" : "translate-x-full opacity-0"
      }`}
    >
      <header
        className="border-b border-slate-200 bg-white px-4 pb-3"
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
      >
        <div className="flex min-h-12 items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to previous page"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100"
          >
            <ArrowLeft size={21} />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1
                id="mobile-notifications-title"
                className="text-lg font-bold leading-tight text-slate-900"
              >
                Notifications
              </h1>
              {badgeCount > 0 && (
                <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-bold text-red-600">
                  {badgeCount > 99 ? "99+" : badgeCount} new
                </span>
              )}
            </div>
          </div>

          {showMarkAllAsRead && (
            <button
              type="button"
              onClick={onMarkAllAsRead}
              disabled={badgeCount <= 0 || isUpdating}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-emerald-700 transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:text-slate-300"
              aria-label={isUpdating ? "Marking notifications as read" : "Mark all as read"}
              title="Mark all as read"
            >
              <CheckCheck size={19} />
            </button>
          )}
        </div>

        <div className="mt-3 flex gap-2" role="tablist" aria-label="Filter notifications">
          <button
            type="button"
            role="tab"
            aria-selected={filter === "all"}
            onClick={() => setFilter("all")}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              filter === "all"
                ? "bg-[#0B7A2A] text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            All
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === "unseen"}
            onClick={() => setFilter("unseen")}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              filter === "unseen"
                ? "bg-[#0B7A2A] text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Unseen
            {unseenCount > 0 && (
              <span className="ml-1 opacity-90">
                ({unseenCount > 99 ? "99+" : unseenCount})
              </span>
            )}
          </button>
          {showSeenFilter && (
            <button
              type="button"
              role="tab"
              aria-selected={filter === "seen"}
              onClick={() => setFilter("seen")}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                filter === "seen"
                  ? "bg-[#0B7A2A] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Seen
            </button>
          )}
        </div>
      </header>

      <div
        className="flex-1 overflow-y-auto overscroll-contain px-4 py-4"
        style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
      >
        {isLoading && notifications.length === 0 ? (
          <div className="flex min-h-48 flex-col items-center justify-center text-center">
            <div className="mb-3 h-7 w-7 animate-spin rounded-full border-2 border-slate-200 border-t-emerald-700" />
            <p className="text-sm font-medium text-slate-600">
              Loading notifications...
            </p>
          </div>
        ) : visibleNotifications.length > 0 ? (
          <div className="space-y-3">
            {visibleNotifications.map((item, index) => {
              const itemId =
                item?.notification_id || item?.id || `${item?.title || "notification"}-${index}`;
              const isRead = isNotificationRead(item, usesDatabaseNotifications);
              const title =
                item?.notification_title || item?.title || "Notification";
              const description = usesDatabaseNotifications
                ? item?.notification_content || item?.message || item?.content
                : item?.description;
              const time = usesDatabaseNotifications
                ? formatTime?.(item?.created_at)
                : item?.time;

              return (
                <button
                  key={itemId}
                  type="button"
                  onClick={() => onNotificationView?.(item)}
                  disabled={usesDatabaseNotifications && isUpdating}
                  data-read={isRead}
                  className={`dark-readable-mobile-notification-item w-full rounded-2xl border p-4 text-left shadow-sm transition active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 ${
                    isRead
                      ? "border-slate-200 bg-white"
                      : "border-emerald-200 bg-emerald-50/80"
                  }`}
                >
                  <span className="flex items-start gap-3">
                    <span
                      data-read={isRead}
                      className={`dark-readable-mobile-notification-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                        isRead
                          ? "bg-slate-100 text-slate-500"
                          : "bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      <Bell size={18} />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className="flex min-w-0 items-start gap-2">
                          {!isRead && (
                            <span
                              className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-600"
                              aria-label="Unread"
                            />
                          )}
                          <span className="text-sm font-bold leading-5 text-slate-900">
                            {title}
                          </span>
                        </span>
                        {time && (
                          <span className="shrink-0 pt-0.5 text-xs text-slate-500">
                            {time}
                          </span>
                        )}
                      </span>

                      <span className="mt-1.5 block text-sm leading-5 text-slate-600">
                        {description || "No additional details."}
                      </span>

                      {item?.seen_by_name && (
                        <span className="mt-2 block text-xs font-medium text-emerald-700">
                          Seen by {item.seen_by_name}
                        </span>
                      )}

                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-emerald-800">
                        {usesDatabaseNotifications
                          ? "View notification"
                          : item?.actionLabel || "View Stock"}
                        <ChevronRight size={14} />
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="dark-readable-mobile-empty flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <Inbox size={25} />
            </span>
            <h2 className="mt-4 text-base font-bold text-slate-800">
              {filter === "unseen"
                ? "You're all caught up"
                : filter === "seen"
                  ? "No seen notifications yet"
                  : "No notifications yet"}
            </h2>
            <p className="mt-1 max-w-xs text-sm leading-5 text-slate-500">
              {filter === "unseen"
                ? "You don't have any unseen notifications."
                : filter === "seen"
                  ? "Notifications you view will appear here."
                  : "New updates and activity will show up here."}
            </p>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}

        {isUpdating && (
          <p className="mt-3 text-center text-xs font-medium text-slate-500">
            Updating notifications...
          </p>
        )}
      </div>
    </div>
  );
}
