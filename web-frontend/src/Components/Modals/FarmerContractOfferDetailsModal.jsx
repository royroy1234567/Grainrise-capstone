import {
  useEffect,
  useState,
} from "react";

import {
  createPortal,
} from "react-dom";

import {
  AlertCircle,
  Building2,
  CheckCircle2,
  FileSignature,
  FileText,
  Loader2,
  Package,
  X,
} from "lucide-react";

import SignaturePad from "../Minor-Components/SignaturePad";
import ContractSignatureCard from "../Minor-Components/ContractSignatureCard";


// ============================================================
// CONSTANTS
// ============================================================

const OFFER_STATUS_LABELS = {
  submitted: "Pending",
  pending: "Pending",
  accepted: "Accepted",
  declined: "Declined",
  withdrawn: "Withdrawn",
};


const FULFILLMENT_LABELS = {
  buyer_pickup: "Buyer Pickup",
  farmer_delivery: "Farmer Delivery",
};


const PRODUCT_TYPE_LABELS = {
  unmilled_palay: "Unmilled Palay",
  milled_rice: "Milled Rice",
};


// ============================================================
// HELPERS
// ============================================================

const displayValue = (
  value,
  fallback = "—"
) => {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return fallback;
  }

  const normalized =
    String(value).trim();

  return normalized || fallback;
};


const formatDate = (
  value
) => {
  if (!value) {
    return "—";
  }

  const date =
    new Date(value);

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return displayValue(value);
  }

  return new Intl.DateTimeFormat(
    "en-PH",
    {
      year: "numeric",
      month: "short",
      day: "numeric",
    }
  ).format(date);
};


const formatDateTime = (
  value
) => {
  if (!value) {
    return "—";
  }

  const date =
    new Date(value);

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return displayValue(value);
  }

  return new Intl.DateTimeFormat(
    "en-PH",
    {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }
  ).format(date);
};


const formatQuantity = (
  value
) => {
  const number =
    Number(value);

  if (
    !Number.isFinite(number)
  ) {
    return "—";
  }

  return `${new Intl.NumberFormat(
    "en-PH",
    {
      maximumFractionDigits: 2,
    }
  ).format(number)} kg`;
};


const formatPeso = (
  value
) => {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "—";
  }

  const number =
    Number(value);

  if (
    !Number.isFinite(number)
  ) {
    return "—";
  }

  return new Intl.NumberFormat(
    "en-PH",
    {
      style: "currency",
      currency: "PHP",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  ).format(number);
};


const buildAddress = ({
  street,
  barangay,
  municipality,
  province,
  postalCode,
}) => {
  const values = [
    street,
    barangay,
    municipality,
    province,
    postalCode,
  ]
    .map(
      (value) =>
        String(
          value || ""
        ).trim()
    )
    .filter(Boolean);

  return (
    values.join(", ") ||
    "—"
  );
};


// ============================================================
// STATUS BADGE
// ============================================================

const OfferStatusBadge = ({
  status,
}) => {
  const styles = {
    submitted:
      "border-amber-200 bg-amber-50 text-amber-700",

    pending:
      "border-amber-200 bg-amber-50 text-amber-700",

    accepted:
      "border-green-200 bg-green-50 text-green-700",

    declined:
      "border-red-200 bg-red-50 text-red-700",

    withdrawn:
      "border-slate-300 bg-slate-100 text-slate-600",
  };


  return (
    <span
      className={`
        inline-flex
        rounded-full
        border
        px-2.5
        py-1
        text-xs
        font-semibold
        ${
          styles[status] ||
          "border-slate-300 bg-slate-100 text-slate-600"
        }
      `}
    >
      {OFFER_STATUS_LABELS[
        status
      ] || displayValue(status)}
    </span>
  );
};


// ============================================================
// DETAIL ITEM
// ============================================================

const DetailItem = ({
  label,
  value,
  fullWidth = false,
}) => {
  return (
    <div
      className={
        fullWidth
          ? "sm:col-span-2"
          : ""
      }
    >
      <p
        className="
          text-xs
          font-medium
          text-slate-400
        "
      >
        {label}
      </p>

      <p
        className="
          mt-1
          break-words
          text-sm
          font-semibold
          leading-5
          text-slate-800
        "
      >
        {displayValue(value)}
      </p>
    </div>
  );
};


// ============================================================
// SECTION
// ============================================================

const DetailSection = ({
  icon: Icon,
  title,
  description = "",
  children,
}) => {
  return (
    <section
      className="
        overflow-hidden
        rounded-xl
        border
        border-slate-200
        bg-white
      "
    >
      <div
        className="
          flex
          items-start
          gap-3
          border-b
          border-slate-100
          bg-slate-50/70
          px-4
          py-3
        "
      >
        {Icon && (
          <div
            className="
              mt-0.5
              text-green-700
            "
          >
            <Icon size={17} />
          </div>
        )}

        <div>
          <h4
            className="
              text-sm
              font-bold
              text-slate-800
            "
          >
            {title}
          </h4>

          {description && (
            <p
              className="
                mt-0.5
                text-xs
                leading-5
                text-slate-500
              "
            >
              {description}
            </p>
          )}
        </div>
      </div>


      <div
        className="
          grid
          gap-x-6
          gap-y-5
          p-4
          sm:grid-cols-2
        "
      >
        {children}
      </div>
    </section>
  );
};


// ============================================================
// COMPONENT
// ============================================================

export default function FarmerContractOfferDetailsModal({
  open,
  offer,

  isLoading = false,
  isSaving = false,
  error = "",

  onClose,
  onDecline,
  onConfirm,
  onAccept,
}) {
  const [
    modalStep,
    setModalStep,
  ] = useState("details"); // "details" | "reject" | "confirm"

  const [
    rejectReason,
    setRejectReason,
  ] = useState("");

  const [
    rejectError,
    setRejectError,
  ] = useState("");

  const [
    farmerSignature,
    setFarmerSignature,
  ] = useState("");

  const [
    signatureError,
    setSignatureError,
  ] = useState("");

  useEffect(
    () => {
      if (!open) {
        setModalStep("details");
        setRejectReason("");
        setRejectError("");
        setFarmerSignature("");
        setSignatureError("");
        return;
      }

      setModalStep("details");
      setRejectReason("");
      setRejectError("");
      setFarmerSignature("");
      setSignatureError("");
    },
    [
      open,
      offer?.offer_id,
    ]
  );


  // ==========================================================
  // BODY SCROLL LOCK
  // ==========================================================

  useEffect(
    () => {
      if (!open) {
        return undefined;
      }

      const previousOverflow =
        document.body.style.overflow;

      document.body.style.overflow =
        "hidden";

      return () => {
        document.body.style.overflow =
          previousOverflow;
      };
    },
    [
      open,
    ]
  );


  if (!open) {
    return null;
  }


  // ==========================================================
  // DERIVED DATA
  // ==========================================================

  const offerStatus = String(
    offer?.raw_offer_status || offer?.offer_status || ""
  ).trim().toLowerCase();

  const isPending =
    offerStatus === "pending" ||
    offerStatus === "submitted";

  const millerBusinessName =
    offer?.business_name ||
    offer?.organization_name ||
    "—";

  const millerAddress =
    buildAddress({
      street:
        offer?.business_street_address,

      barangay:
        offer?.business_barangay,

      municipality:
        offer?.business_municipality,

      province:
        offer?.business_province,

      postalCode:
        offer?.business_postal_code,
    });


  // ==========================================================
  // HANDLERS
  // ==========================================================

  const handleClose = () => {
    if (isSaving) {
      return;
    }

    setModalStep("details");
    onClose?.();
  };

  const handleConfirmReject = async () => {
    const trimmed = rejectReason.trim();
    if (!trimmed) {
      setRejectError("Reason for rejection is required.");
      return;
    }

    setRejectError("");
    try {
      await onDecline?.(trimmed);
    } catch {
      // Handled by parent
    }
  };

  const handleFinalConfirm = async () => {
    const trimmedSig = String(farmerSignature || "").trim();
    if (!trimmedSig || !trimmedSig.startsWith("data:image/")) {
      setSignatureError(
        "Your drawn electronic signature is required to accept this offer."
      );
      return;
    }

    setSignatureError("");
    try {
      await (onConfirm || onAccept)?.(trimmedSig);
    } catch {
      // Handled by parent
    }
  };


  // ==========================================================
  // RENDER
  // ==========================================================

  return createPortal(
    <div
      className="
        fixed
        inset-0
        z-[99999]
        flex
        items-center
        justify-center
        bg-slate-950/55
        p-3
        sm:p-4
      "
    >
      {modalStep === "reject" ? (
        /* ==================================================
            REJECT OFFER MODAL
        ================================================== */
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="farmer-reject-offer-title"
          onClick={(e) => e.stopPropagation()}
          className="
            flex
            max-h-[92vh]
            w-full
            max-w-xl
            flex-col
            overflow-hidden
            rounded-2xl
            border
            border-slate-200
            bg-white
            shadow-2xl
            animate-in
            fade-in
            zoom-in
            duration-150
          "
        >
          {/* Header */}
          <div
            className="
              flex
              shrink-0
              items-start
              justify-between
              gap-4
              border-b
              border-slate-200
              px-5
              py-5
              sm:px-6
            "
          >
            <div className="flex items-start gap-3">
              <div
                className="
                  flex
                  h-10
                  w-10
                  shrink-0
                  items-center
                  justify-center
                  rounded-xl
                  bg-red-50
                  text-red-600
                "
              >
                <AlertCircle size={20} />
              </div>

              <div>
                <h3
                  id="farmer-reject-offer-title"
                  className="
                    text-xl
                    font-bold
                    text-slate-900
                  "
                >
                  Reject Offer
                </h3>

                <p
                  className="
                    mt-1
                    text-sm
                    leading-5
                    text-slate-500
                  "
                >
                  Provide a reason for rejecting this Miller offer.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isSaving}
              onClick={() => {
                setModalStep("details");
                setRejectError("");
              }}
              aria-label="Return to Offer Details"
              className="
                rounded-lg
                p-2
                text-slate-500
                transition
                hover:bg-slate-100
                disabled:cursor-not-allowed
                disabled:opacity-50
                cursor-pointer
              "
            >
              <X size={20} />
            </button>
          </div>

          {/* Body */}
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50/30 px-5 py-5 sm:px-6">
            {(rejectError || error) && (
              <div
                className="
                  rounded-lg
                  border
                  border-red-200
                  bg-red-50
                  px-4
                  py-3
                  text-sm
                  text-red-700
                "
              >
                {rejectError || error}
              </div>
            )}

            {/* Offer Summary Box */}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="block text-xs text-slate-500">Miller / Buyer</span>
                  <span className="font-semibold text-slate-800">
                    {offer?.business_name || offer?.organization_name || offer?.miller_name || "—"}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Offer ID</span>
                  <span className="font-semibold text-slate-800">
                    {offer?.offer_code || (offer?.offer_id ? `OFF-${offer.offer_id}` : "—")}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Offered Quantity</span>
                  <span className="font-semibold text-slate-800">
                    {formatQuantity(offer?.offered_quantity_kg)}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Offered Price</span>
                  <span className="font-semibold text-slate-800">
                    {formatPeso(offer?.offered_price_per_kg || offer?.offered_buying_price_per_kg)} / kg
                  </span>
                </div>
              </div>
            </div>

            {/* Reason Field */}
            <div>
              <label
                className="
                  mb-1.5
                  block
                  text-sm
                  font-semibold
                  text-slate-700
                "
              >
                Reason for Rejection
                <span className="ml-1 text-red-500">*</span>
              </label>

              <textarea
                rows={4}
                maxLength={1000}
                disabled={isSaving}
                value={rejectReason}
                onChange={(e) => {
                  setRejectReason(e.target.value);
                  if (rejectError) setRejectError("");
                }}
                placeholder="Enter the reason for rejecting this offer..."
                className="
                  w-full
                  resize-none
                  rounded-lg
                  border
                  border-slate-300
                  px-3
                  py-2.5
                  text-sm
                  outline-none
                  focus:border-red-600
                  focus:ring-1
                  focus:ring-red-600
                "
              />

              <div className="mt-1.5 flex items-center justify-between text-xs text-slate-400">
                <span>Required for buyer notification</span>
                <span>{rejectReason.length}/1000 characters</span>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div
            className="
              flex
              shrink-0
              items-center
              justify-end
              border-t
              border-slate-200
              bg-white
              px-5
              py-4
              sm:px-6
            "
          >
            <button
              type="button"
              disabled={isSaving}
              onClick={handleConfirmReject}
              className="
                inline-flex
                min-w-[140px]
                items-center
                justify-center
                gap-2
                rounded-lg
                bg-red-600
                px-5
                py-2.5
                text-sm
                font-semibold
                text-white
                transition
                hover:bg-red-700
                disabled:cursor-not-allowed
                disabled:opacity-50
                cursor-pointer
                shadow-xs
              "
            >
              {isSaving ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Rejecting...
                </>
              ) : (
                "Confirm Reject"
              )}
            </button>
          </div>
        </div>
      ) : modalStep === "confirm" ? (
        /* ==================================================
            CONFIRM MILLER OFFER MODAL
        ================================================== */
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-miller-offer-title"
          onClick={(e) => e.stopPropagation()}
          className="
            flex
            max-h-[92vh]
            w-full
            max-w-2xl
            flex-col
            overflow-hidden
            rounded-2xl
            border
            border-slate-200
            bg-white
            shadow-2xl
            animate-in
            fade-in
            zoom-in
            duration-150
          "
        >
          {/* Header */}
          <div
            className="
              flex
              shrink-0
              items-start
              justify-between
              gap-4
              border-b
              border-slate-200
              px-5
              py-5
              sm:px-6
            "
          >
            <div className="flex items-start gap-3">
              <div
                className="
                  flex
                  h-10
                  w-10
                  shrink-0
                  items-center
                  justify-center
                  rounded-xl
                  bg-green-50
                  text-green-700
                "
              >
                <CheckCircle2 size={20} />
              </div>

              <div>
                <h3
                  id="confirm-miller-offer-title"
                  className="
                    text-xl
                    font-bold
                    text-slate-900
                  "
                >
                  Confirm Miller Offer
                </h3>

                <p
                  className="
                    mt-1
                    text-sm
                    leading-5
                    text-slate-500
                  "
                >
                  Are you sure you want to accept this Miller offer? Please review the information before proceeding.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isSaving}
              onClick={() => setModalStep("details")}
              aria-label="Return to Offer Details"
              className="
                rounded-lg
                p-2
                text-slate-500
                transition
                hover:bg-slate-100
                disabled:cursor-not-allowed
                disabled:opacity-50
                cursor-pointer
              "
            >
              <X size={20} />
            </button>
          </div>

          {/* Body */}
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50/30 px-5 py-5 sm:px-6">
            {error && (
              <div
                className="
                  rounded-lg
                  border
                  border-red-200
                  bg-red-50
                  px-4
                  py-3
                  text-sm
                  text-red-700
                "
              >
                {error}
              </div>
            )}

            {/* Offer Summary */}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                Offer Summary
              </h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
                <div>
                  <span className="block text-xs text-slate-500">Miller / Buyer Name</span>
                  <span className="font-semibold text-slate-800">
                    {offer?.business_name || offer?.organization_name || offer?.miller_name || "—"}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Offer ID</span>
                  <span className="font-semibold text-slate-800">
                    {offer?.offer_code || (offer?.offer_id ? `OFF-${offer.offer_id}` : "—")}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Rice Product</span>
                  <span className="font-semibold text-slate-800">
                    {offer?.rice_variety || offer?.product_name || "—"}{offer?.product_grade ? ` (${offer.product_grade})` : ""}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Offered Quantity</span>
                  <span className="font-semibold text-slate-800">
                    {formatQuantity(offer?.offered_quantity_kg)}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Offered Price per KG</span>
                  <span className="font-semibold text-slate-800">
                    {formatPeso(offer?.offered_price_per_kg || offer?.offered_buying_price_per_kg)} / kg
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Total Offer Value</span>
                  <span className="text-base font-bold text-green-700">
                    {formatPeso(
                      offer?.estimated_offer_value ||
                        (Number(offer?.offered_quantity_kg || 0) *
                          Number(offer?.offered_price_per_kg || offer?.offered_buying_price_per_kg || 0))
                    )}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Proposed Fulfillment Date</span>
                  <span className="font-semibold text-slate-800">
                    {formatDate(offer?.proposed_fulfillment_date)}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Fulfillment Method</span>
                  <span className="font-semibold text-slate-800">
                    {displayValue(offer?.fulfillment_method)}
                  </span>
                </div>
              </div>
            </div>

            {/* Proposed Terms */}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                Proposed Terms
              </h4>
              <p className="text-sm text-slate-700 whitespace-pre-wrap">
                {displayValue(offer?.proposed_terms, "Standard GrainRise Terms")}
              </p>
            </div>

            {/* Additional Notes (if any) */}
            {offer?.additional_notes && (
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                  Additional Notes
                </h4>
                <p className="text-sm text-slate-700 whitespace-pre-wrap">
                  {offer.additional_notes}
                </p>
              </div>
            )}

            {/* Farmer Electronic Signature (Required to Accept Offer) */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex items-start gap-2.5 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
                <FileSignature size={17} className="mt-0.5 shrink-0 text-green-700" />
                <div>
                  <h4 className="text-sm font-bold text-slate-800">
                    Farmer Electronic Signature
                    <span className="ml-1 text-red-500">*</span>
                  </h4>
                  <p className="mt-0.5 text-xs leading-5 text-slate-500">
                    Draw your handwritten signature below to confirm acceptance and finalize this contract.
                  </p>
                </div>
              </div>

              <div className="p-4">
                <SignaturePad
                  value={farmerSignature}
                  onChange={(value) => {
                    setFarmerSignature(value || "");
                    if (value && signatureError) {
                      setSignatureError("");
                    }
                  }}
                  disabled={isSaving}
                  error={signatureError}
                />
              </div>
            </div>
          </div>

          {/* Footer */}
          <div
            className="
              flex
              shrink-0
              items-center
              justify-end
              border-t
              border-slate-200
              bg-white
              px-5
              py-4
              sm:px-6
            "
          >
            <button
              type="button"
              disabled={isSaving}
              onClick={handleFinalConfirm}
              className="
                inline-flex
                min-w-[150px]
                items-center
                justify-center
                gap-2
                rounded-lg
                bg-green-700
                px-5
                py-2.5
                text-sm
                font-semibold
                text-white
                transition
                hover:bg-green-800
                disabled:cursor-not-allowed
                disabled:opacity-50
                cursor-pointer
                shadow-xs
              "
            >
              {isSaving ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Confirming...
                </>
              ) : (
                "Confirm Offer"
              )}
            </button>
          </div>
        </div>
      ) : (
        /* ==================================================
            OFFER DETAILS MODAL (ORIGINAL)
        ================================================== */
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="farmer-contract-offer-details-title"
          onClick={(e) => e.stopPropagation()}
          className="
            flex
            max-h-[92vh]
            w-full
            max-w-4xl
            flex-col
            overflow-hidden
            rounded-2xl
            border
            border-slate-200
            bg-white
            shadow-2xl
          "
        >

        {/* ==================================================
            HEADER
        ================================================== */}

        <div
          className="
            flex
            shrink-0
            items-start
            justify-between
            gap-4
            border-b
            border-slate-200
            px-5
            py-5
            sm:px-6
          "
        >
          <div
            className="
              flex
              min-w-0
              items-start
              gap-3
            "
          >
            <div
              className="
                flex
                h-10
                w-10
                shrink-0
                items-center
                justify-center
                rounded-xl
                bg-green-50
                text-green-700
              "
            >
              <FileText size={20} />
            </div>


            <div
              className="
                min-w-0
              "
            >
              <div
                className="
                  flex
                  flex-wrap
                  items-center
                  gap-2
                "
              >
                <h3
                  id="farmer-contract-offer-details-title"
                  className="
                    text-xl
                    font-bold
                    text-slate-900
                  "
                >
                  Offer Details
                </h3>

                {offer && (
                  <OfferStatusBadge
                    status={
                      offer.offer_status
                    }
                  />
                )}

              </div>


              <p
                className="
                  mt-1
                  text-sm
                  text-slate-500
                "
              >
                {offer?.offer_code
                  ? `Offer ID: ${offer.offer_code}`
                  : "Review the Miller's submitted offer."}
              </p>
            </div>
          </div>


          <button
            type="button"
            disabled={isSaving}
            onClick={handleClose}
            aria-label="Close offer details"
            className="
              rounded-lg
              p-2
              text-slate-500
              transition
              hover:bg-slate-100
              hover:text-slate-700
              disabled:cursor-not-allowed
              disabled:opacity-50
            "
          >
            <X size={20} />
          </button>

        </div>


        {/* ==================================================
            BODY
        ================================================== */}

        <div
          className="
            min-h-0
            flex-1
            overflow-y-auto
            bg-slate-50/40
            px-5
            py-5
            sm:px-6
          "
        >

          {/* LOADING */}

          {isLoading && (
            <div
              className="
                flex
                min-h-[300px]
                items-center
                justify-center
              "
            >
              <div
                className="
                  flex
                  items-center
                  gap-2
                  text-sm
                  font-medium
                  text-slate-500
                "
              >
                <Loader2
                  size={18}
                  className="animate-spin"
                />

                Loading offer details...
              </div>
            </div>
          )}


          {/* ERROR */}

          {!isLoading &&
            error && (
              <div
                className="
                  rounded-xl
                  border
                  border-red-200
                  bg-red-50
                  p-4
                  text-sm
                  text-red-700
                "
              >
                {error}
              </div>
            )}


          {/* EMPTY */}

          {!isLoading &&
            !error &&
            !offer && (
              <div
                className="
                  rounded-xl
                  border
                  border-dashed
                  border-slate-300
                  bg-white
                  p-10
                  text-center
                "
              >
                <p
                  className="
                    font-semibold
                    text-slate-700
                  "
                >
                  Offer details are unavailable.
                </p>
              </div>
            )}


          {/* DATA */}

          {!isLoading &&
            !error &&
            offer && (
              <div
                className="
                  space-y-5
                "
              >

                {/* ==========================================
                    OFFER INFORMATION
                ========================================== */}

                <DetailSection
                  icon={FileText}
                  title="Offer Information"
                  description="The price, quantity, and fulfillment proposed by the Miller."
                >
                  <DetailItem
                    label="Offer ID"
                    value={
                      offer.offer_code
                    }
                  />

                  <DetailItem
                    label="Offer Status"
                    value={
                      OFFER_STATUS_LABELS[
                        offer.offer_status
                      ] ||
                      offer.offer_status
                    }
                  />

                  <DetailItem
                    label="Offer Date"
                    value={
                      formatDateTime(
                        offer.offer_date ||
                        offer.created_at
                      )
                    }
                  />

                  <DetailItem
                    label="Offered Buying Price"
                    value={
                      offer.offered_buying_price_per_kg
                        ? `${formatPeso(
                            offer.offered_buying_price_per_kg
                          )} / kg`
                        : "—"
                    }
                  />

                  <DetailItem
                    label="Offered Quantity"
                    value={
                      formatQuantity(
                        offer.offered_quantity_kg
                      )
                    }
                  />

                  <DetailItem
                    label="Estimated Offer Value"
                    value={
                      formatPeso(
                        offer.estimated_offer_value
                      )
                    }
                  />

                  <DetailItem
                    label="Proposed Fulfillment Date"
                    value={
                      formatDate(
                        offer.proposed_fulfillment_date
                      )
                    }
                  />

                  <DetailItem
                    label="Fulfillment Method"
                    value={
                      FULFILLMENT_LABELS[
                        offer.fulfillment_method
                      ] ||
                      displayValue(
                        offer.fulfillment_method
                      )
                    }
                  />

                </DetailSection>


                {/* ==========================================
                    MILLER / BUYER
                ========================================== */}

                <DetailSection
                  icon={Building2}
                  title="Miller / Buyer Information"
                  description="Business information of the Miller who submitted this offer."
                >
                  <DetailItem
                    label="Miller / Buyer Name"
                    value={
                      offer.miller_name
                    }
                  />

                  <DetailItem
                    label="Business / Organization"
                    value={
                      millerBusinessName
                    }
                  />

                  <DetailItem
                    label="Official Email"
                    value={
                      offer.official_email
                    }
                  />

                  <DetailItem
                    label="Official Contact Number"
                    value={
                      offer.official_contact_number
                    }
                  />

                  <DetailItem
                    label="Business Location"
                    value={
                      millerAddress
                    }
                    fullWidth
                  />

                </DetailSection>


                {/* ==========================================
                    BIDDING / PRODUCT
                ========================================== */}

                <DetailSection
                  icon={Package}
                  title="Bidding Information"
                  description="The Farmer bidding this offer was submitted to."
                >
                  <DetailItem
                    label="Bidding ID"
                    value={
                      offer.bidding_code
                    }
                  />

                  <DetailItem
                    label="Bidding Status"
                    value={
                      displayValue(
                        offer.bidding_status
                      )
                        .replaceAll(
                          "_",
                          " "
                        )
                        .replace(
                          /\b\w/g,
                          (
                            character
                          ) =>
                            character.toUpperCase()
                        )
                    }
                  />

                  <DetailItem
                    label="Product Type"
                    value={
                      PRODUCT_TYPE_LABELS[
                        offer.product_type
                      ] ||
                      displayValue(
                        offer.product_type
                      )
                    }
                  />

                  <DetailItem
                    label="Rice Variety"
                    value={
                      offer.rice_variety
                    }
                  />

                  <DetailItem
                    label="Product Grade"
                    value={
                      offer.product_grade
                    }
                  />

                  <DetailItem
                    label="Quantity Open for Bidding"
                    value={
                      formatQuantity(
                        offer.quantity_open_for_bidding_kg
                      )
                    }
                  />

                  <DetailItem
                    label="Minimum Acceptable Price"
                    value={
                      offer.minimum_acceptable_price_per_kg
                        ? `${formatPeso(
                            offer.minimum_acceptable_price_per_kg
                          )} / kg`
                        : "Not Set"
                    }
                  />

                  <DetailItem
                    label="Expected Availability Date"
                    value={
                      formatDate(
                        offer.expected_availability_date
                      )
                    }
                  />

                  <DetailItem
                    label="Bidding Deadline"
                    value={
                      formatDateTime(
                        offer.bidding_deadline
                      )
                    }
                  />

                  <DetailItem
                    label="Preferred Fulfillment Date"
                    value={
                      formatDate(
                        offer.preferred_fulfillment_date
                      )
                    }
                  />

                </DetailSection>


                {/* ==========================================
                    PROPOSED TERMS
                ========================================== */}

                <section
                  className="
                    overflow-hidden
                    rounded-xl
                    border
                    border-slate-200
                    bg-white
                  "
                >
                  <div
                    className="
                      border-b
                      border-slate-100
                      bg-slate-50/70
                      px-4
                      py-3
                    "
                  >
                    <h4
                      className="
                        text-sm
                        font-bold
                        text-slate-800
                      "
                    >
                      Proposed Deal / Terms
                    </h4>
                  </div>


                  <div
                    className="
                      space-y-5
                      p-4
                    "
                  >
                    <div>
                      <p
                        className="
                          text-xs
                          font-medium
                          text-slate-400
                        "
                      >
                        Proposed Terms
                      </p>

                      <div
                        className="
                          mt-1.5
                          min-h-[70px]
                          whitespace-pre-wrap
                          rounded-lg
                          border
                          border-slate-200
                          bg-slate-50
                          p-3
                          text-sm
                          leading-6
                          text-slate-700
                        "
                      >
                        {displayValue(
                          offer.proposed_terms,
                          "No proposed terms provided."
                        )}
                      </div>
                    </div>


                    <div>
                      <p
                        className="
                          text-xs
                          font-medium
                          text-slate-400
                        "
                      >
                        Additional Notes to Farmer
                      </p>

                      <div
                        className="
                          mt-1.5
                          min-h-[70px]
                          whitespace-pre-wrap
                          rounded-lg
                          border
                          border-slate-200
                          bg-slate-50
                          p-3
                          text-sm
                          leading-6
                          text-slate-700
                        "
                      >
                        {displayValue(
                          offer.additional_notes_to_farmer,
                          "No additional notes provided."
                        )}
                      </div>
                    </div>
                  </div>
                </section>


                {/* ==========================================
                    MILLER E-SIGNATURE
                ========================================== */}

                <section
                  className="
                    overflow-hidden
                    rounded-xl
                    border
                    border-slate-200
                    bg-white
                  "
                >
                  <div
                    className="
                      border-b
                      border-slate-100
                      bg-slate-50/70
                      px-4
                      py-3
                    "
                  >
                    <h4
                      className="
                        text-sm
                        font-bold
                        text-slate-800
                      "
                    >
                      Miller E-Signature
                    </h4>
                  </div>


                  <div className="p-4">
                    <ContractSignatureCard
                      label="Miller Signature"
                      partyName={millerBusinessName !== "—" ? millerBusinessName : offer.miller_name}
                      signatureUrl={offer.miller_signature_path || offer.miller_signature}
                      signatureStatus={offer.miller_signature_status}
                      signedAt={offer.miller_signed_at}
                      resetKey={`${open}-${offer.offer_id}-${modalStep}`}
                    />
                  </div>
                </section>

              </div>
            )}

        </div>


        {/* ==================================================
            FOOTER
        ================================================== */}

        {isPending && (
          <div
            className="
              flex
              shrink-0
              items-center
              justify-between
              gap-3
              border-t
              border-slate-200
              bg-white
              px-5
              py-4
              sm:px-6
            "
          >
            <button
              type="button"
              disabled={isSaving}
              onClick={() => {
                setRejectReason("");
                setRejectError("");
                setModalStep("reject");
              }}
              className="
                rounded-lg
                border
                border-red-300
                bg-white
                px-5
                py-2.5
                text-sm
                font-semibold
                text-red-600
                transition
                hover:bg-red-50
                disabled:cursor-not-allowed
                disabled:opacity-50
                cursor-pointer
              "
            >
              Reject
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={() => setModalStep("confirm")}
              className="
                rounded-lg
                bg-green-700
                px-5
                py-2.5
                text-sm
                font-semibold
                text-white
                transition
                hover:bg-green-800
                disabled:cursor-not-allowed
                disabled:opacity-50
                cursor-pointer
              "
            >
              Confirm Offer
            </button>
          </div>
        )}

      </div>
      )}
    </div>,
    document.body
  );
}