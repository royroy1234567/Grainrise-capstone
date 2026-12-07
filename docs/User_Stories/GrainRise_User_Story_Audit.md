# GrainRise User Story Backlog – Audit & Summary Report

## 1. High-Level Audit Summary

| Metric | Count | Notes |
|---|---:|---|
| **Total Epics (Sprint Themes) Reviewed** | 15 | Aligned 1:1 with WBS Level 2 Sprints (Sprint 1 – Sprint 15) |
| **Total Modules (WBS Level 3 Epics) Reviewed** | 73 | Every module in the approved WBS has >= 1 User Story |
| **Total Existing User Stories Reviewed** | 189 | Sourced from Story rows in GrainRise_WBS_Jira_Ready.csv |
| **User Stories Updated** | 186 | Rewritten into full *As a / I want / So that* format with numbered Given-When-Then AC, Priority, Dependencies, and Status |
| **New User Stories Created** |  | Added US-12.6.6-N for verified backend role-based Notifications modules |
| **Duplicate User Stories Identified** | 3 | Flagged in later sprints (US-11.1.4, US-12.4.3, US-13.1.6) without altering WBS numbering |
| **Outdated User Stories Flagged / Removed** | 0 in active WBS (22+ previously removed in WBS Section 5) | WBS Section 5 already pruned non-existent modules (Admin Audit Log Viewer UI, Refunds/Replacements, Taxes, etc.); 3 duplicates above are recommended for consolidation/removal |
| **Total User Stories in Updated Backlog** | 190 | 175 *Implemented – Pending UAT*, 15 *Planned* |

## 2. User Stories per Sprint

| Sprint | Epic | Modules | Total Stories | Implemented – Pending UAT | Planned | Duplicates Flagged | New |
|---|---|---:|---:|---:|---:|---:|---:|
| Sprint 1 | User Onboarding & Registration | 1 | 7 | 7 | 0 | 0 | 0 |
| Sprint 2 | Security & Access Control | 1 | 6 | 6 | 0 | 0 | 0 |
| Sprint 3 | Procurement, Ordering & Logistics | 5 | 15 | 15 | 0 | 0 | 0 |
| Sprint 4 | Returns Management | 3 | 8 | 8 | 0 | 0 | 0 |
| Sprint 5 | Reimbursements & Payables | 3 | 7 | 7 | 0 | 0 | 0 |
| Sprint 6 | B2B Marketplace, Bidding & Contracts | 8 | 22 | 22 | 0 | 0 | 0 |
| Sprint 7 | Admin Account Management & Verification | 5 | 11 | 11 | 0 | 0 | 0 |
| Sprint 8 | Organization, Employee & Fleet Management | 6 | 11 | 11 | 0 | 0 | 0 |
| Sprint 9 | Supplier & Inventory Management | 7 | 19 | 14 | 5 | 0 | 0 |
| Sprint 10 | Sales, POS & Online Ordering | 7 | 14 | 14 | 0 | 0 | 0 |
| Sprint 11 | Driver Operations & Live Tracking | 6 | 11 | 8 | 3 |  | 0 |
| Sprint 12 | Expenses, Reports & Performance Analytics | 8 | 19 | 14 | 5 |  |  |
| Sprint 13 | Forecasting & Decision Support | 3 | 7 | 7 | 0 |  | 0 |
| Sprint 14 | Communication, News & Announcements | 5 | 12 | 12 | 0 | 0 | 0 |
| Sprint 15 | Mobile Application & Profile Settings | 5 | 21 | 19 | 2 | 0 | 0 |

## 3. Modules with Missing, Incomplete, or Planned Requirements

| Module | Sprint | Gap / Status | Action Taken |
|---|---|---|---|
| **12.6 Role-Based Dashboards** | Sprint 12 | Backend has 
otifications modules across Admin, Farmer, Miller, and Warehouse roles, but no WBS Epic/Story existed | Created US-12.6.6-N under Module 12.6 (flagged for confirmation) |
| **9.5 FIFO / FEFO Picking, Expiry Alerts & Spoilage Tracking** | Sprint 9 | Planned enhancement per WBS Section 5; not yet implemented in codebase or UAT | Retained with Status Planned and full testable AC; threshold/precedence flagged for clarification |
| **9.6 Storage Environmental Monitoring** | Sprint 9 | Planned enhancement per WBS Section 5; not yet implemented in codebase or UAT | Retained with Status Planned; safe temperature/humidity ranges flagged for clarification |
| **11.6 QR/Barcode Scanning & Supply-Chain Order Verification** | Sprint 11 | Planned enhancement per proposal/WBS Section 5; not yet in codebase or UAT | Retained with Status Planned; role-specific scan transitions flagged for clarification |
| **12.7 Formal Accounting Statements** | Sprint 12 | Planned enhancement per WBS Section 5; not yet in codebase or UAT | Retained with Status Planned; COGS valuation method flagged for clarification |
| **12.8 Automated Scheduled Email Reports** | Sprint 12 | Planned enhancement per WBS Section 5; not yet in codebase or UAT | Retained with Status Planned with full scheduling and retry AC |
| **15.5 Account Profile Settings (15.5.7, 15.5.8)** | Sprint 15 | Data Privacy Act export & account deletion are not covered in UAT-15-005–UAT-15-007 | Marked Planned and flagged for status/grace-period clarification |

## 4. Newly Created User Stories ()

| ID | Sprint | Module | Title | Rationale |
|---|---|---|---|---|
| US-12.6.6-N | Sprint 12 | 12.6 Role-Based Dashboards | Receive and manage role-based in-app notifications | CLARIFY: Added to cover verified backend notifications modules (backend/api/*/notifications across Admin, Farmer, Miller, Warehouse) that had no WBS Epic/Story. Confirm keeping under Module 12.6 vs. creating a dedicated module. |

## 5. User Stories Recommended for Removal or Consolidation (Duplicates: 3)

| ID | Sprint | Module | Title | Overlap & Recommendation |
|---|---|---|---|---|
| US-11.1.4 | Sprint 11 | 11.1 Driver Duty Management | Update delivery status from driver duties | Overlaps with US-3.4.5 (Update delivery status); uses the same backend status service from the Driver Duties UI. Recommended to consolidate or retain solely as a Driver UI entry point. |
| US-12.4.3 | Sprint 12 | 12.4 Procurement Receiving & Fulfillment History | Monitor procurement receiving history (Manager) | Overlaps functionally with US-3.5.7 (Procurement Officer Receiving History) using a Manager/Branch Manager role-scoped view. Retain if separate Manager dashboard view is desired, or consolidate with role-based scoping. |
| US-13.1.6 | Sprint 13 | 13.1 Demand Forecasting | Provide demand forecast suggestions to restocking | Direct duplicate of US-3.1.5 (Demand-forecast-assisted restock quantity). Recommended for removal/consolidation into US-3.1.5. |

## 6. Requirements Needing Stakeholder Clarification (8)

| ID | Sprint | Module | Clarification Needed |
|---|---|---|---|
| US-9.5.4 | Sprint 9 | 9.5 FIFO / FEFO Picking, Expiry Alerts & Spoilage Tracking | CLARIFY: Planned enhancement per WBS Section 5 (not yet in UAT/code). Confirm whether FEFO always takes precedence over FIFO when expiry date is set. |
| US-9.5.5 | Sprint 9 | 9.5 FIFO / FEFO Picking, Expiry Alerts & Spoilage Tracking | CLARIFY: Planned enhancement per WBS Section 5 (not yet in UAT/code). Confirm default near-expiry lead time (e.g., 14 or 30 days). |
| US-9.6.4 | Sprint 9 | 9.6 Storage Environmental Monitoring | CLARIFY: Planned enhancement per WBS Section 5 (not yet in UAT/code). Confirm safe temperature/humidity threshold ranges. |
| US-11.6.5 | Sprint 11 | 11.6 QR/Barcode Scanning & Supply-Chain Order Verification | CLARIFY: Planned enhancement per WBS Section 5 (proposal feature). Confirm which exact status transitions each role (Driver, Procurement, Retailer) can trigger via scan. |
| US-12.6.6-N | Sprint 12 | 12.6 Role-Based Dashboards | CLARIFY: Added to cover verified backend notifications modules (backend/api/*/notifications across Admin, Farmer, Miller, Warehouse) that had no WBS Epic/Story. Confirm keeping under Module 12.6 vs. creating a dedicated module. |
| US-12.7.4 | Sprint 12 | 12.7 Formal Accounting Statements | CLARIFY: Planned enhancement per WBS Section 5 (not yet in UAT/code). Confirm COGS valuation method (FIFO vs. weighted average). |
| US-15.5.7 | Sprint 15 | 15.5 Account Profile Settings | CLARIFY: Not yet in UAT-15 scripts; confirm whether Data Privacy Act export is already built or slated for a future sprint, and confirm link expiry duration. |
| US-15.5.8 | Sprint 15 | 15.5 Account Profile Settings | CLARIFY: Not yet in UAT-15 scripts; confirm grace period duration (e.g., 14 or 30 days) and whether Right-to-be-Forgotten is already built or planned. |

## 7. Updated User Stories (186)

All 186 existing WBS User Stories were upgraded from single-line summaries (lacking *so that* value statements, Acceptance Criteria, Priorities, and Statuses) into complete, QA-ready stories. Key cross-cutting upgrades included:

- **Rewrote 'As the system' stories to real beneficiary roles:** US-2.1.5, US-2.1.7, US-3.5.6, US-4.1.6, US-5.3.4, US-6.3.6, US-10.4.6, US-11.3.3, US-12.8.5, US-14.1.6.
- **Folded technical/shared WBS Tasks into parent story AC (avoiding thin technical stories):** 2.1.8 (Audit logging -> US-2.1.4, US-2.1.6), 3.1.6 (Auto-generated Batch Number -> US-3.1.4), 6.1.4 (Shared e-signature -> US-6.1.6), 6.3.7 (Contract generation -> US-6.3.5, US-6.7.6), 7.5.5 (Profanity filtering service -> US-7.5.4), 13.1.4 (Forecasting model -> US-13.1.5), 13.2.4 (Climate provider integration -> US-13.2.5).
- **Scoped Mobile Epics (15.2–15.4) to mobile-specific AC** (touch interaction, viewport layout, camera/GPS permissions, offline/retry handling) while linking corresponding web stories as Dependencies.
- **Preserved distinct role stories:** US-6.4.7/US-6.4.8 (Farmer) and US-6.8.5/US-6.8.6 (Miller) were retained separately because they represent distinct user roles and portals.

<details>
<summary>Full list of all 186 Updated User Stories</summary>

| ID | Sprint | Module | User Story Title | Summary of Update |
|---|---|---|---|---|
| US-1.1.4 | Sprint 1 | 1.1 Users Registration (Miller, Warehouse Manager, Farmer, Retailer) | Role-based registration form | Added so-that clause, role-specific validation, and testable Given-When-Then acceptance criteria. |
| US-1.1.5 | Sprint 1 | 1.1 Users Registration (Miller, Warehouse Manager, Farmer, Retailer) | OTP verification (SMS / Email) | Added so-that clause, expiry/resend-limit edge cases, and Given-When-Then acceptance criteria. |
| US-1.1.6 | Sprint 1 | 1.1 Users Registration (Miller, Warehouse Manager, Farmer, Retailer) | Role-specific KYC document upload | Added so-that clause, file validation, preview/remove behavior, and access-control criteria. |
| US-1.1.7 | Sprint 1 | 1.1 Users Registration (Miller, Warehouse Manager, Farmer, Retailer) | Farmer RSBSA verification details | Added so-that clause, role-scoping edge case, and RSBSA validation acceptance criteria. |
| US-1.1.8 | Sprint 1 | 1.1 Users Registration (Miller, Warehouse Manager, Farmer, Retailer) | Complete profile onboarding | Added so-that clause, route-guard edge case, and validation acceptance criteria. |
| US-1.1.9 | Sprint 1 | 1.1 Users Registration (Miller, Warehouse Manager, Farmer, Retailer) | Philippine ID OCR & face screening | Added so-that clause, OCR/face mismatch retry paths, and camera-permission edge case. |
| US-1.1.10 | Sprint 1 | 1.1 Users Registration (Miller, Warehouse Manager, Farmer, Retailer) | Privacy Policy, Terms & Conditions & Fare Policy | Added so-that clause and explicit consent-gate acceptance criteria. |
| US-2.1.4 | Sprint 2 | 2.1 Role-Based Access Control (RBAC) Login | Single login gateway with role-based redirect | Added so-that clause; folded WBS Task 2.1.8 (Activity audit logging) into login/logout AC. |
| US-2.1.5 | Sprint 2 | 2.1 Role-Based Access Control (RBAC) Login | Account status check on login | Rewrote from 'As the system' to System Admin beneficiary role; added active-session revocation edge case. |
| US-2.1.6 | Sprint 2 | 2.1 Role-Based Access Control (RBAC) Login | Role-restricted module and endpoint access | Added so-that clause, 401/403 separation, branch-scoping edge case, and audit logging tie-in (Task 2.1.8). |
| US-2.1.7 | Sprint 2 | 2.1 Role-Based Access Control (RBAC) Login | Account lockout after repeated failed login attempts | Rewrote from 'As the system' to System Admin beneficiary role; added counter-reset and lock-expiry criteria. |
| US-2.1.9 | Sprint 2 | 2.1 Role-Based Access Control (RBAC) Login | Forgot password & login assistance | Added so-that clause, password policy/token expiry checks, and login assistance criteria. |
| US-2.1.10 | Sprint 2 | 2.1 Role-Based Access Control (RBAC) Login | Payment security password & OTP recovery | Added so-that clause, 15-minute lockout rule, OTP recovery flow, and RBAC restriction. |
| US-3.1.4 | Sprint 3 | 3.1 Inventory Restocking Request | Create inventory restock request | Added so-that clause; folded WBS Task 3.1.6 (Auto-generated Batch Number) into AC. |
| US-3.1.5 | Sprint 3 | 3.1 Inventory Restocking Request | Demand-forecast-assisted restock quantity | Added so-that clause, manual override behavior, and forecast-unavailable fallback edge case. |
| US-3.1.7 | Sprint 3 | 3.1 Inventory Restocking Request | View restock order history | Added so-that clause, rejection-reason visibility, search/filter, and empty-state criteria. |
| US-3.2.4 | Sprint 3 | 3.2 Manager Order Approval | View pending restock requests | Added so-that clause, branch-scope isolation, and RBAC criteria. |
| US-3.2.5 | Sprint 3 | 3.2 Manager Order Approval | Approve restock request | Added so-that clause, confirmation dismissal, and idempotency/duplicate-decision edge case. |
| US-3.2.6 | Sprint 3 | 3.2 Manager Order Approval | Reject restock request with mandatory reason | Added so-that clause, whitespace validation, and supplier-queue exclusion check. |
| US-3.3.4 | Sprint 3 | 3.3 Supplier / Fulfiller Order Acceptance | View incoming approved orders | Added so-that clause, detail fields, and supplier-isolation criteria. |
| US-3.3.5 | Sprint 3 | 3.3 Supplier / Fulfiller Order Acceptance | Accept incoming order based on capacity | Added so-that clause, capacity check warning, and duplicate-action guard. |
| US-3.3.6 | Sprint 3 | 3.3 Supplier / Fulfiller Order Acceptance | Decline incoming order with mandatory reason | Added so-that clause, mandatory reason validation, and logistics exclusion check. |
| US-3.4.4 | Sprint 3 | 3.4 Logistics Scheduling & Delivery Management | Schedule delivery and assign driver and vehicle | Added so-that clause, availability/capacity checks, past-date validation, and RBAC. |
| US-3.4.5 | Sprint 3 | 3.4 Logistics Scheduling & Delivery Management | Update delivery status (In Transit / Delivered) | Added so-that clause, sequential state-machine guard, and driver-ownership permission check. |
| US-3.5.4 | Sprint 3 | 3.5 Procurement Quality Checking & Intake | Inspect delivered goods | Added so-that clause, pre-delivery exclusion, and RBAC criteria. |
| US-3.5.5 | Sprint 3 | 3.5 Procurement Quality Checking & Intake | Record passed and rejected quantities with quality notes | Added so-that clause, sum-reconciliation validation, mandatory rejection notes, and duplicate-intake guard. |
| US-3.5.6 | Sprint 3 | 3.5 Procurement Quality Checking & Intake | Route passed stock to inventory and flag rejected stock | Rewrote from 'As the system' to Procurement Officer beneficiary role; added full-rejection edge case. |
| US-3.5.7 | Sprint 3 | 3.5 Procurement Quality Checking & Intake | View procurement receiving history | Added so-that clause and filter/empty-state AC. Note: overlaps with US-12.4.3 (flagged in Sprint 12). |
| US-4.1.4 | Sprint 4 | 4.1 Record Rejected Goods for Return | Create return record from rejected goods | Added so-that clause, remaining-rejected cap validation, and zero-rejected edge case. |
| US-4.1.5 | Sprint 4 | 4.1 Record Rejected Goods for Return | Attach mandatory photo documentation for returns | Added so-that clause, multi-photo preview/remove, and mandatory-photo/file-type validation. |
| US-4.1.6 | Sprint 4 | 4.1 Record Rejected Goods for Return | Route return record to supplying Miller | Rewrote from 'As the system' to Miller Procurement/Manager beneficiary role; added tenant-isolation AC. |
| US-4.2.4 | Sprint 4 | 4.2 Process Return Requests | Coordinate return shipment to Miller | Added so-that clause, delivery-linkage verification, and RBAC criteria. |
| US-4.2.5 | Sprint 4 | 4.2 Process Return Requests | Track return request status (Pending / Returned) | Added so-that clause and aligned strictly with WBS Section 5 scope (Pending/Returned only). |
| US-4.3.4 | Sprint 4 | 4.3 Manage Return Delivery | Schedule return pickup with driver and vehicle | Added so-that clause, duplicate-pickup prevention, and validation AC. |
| US-4.3.5 | Sprint 4 | 4.3 Manage Return Delivery | Track return delivery transit status | Added so-that clause, timeline synchronization, and invalid-transition guard. |
| US-4.3.6 | Sprint 4 | 4.3 Manage Return Delivery | Upload Proof of Delivery (POD) for return delivery | Added so-that clause, mandatory POD gate, file validation, and driver-ownership RBAC. |
| US-5.1.4 | Sprint 5 | 5.1 Manage Employee/Driver Reimbursement Requests | Submit employee/driver reimbursement request | Added so-that clause, field validation, and RBAC criteria. |
| US-5.1.5 | Sprint 5 | 5.1 Manage Employee/Driver Reimbursement Requests | Attach receipt proof to reimbursement request | Added so-that clause and exact file format (PNG/JPG/JPEG/WEBP) and 10 MB size validations from WBS. |
| US-5.1.6 | Sprint 5 | 5.1 Manage Employee/Driver Reimbursement Requests | View reimbursement request history | Added so-that clause, own-records isolation, and status filter criteria. |
| US-5.2.4 | Sprint 5 | 5.2 Process Reimbursements | Disburse reimbursement and mark as Paid | Added so-that clause, payment-security-password dependency, duplicate-payout prevention, and Xendit failure handling. |
| US-5.2.5 | Sprint 5 | 5.2 Process Reimbursements | Track pending reimbursement payouts | Added so-that clause, duplicate-trigger lock during pending state, and failed-settlement handling. |
| US-5.3.4 | Sprint 5 | 5.3 Manage Procurement Payables | Auto-generate procurement payables on goods receipt | Rewrote from 'As the system' to Finance/Manager beneficiary role; added rejected-unit exclusion and zero-passed edge case. |
| US-5.3.5 | Sprint 5 | 5.3 Manage Procurement Payables | Pay procurement payable and generate receipt | Added so-that clause, payment security password gate, failure/duplicate handling, and RBAC. |
| US-6.1.5 | Sprint 6 | 6.1 Apply for Buyer Opportunity (Farmer) | Browse Miller procurement postings | Added so-that clause, deadline/closed state handling, and testable AC. |
| US-6.1.6 | Sprint 6 | 6.1 Apply for Buyer Opportunity (Farmer) | Apply to buyer opportunity with committed inventory and e-signature | Added so-that clause; folded WBS Task 6.1.4 (Shared e-signature component) into AC. |
| US-6.2.4 | Sprint 6 | 6.2 Publish Open Bidding Offer (Farmer) | Publish palay/rice open bidding listing | Added so-that clause, inventory/price/deadline validation, and RBAC. |
| US-6.2.5 | Sprint 6 | 6.2 Publish Open Bidding Offer (Farmer) | View my published biddings | Added so-that clause, owner isolation, and empty-state AC. |
| US-6.3.4 | Sprint 6 | 6.3 Review & Accept Buyer Bidding Offer (Farmer) | Review and sort received bids | Added so-that clause, sort behavior, and empty-state AC. |
| US-6.3.5 | Sprint 6 | 6.3 Review & Accept Buyer Bidding Offer (Farmer) | Accept winning bid via e-signature and generate contract | Added so-that clause; folded WBS Task 6.3.7 (Contract generation service) into AC. |
| US-6.3.6 | Sprint 6 | 6.3 Review & Accept Buyer Bidding Offer (Farmer) | Auto-decline remaining bids on acceptance | Rewrote from 'As the system' to Farmer beneficiary role; added transactional rollback and single-bid edge cases. |
| US-6.4.4 | Sprint 6 | 6.4 Sign and Execute Active Contract (Farmer) | Farmer e-signs generated contract | Added so-that clause, dual-signature activation rule, and party-authorization check. |
| US-6.4.5 | Sprint 6 | 6.4 Sign and Execute Active Contract (Farmer) | Track and record contract fulfillment quantity | Added so-that clause, remaining-quantity cap, and status-guard edge cases. |
| US-6.4.6 | Sprint 6 | 6.4 Sign and Execute Active Contract (Farmer) | Mark fulfilled contract as Completed | Added so-that clause, full-fulfillment precondition, and post-completion lock. |
| US-6.4.7 | Sprint 6 | 6.4 Sign and Execute Active Contract (Farmer) | Download signed contract PDF (Farmer) | Added so-that clause, PDF content verification, and access-control criteria. Distinct role from US-6.8.5 (Miller). |
| US-6.4.8 | Sprint 6 | 6.4 Sign and Execute Active Contract (Farmer) | Request contract void (Farmer) | Added so-that clause, mandatory reason check, and terminal-state guard. Distinct role from US-6.8.6 (Miller). |
| US-6.5.4 | Sprint 6 | 6.5 Submit Offer to Farmer Bidding (Miller) | Browse open farmer biddings | Added so-that clause, filtering, and closed-bidding exclusion AC. |
| US-6.5.5 | Sprint 6 | 6.5 Submit Offer to Farmer Bidding (Miller) | Submit signed price offer on farmer bidding | Added so-that clause, open-status/price/signature validations, and RBAC. |
| US-6.6.4 | Sprint 6 | 6.6 Create Procurement Posting (Miller) | Create and publish Miller procurement posting | Added so-that clause, field validations, and Farmer-feed visibility check. |
| US-6.7.4 | Sprint 6 | 6.7 Review & Approve Farmer Applications (Miller) | Review farmer applications for procurement posting | Added so-that clause, detail visibility, and posting-ownership isolation. |
| US-6.7.5 | Sprint 6 | 6.7 Review & Approve Farmer Applications (Miller) | View distance between farmer's farm and mill | Added so-that clause and missing-coordinates fallback edge case. |
| US-6.7.6 | Sprint 6 | 6.7 Review & Approve Farmer Applications (Miller) | Approve farmer application to generate contract | Added so-that clause, contract-generation verification, and duplicate-contract guard. |
| US-6.8.3 | Sprint 6 | 6.8 Manage Current Contract (Miller) | Miller e-signs generated contract | Added so-that clause, dual-signature activation, and ownership RBAC. |
| US-6.8.4 | Sprint 6 | 6.8 Manage Current Contract (Miller) | Monitor contract fulfillment progress (Miller) | Added so-that clause and real-time sync check with Farmer fulfillment updates. |
| US-6.8.5 | Sprint 6 | 6.8 Manage Current Contract (Miller) | Download signed contract PDF (Miller) | Added so-that clause and party-access check. Distinct role from US-6.4.7 (Farmer). |
| US-6.8.6 | Sprint 6 | 6.8 Manage Current Contract (Miller) | Request contract void (Miller) | Added so-that clause, reason validation, and terminal-state guard. Distinct role from US-6.4.8 (Farmer). |
| US-7.1.4 | Sprint 7 | 7.1 Review Miller / Warehouse Registrations | View pending Miller and Warehouse registrations and KYC documents | Added so-that clause, KYC document viewer check, and Admin RBAC. |
| US-7.1.5 | Sprint 7 | 7.1 Review Miller / Warehouse Registrations | Approve registration and activate account | Added so-that clause, activation email verification, and idempotency guard. |
| US-7.1.6 | Sprint 7 | 7.1 Review Miller / Warehouse Registrations | Reject registration with mandatory reason | Added so-that clause, mandatory reason check, and login-block tie-in. |
| US-7.2.3 | Sprint 7 | 7.2 Manage Farmer Accounts | View, search, and filter farmer accounts | Added so-that clause, filter/search behavior, and Admin RBAC. |
| US-7.2.4 | Sprint 7 | 7.2 Manage Farmer Accounts | Verify farmer RSBSA details | Added so-that clause, already-verified guard, and RBAC. |
| US-7.2.5 | Sprint 7 | 7.2 Manage Farmer Accounts | Activate, deactivate, or suspend farmer account | Added so-that clause, login-enforcement link, and cancel-confirmation check. |
| US-7.3.3 | Sprint 7 | 7.3 Manage Retailer & Supplier Accounts | View retailer and supplier business details | Added so-that clause and Admin RBAC. Aligned with WBS Section 5 (no activity log panel on account detail). |
| US-7.3.4 | Sprint 7 | 7.3 Manage Retailer & Supplier Accounts | Update retailer or supplier account status | Added so-that clause, login-block enforcement, and RBAC. |
| US-7.4.4 | Sprint 7 | 7.4 Email Users | Send direct email to selected users | Added so-that clause, required-field validations, and provider-failure handling. |
| US-7.4.5 | Sprint 7 | 7.4 Email Users | Send bulk email by user role | Added so-that clause, confirmation gate, and zero-recipient edge case. |
| US-7.5.4 | Sprint 7 | 7.5 Profanity Management | Manage prohibited words list | Added so-that clause; folded WBS Task 7.5.5 (Profanity filtering service) behavior into AC. |
| US-8.1.4 | Sprint 8 | 8.1 Branch Management | Create and update organization branches | Added so-that clause, org isolation, and validation AC. Aligned with WBS Section 5 (Branch Managers created in 8.2). |
| US-8.1.5 | Sprint 8 | 8.1 Branch Management | Toggle branch Active or Inactive status | Added so-that clause and inactive-branch operational impact AC. |
| US-8.2.4 | Sprint 8 | 8.2 Employee Management | Register employee sub-account with role and branch | Added so-that clause, duplicate-email check, credential delivery, and RBAC. |
| US-8.2.5 | Sprint 8 | 8.2 Employee Management | Update employee role and account status | Added so-that clause, RBAC/login enforcement links, and cross-org isolation. |
| US-8.3.4 | Sprint 8 | 8.3 Vehicle Management | Register and update fleet vehicles | Added so-that clause, unique-plate/capacity validation, and RBAC. |
| US-8.3.5 | Sprint 8 | 8.3 Vehicle Management | Update vehicle maintenance status | Added so-that clause, scheduling-exclusion check, and active-delivery edge case. |
| US-8.4.4 | Sprint 8 | 8.4 Vehicle Assignee Management | Assign or reassign driver to vehicle | Added so-that clause, conflict-prevention validation, and unassign behavior. |
| US-8.4.5 | Sprint 8 | 8.4 Vehicle Assignee Management | Track driver and vehicle availability | Added so-that clause and multi-source availability derivation criteria. |
| US-8.5.4 | Sprint 8 | 8.5 Fare / Pass Fee Management | Configure delivery fare rates | Added so-that clause, non-negative rate validation, and RBAC. |
| US-8.5.5 | Sprint 8 | 8.5 Fare / Pass Fee Management | Configure pass-through fees | Added so-that clause, non-negative check, and historical-integrity edge case. |
| US-8.6.4 | Sprint 8 | 8.6 Online Payment Accounts | Register and manage GCash or bank payment accounts | Added so-that clause, type-specific format validation, and account-ownership RBAC. |
| US-9.1.4 | Sprint 9 | 9.1 Supplier Management | View registered GRAINRISE suppliers | Added so-that clause, read-only enforcement, and RBAC. |
| US-9.1.5 | Sprint 9 | 9.1 Supplier Management | Add and manage non-GRAINRISE external suppliers | Added so-that clause, validation, and org-isolation criteria. |
| US-9.1.6 | Sprint 9 | 9.1 Supplier Management | View supplier transaction history | Added so-that clause, order+payment aggregation check, and empty-state AC. |
| US-9.2.4 | Sprint 9 | 9.2 Stock Management | Monitor stock levels per variant and batch | Added so-that clause, search/sort/filter behavior, and facility isolation. |
| US-9.2.5 | Sprint 9 | 9.2 Stock Management | Flag and filter low-stock and out-of-stock items | Added so-that clause, zero-stock state, and auto-clear on replenishment. |
| US-9.2.6 | Sprint 9 | 9.2 Stock Management | Manage products, shelf locations, and archive/restore | Added so-that clause, validation, archive/restore lifecycle, and WBS Section 5 alignment. |
| US-9.2.7 | Sprint 9 | 9.2 Stock Management | Convert unmilled stock to active milled stock (Miller Encoder) | Added so-that clause, boundary validations (quantity, cost, future expiry), and Miller-only RBAC. |
| US-9.3.4 | Sprint 9 | 9.3 Farmer Inventory & Farm Management | Register and manage farm profiles | Added so-that clause, map-coordinate validation, filtering, and owner RBAC. |
| US-9.3.5 | Sprint 9 | 9.3 Farmer Inventory & Farm Management | Track crop lifecycle and record harvest or crop failure | Added so-that clause, lifecycle state rules, and date/yield/reason validations. |
| US-9.3.6 | Sprint 9 | 9.3 Farmer Inventory & Farm Management | View farm activity log and history | Added so-that clause, chronological display, and empty-state AC. |
| US-9.3.7 | Sprint 9 | 9.3 Farmer Inventory & Farm Management | Manage farmer palay and rice inventory | Added so-that clause, tabs/sorting/archive-restore behavior, and field validations. |
| US-9.4.3 | Sprint 9 | 9.4 Farmer Miller Orders | Review and sort incoming Miller orders | Added so-that clause, sort options, and farmer-isolation check. |
| US-9.4.4 | Sprint 9 | 9.4 Farmer Miller Orders | Accept or reject incoming Miller order with reason | Added so-that clause, mandatory reason check, and duplicate-decision guard. |
| US-9.5.4 | Sprint 9 | 9.5 FIFO / FEFO Picking, Expiry Alerts & Spoilage Tracking | Recommend batches in FIFO/FEFO picking order | CLARIFY: Planned enhancement per WBS Section 5 (not yet in UAT/code). Confirm whether FEFO always takes precedence over FIFO when expiry date is set. |
| US-9.5.5 | Sprint 9 | 9.5 FIFO / FEFO Picking, Expiry Alerts & Spoilage Tracking | Receive stock batch expiry alerts | CLARIFY: Planned enhancement per WBS Section 5 (not yet in UAT/code). Confirm default near-expiry lead time (e.g., 14 or 30 days). |
| US-9.5.6 | Sprint 9 | 9.5 FIFO / FEFO Picking, Expiry Alerts & Spoilage Tracking | Log stock spoilage and shrinkage | Planned enhancement per WBS Section 5 (not yet in UAT/code); added deduction, cap validation, and RBAC. |
| US-9.6.4 | Sprint 9 | 9.6 Storage Environmental Monitoring | Log and monitor storage temperature and humidity | CLARIFY: Planned enhancement per WBS Section 5 (not yet in UAT/code). Confirm safe temperature/humidity threshold ranges. |
| US-9.6.5 | Sprint 9 | 9.6 Storage Environmental Monitoring | Log pest inspections and fumigation schedules | Planned enhancement per WBS Section 5 (not yet in UAT/code); added reminder and RBAC criteria. |
| US-9.7.4 | Sprint 9 | 9.7 Retailer Inventory Management | View and manage retailer store inventory | Added so-that clause, order-receipt/POS sync check, validation, and retailer isolation. |
| US-10.1.4 | Sprint 10 | 10.1 Point of Sale | Record walk-in POS sale and compute totals | Added so-that clause, real-time calculation, and stock/tender validation AC. |
| US-10.1.5 | Sprint 10 | 10.1 Point of Sale | Complete POS checkout and generate receipt | Added so-that clause, stock-deduction sync, concurrency edge case, and empty-cart guard. |
| US-10.2.4 | Sprint 10 | 10.2 Warehouse Marketplace Browsing | Search and filter warehouse marketplace products | Added so-that clause, filter accuracy, and empty-state AC. |
| US-10.2.5 | Sprint 10 | 10.2 Warehouse Marketplace Browsing | Add and manage marketplace products in cart | Added so-that clause, stock-cap check, and cart persistence AC. |
| US-10.3.4 | Sprint 10 | 10.3 Retailer Checkout & Purchase | Place online order with payment method and delivery address | Added so-that clause, required checkout fields, and stock-recheck edge case. |
| US-10.3.5 | Sprint 10 | 10.3 Retailer Checkout & Purchase | View My Purchases order history | Added so-that clause, detail view fields, and retailer isolation. |
| US-10.4.4 | Sprint 10 | 10.4 Manage Online Orders | Review incoming retailer online orders | Added so-that clause, sorting/detail checks, and RBAC. |
| US-10.4.5 | Sprint 10 | 10.4 Manage Online Orders | Accept or decline retailer online orders | Added so-that clause, mandatory decline reason, and duplicate-transition guard. |
| US-10.4.6 | Sprint 10 | 10.4 Manage Online Orders | Route accepted online orders to Logistics scheduling | Rewrote from 'As the system' to Logistics Coordinator beneficiary role; added declined-order negative check. |
| US-10.5.3 | Sprint 10 | 10.5 Retailer Order Tracking | Track online order status timeline | Added so-that clause, delivery-sync verification, and owner isolation. |
| US-10.5.4 | Sprint 10 | 10.5 Retailer Order Tracking | Rate and review delivered online order | Added so-that clause, 1–5 validation, attachment validation, and delivered/one-time rating guards. |
| US-10.6.4 | Sprint 10 | 10.6 Retailer Product Returns | File retailer product return request with photos and reason | Added so-that clause, mandatory photo/reason/quantity-cap validations, and delivered-only guard. |
| US-10.7.3 | Sprint 10 | 10.7 Sales History | View and filter completed sales and transaction history | Added so-that clause, explicit Farmer transaction history alignment, date-range validation, and scope isolation. |
| US-10.7.4 | Sprint 10 | 10.7 Sales History | Export sales history to CSV or PDF | Added so-that clause, filter-respected export check, and zero-records edge case. |
| US-11.1.3 | Sprint 11 | 11.1 Driver Duty Management | View assigned driver deliveries | Added so-that clause, empty-state, and driver-isolation AC. Aligned with WBS Section 5 (no duty-acceptance step). |
| US-11.2.4 | Sprint 11 | 11.2 Live Delivery Tracking | Share real-time driver GPS location | Added so-that clause, denied-permission handling, and stop-on-delivery edge case. |
| US-11.2.5 | Sprint 11 | 11.2 Live Delivery Tracking | Monitor active delivery route on live map | Added so-that clause, signal-loss fallback, and receiver-isolation RBAC. |
| US-11.3.3 | Sprint 11 | 11.3 Load Utilization Monitoring | View vehicle load utilization versus capacity | Rewrote from 'As the system' to Logistics Coordinator/Driver beneficiary role; added boundary/zero-load AC. |
| US-11.4.4 | Sprint 11 | 11.4 Driver Payment Submission | Record delivery payment collections (COD / GCash / Bank) | Added so-that clause, payment-method-specific proof rule, and amount validation. |
| US-11.4.5 | Sprint 11 | 11.4 Driver Payment Submission | Submit recorded collections to Finance | Added so-that clause, Finance visibility/filter verification, and duplicate-submission lock. |
| US-11.5.3 | Sprint 11 | 11.5 Driver Assigned & Fulfillment History | View completed delivery history and Proof of Delivery | Added so-that clause, POD viewer check, and role-scope isolation. |
| US-11.6.4 | Sprint 11 | 11.6 QR/Barcode Scanning & Supply-Chain Order Verification | Generate printable order and batch QR/barcodes | Planned enhancement per WBS Section 5 (proposal feature, not yet in UAT/code); added uniqueness and RBAC AC. |
| US-11.6.5 | Sprint 11 | 11.6 QR/Barcode Scanning & Supply-Chain Order Verification | Scan order or batch QR/barcode via device camera | CLARIFY: Planned enhancement per WBS Section 5 (proposal feature). Confirm which exact status transitions each role (Driver, Procurement, Retailer) can trigger via scan. |
| US-11.6.6 | Sprint 11 | 11.6 QR/Barcode Scanning & Supply-Chain Order Verification | View QR/barcode fulfillment verification trail | Planned enhancement per WBS Section 5; added chain-of-custody fields and tenant-isolation AC. |
| US-12.1.4 | Sprint 12 | 12.1 Expense Management | Record and manage operational expenses | Added so-that clause, field validations, and RBAC criteria. |
| US-12.2.3 | Sprint 12 | 12.2 Finance Management History | View consolidated financial transactions | Added so-that clause and aligned dependencies with WBS Section 5 (removed dead 5.5 Taxes dependency and audit trail). |
| US-12.3.3 | Sprint 12 | 12.3 Payment History & Reports | View supplier payment history records | Added so-that clause, filtering, and RBAC criteria. |
| US-12.3.4 | Sprint 12 | 12.3 Payment History & Reports | Export supplier payment reports (PDF / CSV) | Added so-that clause, filter alignment, and empty-export guard. |
| US-12.4.4 | Sprint 12 | 12.4 Procurement Receiving & Fulfillment History | Monitor completed order fulfillments (Manager) | Added so-that clause, branch-scoping, and empty-state AC. |
| US-12.5.3 | Sprint 12 | 12.5 Performance Monitoring | View sales over time analytics chart | Added so-that clause, period switching, and zero-sales edge case. |
| US-12.5.4 | Sprint 12 | 12.5 Performance Monitoring | View order completion rate metrics | Added so-that clause and zero-denominator edge case. |
| US-12.5.5 | Sprint 12 | 12.5 Performance Monitoring | View operational KPI summary cards | Added so-that clause, branch-scoping, and RBAC. |
| US-12.5.6 | Sprint 12 | 12.5 Performance Monitoring | View customer online order ratings and reviews | Added so-that clause, modal detail/photo check, and empty-state AC. |
| US-12.6.3 | Sprint 12 | 12.6 Role-Based Dashboards | View role-specific dashboard KPI cards | Added so-that clause, live-refresh accuracy, and cross-role RBAC. |
| US-12.6.4 | Sprint 12 | 12.6 Role-Based Dashboards | View pending actions widget on dashboard | Added so-that clause, actionable links, and empty-state AC. |
| US-12.6.5 | Sprint 12 | 12.6 Role-Based Dashboards | View recent activity feed on dashboard | Added so-that clause, reverse-chronological order, and new-user empty state. |
| US-12.7.4 | Sprint 12 | 12.7 Formal Accounting Statements | Generate Profit & Loss (Income Statement) | CLARIFY: Planned enhancement per WBS Section 5 (not yet in UAT/code). Confirm COGS valuation method (FIFO vs. weighted average). |
| US-12.7.5 | Sprint 12 | 12.7 Formal Accounting Statements | Generate Balance Sheet statement | Planned enhancement per WBS Section 5 (not yet in UAT/code); added accounting-identity check and RBAC. |
| US-12.7.6 | Sprint 12 | 12.7 Formal Accounting Statements | Generate Cash Flow Statement | Planned enhancement per WBS Section 5 (not yet in UAT/code); added cash-basis exclusion edge case. |
| US-12.8.4 | Sprint 12 | 12.8 Automated Scheduled Email Reports | Configure recurring scheduled email reports | Planned enhancement per WBS Section 5 (not yet in UAT/code); added email/frequency validation and RBAC. |
| US-12.8.5 | Sprint 12 | 12.8 Automated Scheduled Email Reports | Receive automatically generated and dispatched scheduled reports | Rewrote from 'As the system' to Manager/Finance beneficiary role; Planned enhancement per WBS Section 5. |
| US-13.1.5 | Sprint 13 | 13.1 Demand Forecasting | View predicted rice/palay demand forecast | Added so-that clause; folded WBS Task 13.1.4 (Forecasting model implementation) outputs and insufficient-data fallback into AC. |
| US-13.2.5 | Sprint 13 | 13.2 Climate Forecasting | View weather forecast for registered farm location | Added so-that clause; folded WBS Task 13.2.4 (Climate data provider integration & fallback) into AC. |
| US-13.2.6 | Sprint 13 | 13.2 Climate Forecasting | Receive farm climate risk alerts | Added so-that clause and normal-conditions negative test AC. |
| US-13.3.4 | Sprint 13 | 13.3 Price Trend & Yield Forecasting | View rice and palay market price trends | Added so-that clause, filtering, and empty-state AC. |
| US-13.3.5 | Sprint 13 | 13.3 Price Trend & Yield Forecasting | View harvest yield history and yield forecast | Added so-that clause and insufficient-history fallback AC. |
| US-13.3.6 | Sprint 13 | 13.3 Price Trend & Yield Forecasting | View summarized forecast insights panel | Added so-that clause and partial-source-availability resilience AC. |
| US-14.1.4 | Sprint 14 | 14.1 In-App Messaging | Send and receive in-app messages across roles | Added so-that clause, empty-message validation, and participant-isolation RBAC. |
| US-14.1.5 | Sprint 14 | 14.1 In-App Messaging | Receive real-time message delivery and unread notifications | Added so-that clause, unread-count reset, and reconnect-sync edge case. |
| US-14.1.6 | Sprint 14 | 14.1 In-App Messaging | Filter prohibited words in in-app messages | Rewrote from 'As the system' to User/System Admin beneficiary role; added case-insensitivity and clean-message checks. |
| US-14.2.4 | Sprint 14 | 14.2 Announcement Management & Publication | Create and edit platform announcements | Added so-that clause, required-field validations, and Admin RBAC. |
| US-14.2.5 | Sprint 14 | 14.2 Announcement Management & Publication | Schedule and publish announcements to targeted roles | Added so-that clause, role-filtering check, and pre-schedule visibility guard. |
| US-14.3.4 | Sprint 14 | 14.3 News & Updates Management | Create, edit, and publish news articles | Added so-that clause, unpublish check, and Admin RBAC. |
| US-14.3.5 | Sprint 14 | 14.3 News & Updates Management | Read published News & Updates articles | Added so-that clause and draft/unpublished exclusion AC. |
| US-14.3.6 | Sprint 14 | 14.3 News & Updates Management | Comment on articles/announcements and report inappropriate comments | Added so-that clause, profanity filter integration, report-modal validation, and Admin moderation check. |
| US-14.4.3 | Sprint 14 | 14.4 Public Article Preview | View shared published article without logging in | Added so-that clause, 404 for unpublished/invalid IDs, and read-only guest check. |
| US-14.5.4 | Sprint 14 | 14.5 Help Center | Manage and browse Help Center FAQs | Added so-that clause, user-side visibility, validation, and Admin RBAC. |
| US-14.5.5 | Sprint 14 | 14.5 Help Center | Submit and manage Help Center support inquiries | Added so-that clause, dual-role (user submission + Admin triage) AC, validation, and RBAC. |
| US-14.5.6 | Sprint 14 | 14.5 Help Center | Use floating in-app chatbot assistant | Added so-that clause, non-disruptive open/close behavior, and empty-input guard. |
| US-15.1.3 | Sprint 15 | 15.1 Mobile Onboarding & Login | View mobile splash screen and onboarding carousel | Added so-that clause, skip/finish flow, and returning-session bypass AC. |
| US-15.1.4 | Sprint 15 | 15.1 Mobile Onboarding & Login | Sign in through the mobile application | Added so-that clause, mobile session/offline handling, and reference to Sprint 2 RBAC AC. |
| US-15.1.5 | Sprint 15 | 15.1 Mobile Onboarding & Login | Register a new account from the mobile application | Added so-that clause, mobile form-state preservation, and Sprint 1 API dependencies. |
| US-15.2.3 | Sprint 15 | 15.2 Farmer Mobile App | Manage farms and inventory on Farmer mobile screens | Scoped AC to mobile-specific layout, sync, and network resilience; references Module 9.3 for core rules. |
| US-15.2.4 | Sprint 15 | 15.2 Farmer Mobile App | Access and e-sign contracts on Farmer mobile screens | Scoped AC to mobile touch e-signature, PDF download, and layout; references Sprint 6 for core contract rules. |
| US-15.2.5 | Sprint 15 | 15.2 Farmer Mobile App | Record walk-in sales on Farmer mobile POS screen | Scoped AC to mobile POS ergonomics and duplicate-submit protection; references Module 10.1. |
| US-15.2.6 | Sprint 15 | 15.2 Farmer Mobile App | View demand, climate, price, and yield forecasts on mobile | Scoped AC to mobile chart responsiveness and retry UX; references Sprint 13. |
| US-15.2.7 | Sprint 15 | 15.2 Farmer Mobile App | Send and receive messages on Farmer mobile screen | Scoped AC to mobile keyboard/lifecycle sync; references Module 14.1. |
| US-15.3.3 | Sprint 15 | 15.3 Retailer Mobile App | Browse warehouse marketplace and check out on mobile | Scoped AC to mobile layout, persistence, and network safety; references Modules 10.2–10.3. |
| US-15.3.4 | Sprint 15 | 15.3 Retailer Mobile App | Track and rate orders on Retailer mobile screen | Scoped AC to mobile viewport and camera/gallery permission handling; references Module 10.5. |
| US-15.3.5 | Sprint 15 | 15.3 Retailer Mobile App | View and manage store inventory on Retailer mobile screen | Scoped AC to mobile layout and refresh sync; references Module 9.7. |
| US-15.3.6 | Sprint 15 | 15.3 Retailer Mobile App | File product returns with mobile camera on Retailer screen | Scoped AC to mobile camera/gallery upload and permission handling; references Module 10.6. |
| US-15.3.7 | Sprint 15 | 15.3 Retailer Mobile App | View sales history on Retailer mobile screen | Scoped AC to mobile readability and empty state; references Module 10.7. |
| US-15.4.3 | Sprint 15 | 15.4 Driver Mobile App | Manage driver duties and delivery status on mobile | Scoped AC to mobile touch controls, camera POD, and network safety; references Modules 11.1 & 4.3. |
| US-15.4.4 | Sprint 15 | 15.4 Driver Mobile App | Share live GPS location from Driver mobile screen | Scoped AC to mobile GPS permissions and active-tracking indicator; references Module 11.2. |
| US-15.4.5 | Sprint 15 | 15.4 Driver Mobile App | Record and submit payment collections on Driver mobile screen | Scoped AC to mobile camera proof capture and retry safety; references Module 11.4. |
| US-15.5.4 | Sprint 15 | 15.5 Account Profile Settings | Update user profile information | Added so-that clause, header-refresh check (UAT-15-005), format validation, and self-only RBAC. |
| US-15.5.5 | Sprint 15 | 15.5 Account Profile Settings | Change account password | Added so-that clause and UAT-15-006 error-handling verification. |
| US-15.5.6 | Sprint 15 | 15.5 Account Profile Settings | Set interface language preference (English / Filipino) | Added so-that clause and post-reload persistence check (UAT-15-007). |
| US-15.5.7 | Sprint 15 | 15.5 Account Profile Settings | Request personal data export (Download My Data) | CLARIFY: Not yet in UAT-15 scripts; confirm whether Data Privacy Act export is already built or slated for a future sprint, and confirm link expiry duration. |
| US-15.5.8 | Sprint 15 | 15.5 Account Profile Settings | Request account deletion (Right-to-be-Forgotten) | CLARIFY: Not yet in UAT-15 scripts; confirm grace period duration (e.g., 14 or 30 days) and whether Right-to-be-Forgotten is already built or planned. |

</details>
