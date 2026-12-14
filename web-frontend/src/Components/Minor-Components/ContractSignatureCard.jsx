import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, FileSignature, ImageOff, Lock } from "lucide-react";
import {
  deriveSignatureStatus,
  resolveContractMediaUrl,
} from "../../utils/contractPdfGenerator";

function formatSignedAt(value) {
  if (!value) {
    return "—";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return new Intl.DateTimeFormat("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

/**
 * Consistent electronic signature display card for both Farmer and Miller views.
 * - Authentic handwritten signatures are blurred/hidden by default.
 * - Independent accessible Eye/EyeOff button reveals or hides only this signature.
 * - Resets to blurred whenever `resetKey` or `signatureUrl` changes.
 * - Never renders broken browser image icons or raw alt text; renders a neutral
 *   placeholder when a signature image is unavailable or fails to load.
 */
export default function ContractSignatureCard({
  label = "Electronic Signature",
  partyName = "",
  signatureUrl = "",
  signatureStatus = "",
  signedAt = null,
  resetKey = "",
  notSignedLabel = "Not Signed",
  notSignedHint = "No handwritten signature recorded.",
  unavailableHint = "Original handwritten signature image is not available.",
}) {
  const resolvedUrl = resolveContractMediaUrl(signatureUrl);
  const initialStatus = deriveSignatureStatus(signatureStatus, resolvedUrl);
  const imgRef = useRef(null);

  const [isRevealed, setIsRevealed] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [hasLoadError, setHasLoadError] = useState(false);

  // Always reset privacy visibility to blurred/hidden on contract switch, modal close/reopen, or URL change
  useEffect(() => {
    setIsRevealed(false);
  }, [resetKey, resolvedUrl, initialStatus]);

  // Only reset image load state when the URL/status itself changes; if the browser already
  // cached the image synchronously (`complete && naturalWidth > 0`), mark it loaded immediately
  // so reopening a contract never gets stuck on "Loading signature...".
  useEffect(() => {
    setHasLoadError(false);
    const img = imgRef.current;
    if (resolvedUrl && img && img.complete && img.naturalWidth > 0) {
      setImageLoaded(true);
    } else {
      setImageLoaded(false);
    }
  }, [resolvedUrl, initialStatus]);

  const handleToggleReveal = () => {
    setIsRevealed((prev) => {
      const next = !prev;
      if (next) {
        const img = imgRef.current;
        if (img && img.complete && img.naturalWidth > 0) {
          setImageLoaded(true);
        }
      }
      return next;
    });
  };

  const effectiveStatus =
    initialStatus === "signed" && (!resolvedUrl || hasLoadError)
      ? "unavailable"
      : initialStatus;

  const canRevealImage = effectiveStatus === "signed" && Boolean(resolvedUrl);
  const isUnblurredVisible = canRevealImage && isRevealed && imageLoaded;

  const badgeConfig =
    effectiveStatus === "signed"
      ? {
          text: "Signed",
          className:
            "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300",
        }
      : effectiveStatus === "unavailable"
        ? {
            text: "Signature unavailable",
            className:
              "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300",
          }
        : {
            text: notSignedLabel,
            className:
              "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
          };

  const toggleLabel = isRevealed ? `Hide ${label}` : `Reveal ${label}`;

  return (
    <div
      className="
        flex flex-col justify-between
        rounded-xl border border-slate-200 bg-slate-50/80 p-3.5
        dark:border-slate-700 dark:bg-slate-800/60
      "
    >
      {/* Header row */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-400">
            {label}
          </p>
          {partyName && (
            <p className="mt-0.5 truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
              {partyName}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeConfig.className}`}
          >
            {badgeConfig.text}
          </span>

          {canRevealImage && (
            <button
              type="button"
              onClick={handleToggleReveal}
              aria-label={toggleLabel}
              aria-pressed={isRevealed}
              title={toggleLabel}
              className="
                inline-flex h-7 w-7 items-center justify-center rounded-lg
                border border-slate-200 bg-white text-slate-600
                transition hover:border-[#0B5D1E]/40 hover:bg-emerald-50 hover:text-[#0B5D1E]
                focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5D1E] focus-visible:ring-offset-1
                dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300
                dark:hover:border-emerald-500/50 dark:hover:bg-slate-800 dark:hover:text-emerald-300
                cursor-pointer
              "
            >
              {isRevealed ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          )}
        </div>
      </div>

      {/* Signature preview box */}
      <div className="mt-3">
        {canRevealImage ? (
          <div
            className="
              relative flex h-24 w-full items-center justify-center overflow-hidden
              rounded-lg border border-slate-200 bg-white p-2
              dark:border-slate-600
            "
          >
            <img
              ref={imgRef}
              src={resolvedUrl}
              alt={
                isUnblurredVisible
                  ? `${label}${partyName ? ` (${partyName})` : ""}`
                  : ""
              }
              aria-hidden={!isUnblurredVisible}
              draggable={false}
              onLoad={() => setImageLoaded(true)}
              onError={() => {
                setHasLoadError(true);
                setImageLoaded(false);
                setIsRevealed(false);
              }}
              className={`max-h-20 max-w-full object-contain transition duration-200 select-none ${
                isUnblurredVisible
                  ? "blur-0 opacity-100"
                  : "pointer-events-none scale-[1.03] opacity-35 blur-md"
              }`}
            />

            {/* Privacy cover overlay — guarantees zero unblurred flash while hidden or loading */}
            {!isUnblurredVisible && (
              <div
                className="
                  absolute inset-0 flex flex-col items-center justify-center gap-1
                  bg-slate-100/75 px-3 text-center backdrop-blur-sm
                  dark:bg-slate-900/75
                "
              >
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-600 shadow-xs dark:border-slate-700 dark:bg-slate-800/95 dark:text-slate-200">
                  <Lock size={12} className="text-slate-500 dark:text-slate-300" />
                  {isRevealed ? "Loading signature..." : "Signature hidden"}
                </span>
                {!isRevealed && (
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    Click the eye icon to reveal
                  </span>
                )}
              </div>
            )}
          </div>
        ) : effectiveStatus === "unavailable" ? (
          <div
            role="status"
            className="
              flex h-24 w-full flex-col items-center justify-center gap-1.5
              rounded-lg border border-dashed border-slate-300 bg-slate-100/80 px-3 text-center
              dark:border-slate-600 dark:bg-slate-900/60
            "
          >
            <ImageOff size={18} className="text-slate-400 dark:text-slate-500" />
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Signature unavailable
            </p>
            <p className="text-[11px] leading-4 text-slate-400 dark:text-slate-400">
              {unavailableHint}
            </p>
          </div>
        ) : (
          <div
            role="status"
            className="
              flex h-24 w-full flex-col items-center justify-center gap-1.5
              rounded-lg border border-dashed border-slate-200 bg-white/80 px-3 text-center
              dark:border-slate-700 dark:bg-slate-900/40
            "
          >
            <FileSignature size={18} className="text-slate-300 dark:text-slate-600" />
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {notSignedHint}
            </p>
          </div>
        )}
      </div>

      {/* Footer timestamp */}
      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <span>
          {effectiveStatus === "not_signed"
            ? "Signed at: —"
            : `Signed at: ${formatSignedAt(signedAt)}`}
        </span>
        {canRevealImage && (
          <span className="font-medium text-slate-400 dark:text-slate-500">
            {isRevealed ? "Visible" : "Protected"}
          </span>
        )}
      </div>
    </div>
  );
}
