import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  createPortal,
} from "react-dom";

import {
  Gavel,
  ImageOff,
  Loader2,
  X,
} from "lucide-react";


// ============================================================
// CONSTANTS & TIMEZONE HELPERS (ASIA/MANILA)
// ============================================================

const MANILA_TIMEZONE = "Asia/Manila";
const MANILA_OFFSET = "+08:00";
const MIN_BIDDING_DEADLINE_HOURS = 168; // 7 complete days
const MIN_BIDDING_DEADLINE_MS =
  MIN_BIDDING_DEADLINE_HOURS * 60 * 60 * 1000;
const MIN_BIDDING_DURATION_DAYS = 7;
const MIN_BIDDING_DEADLINE_ERROR =
  "Bidding deadline must be at least 7 days from the current date and time.";

const FIELD_ORDER = [
  "farm_product_id",
  "quantity_open_for_bidding_kg",
  "expected_availability_date",
  "bidding_deadline",
  "minimum_acceptable_price_per_kg",
  "fulfillment_method",
  "preferred_fulfillment_date",
];


const getManilaTodayDateStr = (
  referenceMs = Date.now()
) => {
  const parts = new Intl.DateTimeFormat(
    "en-CA",
    {
      timeZone: MANILA_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }
  ).formatToParts(new Date(referenceMs));

  const map = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  return `${map.year}-${map.month}-${map.day}`;
};


const isValidDateString = (
  dateStr
) => {
  if (!dateStr || typeof dateStr !== "string") {
    return false;
  }

  const trimmed = dateStr.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));

  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
};


const addCalendarDays = (
  dateStr,
  days
) => {
  if (!isValidDateString(dateStr)) {
    return "";
  }

  const [year, month, day] = dateStr
    .trim()
    .split("-")
    .map(Number);

  const utc = new Date(
    Date.UTC(year, month - 1, day + days)
  );

  const y = String(utc.getUTCFullYear()).padStart(4, "0");
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");

  return `${y}-${m}-${d}`;
};


const formatManilaDateDisplay = (
  dateStr
) => {
  if (!isValidDateString(dateStr)) {
    return "—";
  }

  const parsed = new Date(
    `${dateStr.trim()}T12:00:00${MANILA_OFFSET}`
  );

  return new Intl.DateTimeFormat("en-PH", {
    timeZone: MANILA_TIMEZONE,
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(parsed);
};


/**
 * Compute the earliest Philippine calendar date (YYYY-MM-DD) whose
 * 11:59:59 PM Asia/Manila timestamp is >= referenceMs + 168 full hours.
 */
const getEarliestDateFor168Hours = (
  referenceMs = Date.now()
) => {
  const nowSecondsMs =
    Math.floor(referenceMs / 1000) * 1000;
  const minAllowedMs =
    nowSecondsMs + MIN_BIDDING_DEADLINE_MS;
  const candidateDate =
    getManilaTodayDateStr(minAllowedMs);
  const candidateEndMs = new Date(
    `${candidateDate}T23:59:59${MANILA_OFFSET}`
  ).getTime();

  return candidateEndMs >= minAllowedMs
    ? candidateDate
    : addCalendarDays(candidateDate, 1);
};


/**
 * Compute the earliest allowed Bidding Deadline calendar date (YYYY-MM-DD)
 * satisfying BOTH:
 *  1. Expected Harvest / Availability Date + minimum 7 calendar days
 *  2. At least 168 full hours from current Philippine time (Asia/Manila)
 */
const getMinBiddingDeadlineDateStr = (
  availabilityDateStr,
  referenceMs = Date.now()
) => {
  const earliest168Date =
    getEarliestDateFor168Hours(referenceMs);

  if (!isValidDateString(availabilityDateStr)) {
    return earliest168Date;
  }

  const minFromAvailability = addCalendarDays(
    availabilityDateStr,
    MIN_BIDDING_DURATION_DAYS
  );

  if (!minFromAvailability) {
    return earliest168Date;
  }

  return minFromAvailability > earliest168Date
    ? minFromAvailability
    : earliest168Date;
};


/**
 * Established GRAINRISE convention:
 * Convert a selected Bidding Deadline calendar date (YYYY-MM-DD) to
 * end-of-day Philippine Time (11:59:59 PM Asia/Manila / +08:00).
 */
const buildDeadlineFromDate = (
  deadlineDateStr
) => {
  if (!isValidDateString(deadlineDateStr)) {
    return null;
  }

  const trimmed = deadlineDateStr.trim();
  const isoManila = `${trimmed}T23:59:59${MANILA_OFFSET}`;
  const parsed = new Date(isoManila);

  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  const formattedDisplay = new Intl.DateTimeFormat(
    "en-PH",
    {
      timeZone: MANILA_TIMEZONE,
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }
  ).format(parsed);

  return {
    dateStr: trimmed,
    isoManila,
    timestampMs: parsed.getTime(),
    formattedDisplay: `${formattedDisplay} (PHT)`,
  };
};


const sanitizeDecimalInput = (
  rawValue
) => {
  if (rawValue === null || rawValue === undefined) {
    return "";
  }

  const str = String(rawValue).trim();
  const hasLeadingMinus = str.startsWith("-");
  const cleaned = str.replace(/[^\d.]/g, "");
  const dotIndex = cleaned.indexOf(".");

  let normalized;
  if (dotIndex === -1) {
    normalized = cleaned;
  } else {
    const integerPart = cleaned.slice(0, dotIndex);
    const fractionalPart = cleaned
      .slice(dotIndex + 1)
      .replace(/\./g, "")
      .slice(0, 2);
    normalized = `${integerPart}.${fractionalPart}`;
  }

  return hasLeadingMinus ? `-${normalized}` : normalized;
};


const parseDecimalNumber = (
  value
) => {
  if (value === null || value === undefined) {
    return NaN;
  }

  const cleaned = String(value)
    .replace(/,/g, "")
    .trim();

  if (!cleaned) {
    return NaN;
  }

  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
};


const parseManilaDateTime = (
  value
) => {
  if (!value || typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  if (/(?:Z|[+-]\d{2}:\d{2})$/i.test(trimmed)) {
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime())
      ? null
      : parsed;
  }

  const normalized = trimmed.replace(" ", "T");
  const match = normalized.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?$/
  );

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] || "0");
  const secPart = match[6] ? `:${match[6]}` : ":00";

  const isoManila = `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}${secPart}${MANILA_OFFSET}`;
  const parsed = new Date(isoManila);

  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  const checkParts = new Intl.DateTimeFormat(
    "en-CA",
    {
      timeZone: MANILA_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }
  ).formatToParts(parsed);

  const cmap = Object.fromEntries(
    checkParts.map((part) => [part.type, Number(part.value)])
  );

  if (
    cmap.year !== year ||
    cmap.month !== month ||
    cmap.day !== day ||
    cmap.hour !== hour ||
    cmap.minute !== minute ||
    cmap.second !== second
  ) {
    return null;
  }

  return parsed;
};


const validateBiddingDeadlineValue = (
  value,
  referenceMs = Date.now()
) => {
  if (!value || !String(value).trim()) {
    return "Bidding Deadline is required.";
  }

  const parsedDeadline = parseManilaDateTime(
    String(value)
  );

  if (!parsedDeadline) {
    return "Please enter a valid Bidding Deadline.";
  }

  const nowSecondsMs =
    Math.floor(referenceMs / 1000) * 1000;
  const minAllowedMs =
    nowSecondsMs + MIN_BIDDING_DEADLINE_MS;

  if (parsedDeadline.getTime() < minAllowedMs) {
    return MIN_BIDDING_DEADLINE_ERROR;
  }

  return "";
};


// ============================================================
// DEFAULT FORM
// ============================================================

const EMPTY_FORM = {
  farm_product_id: "",
  farm_id: "",

  quantity_open_for_bidding_kg: "",
  minimum_acceptable_price_per_kg: "",

  expected_availability_date: "",
  bidding_deadline: "",

  fulfillment_method: "",
  preferred_fulfillment_date: "",

  additional_terms: "",
  notes_to_millers: "",
};


// ============================================================
// HELPERS
// ============================================================

const formatQuantity = (
  value
) => {
  const number =
    Number(value);

  if (
    !Number.isFinite(number)
  ) {
    return "0 kg";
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


const humanize = (
  value
) => {
  if (!value) {
    return "—";
  }

  return String(value)
    .replaceAll("_", " ")
    .replace(
      /\b\w/g,
      (character) =>
        character.toUpperCase()
    );
};


// ============================================================
// FORM FIELD
// ============================================================

const FormField = ({
  label,
  required = false,
  hint = "",
  error = "",
  fullWidth = false,
  fieldRef = null,
  children,
}) => {
  return (
    <div
      ref={fieldRef}
      className={
        fullWidth
          ? "md:col-span-2"
          : ""
      }
    >
      <label
        className="
          mb-1.5
          block
          text-sm
          font-semibold
          text-slate-700
        "
      >
        {label}

        {required && (
          <span className="ml-1 text-red-500">
            *
          </span>
        )}
      </label>

      {children}

      {error && (
        <p
          role="alert"
          className="
            mt-1.5
            text-xs
            font-medium
            text-red-600
          "
        >
          {error}
        </p>
      )}

      {hint && (
        <p
          className="
            mt-1.5
            text-xs
            leading-5
            text-slate-400
          "
        >
          {hint}
        </p>
      )}
    </div>
  );
};


// ============================================================
// READ ONLY
// ============================================================

const ReadOnlyField = ({
  label,
  value,
}) => {
  return (
    <div>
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
          text-sm
          font-semibold
          text-slate-800
        "
      >
        {value || "—"}
      </p>
    </div>
  );
};


// ============================================================
// COMPONENT
// ============================================================

export default function FarmerContractOpenBiddingModal({
  open,

  products = [],
  farmOptions = [],

  isLoadingProducts = false,
  isLoadingFarmOptions = false,
  isSaving = false,

  error = "",

  onClose,
  onSubmit,
}) {
  const [
    form,
    setForm,
  ] = useState({
    ...EMPTY_FORM,
  });

  const [
    fieldErrors,
    setFieldErrors,
  ] = useState({});

  const [
    todayManila,
    setTodayManila,
  ] = useState(() => getManilaTodayDateStr());

  const [
    showConfirmation,
    setShowConfirmation,
  ] = useState(false);

  const scrollContainerRef = useRef(null);
  const fieldRefs = useRef({});
  const inputRefs = useRef({});
  const pendingScrollFieldRef = useRef(null);

  const setFieldRef = (key) => (node) => {
    fieldRefs.current[key] = node;
  };

  const setInputRef = (key) => (node) => {
    inputRefs.current[key] = node;
  };


  // ==========================================================
  // RESET & DYNAMIC MANILA DATE CLOCK
  // ==========================================================

  useEffect(
    () => {
      if (!open) {
        setShowConfirmation(false);
        pendingScrollFieldRef.current = null;
        return undefined;
      }

      setForm({
        ...EMPTY_FORM,
      });

      setFieldErrors({});
      setTodayManila(getManilaTodayDateStr());
      setShowConfirmation(false);
      pendingScrollFieldRef.current = null;

      const intervalId = setInterval(() => {
        setTodayManila(getManilaTodayDateStr());
      }, 30000);

      return () => {
        clearInterval(intervalId);
      };
    },
    [
      open,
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


  // ==========================================================
  // PRODUCTS ELIGIBLE FOR BIDDING
  // ==========================================================

  const availableProducts =
    useMemo(
      () =>
        products.filter(
          (product) => {
            const availableQuantity =
              Number(
                product.available_quantity_kg
              );

            const normalizedStatus =
              String(
                product.status || ""
              )
                .trim()
                .toLowerCase();

            const isActive =
              !normalizedStatus ||
              normalizedStatus ===
                "active";

            const hasFarm =
              Boolean(
                product.source_farm_id
              );

            const normalizedSourceType =
              String(
                product.acquisition_source_type ??
                  product.source_type ??
                  ""
              )
                .trim()
                .toLowerCase()
                .replace(/[\s-]+/g, "_");

            const isOwnFarm =
              !normalizedSourceType ||
              normalizedSourceType ===
                "own_farm";

            return (
              isActive &&
              hasFarm &&
              isOwnFarm &&
              Number.isFinite(
                availableQuantity
              ) &&
              availableQuantity > 0
            );
          }
        ),
      [
        products,
      ]
    );


  // ==========================================================
  // SELECTED PRODUCT
  // ==========================================================

  const selectedProduct =
    useMemo(
      () =>
        availableProducts.find(
          (product) =>
            String(
              product.farm_product_id
            ) ===
            String(
              form.farm_product_id
            )
        ) || null,
      [
        availableProducts,
        form.farm_product_id,
      ]
    );


  // ==========================================================
  // SELECTED FARM
  // ==========================================================

  const selectedFarm =
    useMemo(
      () =>
        farmOptions.find(
          (farm) =>
            String(
              farm.farm_id
            ) ===
            String(
              form.farm_id
            )
        ) || null,
      [
        farmOptions,
        form.farm_id,
      ]
    );


  // ==========================================================
  // DYNAMIC MIN DATES & SELECTED DEADLINE (ASIA/MANILA)
  // ==========================================================

  const minAvailabilityDate = useMemo(() => {
    const productHarvest =
      selectedProduct?.harvest_acquisition_date;
    if (
      productHarvest &&
      isValidDateString(productHarvest) &&
      productHarvest > todayManila
    ) {
      return productHarvest;
    }
    return todayManila;
  }, [selectedProduct?.harvest_acquisition_date, todayManila]);

  const minBiddingDeadlineDate = useMemo(
    () =>
      getMinBiddingDeadlineDateStr(
        form.expected_availability_date
      ),
    [form.expected_availability_date, todayManila]
  );

  const selectedDeadline = useMemo(
    () => buildDeadlineFromDate(form.bidding_deadline),
    [form.bidding_deadline]
  );

  const minFulfillmentDate = useMemo(() => {
    if (selectedDeadline?.dateStr) {
      return selectedDeadline.dateStr > todayManila
        ? selectedDeadline.dateStr
        : todayManila;
    }
    return minBiddingDeadlineDate > todayManila
      ? minBiddingDeadlineDate
      : todayManila;
  }, [selectedDeadline?.dateStr, minBiddingDeadlineDate, todayManila]);


  // ==========================================================
  // SMOOTH AUTO-SCROLL & FOCUS TO FIRST INVALID FIELD
  // ==========================================================

  const scrollToField = useCallback((fieldKey) => {
    if (!fieldKey) {
      return;
    }

    const fieldEl = fieldRefs.current[fieldKey];
    const containerEl = scrollContainerRef.current;

    if (fieldEl && containerEl) {
      const containerRect =
        containerEl.getBoundingClientRect();
      const fieldRect =
        fieldEl.getBoundingClientRect();
      const relativeTop =
        fieldRect.top -
        containerRect.top +
        containerEl.scrollTop;

      containerEl.scrollTo({
        top: Math.max(0, relativeTop - 20),
        behavior: "smooth",
      });
    } else if (fieldEl?.scrollIntoView) {
      fieldEl.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }

    const inputEl = inputRefs.current[fieldKey];
    if (inputEl && !inputEl.disabled && typeof inputEl.focus === "function") {
      try {
        inputEl.focus({ preventScroll: true });
      } catch {
        inputEl.focus();
      }
    }
  }, []);

  useEffect(() => {
    if (!showConfirmation && pendingScrollFieldRef.current) {
      const targetField = pendingScrollFieldRef.current;
      pendingScrollFieldRef.current = null;
      const frameId = requestAnimationFrame(() => {
        scrollToField(targetField);
      });
      return () => cancelAnimationFrame(frameId);
    }
    return undefined;
  }, [showConfirmation, scrollToField]);


  // ==========================================================
  // FIELD VALIDATION HELPERS
  // ==========================================================

  const validateAllFields = useCallback(
    (currentForm, productForCheck, referenceMs = Date.now()) => {
      const errors = {};
      const currentTodayManila =
        getManilaTodayDateStr(referenceMs);

      if (!productForCheck) {
        errors.farm_product_id =
          "Please select an Inventory product.";
      } else if (!currentForm.farm_id) {
        errors.farm_product_id =
          "The selected product must have a source farm.";
      }

      const quantity = parseDecimalNumber(
        currentForm.quantity_open_for_bidding_kg
      );

      if (!Number.isFinite(quantity) || quantity <= 0) {
        errors.quantity_open_for_bidding_kg =
          "Quantity Open for Bidding must be greater than zero.";
      } else if (productForCheck) {
        const availableQuantity = Number(
          productForCheck.available_quantity_kg
        );
        if (
          Number.isFinite(availableQuantity) &&
          quantity > availableQuantity
        ) {
          errors.quantity_open_for_bidding_kg =
            `Quantity Open for Bidding cannot exceed the product's available quantity (${formatQuantity(availableQuantity)}).`;
        }
      }

      if (
        String(
          currentForm.minimum_acceptable_price_per_kg || ""
        ).trim() !== ""
      ) {
        const minimumPrice = parseDecimalNumber(
          currentForm.minimum_acceptable_price_per_kg
        );
        if (
          !Number.isFinite(minimumPrice) ||
          minimumPrice <= 0
        ) {
          errors.minimum_acceptable_price_per_kg =
            "Minimum Acceptable Price must be greater than zero.";
        }
      }

      const availDateStr = String(
        currentForm.expected_availability_date || ""
      ).trim();

      const productHarvest =
        productForCheck?.harvest_acquisition_date;
      const effectiveMinAvail =
        productHarvest &&
        isValidDateString(productHarvest) &&
        productHarvest > currentTodayManila
          ? productHarvest
          : currentTodayManila;

      const hasValidAvail =
        Boolean(availDateStr) &&
        isValidDateString(availDateStr) &&
        availDateStr >= currentTodayManila &&
        availDateStr >= effectiveMinAvail;

      if (!availDateStr) {
        errors.expected_availability_date =
          "Expected Harvest / Availability Date is required.";
      } else if (!isValidDateString(availDateStr)) {
        errors.expected_availability_date =
          "Please select a valid Expected Harvest / Availability Date.";
      } else if (availDateStr < currentTodayManila) {
        errors.expected_availability_date =
          "Expected Harvest / Availability Date cannot be in the past.";
      } else if (availDateStr < effectiveMinAvail) {
        errors.expected_availability_date =
          `Expected Harvest / Availability Date cannot be earlier than the product's scheduled harvest date (${formatManilaDateDisplay(effectiveMinAvail)}).`;
      }

      const deadlineDateStr = String(
        currentForm.bidding_deadline || ""
      ).trim();

      const minDeadlineDate = getMinBiddingDeadlineDateStr(
        hasValidAvail ? availDateStr : "",
        referenceMs
      );

      let resolvedDeadline = null;

      if (!deadlineDateStr) {
        errors.bidding_deadline =
          "Bidding Deadline is required.";
      } else if (!isValidDateString(deadlineDateStr)) {
        errors.bidding_deadline =
          "Please select a valid Bidding Deadline date.";
      } else {
        const builtDeadline =
          buildDeadlineFromDate(deadlineDateStr);

        if (!builtDeadline) {
          errors.bidding_deadline =
            "Please select a valid Bidding Deadline date.";
        } else {
          const min168Err = validateBiddingDeadlineValue(
            builtDeadline.isoManila,
            referenceMs
          );
          if (min168Err) {
            errors.bidding_deadline = min168Err;
          } else if (
            hasValidAvail &&
            deadlineDateStr < minDeadlineDate
          ) {
            errors.bidding_deadline =
              `Bidding Deadline must be on or after ${formatManilaDateDisplay(minDeadlineDate)} (at least 7 calendar days after Expected Harvest / Availability Date).`;
          } else {
            resolvedDeadline = builtDeadline;
          }
        }
      }

      if (!currentForm.fulfillment_method) {
        errors.fulfillment_method =
          "Fulfillment Method is required.";
      }

      const fulfillmentDateStr = String(
        currentForm.preferred_fulfillment_date || ""
      ).trim();

      if (!fulfillmentDateStr) {
        errors.preferred_fulfillment_date =
          "Preferred Fulfillment Date is required.";
      } else if (!isValidDateString(fulfillmentDateStr)) {
        errors.preferred_fulfillment_date =
          "Please select a valid Preferred Fulfillment Date.";
      } else if (fulfillmentDateStr < currentTodayManila) {
        errors.preferred_fulfillment_date =
          "Preferred Fulfillment Date cannot be in the past.";
      } else if (
        resolvedDeadline &&
        fulfillmentDateStr < resolvedDeadline.dateStr
      ) {
        errors.preferred_fulfillment_date =
          `Preferred Fulfillment Date must be on or after the Bidding Deadline (${formatManilaDateDisplay(resolvedDeadline.dateStr)}).`;
      } else if (
        hasValidAvail &&
        fulfillmentDateStr < availDateStr
      ) {
        errors.preferred_fulfillment_date =
          "Preferred Fulfillment Date cannot be earlier than Expected Harvest / Availability Date.";
      }

      const firstErrorField =
        FIELD_ORDER.find((key) => Boolean(errors[key])) ||
        null;

      return {
        errors,
        firstErrorField,
        resolvedDeadline,
      };
    },
    []
  );


  // ==========================================================
  // UPDATE FIELD
  // ==========================================================

  const updateField = (
    field,
    rawValue
  ) => {
    const value =
      field === "quantity_open_for_bidding_kg" ||
      field === "minimum_acceptable_price_per_kg"
        ? sanitizeDecimalInput(rawValue)
        : rawValue;

    const nowMs = Date.now();
    const currentTodayManila =
      getManilaTodayDateStr(nowMs);
    setTodayManila(currentTodayManila);

    const nextForm = {
      ...form,
      [field]: value,
    };

    // If Expected Harvest / Availability Date changes, immediately check
    // whether the previously selected Bidding Deadline became invalid and clear it.
    let deadlineWasCleared = false;
    if (
      field === "expected_availability_date" &&
      nextForm.bidding_deadline
    ) {
      const nextMinDeadline = getMinBiddingDeadlineDateStr(
        value,
        nowMs
      );
      if (
        !isValidDateString(nextForm.bidding_deadline) ||
        nextForm.bidding_deadline < nextMinDeadline
      ) {
        nextForm.bidding_deadline = "";
        deadlineWasCleared = true;
      }
    }

    setForm(nextForm);

    const { errors: freshErrors } = validateAllFields(
      nextForm,
      selectedProduct,
      nowMs
    );

    setFieldErrors((prev) => {
      const updated = { ...prev };

      if (field === "expected_availability_date") {
        if (value) {
          if (freshErrors.expected_availability_date) {
            updated.expected_availability_date =
              freshErrors.expected_availability_date;
          } else {
            delete updated.expected_availability_date;
          }
        } else {
          delete updated.expected_availability_date;
        }

        if (deadlineWasCleared) {
          delete updated.bidding_deadline;
        } else if (nextForm.bidding_deadline) {
          if (freshErrors.bidding_deadline) {
            updated.bidding_deadline =
              freshErrors.bidding_deadline;
          } else {
            delete updated.bidding_deadline;
          }
        }

        if (nextForm.preferred_fulfillment_date) {
          if (freshErrors.preferred_fulfillment_date) {
            updated.preferred_fulfillment_date =
              freshErrors.preferred_fulfillment_date;
          } else {
            delete updated.preferred_fulfillment_date;
          }
        }
      } else if (field === "bidding_deadline") {
        if (value) {
          if (freshErrors.bidding_deadline) {
            updated.bidding_deadline =
              freshErrors.bidding_deadline;
          } else {
            delete updated.bidding_deadline;
          }
        } else {
          delete updated.bidding_deadline;
        }

        if (nextForm.preferred_fulfillment_date) {
          if (freshErrors.preferred_fulfillment_date) {
            updated.preferred_fulfillment_date =
              freshErrors.preferred_fulfillment_date;
          } else {
            delete updated.preferred_fulfillment_date;
          }
        }
      } else {
        if (!freshErrors[field]) {
          delete updated[field];
        } else if (
          prev[field] ||
          (field === "preferred_fulfillment_date" && value)
        ) {
          updated[field] = freshErrors[field];
        }
      }

      return updated;
    });
  };


  // ==========================================================
  // PRODUCT SELECTION
  // ==========================================================

  const handleProductChange = (
    value
  ) => {
    const product =
      availableProducts.find(
        (item) =>
          String(
            item.farm_product_id
          ) === String(value)
      );

    const nowMs = Date.now();
    const currentTodayManila =
      getManilaTodayDateStr(nowMs);
    setTodayManila(currentTodayManila);

    if (!product) {
      setForm({
        ...EMPTY_FORM,
      });
      setFieldErrors({});
      return;
    }

    // Only pre-fill expected_availability_date if the product's harvest date is
    // today or in the future (already-harvested products should not prefill a past date).
    const prefillAvailability =
      product.harvest_acquisition_date &&
      isValidDateString(product.harvest_acquisition_date) &&
      product.harvest_acquisition_date >= currentTodayManila
        ? product.harvest_acquisition_date
        : "";

    const nextMinDeadline = getMinBiddingDeadlineDateStr(
      prefillAvailability,
      nowMs
    );

    const keptDeadline =
      form.bidding_deadline &&
      isValidDateString(form.bidding_deadline) &&
      form.bidding_deadline >= nextMinDeadline
        ? form.bidding_deadline
        : "";

    const nextForm = {
      ...form,
      farm_product_id: String(product.farm_product_id),
      farm_id: String(product.source_farm_id || ""),
      expected_availability_date: prefillAvailability,
      bidding_deadline: keptDeadline,
    };

    setForm(nextForm);

    const { errors: freshErrors } = validateAllFields(
      nextForm,
      product,
      nowMs
    );

    setFieldErrors((prev) => {
      const updated = { ...prev };
      delete updated.farm_product_id;

      if (nextForm.quantity_open_for_bidding_kg) {
        if (freshErrors.quantity_open_for_bidding_kg) {
          updated.quantity_open_for_bidding_kg =
            freshErrors.quantity_open_for_bidding_kg;
        } else {
          delete updated.quantity_open_for_bidding_kg;
        }
      }

      delete updated.expected_availability_date;
      if (!keptDeadline) {
        delete updated.bidding_deadline;
      } else if (freshErrors.bidding_deadline) {
        updated.bidding_deadline = freshErrors.bidding_deadline;
      } else {
        delete updated.bidding_deadline;
      }

      if (nextForm.preferred_fulfillment_date) {
        if (freshErrors.preferred_fulfillment_date) {
          updated.preferred_fulfillment_date =
            freshErrors.preferred_fulfillment_date;
        } else {
          delete updated.preferred_fulfillment_date;
        }
      }

      return updated;
    });
  };


  // ==========================================================
  // SUBMIT (OPENS CONFIRMATION MODAL)
  // ==========================================================

  const handleSubmit = (
    event
  ) => {
    event.preventDefault();

    const nowMs = Date.now();
    setTodayManila(getManilaTodayDateStr(nowMs));

    const {
      errors,
      firstErrorField,
    } = validateAllFields(
      form,
      selectedProduct,
      nowMs
    );

    if (firstErrorField) {
      setFieldErrors(errors);
      scrollToField(firstErrorField);
      return;
    }

    setFieldErrors({});
    setShowConfirmation(true);
  };


  // ==========================================================
  // FINAL CONFIRMATION SUBMISSION
  // ==========================================================

  const handleFinalSubmit = async () => {
    if (isSaving) {
      return;
    }

    const nowMs = Date.now();
    setTodayManila(getManilaTodayDateStr(nowMs));

    // Re-validate freshly at final submission time so an outdated
    // selection cannot bypass the minimum 7-day / 168-hour deadline rule.
    const {
      errors,
      firstErrorField,
      resolvedDeadline,
    } = validateAllFields(
      form,
      selectedProduct,
      nowMs
    );

    if (firstErrorField || !resolvedDeadline) {
      setFieldErrors(errors);
      pendingScrollFieldRef.current =
        firstErrorField || "bidding_deadline";
      setShowConfirmation(false);
      return;
    }

    const parsedQuantity = parseDecimalNumber(
      form.quantity_open_for_bidding_kg
    );
    const parsedMinPrice =
      String(
        form.minimum_acceptable_price_per_kg || ""
      ).trim() !== ""
        ? parseDecimalNumber(
            form.minimum_acceptable_price_per_kg
          )
        : null;

    try {
      await onSubmit?.({
        farm_id: Number(form.farm_id),
        farm_product_id: Number(form.farm_product_id),
        quantity_open_for_bidding_kg: parsedQuantity,
        minimum_acceptable_price_per_kg: parsedMinPrice,
        expected_availability_date:
          form.expected_availability_date,
        bidding_deadline: resolvedDeadline.isoManila,
        fulfillment_method: form.fulfillment_method,
        preferred_fulfillment_date:
          form.preferred_fulfillment_date,
        additional_terms: form.additional_terms.trim(),
        notes_to_millers: form.notes_to_millers.trim(),
      });
    } catch {
      // Error is displayed via the `error` prop while keeping confirmation open.
    }
  };


  // ==========================================================
  // CLEAR FORM
  // ==========================================================

  const handleClear = () => {
    if (isSaving) {
      return;
    }

    setForm({
      ...EMPTY_FORM,
    });

    setFieldErrors({});
    setTodayManila(getManilaTodayDateStr());
  };


  // ==========================================================
  // CLOSE
  // ==========================================================

  const handleClose = () => {
    if (isSaving) {
      return;
    }

    setShowConfirmation(false);
    onClose?.();
  };


  if (!open) {
    return null;
  }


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
      {showConfirmation ? (
        /* Confirmation Modal Card */
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-open-bidding-title"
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
                <Gavel size={20} />
              </div>

              <div>
                <h3
                  id="confirm-open-bidding-title"
                  className="
                    text-xl
                    font-bold
                    text-slate-900
                  "
                >
                  Confirm Open Bidding
                </h3>

                <p
                  className="
                    mt-1
                    text-sm
                    leading-5
                    text-slate-500
                  "
                >
                  Are you sure you want to create this open bidding? Please review the information before proceeding.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isSaving}
              onClick={() => setShowConfirmation(false)}
              aria-label="Return to Create Open Bidding"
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
          <div
            className="
              min-h-0
              flex-1
              space-y-4
              overflow-y-auto
              bg-slate-50/30
              px-5
              py-5
              sm:px-6
            "
          >
            {error && (
              <div
                role="alert"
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

            {/* Product & Farm Details */}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                Product & Farm Details
              </h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
                <div>
                  <span className="block text-xs text-slate-500">Product</span>
                  <span className="font-semibold text-slate-800">
                    {selectedProduct?.variety_name ||
                      selectedProduct?.rice_variety ||
                      selectedProduct?.product_name ||
                      "—"}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Source Farm</span>
                  <span className="font-semibold text-slate-800">
                    {selectedFarm?.farm_lot_name ||
                      selectedFarm?.farm_name ||
                      selectedProduct?.source_farm_name ||
                      "—"}
                  </span>
                </div>
              </div>
            </div>

            {/* Bidding & Schedule */}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                Bidding & Schedule
              </h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
                <div>
                  <span className="block text-xs text-slate-500">Quantity Open for Bidding</span>
                  <span className="font-semibold text-slate-800">
                    {formatQuantity(parseDecimalNumber(form.quantity_open_for_bidding_kg))}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Minimum Acceptable Price</span>
                  <span className="font-semibold text-slate-800">
                    {String(form.minimum_acceptable_price_per_kg || "").trim()
                      ? `${formatPeso(parseDecimalNumber(form.minimum_acceptable_price_per_kg))} / kg`
                      : "None"}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Bidding Deadline</span>
                  <span className="font-semibold text-slate-800">
                    {selectedDeadline?.formattedDisplay || "—"}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Fulfillment Method</span>
                  <span className="font-semibold text-slate-800">
                    {humanize(form.fulfillment_method)}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Expected Harvest / Availability Date</span>
                  <span className="font-semibold text-slate-800">
                    {form.expected_availability_date || "—"}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Preferred Fulfillment Date</span>
                  <span className="font-semibold text-slate-800">
                    {form.preferred_fulfillment_date || "—"}
                  </span>
                </div>
              </div>
            </div>

            {/* Terms & Notes (if any) */}
            {(Boolean(form.notes_to_millers) || Boolean(form.additional_terms)) && (
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Terms & Notes
                </h4>
                {form.notes_to_millers && (
                  <div>
                    <span className="block text-xs text-slate-500">Notes to Millers</span>
                    <p className="mt-0.5 text-sm text-slate-700 whitespace-pre-wrap">
                      {form.notes_to_millers}
                    </p>
                  </div>
                )}
                {form.additional_terms && (
                  <div>
                    <span className="block text-xs text-slate-500">Additional Terms</span>
                    <p className="mt-0.5 text-sm text-slate-700 whitespace-pre-wrap">
                      {form.additional_terms}
                    </p>
                  </div>
                )}
              </div>
            )}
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
              onClick={handleFinalSubmit}
              className="
                inline-flex
                min-w-[165px]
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
                  Creating...
                </>
              ) : (
                "Confirm Bidding"
              )}
            </button>
          </div>
        </div>
      ) : (
        <form
          role="dialog"
          aria-modal="true"
          aria-labelledby="farmer-open-bidding-title"
          noValidate
          onClick={(e) => e.stopPropagation()}
          onSubmit={handleSubmit}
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
              <Gavel size={20} />
            </div>


            <div>
              <h3
                id="farmer-open-bidding-title"
                className="
                  text-xl
                  font-bold
                  text-slate-900
                "
              >
                Create Open Bidding
              </h3>

              <p
                className="
                  mt-1
                  text-sm
                  leading-5
                  text-slate-500
                "
              >
                Offer an available Inventory product for Miller bidding.
              </p>
            </div>
          </div>


          <button
            type="button"
            disabled={isSaving}
            onClick={handleClose}
            aria-label="Close create open bidding"
            className="
              rounded-lg
              p-2
              text-slate-500
              transition
              hover:bg-slate-100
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
          ref={scrollContainerRef}
          className="
            min-h-0
            flex-1
            space-y-6
            overflow-y-auto
            bg-slate-50/30
            px-5
            py-5
            sm:px-6
          "
        >

          {/* SERVER / API ERROR */}

          {error && (
            <div
              role="alert"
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


          {/* =================================================
              PRODUCT
          ================================================= */}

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
                bg-slate-50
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
                Product Information
              </h4>

              <p
                className="
                  mt-0.5
                  text-xs
                  text-slate-500
                "
              >
                Select an available product already recorded in your Farm Inventory.
              </p>
            </div>


            <div
              className="
                grid
                gap-4
                p-4
                md:grid-cols-2
              "
            >

              <FormField
                label="Inventory Product"
                required
                fullWidth
                fieldRef={setFieldRef("farm_product_id")}
                error={fieldErrors.farm_product_id}
              >
                <select
                  ref={setInputRef("farm_product_id")}
                  value={
                    form.farm_product_id
                  }
                  disabled={
                    isSaving ||
                    isLoadingProducts
                  }
                  aria-invalid={Boolean(fieldErrors.farm_product_id)}
                  onChange={(
                    event
                  ) =>
                    handleProductChange(
                      event.target.value
                    )
                  }
                  className={`
                    w-full
                    rounded-lg
                    border
                    bg-white
                    px-3
                    py-2.5
                    text-sm
                    text-slate-800
                    outline-none
                    focus:ring-1
                    disabled:cursor-not-allowed
                    disabled:bg-slate-100
                    ${
                      fieldErrors.farm_product_id
                        ? "border-red-400 focus:border-red-500 focus:ring-red-500"
                        : "border-slate-300 focus:border-green-600 focus:ring-green-600"
                    }
                  `}
                >
                  <option value="">
                    {isLoadingProducts
                      ? "Loading Inventory products..."
                      : "Select Inventory Product"}
                  </option>

                  {availableProducts.map(
                    (
                      product
                    ) => (
                      <option
                        key={
                          product.farm_product_id
                        }
                        value={
                          product.farm_product_id
                        }
                      >
                        {product.product_code} —{" "}
                        {product.rice_variety} —{" "}
                        {formatQuantity(
                          product.available_quantity_kg
                        )}{" "}
                        available
                      </option>
                    )
                  )}
                </select>

                {!isLoadingProducts &&
                  availableProducts.length ===
                    0 && (
                    <p
                      className="
                        mt-2
                        text-xs
                        text-amber-600
                      "
                    >
                      No eligible own-farm Inventory product with available stock was found.
                    </p>
                  )}
              </FormField>


              {selectedProduct && (
                <div
                  className="
                    md:col-span-2
                  "
                >
                  <div
                    className="
                      flex
                      flex-col
                      gap-4
                      rounded-xl
                      border
                      border-green-100
                      bg-green-50/40
                      p-4
                      sm:flex-row
                    "
                  >

                    {selectedProduct.product_image ? (
                      <img
                        src={
                          selectedProduct.product_image
                        }
                        alt={
                          selectedProduct.rice_variety ||
                          "Rice product"
                        }
                        className="
                          h-32
                          w-full
                          shrink-0
                          rounded-xl
                          border
                          border-slate-200
                          object-cover
                          sm:w-36
                        "
                      />
                    ) : (
                      <div
                        className="
                          flex
                          h-32
                          w-full
                          shrink-0
                          items-center
                          justify-center
                          rounded-xl
                          border
                          border-slate-200
                          bg-white
                          text-slate-400
                          sm:w-36
                        "
                      >
                        <ImageOff
                          size={24}
                        />
                      </div>
                    )}


                    <div
                      className="
                        grid
                        flex-1
                        gap-4
                        sm:grid-cols-2
                      "
                    >
                      <ReadOnlyField
                        label="Product Type"
                        value={
                          humanize(
                            selectedProduct.product_type
                          )
                        }
                      />

                      <ReadOnlyField
                        label="Rice Variety"
                        value={
                          selectedProduct.rice_variety
                        }
                      />

                      <ReadOnlyField
                        label="Product Grade"
                        value={
                          selectedProduct.product_grade ||
                          "—"
                        }
                      />

                      <ReadOnlyField
                        label="Available Quantity"
                        value={
                          formatQuantity(
                            selectedProduct.available_quantity_kg
                          )
                        }
                      />

                      <ReadOnlyField
                        label="Current Selling Price"
                        value={
                          selectedProduct.selling_price_per_kg
                            ? `${formatPeso(
                                selectedProduct.selling_price_per_kg
                              )} / kg`
                            : "—"
                        }
                      />

                      <ReadOnlyField
                        label="Harvest / Acquisition Date"
                        value={
                          selectedProduct.harvest_acquisition_date ||
                          "—"
                        }
                      />
                    </div>
                  </div>


                  {selectedProduct.description && (
                    <div
                      className="
                        mt-3
                        rounded-lg
                        border
                        border-slate-200
                        bg-white
                        p-3
                      "
                    >
                      <p
                        className="
                          text-xs
                          font-medium
                          text-slate-400
                        "
                      >
                        Product Description
                      </p>

                      <p
                        className="
                          mt-1
                          text-sm
                          leading-6
                          text-slate-700
                        "
                      >
                        {selectedProduct.description}
                      </p>
                    </div>
                  )}
                </div>
              )}


              <FormField
                label="Quantity Open for Bidding (kg)"
                required
                fieldRef={setFieldRef("quantity_open_for_bidding_kg")}
                error={fieldErrors.quantity_open_for_bidding_kg}
                hint={
                  selectedProduct
                    ? Number(
                        selectedProduct.reserved_committed_quantity_kg
                      ) > 0
                      ? `Maximum available: ${formatQuantity(
                          selectedProduct.available_quantity_kg
                        )} (${formatQuantity(
                          selectedProduct.reserved_committed_quantity_kg
                        )} reserved)`
                      : `Maximum available: ${formatQuantity(
                          selectedProduct.available_quantity_kg
                        )}`
                    : ""
                }
              >
                <input
                  ref={setInputRef("quantity_open_for_bidding_kg")}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  disabled={
                    isSaving ||
                    !selectedProduct
                  }
                  aria-invalid={Boolean(fieldErrors.quantity_open_for_bidding_kg)}
                  value={
                    form.quantity_open_for_bidding_kg
                  }
                  onChange={(
                    event
                  ) =>
                    updateField(
                      "quantity_open_for_bidding_kg",
                      event.target.value
                    )
                  }
                  placeholder="0.00"
                  className={`
                    w-full
                    rounded-lg
                    border
                    px-3
                    py-2.5
                    text-sm
                    outline-none
                    focus:ring-1
                    disabled:bg-slate-100
                    ${
                      fieldErrors.quantity_open_for_bidding_kg
                        ? "border-red-400 focus:border-red-500 focus:ring-red-500"
                        : "border-slate-300 focus:border-green-600 focus:ring-green-600"
                    }
                  `}
                />
              </FormField>


              <FormField
                label="Expected Harvest / Availability Date"
                required
                fieldRef={setFieldRef("expected_availability_date")}
                error={fieldErrors.expected_availability_date}
                hint="Philippine Time (Asia/Manila). Bidding Deadline must be at least 7 calendar days after this date."
              >
                <input
                  ref={setInputRef("expected_availability_date")}
                  type="date"
                  min={minAvailabilityDate}
                  disabled={
                    isSaving ||
                    !selectedProduct
                  }
                  aria-invalid={Boolean(fieldErrors.expected_availability_date)}
                  value={
                    form.expected_availability_date
                  }
                  onChange={(
                    event
                  ) =>
                    updateField(
                      "expected_availability_date",
                      event.target.value
                    )
                  }
                  className={`
                    w-full
                    rounded-lg
                    border
                    px-3
                    py-2.5
                    text-sm
                    outline-none
                    focus:ring-1
                    disabled:bg-slate-100
                    ${
                      fieldErrors.expected_availability_date
                        ? "border-red-400 focus:border-red-500 focus:ring-red-500"
                        : "border-slate-300 focus:border-green-600 focus:ring-green-600"
                    }
                  `}
                />
              </FormField>

            </div>
          </section>


          {/* =================================================
              FARM
          ================================================= */}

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
                bg-slate-50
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
                Farm Information
              </h4>

              <p
                className="
                  mt-0.5
                  text-xs
                  text-slate-500
                "
              >
                The source farm is taken automatically from the selected Inventory product.
              </p>
            </div>


            <div
              className="
                grid
                gap-4
                p-4
                md:grid-cols-2
              "
            >
              <ReadOnlyField
                label="Farm / Farm Lot"
                value={
                  isLoadingFarmOptions
                    ? "Loading..."
                    : selectedFarm?.farm_name ||
                      selectedProduct?.source_farm_name ||
                      "Select an Inventory product"
                }
              />

              <ReadOnlyField
                label="Farm Location"
                value={
                  isLoadingFarmOptions
                    ? "Loading..."
                    : selectedFarm?.farm_location ||
                      selectedProduct?.source_farm_location ||
                      "—"
                }
              />
            </div>
          </section>


          {/* =================================================
              BIDDING DETAILS
          ================================================= */}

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
                bg-slate-50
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
                Bidding Details
              </h4>
            </div>


            <div
              className="
                grid
                gap-4
                p-4
                md:grid-cols-2
              "
            >

              <FormField
                label="Bidding Deadline"
                required
                fieldRef={setFieldRef("bidding_deadline")}
                error={fieldErrors.bidding_deadline}
                hint={
                  form.expected_availability_date &&
                  isValidDateString(form.expected_availability_date)
                    ? `Earliest allowed: ${formatManilaDateDisplay(minBiddingDeadlineDate)}. Closes at 11:59 PM Philippine Time.`
                    : `Earliest allowed: ${formatManilaDateDisplay(minBiddingDeadlineDate)} (minimum 7 days). Closes at 11:59 PM Philippine Time.`
                }
              >
                <input
                  ref={setInputRef("bidding_deadline")}
                  type="date"
                  min={minBiddingDeadlineDate}
                  disabled={isSaving}
                  aria-invalid={Boolean(fieldErrors.bidding_deadline)}
                  value={form.bidding_deadline}
                  onChange={(event) =>
                    updateField(
                      "bidding_deadline",
                      event.target.value
                    )
                  }
                  className={`
                    w-full
                    rounded-lg
                    border
                    px-3
                    py-2.5
                    text-sm
                    outline-none
                    focus:ring-1
                    disabled:bg-slate-100
                    ${
                      fieldErrors.bidding_deadline
                        ? "border-red-400 focus:border-red-500 focus:ring-red-500"
                        : "border-slate-300 focus:border-green-600 focus:ring-green-600"
                    }
                  `}
                />
              </FormField>


              <FormField
                label="Minimum Acceptable Price per kg"
                fieldRef={setFieldRef("minimum_acceptable_price_per_kg")}
                error={fieldErrors.minimum_acceptable_price_per_kg}
                hint="Optional. Leave blank if you do not want to set a minimum."
              >
                <input
                  ref={setInputRef("minimum_acceptable_price_per_kg")}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  disabled={isSaving}
                  aria-invalid={Boolean(fieldErrors.minimum_acceptable_price_per_kg)}
                  value={
                    form.minimum_acceptable_price_per_kg
                  }
                  onChange={(
                    event
                  ) =>
                    updateField(
                      "minimum_acceptable_price_per_kg",
                      event.target.value
                    )
                  }
                  placeholder="₱ 0.00"
                  className={`
                    w-full
                    rounded-lg
                    border
                    px-3
                    py-2.5
                    text-sm
                    outline-none
                    focus:ring-1
                    ${
                      fieldErrors.minimum_acceptable_price_per_kg
                        ? "border-red-400 focus:border-red-500 focus:ring-red-500"
                        : "border-slate-300 focus:border-green-600 focus:ring-green-600"
                    }
                  `}
                />
              </FormField>


              <FormField
                label="Fulfillment Method"
                required
                fieldRef={setFieldRef("fulfillment_method")}
                error={fieldErrors.fulfillment_method}
              >
                <select
                  ref={setInputRef("fulfillment_method")}
                  disabled={isSaving}
                  aria-invalid={Boolean(fieldErrors.fulfillment_method)}
                  value={
                    form.fulfillment_method
                  }
                  onChange={(
                    event
                  ) =>
                    updateField(
                      "fulfillment_method",
                      event.target.value
                    )
                  }
                  className={`
                    w-full
                    rounded-lg
                    border
                    bg-white
                    px-3
                    py-2.5
                    text-sm
                    outline-none
                    focus:ring-1
                    ${
                      fieldErrors.fulfillment_method
                        ? "border-red-400 focus:border-red-500 focus:ring-red-500"
                        : "border-slate-300 focus:border-green-600 focus:ring-green-600"
                    }
                  `}
                >
                  <option value="">
                    Select Fulfillment Method
                  </option>

                  <option value="buyer_pickup">
                    Buyer Pickup
                  </option>

                  <option value="farmer_delivery">
                    Farmer Delivery
                  </option>
                </select>
              </FormField>


              <FormField
                label="Preferred Fulfillment Date"
                required
                fieldRef={setFieldRef("preferred_fulfillment_date")}
                error={fieldErrors.preferred_fulfillment_date}
                hint={
                  selectedDeadline
                    ? `Must be on or after ${formatManilaDateDisplay(selectedDeadline.dateStr)}.`
                    : "Must be on or after the selected Bidding Deadline date."
                }
              >
                <input
                  ref={setInputRef("preferred_fulfillment_date")}
                  type="date"
                  min={minFulfillmentDate}
                  disabled={isSaving}
                  aria-invalid={Boolean(fieldErrors.preferred_fulfillment_date)}
                  value={
                    form.preferred_fulfillment_date
                  }
                  onChange={(
                    event
                  ) =>
                    updateField(
                      "preferred_fulfillment_date",
                      event.target.value
                    )
                  }
                  className={`
                    w-full
                    rounded-lg
                    border
                    px-3
                    py-2.5
                    text-sm
                    outline-none
                    focus:ring-1
                    ${
                      fieldErrors.preferred_fulfillment_date
                        ? "border-red-400 focus:border-red-500 focus:ring-red-500"
                        : "border-slate-300 focus:border-green-600 focus:ring-green-600"
                    }
                  `}
                />
              </FormField>


              <FormField
                label="Additional Terms"
                hint={`${form.additional_terms.length}/1500 characters`}
                fullWidth
              >
                <textarea
                  rows={4}
                  maxLength={1500}
                  disabled={isSaving}
                  value={
                    form.additional_terms
                  }
                  onChange={(
                    event
                  ) =>
                    updateField(
                      "additional_terms",
                      event.target.value
                    )
                  }
                  placeholder="Optional terms or conditions for this bidding."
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
                    focus:border-green-600
                    focus:ring-1
                    focus:ring-green-600
                  "
                />
              </FormField>


              <FormField
                label="Notes to Millers / Buyers"
                hint={`${form.notes_to_millers.length}/1500 characters`}
                fullWidth
              >
                <textarea
                  rows={4}
                  maxLength={1500}
                  disabled={isSaving}
                  value={
                    form.notes_to_millers
                  }
                  onChange={(
                    event
                  ) =>
                    updateField(
                      "notes_to_millers",
                      event.target.value
                    )
                  }
                  placeholder="Optional information you want bidders to know."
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
                    focus:border-green-600
                    focus:ring-1
                    focus:ring-green-600
                  "
                />
              </FormField>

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
            onClick={handleClear}
            className="
              rounded-lg
              border
              border-slate-300
              bg-white
              px-5
              py-2.5
              text-sm
              font-semibold
              text-slate-700
              transition
              hover:bg-slate-50
              disabled:cursor-not-allowed
              disabled:opacity-50
              cursor-pointer
            "
          >
            Clear
          </button>


          <button
            type="submit"
            disabled={
              isSaving ||
              isLoadingProducts ||
              isLoadingFarmOptions
            }
            className="
              inline-flex
              min-w-[165px]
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
                <Loader2
                  size={16}
                  className="animate-spin"
                />

                Opening...
              </>
            ) : (
              "Open for Bidding"
            )}
          </button>
        </div>

      </form>
      )}
    </div>,
    document.body
  );
}