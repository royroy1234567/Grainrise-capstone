import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  createPortal,
} from "react-dom";

import {
  CheckCircle2,
  Download,
  FileSignature,
  Info,
  Loader2,
  MapPin,
  MessageCircle,
  PackageCheck,
  X,
  XCircle,
} from "lucide-react";

import SignaturePad from "../../Minor-Components/SignaturePad";
import ContractSignatureCard from "../../Minor-Components/ContractSignatureCard";
import {
  deriveSignatureStatus,
  downloadContractPdf,
} from "../../../utils/contractPdfGenerator";


// ============================================================
// CONSTANTS
// ============================================================

const VOID_REASONS = [
  "Unable to continue procurement",
  "Product or supply issue",
  "Fulfillment arrangement issue",
  "Contract terms cannot be fulfilled",
  "Mutual agreement to cancel",
  "Other",
];


const CONTRACT_STATUS_STYLES = {
  active:
    "bg-emerald-100 text-emerald-700",

  void_requested:
    "bg-amber-100 text-amber-700",

  completed:
    "bg-blue-100 text-blue-700",

  voided:
    "bg-red-100 text-red-700",
};


const FULFILLMENT_STATUS_STYLES = {
  pending:
    "bg-slate-100 text-slate-600",

  partially_fulfilled:
    "bg-amber-100 text-amber-700",

  fulfilled:
    "bg-emerald-100 text-emerald-700",
};


// ============================================================
// HELPERS
// ============================================================

function titleCase(value) {
  return String(
    value || ""
  )
    .replaceAll(
      "_",
      " "
    )
    .replace(
      /\b\w/g,
      (letter) =>
        letter.toUpperCase()
    );
}


function formatDate(
  value,
  includeTime = false
) {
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
    return String(value);
  }


  return new Intl.DateTimeFormat(
    "en-PH",
    {
      year: "numeric",
      month: "short",
      day: "numeric",

      ...(includeTime
        ? {
            hour: "numeric",
            minute: "2-digit",
          }
        : {}),
    }
  ).format(date);
}


function formatPeso(value) {
  const number =
    Number(value);


  if (
    !Number.isFinite(
      number
    )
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
}


function formatQuantity(value) {
  const number =
    Number(value);


  if (
    !Number.isFinite(
      number
    )
  ) {
    return "0 kg";
  }


  return `${new Intl.NumberFormat(
    "en-PH",
    {
      maximumFractionDigits: 2,
    }
  ).format(number)} kg`;
}


function productTypeLabel(value) {
  if (
    value ===
    "unmilled_palay"
  ) {
    return "Unmilled Palay";
  }


  if (
    value ===
    "milled_rice"
  ) {
    return "Milled Rice";
  }


  return (
    titleCase(value)
    || "—"
  );
}


function fulfillmentMethodLabel(value) {
  if (
    value ===
    "buyer_pickup"
  ) {
    return "Buyer Pickup";
  }


  if (
    value ===
    "farmer_delivery"
  ) {
    return "Farmer Delivery";
  }


  return (
    titleCase(value)
    || "—"
  );
}


function contractSourceLabel(value) {
  if (
    value ===
    "posting_application"
  ) {
    return "Posting Application";
  }


  if (
    value ===
    "bidding_offer"
  ) {
    return "Bidding Offer";
  }


  return (
    titleCase(value)
    || "—"
  );
}


function normalizeSignature(value) {
  if (
    typeof value ===
    "string"
  ) {
    return value;
  }


  if (
    typeof value?.dataUrl ===
    "string"
  ) {
    return value.dataUrl;
  }


  if (
    typeof value?.signature ===
    "string"
  ) {
    return value.signature;
  }


  return "";
}


// ============================================================
// REUSABLE DISPLAY
// ============================================================

function InfoItem({
  label,
  value,
}) {
  return (
    <div>
      <p
        className="
          text-[11px]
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
          text-slate-800
        "
      >
        {value || "—"}
      </p>
    </div>
  );
}


function Section({
  title,
  description = "",
  children,
}) {
  return (
    <section
      className="
        rounded-2xl
        border
        border-slate-200
        bg-white
        p-4
        sm:p-5
      "
    >
      <h3
        className="
          text-sm
          font-bold
          text-slate-900
        "
      >
        {title}
      </h3>


      {description && (
        <p
          className="
            mt-1
            text-xs
            text-slate-500
          "
        >
          {description}
        </p>
      )}


      {children}
    </section>
  );
}


// ============================================================
// MAIN
// ============================================================

export default function MillerCurrentContractDetailsModal({
  open,
  contract,

  isLoading = false,

  contractError = "",
  actionError = "",

  isActionLoading = false,

  onClose,

  onSign,
  onComplete,
  onRequestVoid,

  onMessageFarmer,

  onClearActionError,
  onRetryDetails,
}) {
  const [
    actionPanel,
    setActionPanel,
  ] = useState("");


  const [
    savedSignature,
    setSavedSignature,
  ] = useState("");


  const [
    signatureError,
    setSignatureError,
  ] = useState("");


  const [
    voidReason,
    setVoidReason,
  ] = useState("");


  const [
    voidRemarks,
    setVoidRemarks,
  ] = useState("");


  const [
    voidError,
    setVoidError,
  ] = useState("");


  const [
    isDownloadingPdf,
    setIsDownloadingPdf,
  ] = useState(false);

  const [
    pdfError,
    setPdfError,
  ] = useState("");


  // ==========================================================
  // RESET
  // ==========================================================

  useEffect(
    () => {
      if (open) {
        return;
      }


      setActionPanel(
        ""
      );

      setSavedSignature(
        ""
      );

      setSignatureError(
        ""
      );

      setVoidReason(
        ""
      );

      setVoidRemarks(
        ""
      );

      setVoidError(
        ""
      );

      setPdfError(
        ""
      );
    },
    [
      open,
    ]
  );


  // ==========================================================
  // BACKGROUND SCROLL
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


  // ==========================================================
  // COMPUTED DATA
  // ==========================================================

  const contractStatus =
    String(
      contract?.contract_status
      || ""
    ).toLowerCase();


  const fulfillmentStatus =
    String(
      contract?.fulfillment_status
      || "pending"
    ).toLowerCase();


  const contractedQuantity =
    Number(
      contract?.contracted_quantity_kg
      || 0
    );


  const fulfilledQuantity =
    Number(
      contract?.quantity_fulfilled_kg
      || 0
    );


  const remainingQuantity =
    Number(
      contract?.remaining_quantity_kg
      ?? Math.max(
        contractedQuantity
        - fulfilledQuantity,
        0
      )
    );


  const farmAddress =
    useMemo(
      () => {
        if (!contract) {
          return "—";
        }


        return [
          contract.farm_street_address,
          contract.farm_barangay,
          contract.farm_municipality,
          contract.farm_province,
          contract.farm_postal_code,
        ]
          .filter(Boolean)
          .join(", ")
          || "—";
      },
      [
        contract,
      ]
    );


  const farmerSignatureUrl =
    contract?.farmer_signature_path
    || contract?.farmer_signature
    || "";


  const millerSignatureUrl =
    contract?.miller_signature_path
    || contract?.miller_signature
    || "";


  const farmerSignatureStatus =
    deriveSignatureStatus(
      contract?.farmer_signature_status,
      farmerSignatureUrl
    );


  const millerSignatureStatus =
    deriveSignatureStatus(
      contract?.miller_signature_status,
      millerSignatureUrl
    );


  const canSign =
    Boolean(
      contract
      && millerSignatureStatus !== "signed"
      && contractStatus === "active"
      && onSign
    );


  const canRequestVoid =
    Boolean(
      contract
      && contractStatus ===
        "active"
      && onRequestVoid
    );


  if (!open) {
    return null;
  }


  // ==========================================================
  // SIGNATURE
  // ==========================================================

  const handleSignatureSave =
    (value) => {
      const signature =
        normalizeSignature(
          value
        );


      if (!signature) {
        setSavedSignature("");
        setSignatureError("");
        return;
      }

      if (
        !signature.startsWith(
          "data:image/"
        )
      ) {
        setSavedSignature(
          ""
        );

        setSignatureError(
          "Please draw a valid signature."
        );

        return;
      }


      setSavedSignature(
        signature
      );

      setSignatureError(
        ""
      );
    };


  const handleSign =
    async () => {
      if (!savedSignature) {
        setSignatureError(
          "Please draw your signature first."
        );

        return;
      }


      const success =
        await onSign?.(
          savedSignature
        );


      if (
        success !== false
      ) {
        setSavedSignature(
          ""
        );

        setSignatureError(
          ""
        );

        setActionPanel(
          ""
        );
      }
    };


  // ==========================================================
  // VOID
  // ==========================================================

  const handleVoid =
    async () => {
      if (!voidReason) {
        setVoidError(
          "Reason for void request is required."
        );

        return;
      }


      if (
        voidReason ===
          "Other"
        && !voidRemarks.trim()
      ) {
        setVoidError(
          "Please provide an explanation."
        );

        return;
      }


      if (
        voidRemarks.length >
        1500
      ) {
        setVoidError(
          "Remarks cannot exceed 1500 characters."
        );

        return;
      }


      setVoidError(
        ""
      );


      const success =
        await onRequestVoid?.({
          reason:
            voidReason,

          remarks:
            voidRemarks.trim(),
        });


      if (
        success !== false
      ) {
        setVoidReason(
          ""
        );

        setVoidRemarks(
          ""
        );

        setActionPanel(
          ""
        );
      }
    };


  // ==========================================================
  // MESSAGE FARMER
  // ==========================================================

  const handleMessageFarmer =
    () => {
      if (!contract) {
        return;
      }


      onMessageFarmer?.(
        contract
      );
    };


  // ==========================================================
  // PDF
  // ==========================================================

  const handleDownloadPdf =
    async () => {
      if (
        !contract
        || isDownloadingPdf
      ) {
        return;
      }

      setIsDownloadingPdf(
        true
      );
      setPdfError("");
      try {
        await downloadContractPdf(
          contract
        );
      } catch (err) {
        setPdfError(
          err?.message || "Unable to generate contract PDF. Please try again."
        );
      } finally {
        setIsDownloadingPdf(
          false
        );
      }
    };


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
        p-3
        sm:p-4
      "
    >
      <div
        role="dialog"
        aria-modal="true"
        className="
          flex
          max-h-[92vh]
          w-full
          max-w-3xl
          flex-col
          overflow-hidden
          rounded-2xl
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
            items-start
            justify-between
            gap-4
            border-b
            border-slate-200
            px-5
            py-4
          "
        >
          <div>
            <div
              className="
                flex
                flex-wrap
                items-center
                gap-2
              "
            >
              <p
                className="
                  text-xs
                  font-semibold
                  uppercase
                  tracking-wide
                  text-[#0B5D1E]
                "
              >
                {contract?.contract_code
                  || "Current Contract"}
              </p>


              {contract && (
                <span
                  className={`
                    rounded-full
                    px-2.5
                    py-1
                    text-[10px]
                    font-bold
                    uppercase

                    ${
                      CONTRACT_STATUS_STYLES[
                        contractStatus
                      ]
                      || "bg-slate-100 text-slate-600"
                    }
                  `}
                >
                  {titleCase(
                    contractStatus
                  )}
                </span>
              )}
            </div>


            <h2
              className="
                mt-1
                text-lg
                font-bold
                text-slate-900
              "
            >
              Current Contract Details
            </h2>


            <p
              className="
                mt-0.5
                text-xs
                text-slate-500
              "
            >
              Review contract, Farmer, product, fulfillment, and signature information.
            </p>
          </div>


          <button
            type="button"
            onClick={
              onClose
            }
            disabled={
              isActionLoading
            }
            className="
              rounded-lg
              p-2
              text-slate-400
              hover:bg-slate-100
              hover:text-slate-600
            "
          >
            <X
              size={19}
            />
          </button>
        </div>


        {/* ==================================================
            CONTENT
        ================================================== */}

        <div
          className="
            flex-1
            space-y-4
            overflow-y-auto
            bg-slate-50/40
            p-4
            sm:p-5
          "
        >
          {isLoading ? (
            <div
              className="
                flex
                min-h-[380px]
                items-center
                justify-center
              "
            >
              <Loader2
                size={28}
                className="
                  animate-spin
                  text-[#0B5D1E]
                "
              />
            </div>

          ) : contract ? (
            <>

              {/* CONTRACT */}

              <Section
                title="Contract Information"
              >
                <div
                  className="
                    mt-4
                    grid
                    gap-4
                    sm:grid-cols-2
                  "
                >
                  <InfoItem
                    label="Contract ID"
                    value={
                      contract.contract_code
                    }
                  />

                  <InfoItem
                    label="Contract Status"
                    value={
                      titleCase(
                        contract.contract_status
                      )
                    }
                  />

                  <InfoItem
                    label="Contract Source"
                    value={
                      contractSourceLabel(
                        contract.contract_source
                      )
                    }
                  />

                  <InfoItem
                    label="Created Date"
                    value={
                      formatDate(
                        contract.created_at,
                        true
                      )
                    }
                  />

                  <InfoItem
                    label="Contract Start Date"
                    value={
                      formatDate(
                        contract.contract_start_date
                      )
                    }
                  />

                  <InfoItem
                    label="Required Fulfillment Date"
                    value={
                      formatDate(
                        contract.fulfillment_date
                      )
                    }
                  />

                  <InfoItem
                    label="Receiving Miller Branch"
                    value={
                      contract.business_name || "—"
                    }
                  />
                </div>

                {contractStatus === "completed" && contract.receivable_batch_no && (
                  <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">
                    <PackageCheck size={16} className="mt-0.5 shrink-0 text-blue-600" />
                    <div>
                      <p className="font-semibold">
                        Automatically Transferred to Miller Procurement &gt; Receivables
                      </p>
                      <p className="mt-0.5 text-blue-700">
                        Receivable Batch No.:{" "}
                        <span className="font-mono font-bold">{contract.receivable_batch_no}</span>
                      </p>
                    </div>
                  </div>
                )}

                {contractStatus === "active" && (
                  <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                    <Info size={15} className="mt-0.5 shrink-0 text-[#0B5D1E]" />
                    <p>
                      When the Farmer confirms <span className="font-semibold">Mark as Completed</span>, this contract will automatically transfer to <span className="font-semibold">Miller Procurement &gt; Receivables</span> as Ready to Receive without requiring additional Miller Manager confirmation.
                    </p>
                  </div>
                )}

                {contract.void_reason && (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <p className="font-semibold">
                      {contractStatus === "voided" ? "Voided Contract Details" : "Pending Void Request"}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">{contract.void_reason}</p>
                  </div>
                )}
              </Section>


              {/* FARMER */}

              <Section
                title="Farmer Information"
              >
                <div
                  className="
                    mt-4
                    grid
                    gap-4
                    sm:grid-cols-2
                  "
                >
                  <InfoItem
                    label="Farmer Name"
                    value={
                      contract.farmer_name
                    }
                  />

                  <InfoItem
                    label="Farm / Farm Lot"
                    value={
                      contract.farm_name
                      || "Registered Farm"
                    }
                  />

                  <InfoItem
                    label="Email Address"
                    value={
                      contract.farmer_email
                    }
                  />

                  <InfoItem
                    label="Contact Number"
                    value={
                      contract.farmer_contact_number
                    }
                  />
                </div>


                <div
                  className="
                    mt-4
                    rounded-xl
                    bg-slate-50
                    p-3
                  "
                >
                  <p
                    className="
                      text-[11px]
                      text-slate-400
                    "
                  >
                    Farm Location
                  </p>

                  <p
                    className="
                      mt-1
                      flex
                      items-start
                      gap-1.5
                      text-sm
                      font-semibold
                      text-slate-800
                    "
                  >
                    <MapPin
                      size={14}
                      className="
                        mt-0.5
                        shrink-0
                        text-[#0B5D1E]
                      "
                    />

                    {farmAddress}
                  </p>
                </div>
              </Section>


              {/* PRODUCT */}

              <Section
                title="Product Information"
              >
                <div
                  className="
                    mt-4
                    grid
                    gap-4
                    sm:grid-cols-2
                  "
                >
                  <InfoItem
                    label="Product Code"
                    value={
                      contract.product_code
                    }
                  />

                  <InfoItem
                    label="Product Type"
                    value={
                      productTypeLabel(
                        contract.product_type
                      )
                    }
                  />

                  <InfoItem
                    label="Rice Variety / Variant"
                    value={
                      contract.rice_variety
                    }
                  />

                  <InfoItem
                    label="Grade / Classification"
                    value={
                      contract.product_grade
                    }
                  />

                  <InfoItem
                    label="Contracted Quantity"
                    value={
                      formatQuantity(
                        contractedQuantity
                      )
                    }
                  />

                  <InfoItem
                    label="Agreed Price / kg"
                    value={
                      formatPeso(
                        contract.agreed_price_per_kg
                      )
                    }
                  />
                </div>


                <div
                  className="
                    mt-4
                    rounded-xl
                    bg-emerald-50
                    p-4
                  "
                >
                  <InfoItem
                    label="Total Contract Value"
                    value={
                      formatPeso(
                        contract.total_contract_value
                      )
                    }
                  />
                </div>


                {contract.product_description && (
                  <div
                    className="
                      mt-3
                      rounded-xl
                      border
                      border-slate-200
                      bg-slate-50
                      p-3
                    "
                  >
                    <InfoItem
                      label="Product Description"
                      value={
                        contract.product_description
                      }
                    />
                  </div>
                )}
              </Section>


              {/* FULFILLMENT */}

              <Section
                title="Fulfillment Information"
              >
                <div
                  className="
                    mt-4
                    grid
                    gap-4
                    sm:grid-cols-2
                  "
                >
                  <InfoItem
                    label="Method"
                    value={
                      fulfillmentMethodLabel(
                        contract.fulfillment_method
                      )
                    }
                  />

                  <InfoItem
                    label="Fulfillment Date"
                    value={
                      formatDate(
                        contract.fulfillment_date
                      )
                    }
                  />

                  <InfoItem
                    label="Quantity Fulfilled"
                    value={
                      formatQuantity(
                        fulfilledQuantity
                      )
                    }
                  />

                  <InfoItem
                    label="Remaining Quantity"
                    value={
                      formatQuantity(
                        remainingQuantity
                      )
                    }
                  />
                </div>


                <div
                  className="
                    mt-4
                    flex
                    items-center
                    gap-2
                  "
                >
                  <span
                    className="
                      text-xs
                      text-slate-400
                    "
                  >
                    Fulfillment Status
                  </span>

                  <span
                    className={`
                      rounded-full
                      px-2.5
                      py-1
                      text-[10px]
                      font-bold
                      uppercase

                      ${
                        FULFILLMENT_STATUS_STYLES[
                          fulfillmentStatus
                        ]
                        || "bg-slate-100 text-slate-600"
                      }
                    `}
                  >
                    {titleCase(
                      fulfillmentStatus
                    )}
                  </span>
                </div>


                <div
                  className="
                    mt-4
                    rounded-xl
                    bg-slate-50
                    p-3
                  "
                >
                  <InfoItem
                    label="Pickup / Delivery Location"
                    value={
                      contract.fulfillment_location
                    }
                  />
                </div>
              </Section>


              {/* TERMS */}

              <Section
                title="Contract Terms"
              >
                <p
                  className="
                    mt-3
                    whitespace-pre-wrap
                    rounded-xl
                    bg-slate-50
                    p-3
                    text-sm
                    leading-6
                    text-slate-700
                  "
                >
                  {contract.agreed_terms
                    || "No additional terms were recorded."}
                </p>
              </Section>


              {/* SIGNATURE */}

              <Section
                title="Electronic Signatures"
                description="Authentic electronic signatures are obscured by default for privacy. Use the eye button on each signature to reveal or hide it."
              >
                <div
                  className="
                    mt-4
                    grid
                    gap-3
                    sm:grid-cols-2
                  "
                >
                  <ContractSignatureCard
                    label="Farmer Signature"
                    partyName={contract.farmer_name || contract.farm_name || "Farmer"}
                    signatureUrl={farmerSignatureUrl}
                    signatureStatus={farmerSignatureStatus}
                    signedAt={contract.farmer_signed_at}
                    resetKey={`${open}-${contract.contract_id}`}
                  />

                  <ContractSignatureCard
                    label="Miller Signature"
                    partyName={contract.business_name || contract.organization_name || "Miller"}
                    signatureUrl={millerSignatureUrl}
                    signatureStatus={millerSignatureStatus}
                    signedAt={contract.miller_signed_at}
                    resetKey={`${open}-${contract.contract_id}`}
                    notSignedHint="Awaiting Miller electronic signature."
                  />
                </div>
              </Section>


              {/* E-SIGN PANEL */}

              {actionPanel ===
                "signature"
                && canSign && (
                <Section
                  title="E-Sign Contract"
                  description="Use your mouse on desktop or your finger/stylus on mobile."
                >
                  <div
                    className="
                      mt-4
                      overflow-x-auto
                    "
                  >
                    <SignaturePad
                      value={savedSignature}
                      onChange={handleSignatureSave}
                      disabled={isActionLoading}
                      error={signatureError}
                    />
                  </div>


                  {signatureError && (
                    <p
                      className="
                        mt-2
                        text-xs
                        font-medium
                        text-red-600
                      "
                    >
                      {signatureError}
                    </p>
                  )}


                  <div
                    className="
                      mt-4
                      flex
                      justify-end
                      gap-2
                    "
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActionPanel(
                          ""
                        );

                        setSavedSignature(
                          ""
                        );
                      }}
                      className="
                        rounded-xl
                        border
                        border-slate-200
                        px-4
                        py-2.5
                        text-sm
                        font-normal
                        text-slate-600
                      "
                    >
                      Back
                    </button>


                    <button
                      type="button"
                      onClick={
                        handleSign
                      }
                      disabled={
                        !savedSignature
                        || isActionLoading
                      }
                      className="
                        rounded-xl
                        bg-[#0B5D1E]
                        px-4
                        py-2.5
                        text-sm
                        font-normal
                        text-white
                        disabled:opacity-50
                      "
                    >
                      Confirm E-Signature
                    </button>
                  </div>
                </Section>
              )}


              {/* VOID PANEL */}

              {actionPanel ===
                "void"
                && canRequestVoid && (
                <section
                  className="
                    rounded-2xl
                    border
                    border-red-200
                    bg-red-50
                    p-5
                  "
                >
                  <h3
                    className="
                      text-sm
                      font-bold
                      text-red-700
                    "
                  >
                    Request to Void Contract
                  </h3>


                  <div
                    className="
                      mt-4
                      space-y-4
                    "
                  >
                    <label
                      className="
                        block
                      "
                    >
                      <span
                        className="
                          text-xs
                          font-semibold
                          text-slate-700
                        "
                      >
                        Reason *
                      </span>

                      <select
                        value={
                          voidReason
                        }
                        onChange={
                          (
                            event
                          ) => {
                            setVoidReason(
                              event.target.value
                            );

                            setVoidError(
                              ""
                            );
                          }
                        }
                        className="
                          mt-1.5
                          w-full
                          rounded-xl
                          border
                          border-slate-200
                          bg-white
                          px-3.5
                          py-2.5
                          text-sm
                          outline-none
                        "
                      >
                        <option value="">
                          Select Reason
                        </option>

                        {VOID_REASONS.map(
                          (reason) => (
                            <option
                              key={reason}
                              value={reason}
                            >
                              {reason}
                            </option>
                          )
                        )}
                      </select>
                    </label>


                    <label
                      className="
                        block
                      "
                    >
                      <span
                        className="
                          text-xs
                          font-semibold
                          text-slate-700
                        "
                      >
                        Explanation / Remarks
                      </span>

                      <textarea
                        rows={4}
                        maxLength={1500}
                        value={
                          voidRemarks
                        }
                        onChange={
                          (
                            event
                          ) => {
                            setVoidRemarks(
                              event.target.value
                            );

                            setVoidError(
                              ""
                            );
                          }
                        }
                        className="
                          mt-1.5
                          w-full
                          resize-none
                          rounded-xl
                          border
                          border-slate-200
                          bg-white
                          px-3.5
                          py-2.5
                          text-sm
                          outline-none
                        "
                      />

                      <p
                        className="
                          mt-1
                          text-right
                          text-[11px]
                          text-slate-400
                        "
                      >
                        {voidRemarks.length}/1500
                      </p>
                    </label>
                  </div>


                  {voidError && (
                    <p
                      className="
                        mt-2
                        text-xs
                        text-red-600
                      "
                    >
                      {voidError}
                    </p>
                  )}


                  <div
                    className="
                      mt-4
                      flex
                      justify-end
                      gap-2
                    "
                  >
                    <button
                      type="button"
                      onClick={
                        () =>
                          setActionPanel(
                            ""
                          )
                      }
                      className="
                        rounded-xl
                        border
                        border-slate-200
                        bg-white
                        px-4
                        py-2.5
                        text-sm
                        font-normal
                      "
                    >
                      Back
                    </button>


                    <button
                      type="button"
                      onClick={
                        handleVoid
                      }
                      disabled={
                        isActionLoading
                      }
                      className="
                        rounded-xl
                        bg-red-600
                        px-4
                        py-2.5
                        text-sm
                        font-normal
                        text-white
                      "
                    >
                      Submit Void Request
                    </button>
                  </div>
                </section>
              )}


              {(actionError
                || contractError
                || pdfError) && (
                <div
                  className="
                    rounded-xl
                    border
                    border-red-200
                    bg-red-50
                    px-4
                    py-3
                    text-sm
                    text-red-700
                  "
                >
                  {actionError
                    || contractError
                    || pdfError}
                </div>
              )}
            </>

          ) : (
            <div
              className="
                flex
                flex-col
                items-center
                justify-center
                gap-3
                py-16
                text-center
                text-sm
                text-slate-500
              "
            >
              <p className={contractError ? "font-medium text-red-600" : ""}>
                {contractError || "Contract details are unavailable."}
              </p>
              {contractError && onRetryDetails ? (
                <button
                  type="button"
                  onClick={onRetryDetails}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
                >
                  Retry
                </button>
              ) : null}
            </div>
          )}
        </div>


        {/* ==================================================
            FOOTER
        ================================================== */}

        {contract
          && !isLoading && (
          <div
            className="
              flex
              flex-wrap
              justify-end
              gap-2
              border-t
              border-slate-200
              bg-white
              px-4
              py-4
              sm:px-5
            "
          >
            {onMessageFarmer && (
              <button
                type="button"
                onClick={
                  handleMessageFarmer
                }
                className="
                  inline-flex
                  items-center
                  gap-2
                  rounded-xl
                  border
                  border-slate-200
                  bg-white
                  px-3.5
                  py-2.5
                  text-sm
                  font-normal
                  text-slate-700
                  hover:bg-slate-50
                "
              >
                <MessageCircle
                  size={15}
                />

                Message Farmer
              </button>
            )}


            <button
              type="button"
              onClick={
                handleDownloadPdf
              }
              disabled={
                isDownloadingPdf
              }
              className="
                inline-flex
                items-center
                gap-2
                rounded-xl
                border
                border-slate-200
                bg-white
                px-3.5
                py-2.5
                text-sm
                font-normal
                text-slate-700
                hover:bg-slate-50
                disabled:cursor-not-allowed
                disabled:opacity-50
                cursor-pointer
              "
            >
              {isDownloadingPdf ? (
                <>
                  <Loader2
                    size={15}
                    className="animate-spin"
                  />
                  Generating PDF...
                </>
              ) : (
                <>
                  <Download
                    size={15}
                  />
                  Download PDF
                </>
              )}
            </button>


            {canRequestVoid && (
              <button
                type="button"
                onClick={() => {
                  onClearActionError?.();

                  setActionPanel(
                    "void"
                  );
                }}
                className="
                  inline-flex
                  items-center
                  gap-2
                  rounded-xl
                  border
                  border-red-200
                  bg-white
                  px-3.5
                  py-2.5
                  text-sm
                  font-normal
                  text-red-600
                  hover:bg-red-50
                "
              >
                <XCircle
                  size={15}
                />

                Request to Void
              </button>
            )}


            {canSign && (
              <button
                type="button"
                onClick={() => {
                  onClearActionError?.();

                  setActionPanel(
                    "signature"
                  );
                }}
                className="
                  inline-flex
                  items-center
                  gap-2
                  rounded-xl
                  border
                  border-[#0B5D1E]
                  bg-white
                  px-3.5
                  py-2.5
                  text-sm
                  font-normal
                  text-[#0B5D1E]
                  hover:bg-emerald-50
                "
              >
                <FileSignature
                  size={15}
                />

                E-Sign
              </button>
            )}


            {contractStatus === "completed" && (
              <span
                className="
                  inline-flex
                  items-center
                  gap-2
                  rounded-xl
                  bg-blue-100
                  px-3.5
                  py-2.5
                  text-sm
                  font-medium
                  text-blue-700
                "
              >
                <CheckCircle2 size={15} />
                Completed
              </span>
            )}

            {contractStatus === "void_requested" && (
              <span className="inline-flex items-center gap-2 rounded-xl bg-amber-100 px-3.5 py-2.5 text-sm font-medium text-amber-800">
                Void Requested
              </span>
            )}

            {contractStatus === "voided" && (
              <span className="inline-flex items-center gap-2 rounded-xl bg-red-100 px-3.5 py-2.5 text-sm font-medium text-red-700">
                Voided
              </span>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}