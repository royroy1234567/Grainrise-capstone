import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2 } from "lucide-react";

/**
 * GRAINRISE Global Logout Confirmation Modal
 *
 * Requirements:
 * - Clean, centered modal styling with existing overlay & backdrop-blur.
 * - Message: "Are you sure you want to log out?"
 * - Buttons:
 *     Bottom-left: Cancel (neutral/outlined) -> Closes modal, retains session
 *     Bottom-right: Yes (red) -> Executes confirmed logout & cross-tab sync
 * - Prevent duplicate submissions (isSubmitting / loading state)
 * - Do not allow outside-click dismissal
 * - Unified across all GRAINRISE account roles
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
      {/* Modal Dialog Card - Compact, balanced padding, outside clicks do NOT dismiss */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="logout-dialog-message"
        className="relative w-full max-w-[360px] sm:max-w-[380px] overflow-hidden rounded-[22px] border border-slate-200/90 bg-white p-6 shadow-[0_20px_60px_rgba(15,23,42,0.28)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* MESSAGE: Horizontally centered with balanced spacing */}
        <div className="mb-6 text-center">
          <p
            id="logout-dialog-message"
            className="text-[17px] sm:text-lg font-bold text-slate-900 leading-snug tracking-tight"
          >
            Are you sure you want to log out?
          </p>
        </div>

        {/* ACTION BUTTONS: 2-column layout, equal width & height occupying available width */}
        <div className="grid grid-cols-2 gap-3 w-full">
          {/* Bottom-left: Cancel (neutral/outlined) */}
          <button
            type="button"
            onClick={handleDismiss}
            disabled={isSubmitting}
            className="w-full flex items-center justify-center h-11 sm:h-12 px-4 rounded-xl border border-slate-300 bg-white text-sm sm:text-base font-semibold text-slate-700 hover:bg-slate-50 active:bg-slate-100 transition-all shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>

          {/* Bottom-right: Yes (red) */}
          <button
            type="button"
            onClick={handleConfirmedLogout}
            disabled={isSubmitting}
            className="w-full flex items-center justify-center gap-2 h-11 sm:h-12 px-4 rounded-xl bg-red-600 hover:bg-red-700 active:bg-red-800 text-sm sm:text-base font-bold text-white transition-all shadow-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span className="text-sm">Logging out...</span>
              </>
            ) : (
              <span>Yes</span>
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
