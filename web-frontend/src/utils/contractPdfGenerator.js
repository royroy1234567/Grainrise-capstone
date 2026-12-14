import { jsPDF } from "jspdf";

// ============================================================
// MEDIA / SIGNATURE URL RESOLUTION
// ============================================================

function getConfiguredApiOrigin() {
  const apiBase = String(import.meta.env.VITE_API_BASE_URL || "").trim();
  if (apiBase && /^https?:\/\//i.test(apiBase)) {
    try {
      return new URL(apiBase).origin;
    } catch {
      return "";
    }
  }
  return "";
}

function isLocalDevHost() {
  if (typeof window === "undefined") {
    return false;
  }
  const host = String(window.location?.hostname || "").toLowerCase();
  return host === "localhost" || host === "127.0.0.1";
}

export function resolveContractMediaUrl(rawValue) {
  const value = String(rawValue || "").trim();
  if (!value) {
    return "";
  }

  if (
    value.startsWith("data:image/") ||
    value.startsWith("http://") ||
    value.startsWith("https://")
  ) {
    return value;
  }

  if (value.startsWith("/media/")) {
    const origin = getConfiguredApiOrigin();
    // In local Vite dev, /media is proxied same-origin to Django (127.0.0.1:8000),
    // avoiding unnecessary cross-origin image/canvas fetch issues.
    if (origin && !(isLocalDevHost() && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin))) {
      return `${origin}${value}`;
    }
    return value;
  }

  return "";
}

export function deriveSignatureStatus(explicitStatus, rawUrl) {
  const norm = String(explicitStatus || "").trim().toLowerCase();
  if (norm === "signed" || norm === "unavailable" || norm === "not_signed") {
    if (norm === "signed" && !resolveContractMediaUrl(rawUrl)) {
      return "unavailable";
    }
    return norm;
  }
  return resolveContractMediaUrl(rawUrl) ? "signed" : "not_signed";
}

// ============================================================
// FORMATTING HELPERS
// ============================================================

function titleCase(value) {
  return String(value || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value, includeTime = false) {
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
    ...(includeTime
      ? {
          hour: "numeric",
          minute: "2-digit",
        }
      : {}),
  }).format(date);
}

function formatPeso(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return "—";
  }
  // Use "PHP" prefix for jsPDF built-in Helvetica font compatibility
  return `PHP ${new Intl.NumberFormat("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(number)}`;
}

function formatQuantity(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return "0 kg";
  }
  return `${new Intl.NumberFormat("en-PH", {
    maximumFractionDigits: 2,
  }).format(number)} kg`;
}

function productTypeLabel(value) {
  const norm = String(value || "").trim().toLowerCase();
  if (norm === "unmilled_palay" || norm === "unmilled palay") {
    return "Unmilled Palay";
  }
  if (norm === "milled_rice" || norm === "milled rice") {
    return "Milled Rice";
  }
  return titleCase(value) || "—";
}

function fulfillmentMethodLabel(value) {
  const norm = String(value || "").trim().toLowerCase();
  if (norm === "buyer_pickup" || norm === "buyer pickup") {
    return "Buyer Pickup";
  }
  if (norm === "farmer_delivery" || norm === "farmer delivery") {
    return "Farmer Delivery";
  }
  return titleCase(value) || "—";
}

function contractSourceLabel(value) {
  const norm = String(value || "").trim().toLowerCase();
  if (norm === "posting_application" || norm === "application") {
    return "Posting Application";
  }
  if (norm === "bidding_offer" || norm === "bidding offer") {
    return "Bidding Offer";
  }
  return titleCase(value) || "—";
}

function joinAddress(parts) {
  return (
    parts
      .map((part) => String(part || "").trim())
      .filter(Boolean)
      .join(", ") || "—"
  );
}

// ============================================================
// IMAGE DECODING & RASTERIZATION FOR jsPDF
// ============================================================

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read signature blob."));
    reader.readAsDataURL(blob);
  });
}

function decodeAndRasterizeImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";

    const timeout = window.setTimeout(() => {
      reject(new Error("Timed out decoding signature image."));
    }, 8000);

    img.onload = () => {
      window.clearTimeout(timeout);
      try {
        const naturalW = img.naturalWidth || img.width || 600;
        const naturalH = img.naturalHeight || img.height || 180;
        if (naturalW <= 0 || naturalH <= 0) {
          reject(new Error("Signature image has zero dimensions."));
          return;
        }

        // Upscale small images cleanly while capping huge bitmaps for crisp PDF output
        const maxDim = 1200;
        const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
        const width = Math.max(1, Math.round(naturalW * scale));
        const height = Math.max(1, Math.round(naturalH * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas context unavailable."));
          return;
        }

        // Paint crisp white paper background so transparent PNG strokes stay visible
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const pngDataUrl = canvas.toDataURL("image/png");
        resolve({
          dataUrl: pngDataUrl,
          width,
          height,
        });
      } catch (err) {
        reject(err);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timeout);
      reject(new Error("Failed to decode signature image."));
    };

    img.src = dataUrl;
  });
}

async function fetchImageBlobSafe(url) {
  const isAbsolute = /^https?:\/\//i.test(url);
  const attempts = isAbsolute
    ? [
        { mode: "cors", credentials: "omit" },
        { mode: "cors", credentials: "include" },
      ]
    : [{ credentials: "same-origin" }];

  for (const init of attempts) {
    try {
      const response = await fetch(url, init);
      if (!response.ok) {
        continue;
      }
      const contentType = String(response.headers.get("content-type") || "").toLowerCase();
      if (contentType && !contentType.startsWith("image/")) {
        continue;
      }
      const blob = await response.blob();
      if (blob && blob.size > 0) {
        return blob;
      }
    } catch {
      // Try next fetch strategy
    }
  }
  return null;
}

async function loadSignatureForPdf(rawUrl, explicitStatus) {
  const status = deriveSignatureStatus(explicitStatus, rawUrl);
  if (status !== "signed") {
    return {
      status,
      image: null,
    };
  }

  const resolvedUrl = resolveContractMediaUrl(rawUrl);
  if (!resolvedUrl) {
    return {
      status: "unavailable",
      image: null,
    };
  }

  try {
    let sourceDataUrl = resolvedUrl;
    if (!resolvedUrl.startsWith("data:image/")) {
      let blob = await fetchImageBlobSafe(resolvedUrl);

      // Fallback to explicit API origin if relative /media fetch failed
      if (!blob && String(rawUrl || "").trim().startsWith("/media/")) {
        const apiOrigin = getConfiguredApiOrigin();
        const fallbackUrl = apiOrigin ? `${apiOrigin}${String(rawUrl).trim()}` : "";
        if (fallbackUrl && fallbackUrl !== resolvedUrl) {
          blob = await fetchImageBlobSafe(fallbackUrl);
        }
      }

      if (!blob) {
        return {
          status: "unavailable",
          image: null,
        };
      }
      sourceDataUrl = await blobToDataUrl(blob);
    }

    const rasterized = await decodeAndRasterizeImage(sourceDataUrl);
    return {
      status: "signed",
      image: rasterized,
    };
  } catch {
    return {
      status: "unavailable",
      image: null,
    };
  }
}

// ============================================================
// MAIN PDF GENERATOR (SHARED BY FARMER & MILLER)
// ============================================================

export async function buildContractPdfDocument(contract) {
  if (!contract) {
    return null;
  }

  const farmerRawSig = contract.farmer_signature_path || contract.farmer_signature || "";
  const millerRawSig = contract.miller_signature_path || contract.miller_signature || "";

  // Load both authentic signatures in parallel regardless of UI blur/reveal toggle state
  const [farmerSig, millerSig] = await Promise.all([
    loadSignatureForPdf(farmerRawSig, contract.farmer_signature_status),
    loadSignatureForPdf(millerRawSig, contract.miller_signature_status),
  ]);

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 18;
  const usableWidth = pageWidth - margin * 2;
  let y = 20;

  const checkPage = (requiredHeight = 10) => {
    if (y + requiredHeight > pageHeight - 18) {
      pdf.addPage();
      y = 20;
    }
  };

  const addTitle = (text) => {
    checkPage(14);
    pdf.setTextColor(15, 23, 42);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.text(String(text), margin, y);
    y += 2;
    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.3);
    pdf.line(margin, y, pageWidth - margin, y);
    y += 6;
  };

  const addRow = (label, value) => {
    const wrapped = pdf.splitTextToSize(String(value ?? "—") || "—", usableWidth - 48);
    const needed = Math.max(6, wrapped.length * 4.5 + 1.5);
    checkPage(needed);

    pdf.setFontSize(9);
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(71, 85, 105);
    pdf.text(`${label}:`, margin, y);

    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(15, 23, 42);
    pdf.text(wrapped, margin + 48, y);

    y += needed;
  };

  const contractedQty = Number(contract.contracted_quantity_kg || 0);
  const fulfilledQty = Number(contract.quantity_fulfilled_kg || 0);
  const remainingQty = Number(
    contract.remaining_quantity_kg ?? Math.max(contractedQty - fulfilledQty, 0)
  );

  const farmAddress = joinAddress([
    contract.farm_street_address,
    contract.farm_barangay,
    contract.farm_municipality,
    contract.farm_province,
    contract.farm_postal_code,
  ]);

  const businessAddress = joinAddress([
    contract.business_street_address,
    contract.business_barangay,
    contract.business_municipality,
    contract.business_province,
    contract.business_postal_code,
  ]);

  const contractSourceNorm = String(contract.contract_source || "").trim().toLowerCase();
  const isPostingApplication =
    contractSourceNorm === "posting_application" || contractSourceNorm === "application";

  // ==========================================================
  // HEADER
  // ==========================================================
  pdf.setTextColor(11, 93, 30);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(18);
  pdf.text("GrainRise Contract", margin, y);

  pdf.setTextColor(100, 116, 139);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text(`Generated: ${formatDate(new Date(), true)}`, pageWidth - margin, y, {
    align: "right",
  });

  y += 7;
  pdf.setTextColor(15, 23, 42);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10.5);
  pdf.text(contract.contract_code || `Contract #${contract.contract_id}`, margin, y);

  y += 5;
  pdf.setDrawColor(11, 93, 30);
  pdf.setLineWidth(0.6);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 9;

  // ==========================================================
  // CONTRACT INFORMATION
  // ==========================================================
  addTitle("Contract Information");
  addRow("Contract ID", contract.contract_code || `Contract #${contract.contract_id}`);
  addRow("Contract Status", titleCase(contract.contract_status));
  addRow("Contract Source", contractSourceLabel(contract.contract_source));
  addRow("Created Date", formatDate(contract.created_at, true));
  addRow("Contract Start Date", formatDate(contract.contract_start_date));
  addRow("Fulfillment Date", formatDate(contract.fulfillment_date));
  if (contract.receivable_batch_no) {
    addRow("Receivable Batch No.", contract.receivable_batch_no);
  }
  if (contract.void_reason) {
    addRow("Void Reason", contract.void_reason);
  }
  y += 4;

  // ==========================================================
  // PARTIES INFORMATION
  // ==========================================================
  addTitle("Farmer Information");
  addRow("Farmer Name", contract.farmer_name || "—");
  addRow("Farm / Farm Lot", contract.farm_name || "Registered Farm");
  if (contract.farmer_email) {
    addRow("Email Address", contract.farmer_email);
  }
  if (contract.farmer_contact_number) {
    addRow("Contact Number", contract.farmer_contact_number);
  }
  if (farmAddress !== "—") {
    addRow("Farm Location", farmAddress);
  }
  y += 4;

  addTitle("Miller / Buyer Information");
  addRow("Receiving Branch", contract.business_name || "—");
  if (contract.organization_name) {
    addRow("Organization", contract.organization_name);
  }
  if (contract.miller_name) {
    addRow("Miller Representative", contract.miller_name);
  }
  if (contract.official_email) {
    addRow("Official Email", contract.official_email);
  }
  if (contract.official_contact_number) {
    addRow("Contact Number", contract.official_contact_number);
  }
  if (businessAddress !== "—") {
    addRow("Business Address", businessAddress);
  }
  y += 4;

  // ==========================================================
  // PRODUCT INFORMATION
  // ==========================================================
  addTitle("Product Information");
  addRow("Product Code", contract.product_code || "—");
  addRow("Product Type", productTypeLabel(contract.product_type));
  addRow("Rice Variety", contract.rice_variety || "—");
  addRow("Grade / Classification", contract.product_grade || "—");
  addRow("Contracted Quantity", formatQuantity(contractedQty));
  addRow("Agreed Price / kg", formatPeso(contract.agreed_price_per_kg));
  addRow("Total Contract Value", formatPeso(contract.total_contract_value));
  if (contract.product_description) {
    addRow("Description", contract.product_description);
  }
  y += 4;

  // ==========================================================
  // FULFILLMENT INFORMATION
  // ==========================================================
  addTitle("Fulfillment Information");
  addRow("Fulfillment Method", fulfillmentMethodLabel(contract.fulfillment_method));
  addRow("Fulfillment Status", titleCase(contract.fulfillment_status || "pending"));
  addRow("Quantity Fulfilled", formatQuantity(fulfilledQty));
  addRow("Remaining Quantity", formatQuantity(remainingQty));
  addRow("Fulfillment Location", contract.fulfillment_location || "—");
  y += 4;

  // ==========================================================
  // CONTRACT TERMS
  // ==========================================================
  addTitle("Contract Terms");
  addRow("Agreed Terms", contract.agreed_terms || "No additional terms recorded.");
  y += 5;

  // ==========================================================
  // ELECTRONIC SIGNATURES (EMBEDDED AUTHENTIC IMAGES)
  // ==========================================================
  const sigSectionHeight = 64;
  checkPage(sigSectionHeight);
  addTitle("Electronic Signatures");

  const colGap = 8;
  const boxWidth = (usableWidth - colGap) / 2;
  const boxHeight = 48;
  const imgBoxPadding = 4;
  const imgAreaTopOffset = 13;
  const imgAreaHeight = 22;

  const drawSignatureColumn = ({
    x,
    roleLabel,
    partyName,
    sigResult,
    signedAt,
    notSignedNote,
  }) => {
    // Outer card
    pdf.setDrawColor(203, 213, 225);
    pdf.setFillColor(248, 250, 252);
    pdf.setLineWidth(0.35);
    pdf.roundedRect(x, y, boxWidth, boxHeight, 2, 2, "FD");

    // Role title
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9.5);
    pdf.setTextColor(15, 23, 42);
    pdf.text(roleLabel, x + imgBoxPadding, y + 6);

    // Status pill text (top-right)
    const statusText =
      sigResult.status === "signed"
        ? "Signed"
        : sigResult.status === "unavailable"
          ? "Unavailable"
          : "Not Signed";

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    if (sigResult.status === "signed") {
      pdf.setTextColor(11, 93, 30);
    } else if (sigResult.status === "unavailable") {
      pdf.setTextColor(180, 83, 9);
    } else {
      pdf.setTextColor(100, 116, 139);
    }
    pdf.text(statusText, x + boxWidth - imgBoxPadding, y + 6, { align: "right" });

    // Party name
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(71, 85, 105);
    const trimmedParty = pdf.splitTextToSize(String(partyName || "—"), boxWidth - imgBoxPadding * 2)[0];
    pdf.text(trimmedParty || "—", x + imgBoxPadding, y + 10.5);

    // Inner signature frame
    const frameX = x + imgBoxPadding;
    const frameY = y + imgAreaTopOffset;
    const frameW = boxWidth - imgBoxPadding * 2;
    const frameH = imgAreaHeight;

    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.3);
    pdf.roundedRect(frameX, frameY, frameW, frameH, 1.5, 1.5, "FD");

    if (sigResult.status === "signed" && sigResult.image?.dataUrl) {
      const innerPad = 2;
      const maxW = frameW - innerPad * 2;
      const maxH = frameH - innerPad * 2;
      const ratio = Math.min(maxW / sigResult.image.width, maxH / sigResult.image.height);
      const drawW = Math.max(1, sigResult.image.width * ratio);
      const drawH = Math.max(1, sigResult.image.height * ratio);
      const drawX = frameX + (frameW - drawW) / 2;
      const drawY = frameY + (frameH - drawH) / 2;

      pdf.addImage(sigResult.image.dataUrl, "PNG", drawX, drawY, drawW, drawH);
    } else {
      pdf.setFont("helvetica", "italic");
      pdf.setFontSize(8.5);
      pdf.setTextColor(100, 116, 139);
      const placeholderText =
        sigResult.status === "unavailable"
          ? "Signature unavailable"
          : notSignedNote || "Not signed";
      const lines = pdf.splitTextToSize(placeholderText, frameW - 6);
      const textStartY = frameY + frameH / 2 - ((lines.length - 1) * 3.5) / 2 + 1;
      pdf.text(lines, frameX + frameW / 2, textStartY, { align: "center" });
    }

    // Signing timestamp line
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(100, 116, 139);
    const timeLabel =
      sigResult.status === "not_signed"
        ? "Signed at: —"
        : `Signed at: ${formatDate(signedAt, true)}`;
    pdf.text(timeLabel, x + imgBoxPadding, y + boxHeight - 4);
  };

  drawSignatureColumn({
    x: margin,
    roleLabel: "Farmer Signature",
    partyName: contract.farmer_name || contract.farm_name || "Farmer",
    sigResult: farmerSig,
    signedAt: contract.farmer_signed_at,
    notSignedNote: "Not signed",
  });

  drawSignatureColumn({
    x: margin + boxWidth + colGap,
    roleLabel: "Miller Signature",
    partyName: contract.business_name || contract.miller_name || "Miller",
    sigResult: millerSig,
    signedAt: contract.miller_signed_at,
    notSignedNote: isPostingApplication
      ? "Not signed (not required for posting approval)"
      : "Not signed",
  });

  y += boxHeight + 6;

  // ==========================================================
  // FOOTER (PAGE NUMBERS)
  // ==========================================================
  const pageCount = pdf.internal.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(120, 130, 145);
    pdf.text("GrainRise Contract System", margin, pageHeight - 10);
    pdf.text(`Page ${page} of ${pageCount}`, pageWidth - margin, pageHeight - 10, {
      align: "right",
    });
  }

  const safeCode = String(contract.contract_code || `contract-${contract.contract_id}`).replace(
    /[^\w.-]+/g,
    "_"
  );
  return {
    pdf,
    filename: `${safeCode}.pdf`,
    farmerSig,
    millerSig,
  };
}

export async function downloadContractPdf(contract) {
  const built = await buildContractPdfDocument(contract);
  if (!built) {
    return null;
  }
  built.pdf.save(built.filename);
  return built;
}
