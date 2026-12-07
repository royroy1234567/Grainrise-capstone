# -*- coding: utf-8 -*-
"""Generate GrainRise Jira-Ready WBS (Markdown + CSV) from wbs_data.py."""
import csv
import os
from collections import Counter
from wbs_data import SPRINTS

OUT_DIR = os.path.dirname(os.path.abspath(__file__))
MD_PATH = os.path.join(OUT_DIR, "GrainRise_WBS_Jira_Ready.md")
CSV_PATH = os.path.join(OUT_DIR, "GrainRise_WBS_Jira_Ready.csv")

TAG_LABELS = {
    "FE": "Frontend Development",
    "BE": "Backend Development",
    "API": "API Development & Integration",
    "BL": "Business Logic Implementation",
    "VAL": "Input Validation & Error Handling",
    "DB": "Database Implementation",
}


def esc_md(text):
    return str(text).replace("|", "\\|").replace("\n", " ").strip()


def build_rows():
    rows = []
    cross_sprint_deps = []
    module_names = {}

    # Map module IDs (e.g. "3.1") to module names and sprint numbers
    for sp_num, sp_title, modules in SPRINTS:
        for m_idx, mod in enumerate(modules, start=1):
            mid = f"{sp_num}.{m_idx}"
            module_names[mid] = (sp_num, mod["name"])

    for sp_num, sp_title, modules in SPRINTS:
        sprint_label = f"Sprint {sp_num}: {sp_title}"
        # Level 2: Sprint header row (grouping marker, not a Jira issue)
        rows.append({
            "wbs_id": f"{sp_num}.0",
            "sprint": sprint_label,
            "epic": "—",
            "task": sprint_label,
            "desc": f"Level 2 Sprint grouping containing {len(modules)} major functional module(s).",
            "issue_type": "Sprint (Level 2)",
            "dep": "—",
            "level": 2,
        })

        for m_idx, mod in enumerate(modules, start=1):
            mid = f"{sp_num}.{m_idx}"
            mod_name = mod["name"]
            mod_dep = mod.get("dep", "") or "—"

            # Track cross-sprint dependencies
            if mod.get("dep"):
                for raw_d in [d.strip() for d in mod["dep"].split(",") if d.strip()]:
                    if raw_d in module_names:
                        dep_sp, dep_name = module_names[raw_d]
                        if dep_sp != sp_num:
                            cross_sprint_deps.append((
                                f"Sprint {sp_num}",
                                f"{mid} {mod_name}",
                                f"Sprint {dep_sp}",
                                f"{raw_d} {dep_name}",
                            ))

            # Level 3: Epic
            rows.append({
                "wbs_id": mid,
                "sprint": sprint_label,
                "epic": mod_name,
                "task": mod_name,
                "desc": f"Major functional module. Roles: {mod['roles']}.",
                "issue_type": "Epic",
                "dep": mod_dep,
                "level": 3,
            })

            wp_idx = 0

            # Work package: Requirements Analysis
            if mod.get("ra"):
                wp_idx += 1
                rows.append({
                    "wbs_id": f"{mid}.{wp_idx}",
                    "sprint": sprint_label,
                    "epic": mod_name,
                    "task": f"Requirements Analysis – {mod_name}",
                    "desc": mod["ra"],
                    "issue_type": "Task",
                    "dep": mod_dep,
                    "level": 4,
                })
                ra_id = f"{mid}.{wp_idx}"
            else:
                ra_id = mod_dep

            # Work package: UI/UX Design
            if mod.get("ux"):
                wp_idx += 1
                rows.append({
                    "wbs_id": f"{mid}.{wp_idx}",
                    "sprint": sprint_label,
                    "epic": mod_name,
                    "task": f"UI/UX Design – {mod_name}",
                    "desc": mod["ux"],
                    "issue_type": "Task",
                    "dep": ra_id,
                    "level": 4,
                })
                ux_id = f"{mid}.{wp_idx}"
            else:
                ux_id = ra_id

            # Work package: Database Design & Implementation
            if mod.get("db"):
                wp_idx += 1
                rows.append({
                    "wbs_id": f"{mid}.{wp_idx}",
                    "sprint": sprint_label,
                    "epic": mod_name,
                    "task": f"Database Design & Implementation – {mod_name}",
                    "desc": mod["db"],
                    "issue_type": "Task",
                    "dep": ra_id,
                    "level": 4,
                })
                db_id = f"{mid}.{wp_idx}"
            else:
                db_id = ra_id

            # Functional Stories / Technical Tasks and their Sub-tasks
            feature_wp_ids = []
            for wp in mod["wps"]:
                wp_idx += 1
                wp_id = f"{mid}.{wp_idx}"
                feature_wp_ids.append(wp_id)
                base_deps = []
                if ux_id and ux_id != "—":
                    base_deps.append(ux_id)
                if db_id and db_id != ux_id and db_id != "—":
                    base_deps.append(db_id)
                if wp.get("dep"):
                    base_deps.append(wp["dep"])
                wp_dep_str = ", ".join(base_deps) if base_deps else "—"

                rows.append({
                    "wbs_id": wp_id,
                    "sprint": sprint_label,
                    "epic": mod_name,
                    "task": wp["title"],
                    "desc": wp["desc"],
                    "issue_type": wp["type"],
                    "dep": wp_dep_str,
                    "level": 4,
                })

                for s_idx, sub in enumerate(wp["subs"], start=1):
                    tag, s_title = sub[0], sub[1]
                    tag_label = TAG_LABELS.get(tag, tag)
                    rows.append({
                        "wbs_id": f"{wp_id}.{s_idx}",
                        "sprint": sprint_label,
                        "epic": mod_name,
                        "task": f"[{tag_label}] {s_title}",
                        "desc": f"{tag_label}: {s_title}.",
                        "issue_type": "Sub-task",
                        "dep": wp_id,
                        "level": 5,
                    })

            # QA & Documentation work package
            wp_idx += 1
            qa_id = f"{mid}.{wp_idx}"
            qa_dep = ", ".join(feature_wp_ids) if feature_wp_ids else "—"
            rows.append({
                "wbs_id": qa_id,
                "sprint": sprint_label,
                "epic": mod_name,
                "task": f"Testing, UAT & Documentation – {mod_name}",
                "desc": f"Execute functional/integration testing, UAT ({mod['uat']}), and finalize module documentation.",
                "issue_type": "Task",
                "dep": qa_dep,
                "level": 4,
            })
            qa_subs = [
                ("Functional Testing", f"Verify core workflows and input validations for {mod_name}"),
                ("Integration Testing", f"Verify frontend-to-backend API and cross-module data flow for {mod_name}"),
                ("User Acceptance Testing (UAT)", f"Execute UAT scripts ({mod['uat']}) with stakeholder sign-off"),
                ("Technical Documentation", f"Document API endpoints, permissions and user guide for {mod_name}"),
            ]
            for q_idx, (q_label, q_desc) in enumerate(qa_subs, start=1):
                rows.append({
                    "wbs_id": f"{qa_id}.{q_idx}",
                    "sprint": sprint_label,
                    "epic": mod_name,
                    "task": f"[{q_label}] {mod_name}",
                    "desc": q_desc,
                    "issue_type": "Sub-task",
                    "dep": qa_id,
                    "level": 5,
                })

    return rows, cross_sprint_deps


def write_outputs(rows, cross_sprint_deps):
    counts = Counter(r["issue_type"] for r in rows)
    total_jira = counts["Epic"] + counts["Story"] + counts["Task"] + counts["Sub-task"]

    # 1. Write CSV (Jira / Excel / Google Sheets ready)
    with open(CSV_PATH, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.writer(f)
        writer.writerow([
            "WBS ID",
            "Sprint",
            "Epic / Module",
            "Task / Work Package",
            "Description",
            "Suggested Jira Issue Type",
            "Dependency",
        ])
        for r in rows:
            if r["level"] == 2:
                continue  # Jira CSV import only needs Epics, Stories, Tasks, Sub-tasks
            writer.writerow([
                r["wbs_id"],
                r["sprint"],
                r["epic"],
                r["task"],
                r["desc"],
                r["issue_type"],
                r["dep"],
            ])

    # 2. Write Markdown
    lines = []
    lines.append("# GrainRise System Development – Jira-Ready Work Breakdown Structure (WBS)")
    lines.append("")
    lines.append("**Level 1 – Project:** GrainRise System Development  ")
    lines.append("**Scope Basis:** Verified against the active GrainRise codebase (`web-frontend` + `backend`). Features/modules from the initial draft that are not implemented in the system have been removed (see Section 5).")
    lines.append("")
    lines.append("## 1. Summary of Jira Issue Counts")
    lines.append("")
    lines.append("| Jira Issue Type | Count |")
    lines.append("|---|---|")
    lines.append(f"| Epic (Level 3 – Major Functional Modules) | {counts['Epic']} |")
    lines.append(f"| Story (User-facing functionality) | {counts['Story']} |")
    lines.append(f"| Task (Analysis, Design, DB, Technical, QA/Docs) | {counts['Task']} |")
    lines.append(f"| Sub-task (FE, BE, API, BL, Validation, QA/Docs steps) | {counts['Sub-task']} |")
    lines.append(f"| **Total Jira Issues** | **{total_jira}** |")
    lines.append("")
    lines.append("## 2. Recommended Jira Epic and Issue Hierarchy")
    lines.append("")
    lines.append("```text")
    lines.append("Project: GrainRise System Development (Level 1)")
    lines.append(" └── Sprint 1 .. Sprint 15 (Jira Sprints / Releases — Level 2)")
    lines.append("      └── Epic: Major Functional Module, e.g. 3.1 Inventory Restocking Request (Level 3)")
    lines.append("           ├── Task: Requirements Analysis / UI-UX Design / Database Design (Level 4)")
    lines.append("           ├── Story: User-facing requirement, e.g. 3.1.4 Create restock request (Level 4)")
    lines.append("           │    ├── Sub-task: [Frontend Development] ... (Level 4 / 3.1.4.1)")
    lines.append("           │    ├── Sub-task: [Backend Development] ...")
    lines.append("           │    ├── Sub-task: [API Development & Integration] ...")
    lines.append("           │    └── Sub-task: [Input Validation & Error Handling] ...")
    lines.append("           └── Task: Testing, UAT & Documentation (Level 4)")
    lines.append("                ├── Sub-task: [Functional Testing]")
    lines.append("                ├── Sub-task: [Integration Testing]")
    lines.append("                ├── Sub-task: [User Acceptance Testing (UAT)]")
    lines.append("                └── Sub-task: [Technical Documentation]")
    lines.append("```")
    lines.append("")
    lines.append("## 3. Cross-Sprint Dependencies")
    lines.append("")
    lines.append("| Dependent Sprint | Dependent Epic / Module | Depends On Sprint | Prerequisite Epic / Module |")
    lines.append("|---|---|---|---|")
    seen = set()
    for d in cross_sprint_deps:
        if d not in seen:
            seen.add(d)
            lines.append(f"| {d[0]} | {esc_md(d[1])} | {d[2]} | {esc_md(d[3])} |")
    lines.append("")
    lines.append("## 4. Complete Hierarchical WBS (Jira-Ready Table)")
    lines.append("")
    lines.append("> **Tip:** For direct import into Excel, Google Sheets, or Jira CSV Importer, use `GrainRise_WBS_Jira_Ready.csv` in this same folder.")
    lines.append("")
    lines.append("| WBS ID | Sprint | Epic / Module | Task / Work Package | Description | Suggested Jira Issue Type | Dependency |")
    lines.append("|---|---|---|---|---|---|---|")
    for r in rows:
        lines.append(
            f"| {esc_md(r['wbs_id'])} | {esc_md(r['sprint'])} | {esc_md(r['epic'])} | "
            f"{esc_md(r['task'])} | {esc_md(r['desc'])} | {esc_md(r['issue_type'])} | {esc_md(r['dep'])} |"
        )
    lines.append("")
    lines.append("## 5. Codebase Alignment & Removed Non-Existent Items")
    lines.append("")
    lines.append("The following items from the original draft were **removed** because they are not implemented in the GrainRise codebase:")
    lines.append("")
    lines.append("- **Sprint 2 (2.1):** Removed *Admin Audit Log Viewer UI* (backend `system_activity_logs` logging exists, but no frontend viewer page).")
    lines.append("- **Sprint 3 (3.4):** Removed *Flag delivery issues* (no delivery issue flagging feature in Logistics/Driver modules).")
    lines.append("- **Sprint 4:** Removed *Miller evaluation outcomes (Refund / Replacement / Rejected)* in 4.2 (Miller Returns only tracks `Pending` / `Returned`), removed **4.4 Process Product Replacements** (no expected vs. actual replacement/discrepancy module), and removed **4.5 Process Monetary Refunds** (no refund transaction processing module).")
    lines.append("- **Sprint 5:** Removed **5.2 Verify Reimbursement Expenses** (Logistics reimbursement page is a submission form, not a verification/endorsement queue; Finance pays directly via Xendit / Mark as Paid), removed *Paid in Full / Partially Paid / Failed* manual disbursement states, removed *partial settlements & overdue flags* on Payables (overdue exists on Expenses, not Payables), and removed **5.5 Manage Taxes and Financial Records** (`WarehouseTaxes.jsx` / `MillerTaxes.jsx` are unrouted dead files with no remittance upload or consolidated tax ledger backend).")
    lines.append("- **Sprint 7 (7.3):** Removed *Monitor account activity* from Retailer/Supplier detail (no activity log panel on account detail).")
    lines.append("- **Sprint 8 (8.1):** Removed *Assign Branch Manager* from Branch Management (Branch Manager accounts are created under Employee Management `8.2`).")
    lines.append("- **Sprint 9 (9.2):** Removed *Adjust inventory* (no manual stock adjustment with reason feature in Stock Management) and aligned `9.2` with existing system features (Shelf Location, Archive/Restore, Unmilled-to-Active stock update). Kept **9.5 FIFO / FEFO Picking, Expiry Alerts & Spoilage Tracking** and **9.6 Storage Environmental Monitoring** per user request (planned storage enhancements).")
    lines.append("- **Sprint 11 (11.1 & 11.6):** Removed *Accept duty* from `11.1` (no driver duty acceptance button/workflow in Driver modules). Added **11.6 QR/Barcode Scanning & Supply-Chain Order Verification** per proposal/user request (planned camera-based QR/barcode scanning for order verification and fulfillment tracking).")
    lines.append("- **Sprint 12 (12.2, 12.5, 12.7 & 12.8):** Removed *View audit trail* from `12.2` Finance Management History and updated dependencies from removed `5.5` to `5.2, 5.3, 12.1`. Added *Online Order Ratings & Reviews* (`OnlineOrderRatingModal.jsx`) to `10.5` & `12.5`. Kept **12.7 Formal Accounting Statements** and **12.8 Automated Scheduled Email Reports** per user request (planned analytics/reporting enhancements).")
    lines.append("- **Excluded:** *Grain Catalog & Quality Standards* (Admin/Master Grain Catalog, Quality Standards & Thresholds), *Milling & Processing Management* (Milling Queue/Machine Scheduling, Multi-Stage Processing Workflow, Milling Recovery Rate, Byproduct Tracking, Custom Milling Orders/Fees — the system only covers stock updates), *Quality Assurance & Lab Testing* (Lab Testing/Sample Analysis, Certificate of Analysis/COA, Lab Metrics & Grading Tests, Dedicated QA Inspector Role — only basic intake quality check exists in `3.5`), *B2B Marketplace Extras* (Escrow/Payment Holding, Automated Counter-Offers/Multi-Round Bidding Negotiation, Dispute Resolution Center, Wishlist/Saved Favorites, Promo Codes/Vouchers/Tiered Bulk Discounts), *Order & Contract Extras* (Recurring/Standing/Auto-Reorder Schedules, Contract Renewals/Amendments/Addendums, Automated SLA/Late-Delivery Penalty Calculations, Buyer Credit Limits/Net-30 Credit Terms), *Financial & Escrow Extras* (Escrow/Milestone Payment Holding & Release, In-App Stored Wallet/Balance Top-Up, Platform Commission/Transaction Fee Deduction, Employee Payroll Module — Monetary Refunds & Tax Filing/Remittance are also removed above), *Logistics Extras* (Geofencing & Automated Arrival Alerts, Automated Multi-Stop Route Optimization, Third-Party Courier API Integration, Fleet Fuel Consumption & Odometer Tracking, IoT / In-Transit Cargo Sensor Monitoring), *Transactional SMS Alerts* (SMS is only used for registration OTP verification, not order/delivery notifications), *Analytics & BI Extras* (Custom/Drag-and-Drop Report Builder, External BI Tool Connectors such as Power BI/Tableau/Looker/Metabase, Customer Cohort/Churn/RFM Analytics), *Governance & Compliance Extras* (Login Two-Factor Authentication / TOTP Authenticator App, Cookie Consent Banner / Consent Management, Direct Government Regulatory API Integrations for NFA/BIR/DA, Automated AML / Fraud Detection Engine), and non-existent farm features (*Agricultural Input Inventory*, *Harvest Labor / Equipment Scheduling*, *Farmer-side Milling / Drying*, *QR / Barcode Harvest Lot Tagging*) are not in the system and are excluded.")
    lines.append("")

    with open(MD_PATH, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))

    print(f"Generated:\n  {MD_PATH}\n  {CSV_PATH}")
    print("Counts:", dict(counts), "Total Jira issues:", total_jira)
    print("Cross-sprint deps:", len(seen))


if __name__ == "__main__":
    r, deps = build_rows()
    write_outputs(r, deps)
