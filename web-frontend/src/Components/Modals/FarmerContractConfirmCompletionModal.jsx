import {
  useEffect,
} from "react";

import {
  createPortal,
} from "react-dom";

import {
  CheckCircle2,
  Loader2,
  X,
} from "lucide-react";


// ============================================================
// HELPERS
// ============================================================

const formatQuantity = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return "—";
  }
  return `${new Intl.NumberFormat("en-PH", {
    maximumFractionDigits: 2,
  }).format(number)} kg`;
};

const formatPeso = (value) => {
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return "—";
  }
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(number);
};

const formatDate = (value) => {
  if (!value) {
    return "—";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
};


// ============================================================
// SUMMARY ITEM
// ============================================================

const DetailField = ({ label, value, fullWidth = false }) => {
  return (
    <div className={fullWidth ? "sm:col-span-2" : ""}>
      <p className="text-xs font-medium text-slate-400">
        {label}
      </p>
      <p className="mt-1 break-words text-sm font-semibold text-slate-800">
        {value || "—"}
      </p>
    </div>
  );
};


// ============================================================
// COMPONENT
// ============================================================

export default function FarmerContractConfirmCompletionModal({
  open,
  contract,

  isSaving = false,
  error = "",

  onClose,
  onConfirm,
}) {

  // ==========================================================
  // BODY SCROLL LOCK
  // ==========================================================

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);


  // ==========================================================
  // CLOSE
  // ==========================================================

  const handleClose = () => {
    if (isSaving) {
      return;
    }
    onClose?.();
  };


  // ==========================================================
  // SUBMIT
  // ==========================================================

  const handleConfirm = (event) => {
    event.preventDefault();
    if (isSaving) {
      return;
    }
    onConfirm?.();
  };


  // ==========================================================
  // DERIVED
  // ==========================================================

  const millerName =
    contract?.miller_name ||
    contract?.business_name ||
    contract?.organization_name ||
    "—";

  const productName =
    contract?.rice_variety
      ? `${contract.rice_variety}${
          contract.product_type ? ` (${contract.product_type})` : ""
        }`
      : contract?.product_code || "—";

  const agreedPriceText = contract?.agreed_price_per_kg
    ? `${formatPeso(contract.agreed_price_per_kg)} / kg`
    : "—";


  // ==========================================================
  // RENDER
  // ==========================================================

  if (!open) {
    return null;
  }

  return createPortal(
    <div
      className="
        fixed
        inset-0
        z-[100000]
        flex
        items-center
        justify-center
        bg-slate-950/55
        p-4
      "
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="farmer-contract-confirm-complete-title"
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
                id="farmer-contract-confirm-complete-title"
                className="
                  text-lg
                  font-bold
                  text-slate-900
                "
              >
                Confirm Contract Completion
              </h3>

              <p
                className="
                  mt-1
                  text-sm
                  leading-5
                  text-slate-500
                "
              >
                Are you sure this contract has been fully fulfilled? Marking it as completed confirms that the agreed contract obligations have been fulfilled.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSaving}
            onClick={handleClose}
            aria-label="Return to Current Contract Details"
            className="
              rounded-lg
              p-2
              text-slate-500
              transition
              hover:bg-slate-100
              hover:text-slate-700
              disabled:cursor-not-allowed
              disabled:opacity-50
              cursor-pointer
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
            space-y-4
            overflow-y-auto
            bg-slate-50/40
            px-5
            py-5
            sm:px-6
          "
        >

          {/* ERROR */}

          {error && (
            <div
              className="
                rounded-xl
                border
                border-red-200
                bg-red-50
                p-3.5
                text-sm
                text-red-700
              "
            >
              {error}
            </div>
          )}


          {/* CONTRACT SUMMARY CARD */}

          <section
            className="
              overflow-hidden
              rounded-xl
              border
              border-slate-200
              bg-white
              p-4
            "
          >
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <DetailField
                label="Contract ID"
                value={contract?.contract_code}
              />

              <DetailField
                label="Miller / Buyer"
                value={millerName}
              />

              <DetailField
                label="Product Name"
                value={productName}
                fullWidth
              />

              <DetailField
                label="Contracted Quantity"
                value={formatQuantity(contract?.contracted_quantity_kg)}
              />

              <DetailField
                label="Agreed Price per KG"
                value={agreedPriceText}
              />

              <DetailField
                label="Total Contract Value"
                value={formatPeso(contract?.total_contract_value)}
              />

              <DetailField
                label="Fulfillment Date"
                value={formatDate(contract?.fulfillment_date)}
              />
            </div>
          </section>

        </div>


        {/* ==================================================
            FOOTER
        ================================================== */}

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
            onClick={handleConfirm}
            className="
              inline-flex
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
            "
          >
            {isSaving ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Completing...
              </>
            ) : (
              "Confirm Completion"
            )}
          </button>
        </div>

      </div>
    </div>,
    document.body
  );
}
