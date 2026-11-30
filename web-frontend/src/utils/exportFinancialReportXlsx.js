import ExcelJS from "exceljs";

const PHP_CURRENCY_FMT = '"₱"#,##0.00';
const QTY_KG_FMT = '#,##0.##" kg"';

function toNumericOrNull(val) {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number") return Number.isFinite(val) ? val : null;
  const cleaned = String(val).replace(/[₱,\s]/g, "").replace(/kg$/i, "").trim();
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function safeText(val, fallback = "N/A") {
  if (val === null || val === undefined) return fallback;
  const s = String(val).trim();
  return s || fallback;
}

function formatDateRangeLabel(startDate, endDate) {
  if (startDate && endDate) return `${startDate} to ${endDate}`;
  if (startDate) return `From ${startDate}`;
  if (endDate) return `Until ${endDate}`;
  return "All Dates";
}

function styleHeaderRow(row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0B5D1E" },
  };
  row.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
  row.height = 24;
}

function autoFitColumns(sheet, minWidth = 14, maxWidth = 42) {
  sheet.columns.forEach((col) => {
    let maxLen = minWidth;
    col.eachCell({ includeEmpty: false }, (cell) => {
      const val = cell.value;
      const text =
        val && typeof val === "object" && "result" in val
          ? String(val.result ?? "")
          : String(val ?? "");
      maxLen = Math.max(maxLen, Math.min(maxWidth, text.length + 4));
    });
    col.width = maxLen;
  });
}

function addSectionMetadata(sheet, { title, businessName, branchLabel, statusFilter, startDate, endDate, generatedAt }) {
  const r1 = sheet.addRow([title]);
  r1.font = { bold: true, size: 14, color: { argb: "FF0B5D1E" } };
  const r2 = sheet.addRow([
    `${safeText(businessName, "GrainRise")}${branchLabel ? ` • ${branchLabel}` : ""}`,
  ]);
  r2.font = { bold: true, size: 11, color: { argb: "FF334155" } };
  sheet.addRow([`Generated On: ${generatedAt}`]);
  sheet.addRow([
    `Status Filter: ${safeText(statusFilter, "All")}   |   Date Range: ${formatDateRangeLabel(startDate, endDate)}`,
  ]);
  sheet.addRow([]);
}

/**
 * Generate and download a genuine Office Open XML (.xlsx) Financial Report workbook
 * with Summary, Procurement Payables, Expenses, and Reimbursements sheets.
 */
export async function exportFinancialReportXlsx({
  filename,
  reportTitle = "Financial Report",
  businessName = "GrainRise",
  branchLabel = "",
  statusFilter = "All",
  startDate = "",
  endDate = "",
  payables = [],
  expenses = [],
  reimbursements = [],
  totals = { totalExpenses: 0, totalPending: 0, totalPaid: 0 },
  includeBranchColumn = false,
}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "GrainRise";
  workbook.created = new Date();

  const generatedAt = new Date().toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const meta = {
    title: reportTitle,
    businessName,
    branchLabel,
    statusFilter,
    startDate,
    endDate,
    generatedAt,
  };

  // =========================================================================
  // 1. SUMMARY SHEET
  // =========================================================================
  const summarySheet = workbook.addWorksheet("Summary");
  addSectionMetadata(summarySheet, meta);

  const sumHeader = summarySheet.addRow(["Metric", "Count / Value"]);
  styleHeaderRow(sumHeader);

  const summaryRows = [
    ["Total Paid (Completed)", Number(totals.totalPaid || 0), true],
    ["Total Pending (Unpaid)", Number(totals.totalPending || 0), true],
    ["Total Expenses (All Filtered)", Number(totals.totalExpenses || 0), true],
    ["Procurement Payables Records", payables.length, false],
    ["Operational Expenses Records", expenses.length, false],
    ["Reimbursement Records", reimbursements.length, false],
  ];

  summaryRows.forEach(([label, value, isCurrency]) => {
    const row = summarySheet.addRow([label, value]);
    row.getCell(1).font = { bold: true };
    if (isCurrency) {
      row.getCell(2).numFmt = PHP_CURRENCY_FMT;
      row.getCell(2).alignment = { horizontal: "right" };
    }
  });
  autoFitColumns(summarySheet, 20, 48);

  // =========================================================================
  // 2. PROCUREMENT PAYABLES SHEET
  // =========================================================================
  const paySheet = workbook.addWorksheet("Procurement Payables");
  addSectionMetadata(paySheet, { ...meta, title: `${reportTitle} — Procurement Payables` });

  const payHeaders = [
    "Reference No.",
    ...(includeBranchColumn ? ["Branch"] : []),
    "Supplier",
    "Product",
    "Quantity (kg)",
    "Total Amount (PHP)",
    "Amount Paid (PHP)",
    "Balance (PHP)",
    "Payment Method",
    "Status",
    "Date",
  ];
  styleHeaderRow(paySheet.addRow(payHeaders));

  const payDataStart = paySheet.rowCount + 1;
  payables.forEach((r) => {
    const totalAmt = toNumericOrNull(r.total_payable_amount ?? r.total_amount ?? r.amount) ?? 0;
    const paidAmt = toNumericOrNull(r.amount_paid ?? r.paid_amount ?? (r.is_paid ? totalAmt : 0)) ?? 0;
    const balAmt = toNumericOrNull(r.remaining_balance ?? r.balance) ?? Math.max(0, totalAmt - paidAmt);
    const qtyVal = toNumericOrNull(r.good_quantity ?? r.received_quantity ?? r.ordered_quantity ?? r.quantity_kg ?? r.quantity);
    const row = paySheet.addRow([
      safeText(r.receiving_reference_id || r.batch_code || r.reference_no || r.batch_no || r.payment_ref),
      ...(includeBranchColumn ? [safeText(r.branchName || r.branch_name || r.branch)] : []),
      safeText(r.supplier_name || r.supplier || r.farmer_name),
      safeText(r.rice_variant || r.product_name || r.product),
      qtyVal,
      totalAmt,
      paidAmt,
      balAmt,
      safeText(r.payment_method || r.method),
      safeText(r.status),
      safeText(r.paid_at || r.payment_date || r.date || r.created_at),
    ]);
    const qtyCol = includeBranchColumn ? 5 : 4;
    if (qtyVal !== null) row.getCell(qtyCol).numFmt = QTY_KG_FMT;
    row.getCell(qtyCol + 1).numFmt = PHP_CURRENCY_FMT;
    row.getCell(qtyCol + 2).numFmt = PHP_CURRENCY_FMT;
    row.getCell(qtyCol + 3).numFmt = PHP_CURRENCY_FMT;
  });

  const payDataEnd = paySheet.rowCount;
  const qtyColIdx = includeBranchColumn ? 5 : 4;
  const totalRowPay = paySheet.addRow(new Array(payHeaders.length).fill(""));
  totalRowPay.getCell(1).value = "TOTAL";
  totalRowPay.font = { bold: true };
  if (payables.length > 0) {
    const colLetter = (n) => paySheet.getColumn(n).letter;
    totalRowPay.getCell(qtyColIdx + 1).value = {
      formula: `SUM(${colLetter(qtyColIdx + 1)}${payDataStart}:${colLetter(qtyColIdx + 1)}${payDataEnd})`,
    };
    totalRowPay.getCell(qtyColIdx + 2).value = {
      formula: `SUM(${colLetter(qtyColIdx + 2)}${payDataStart}:${colLetter(qtyColIdx + 2)}${payDataEnd})`,
    };
    totalRowPay.getCell(qtyColIdx + 3).value = {
      formula: `SUM(${colLetter(qtyColIdx + 3)}${payDataStart}:${colLetter(qtyColIdx + 3)}${payDataEnd})`,
    };
  } else {
    totalRowPay.getCell(qtyColIdx + 1).value = 0;
    totalRowPay.getCell(qtyColIdx + 2).value = 0;
    totalRowPay.getCell(qtyColIdx + 3).value = 0;
  }
  totalRowPay.getCell(qtyColIdx + 1).numFmt = PHP_CURRENCY_FMT;
  totalRowPay.getCell(qtyColIdx + 2).numFmt = PHP_CURRENCY_FMT;
  totalRowPay.getCell(qtyColIdx + 3).numFmt = PHP_CURRENCY_FMT;
  autoFitColumns(paySheet);

  // =========================================================================
  // 3. EXPENSES SHEET
  // =========================================================================
  const expSheet = workbook.addWorksheet("Expenses");
  addSectionMetadata(expSheet, { ...meta, title: `${reportTitle} — Expenses` });

  const expHeaders = [
    "Reference No.",
    ...(includeBranchColumn ? ["Branch"] : []),
    "Expense Type",
    "Description",
    "Amount (PHP)",
    "Payment Method",
    "Status",
    "Date",
  ];
  styleHeaderRow(expSheet.addRow(expHeaders));

  const expDataStart = expSheet.rowCount + 1;
  const expAmtCol = includeBranchColumn ? 5 : 4;
  expenses.forEach((r) => {
    const amt = toNumericOrNull(r.price ?? r.amount ?? r.total_amount) ?? 0;
    const row = expSheet.addRow([
      safeText(r.setting_reference_no || r.reference_no || r.payment_reference_no || r.payment_ref),
      ...(includeBranchColumn ? [safeText(r.branchName || r.branch_name || r.branch)] : []),
      safeText(r.type || r.expense_type || r.category),
      safeText(r.description, ""),
      amt,
      safeText(r.payment_method || r.method),
      safeText(r.status),
      safeText(r.payment_date || r.deadline || r.date || r.created_at),
    ]);
    row.getCell(expAmtCol).numFmt = PHP_CURRENCY_FMT;
  });

  const expDataEnd = expSheet.rowCount;
  const totalRowExp = expSheet.addRow(new Array(expHeaders.length).fill(""));
  totalRowExp.getCell(1).value = "TOTAL";
  totalRowExp.font = { bold: true };
  if (expenses.length > 0) {
    const letter = expSheet.getColumn(expAmtCol).letter;
    totalRowExp.getCell(expAmtCol).value = { formula: `SUM(${letter}${expDataStart}:${letter}${expDataEnd})` };
  } else {
    totalRowExp.getCell(expAmtCol).value = 0;
  }
  totalRowExp.getCell(expAmtCol).numFmt = PHP_CURRENCY_FMT;
  autoFitColumns(expSheet);

  // =========================================================================
  // 4. REIMBURSEMENTS SHEET
  // =========================================================================
  const reimbSheet = workbook.addWorksheet("Reimbursements");
  addSectionMetadata(reimbSheet, { ...meta, title: `${reportTitle} — Reimbursements` });

  const reimbHeaders = [
    "Reference No.",
    ...(includeBranchColumn ? ["Branch"] : []),
    "Driver / Requester",
    "Expense Type",
    "Description",
    "Amount (PHP)",
    "Payment Method",
    "Status",
    "Date",
  ];
  styleHeaderRow(reimbSheet.addRow(reimbHeaders));

  const reimbDataStart = reimbSheet.rowCount + 1;
  const reimbAmtCol = includeBranchColumn ? 6 : 5;
  reimbursements.forEach((r) => {
    const amt = toNumericOrNull(r.price ?? r.amount ?? r.reimbursement_amount ?? r.total_amount) ?? 0;
    const row = reimbSheet.addRow([
      safeText(r.request_reference_no || r.reference_no || r.payment_reference_no || r.payment_ref),
      ...(includeBranchColumn ? [safeText(r.branchName || r.branch_name || r.branch)] : []),
      safeText(r.requested_by || r.driver_name || r.requester_name || r.employee_name),
      safeText(r.type || r.expense_type || r.category),
      safeText(r.description || r.remarks, ""),
      amt,
      safeText(r.payment_method || r.method),
      safeText(r.status),
      safeText(r.payment_date || r.expense_date || r.date || r.created_at),
    ]);
    row.getCell(reimbAmtCol).numFmt = PHP_CURRENCY_FMT;
  });

  const reimbDataEnd = reimbSheet.rowCount;
  const totalRowReimb = reimbSheet.addRow(new Array(reimbHeaders.length).fill(""));
  totalRowReimb.getCell(1).value = "TOTAL";
  totalRowReimb.font = { bold: true };
  if (reimbursements.length > 0) {
    const letter = reimbSheet.getColumn(reimbAmtCol).letter;
    totalRowReimb.getCell(reimbAmtCol).value = { formula: `SUM(${letter}${reimbDataStart}:${letter}${reimbDataEnd})` };
  } else {
    totalRowReimb.getCell(reimbAmtCol).value = 0;
  }
  totalRowReimb.getCell(reimbAmtCol).numFmt = PHP_CURRENCY_FMT;
  autoFitColumns(reimbSheet);

  // Write genuine .xlsx binary buffer and trigger browser download
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const safeName = filename.endsWith(".xlsx")
    ? filename
    : `${filename.replace(/\.(xls|xlsx)$/i, "")}.xlsx`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", safeName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default exportFinancialReportXlsx;
