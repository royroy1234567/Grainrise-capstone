import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const pySrc = fs.readFileSync(path.join(dir, "wbs_data.py"), "utf8");

// Convert wbs_data.py literal structures to JS so we can evaluate SPRINTS directly
let jsSrc = pySrc
  .replace(/^#.*$/gm, "")
  .replace(/"""[\s\S]*?"""/g, "")
  .replace(/def S\([\s\S]*?def T\([\s\S]*?\n\n/g, "")
  .replace(/\bNone\b/g, "null")
  // Replace dict( ... ) with { ... }
  .replace(/\bdict\(/g, "{")
  // Replace keyword args inside dict(...) like name="..." -> name: "..."
  .replace(/(\s|\{)(name|roles|uat|dep|ra|ux|db|wps)=/g, "$1$2:");

// Fix matching closing paren for dict( -> { and tuples (1, "Title", [ ... ]) -> [1, "Title", [ ... ]]
// Do a clean character-level pass respecting strings
function pyToJs(src) {
  let out = "";
  const stack = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"' || ch === "'") {
      const q = ch;
      out += ch;
      i++;
      while (i < src.length) {
        const c = src[i];
        out += c;
        if (c === "\\" && i + 1 < src.length) {
          out += src[i + 1];
          i += 2;
          continue;
        }
        i++;
        if (c === q) break;
      }
      continue;
    }
    if (ch === "{") {
      stack.push("}");
      out += "{";
      i++;
      continue;
    }
    if (ch === "(") {
      // Check if preceded by S or T function call
      const prev = out.slice(-2);
      if (/(?:^|[\s,\[\(])[ST]$/.test(prev)) {
        stack.push(")");
        out += "(";
      } else {
        stack.push("]");
        out += "[";
      }
      i++;
      continue;
    }
    if (ch === ")") {
      const closer = stack.pop() || ")";
      out += closer;
      i++;
      continue;
    }
    if (ch === "[") {
      stack.push("]");
      out += "[";
      i++;
      continue;
    }
    if (ch === "]") {
      stack.pop();
      out += "]";
      i++;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

const transformed = pyToJs(jsSrc) + "\n;SPRINTS;";
const sandbox = {
  S: (title, desc, dep, ...subs) => ({ type: "Story", title, desc, dep, subs }),
  T: (title, desc, dep, ...subs) => ({ type: "Task", title, desc, dep, subs }),
};
const SPRINTS = vm.runInNewContext(transformed, sandbox);

const TAG_LABELS = {
  FE: "Frontend Development",
  BE: "Backend Development",
  API: "API Development & Integration",
  BL: "Business Logic Implementation",
  VAL: "Input Validation & Error Handling",
  DB: "Database Implementation",
};

const escMd = (t) => String(t).replace(/\|/g, "\\|").replace(/\n/g, " ").trim();
const escCsv = (t) => `"${String(t).replace(/"/g, '""')}"`;

const moduleNames = new Map();
for (const [spNum, , modules] of SPRINTS) {
  modules.forEach((mod, idx) => {
    moduleNames.set(`${spNum}.${idx + 1}`, [spNum, mod.name]);
  });
}

const rows = [];
const crossSprintDeps = [];
const brokenDeps = [];

for (const [spNum, spTitle, modules] of SPRINTS) {
  const sprintLabel = `Sprint ${spNum}: ${spTitle}`;
  rows.push({
    wbs_id: `${spNum}.0`,
    sprint: sprintLabel,
    epic: "—",
    task: sprintLabel,
    desc: `Level 2 Sprint grouping containing ${modules.length} major functional module(s).`,
    issue_type: "Sprint (Level 2)",
    dep: "—",
    level: 2,
  });

  modules.forEach((mod, idx) => {
    const mid = `${spNum}.${idx + 1}`;
    const modName = mod.name;
    const modDep = mod.dep || "—";

    if (mod.dep) {
      for (const rawD of mod.dep.split(",").map((s) => s.trim()).filter(Boolean)) {
        if (moduleNames.has(rawD)) {
          const [depSp, depName] = moduleNames.get(rawD);
          if (depSp !== spNum) {
            crossSprintDeps.push([
              `Sprint ${spNum}`,
              `${mid} ${modName}`,
              `Sprint ${depSp}`,
              `${rawD} ${depName}`,
            ]);
          }
        } else {
          brokenDeps.push(`${mid} (${modName}) -> ${rawD}`);
        }
      }
    }

    rows.push({
      wbs_id: mid,
      sprint: sprintLabel,
      epic: modName,
      task: modName,
      desc: `Major functional module. Roles: ${mod.roles}.`,
      issue_type: "Epic",
      dep: modDep,
      level: 3,
    });

    let wpIdx = 0;
    let raId = modDep;
    if (mod.ra) {
      wpIdx++;
      raId = `${mid}.${wpIdx}`;
      rows.push({
        wbs_id: raId,
        sprint: sprintLabel,
        epic: modName,
        task: `Requirements Analysis – ${modName}`,
        desc: mod.ra,
        issue_type: "Task",
        dep: modDep,
        level: 4,
      });
    }

    let uxId = raId;
    if (mod.ux) {
      wpIdx++;
      uxId = `${mid}.${wpIdx}`;
      rows.push({
        wbs_id: uxId,
        sprint: sprintLabel,
        epic: modName,
        task: `UI/UX Design – ${modName}`,
        desc: mod.ux,
        issue_type: "Task",
        dep: raId,
        level: 4,
      });
    }

    let dbId = raId;
    if (mod.db) {
      wpIdx++;
      dbId = `${mid}.${wpIdx}`;
      rows.push({
        wbs_id: dbId,
        sprint: sprintLabel,
        epic: modName,
        task: `Database Design & Implementation – ${modName}`,
        desc: mod.db,
        issue_type: "Task",
        dep: raId,
        level: 4,
      });
    }

    const featureWpIds = [];
    for (const wp of mod.wps) {
      wpIdx++;
      const wpId = `${mid}.${wpIdx}`;
      featureWpIds.push(wpId);

      const baseDeps = [];
      if (uxId && uxId !== "—") baseDeps.push(uxId);
      if (dbId && dbId !== uxId && dbId !== "—") baseDeps.push(dbId);
      if (wp.dep) {
        for (const d of wp.dep.split(",").map((s) => s.trim()).filter(Boolean)) {
          if (!moduleNames.has(d)) brokenDeps.push(`${wpId} (${wp.title}) -> ${d}`);
        }
        baseDeps.push(wp.dep);
      }

      rows.push({
        wbs_id: wpId,
        sprint: sprintLabel,
        epic: modName,
        task: wp.title,
        desc: wp.desc,
        issue_type: wp.type,
        dep: baseDeps.length ? baseDeps.join(", ") : "—",
        level: 4,
      });

      wp.subs.forEach(([tag, sTitle], sIdx) => {
        const tagLabel = TAG_LABELS[tag] || tag;
        rows.push({
          wbs_id: `${wpId}.${sIdx + 1}`,
          sprint: sprintLabel,
          epic: modName,
          task: `[${tagLabel}] ${sTitle}`,
          desc: `${tagLabel}: ${sTitle}.`,
          issue_type: "Sub-task",
          dep: wpId,
          level: 5,
        });
      });
    }

    wpIdx++;
    const qaId = `${mid}.${wpIdx}`;
    rows.push({
      wbs_id: qaId,
      sprint: sprintLabel,
      epic: modName,
      task: `Testing, UAT & Documentation – ${modName}`,
      desc: `Execute functional/integration testing, UAT (${mod.uat}), and finalize module documentation.`,
      issue_type: "Task",
      dep: featureWpIds.length ? featureWpIds.join(", ") : "—",
      level: 4,
    });

    const qaSubs = [
      ["Functional Testing", `Verify core workflows and input validations for ${modName}`],
      ["Integration Testing", `Verify frontend-to-backend API and cross-module data flow for ${modName}`],
      ["User Acceptance Testing (UAT)", `Execute UAT scripts (${mod.uat}) with stakeholder sign-off`],
      ["Technical Documentation", `Document API endpoints, permissions and user guide for ${modName}`],
    ];
    qaSubs.forEach(([qLabel, qDesc], qIdx) => {
      rows.push({
        wbs_id: `${qaId}.${qIdx + 1}`,
        sprint: sprintLabel,
        epic: modName,
        task: `[${qLabel}] ${modName}`,
        desc: qDesc,
        issue_type: "Sub-task",
        dep: qaId,
        level: 5,
      });
    });
  });
}

const counts = { Epic: 0, Story: 0, Task: 0, "Sub-task": 0 };
for (const r of rows) {
  if (r.issue_type in counts) counts[r.issue_type]++;
}
const totalJira = counts.Epic + counts.Story + counts.Task + counts["Sub-task"];

// Write CSV
const csvLines = [
  ["WBS ID", "Sprint", "Epic / Module", "Task / Work Package", "Description", "Suggested Jira Issue Type", "Dependency"]
    .map(escCsv)
    .join(","),
];
for (const r of rows) {
  if (r.level === 2) continue;
  csvLines.push([r.wbs_id, r.sprint, r.epic, r.task, r.desc, r.issue_type, r.dep].map(escCsv).join(","));
}
const csvPath = path.join(dir, "GrainRise_WBS_Jira_Ready.csv");
fs.writeFileSync(csvPath, "\uFEFF" + csvLines.join("\r\n"), "utf8");

// Write Markdown
const seenDeps = new Set();
const uniqueDeps = crossSprintDeps.filter((d) => {
  const k = d.join("|");
  if (seenDeps.has(k)) return false;
  seenDeps.add(k);
  return true;
});

const md = [
  "# GrainRise System Development – Jira-Ready Work Breakdown Structure (WBS)",
  "",
  "**Level 1 – Project:** GrainRise System Development  ",
  "**Scope Basis:** Verified against the active GrainRise codebase (`web-frontend` + `backend`). Features/modules from the initial draft that are not implemented in the system have been removed (see Section 5).",
  "",
  "## 1. Summary of Jira Issue Counts",
  "",
  "| Jira Issue Type | Count |",
  "|---|---|",
  `| Epic (Level 3 – Major Functional Modules) | ${counts.Epic} |`,
  `| Story (User-facing functionality) | ${counts.Story} |`,
  `| Task (Analysis, Design, DB, Technical, QA/Docs) | ${counts.Task} |`,
  `| Sub-task (FE, BE, API, BL, Validation, QA/Docs steps) | ${counts["Sub-task"]} |`,
  `| **Total Jira Issues** | **${totalJira}** |`,
  "",
  "## 2. Recommended Jira Epic and Issue Hierarchy",
  "",
  "```text",
  "Project: GrainRise System Development (Level 1)",
  " └── Sprint 1 .. Sprint 15 (Jira Sprints / Releases — Level 2)",
  "      └── Epic: Major Functional Module, e.g. 3.1 Inventory Restocking Request (Level 3)",
  "           ├── Task: Requirements Analysis / UI-UX Design / Database Design (Level 4)",
  "           ├── Story: User-facing requirement, e.g. 3.1.4 Create restock request (Level 4)",
  "           │    ├── Sub-task: [Frontend Development] ... (Level 4 / 3.1.4.1)",
  "           │    ├── Sub-task: [Backend Development] ...",
  "           │    ├── Sub-task: [API Development & Integration] ...",
  "           │    └── Sub-task: [Input Validation & Error Handling] ...",
  "           └── Task: Testing, UAT & Documentation (Level 4)",
  "                ├── Sub-task: [Functional Testing]",
  "                ├── Sub-task: [Integration Testing]",
  "                ├── Sub-task: [User Acceptance Testing (UAT)]",
  "                └── Sub-task: [Technical Documentation]",
  "```",
  "",
  "## 3. Cross-Sprint Dependencies",
  "",
  "| Dependent Sprint | Dependent Epic / Module | Depends On Sprint | Prerequisite Epic / Module |",
  "|---|---|---|---|",
  ...uniqueDeps.map((d) => `| ${d[0]} | ${escMd(d[1])} | ${d[2]} | ${escMd(d[3])} |`),
  "",
  "## 4. Complete Hierarchical WBS (Jira-Ready Table)",
  "",
  "> **Tip:** For direct import into Excel, Google Sheets, or Jira CSV Importer, use `GrainRise_WBS_Jira_Ready.csv` in this same folder.",
  "",
  "| WBS ID | Sprint | Epic / Module | Task / Work Package | Description | Suggested Jira Issue Type | Dependency |",
  "|---|---|---|---|---|---|---|",
  ...rows.map(
    (r) =>
      `| ${escMd(r.wbs_id)} | ${escMd(r.sprint)} | ${escMd(r.epic)} | ${escMd(r.task)} | ${escMd(r.desc)} | ${escMd(r.issue_type)} | ${escMd(r.dep)} |`
  ),
  "",
  "## 5. Codebase Alignment & Removed Non-Existent Items",
  "",
  "The following items from the original draft were **removed** because they are not implemented in the GrainRise codebase:",
  "",
  "- **Sprint 2 (2.1):** Removed *Admin Audit Log Viewer UI* (backend `system_activity_logs` logging exists, but no frontend viewer page).",
  "- **Sprint 3 (3.4):** Removed *Flag delivery issues* (no delivery issue flagging feature in Logistics/Driver modules).",
  "- **Sprint 4:** Removed *Miller evaluation outcomes (Refund / Replacement / Rejected)* in 4.2 (Miller Returns only tracks `Pending` / `Returned`), removed **4.4 Process Product Replacements** (no expected vs. actual replacement/discrepancy module), and removed **4.5 Process Monetary Refunds** (no refund transaction processing module).",
  "- **Sprint 5:** Removed **5.2 Verify Reimbursement Expenses** (Logistics reimbursement page is a submission form, not a verification/endorsement queue; Finance pays directly via Xendit / Mark as Paid), removed *Paid in Full / Partially Paid / Failed* manual disbursement states, removed *partial settlements & overdue flags* on Payables (overdue exists on Expenses, not Payables), and removed **5.5 Manage Taxes and Financial Records** (`WarehouseTaxes.jsx` / `MillerTaxes.jsx` are unrouted dead files with no remittance upload or consolidated tax ledger backend).",
  "- **Sprint 7 (7.3):** Removed *Monitor account activity* from Retailer/Supplier detail (no activity log panel on account detail).",
  "- **Sprint 8 (8.1):** Removed *Assign Branch Manager* from Branch Management (Branch Manager accounts are created under Employee Management `8.2`).",
  "- **Sprint 9 (9.2):** Removed *Adjust inventory* (no manual stock adjustment with reason feature in Stock Management) and aligned `9.2` with existing system features (Shelf Location, Archive/Restore, Unmilled-to-Milled processing). Kept **9.5 FIFO / FEFO Picking, Expiry Alerts & Spoilage Tracking** and **9.6 Storage Environmental Monitoring** per user request (planned storage enhancements).",
  "- **Sprint 11 (11.1 & 11.6):** Removed *Accept duty* from `11.1` (no driver duty acceptance button/workflow in Driver modules). Added **11.6 QR/Barcode Scanning & Supply-Chain Order Verification** per proposal/user request (planned camera-based QR/barcode scanning for order verification and fulfillment tracking).",
  "- **Sprint 12 (12.2, 12.5, 12.7 & 12.8):** Removed *View audit trail* from `12.2` Finance Management History and updated dependencies from removed `5.5` to `5.2, 5.3, 12.1`. Added *Online Order Ratings & Reviews* (`OnlineOrderRatingModal.jsx`) to `10.5` & `12.5`. Kept **12.7 Formal Accounting Statements** and **12.8 Automated Scheduled Email Reports** per user request (planned analytics/reporting enhancements).",
  "- **Excluded:** *Grain Catalog & Quality Standards* (Admin/Master Grain Catalog, Quality Standards & Thresholds), *Milling & Processing Management* (Milling Queue/Machine Scheduling, Multi-Stage Processing Workflow, Milling Recovery Rate, Byproduct Tracking, Custom Milling Orders/Fees — the system only covers stock updates), *Quality Assurance & Lab Testing* (Lab Testing/Sample Analysis, Certificate of Analysis/COA, Lab Metrics & Grading Tests, Dedicated QA Inspector Role — only basic intake quality check exists in `3.5`), *B2B Marketplace Extras* (Escrow/Payment Holding, Automated Counter-Offers/Multi-Round Bidding Negotiation, Dispute Resolution Center, Wishlist/Saved Favorites, Promo Codes/Vouchers/Tiered Bulk Discounts), *Order & Contract Extras* (Recurring/Standing/Auto-Reorder Schedules, Contract Renewals/Amendments/Addendums, Automated SLA/Late-Delivery Penalty Calculations, Buyer Credit Limits/Net-30 Credit Terms), *Financial & Escrow Extras* (Escrow/Milestone Payment Holding & Release, In-App Stored Wallet/Balance Top-Up, Platform Commission/Transaction Fee Deduction, Employee Payroll Module — Monetary Refunds & Tax Filing/Remittance are also removed above), *Logistics Extras* (Geofencing & Automated Arrival Alerts, Automated Multi-Stop Route Optimization, Third-Party Courier API Integration, Fleet Fuel Consumption & Odometer Tracking, IoT / In-Transit Cargo Sensor Monitoring), *Transactional SMS Alerts* (SMS is only used for registration OTP verification, not order/delivery notifications), *Analytics & BI Extras* (Custom/Drag-and-Drop Report Builder, External BI Tool Connectors such as Power BI/Tableau/Looker/Metabase, Customer Cohort/Churn/RFM Analytics), *Governance & Compliance Extras* (Login Two-Factor Authentication / TOTP Authenticator App, Cookie Consent Banner / Consent Management, Direct Government Regulatory API Integrations for NFA/BIR/DA, Automated AML / Fraud Detection Engine), and non-existent farm features (*Agricultural Input Inventory*, *Harvest Labor / Equipment Scheduling*, *Farmer-side Milling / Drying*, *QR / Barcode Harvest Lot Tagging*) are not in the system and are excluded.",
  "",
];

const mdPath = path.join(dir, "GrainRise_WBS_Jira_Ready.md");
fs.writeFileSync(mdPath, md.join("\n"), "utf8");

console.log("Generated:", mdPath);
console.log("Generated:", csvPath);
console.log("Counts:", counts, "Total Jira issues:", totalJira);
console.log("Cross-sprint deps:", uniqueDeps.length);
console.log("Broken deps:", brokenDeps.length ? brokenDeps : "None");
