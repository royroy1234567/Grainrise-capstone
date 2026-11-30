import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, LogOut } from "lucide-react";

/**
 * GRAINRISE Global Logout Confirmation Modal
 *
 * Shared logout confirmation for all GrainRise account roles.
 */
export default function LogoutConfirmModal({
  isOpen = false,
  onClose,
  onConfirm,
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reset submitting state whenever modal opens or closes
  useEffect(() => {
    if (isOpen) {
      setIsSubmitting(false);
    }
  }, [isOpen]);

  // Lock body scroll while modal is active
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleDismiss = () => {
    if (isSubmitting) return;
    onClose?.();
  };

  const handleConfirmedLogout = async (e) => {
    if (e) e.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    try {
      if (onConfirm) {
        await onConfirm();
      }
    } catch (err) {
      console.error("Error during confirmed logout:", err);
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[3px] animate-page-fade select-none"
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="logout-dialog-message"
        className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-emerald-100 bg-white p-6 shadow-[0_20px_60px_rgba(15,23,42,0.24)] dark:border-[#234b31] dark:bg-[#101d16]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-6 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400">
            <LogOut size={19} />
          </div>
          <div>
            <h2
              id="logout-dialog-message"
              className="text-lg font-bold leading-snug tracking-tight text-slate-900 dark:text-gray-100"
            >
              Log out?
            </h2>
            <p className="mt-1 text-sm leading-5 text-slate-500 dark:text-gray-400">
              You'll need to sign in again to access your account.
            </p>
          </div>
        </div>

        <div className="grid w-full grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleDismiss}
            disabled={isSubmitting}
            className="flex h-11 w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#355443] dark:bg-[#16241b] dark:text-gray-200 dark:hover:bg-[#1d3024] dark:focus-visible:ring-[#234b31]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmedLogout}
            disabled={isSubmitting}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-red-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-100 disabled:cursor-not-allowed disabled:opacity-60 dark:focus-visible:ring-red-900/50"
          >
            {isSubmitting ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>Logging out...</span>
              </>
            ) : (
              <span>Log out</span>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export const openLogoutModal = () => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("grainrise_open_logout_modal"));
  }
};

export const GlobalLogoutModal = () => {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const handleOpen = () => setIsOpen(true);
    window.addEventListener("grainrise_open_logout_modal", handleOpen);
    return () => {
      window.removeEventListener("grainrise_open_logout_modal", handleOpen);
    };
  }, []);

  const handleClose = () => {
    setIsOpen(false);
  };

  const handleConfirm = () => {
    setIsOpen(false);

    // Read admin state before clearing
    let isAdmin = false;
    try {
      const storedUser = localStorage.getItem("grainrise_user");
      if (storedUser) {
        const u = JSON.parse(storedUser);
        if (u?.role === "admin") isAdmin = true;
      }
    } catch {}

    // Clear credentials and account-specific state
    try {
      localStorage.removeItem("grainrise_token");
      localStorage.removeItem("grainrise_user");
      localStorage.removeItem("access_token");
      sessionStorage.clear();
    } catch {}

    // Synchronize across tabs via BroadcastChannel
    try {
      if (typeof window !== "undefined" && "BroadcastChannel" in window) {
        const channel = new BroadcastChannel("grainrise_auth_channel");
        channel.postMessage({ type: "LOGOUT", timestamp: Date.now() });
        channel.close();
      }
    } catch {}

    // Dispatch global event for local tab
    window.dispatchEvent(new Event("grainrise_logout"));

    // Prevent access to previously authenticated pages using Back/Forward by replacing location
    const targetUrl = isAdmin ? "/admin-login" : "/login";
    window.location.replace(targetUrl);
  };

  return (
    <LogoutConfirmModal
      isOpen={isOpen}
      onClose={handleClose}
      onConfirm={handleConfirm}
    />
  );
};
