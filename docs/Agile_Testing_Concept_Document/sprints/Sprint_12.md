# Sprint 12: Expenses, Reports & Performance Analytics

### User Story (12.1): Expense Management

As a Warehouse/Miller Manager or Finance Officer, I want to record, edit, and view operational expenses with category, amount, date, and optional receipt attachments, so that facility operating costs are accurately tracked.

#### High-Level Requirement

The system shall provide an Expense Management CRUD interface strictly for Warehouse/Miller Managers and Finance Officers to record operational expenses specifying category (required), amount (> 0), expense date (required), description, and optional receipt file attachment.

The system must block blank categories, non-positive amounts, missing dates, or unsupported receipt file formats with clear field-level validation messages.

Recorded expenses must be scoped to the user's organization/branch and automatically feed into Finance Management History (12.2) and accounting statements (12.7).

#### High-Level Scenario

A Warehouse Finance Officer opens Expense Management, logs a ₱18,500 monthly electricity bill under Utilities with today's date and an uploaded utility invoice, and saves it. The expense appears in the facility's expense list and rolls up into Finance Management History.

> **[Insert UI Screenshot Here]**  
> *Figure 12.1: Operational Expense Management Screen*

```mermaid
flowchart TD
  Start([Start]) --> Form[Enter Expense Category, Amount > 0, Date & Optional Receipt]
  Form --> Valid{Category, Amount > 0 & Date Valid?}
  Valid -- No --> Err[Block & Show Validation Errors]
  Valid -- Yes --> Save[Persist Expense & Store Receipt]
  Save --> End([Displayed in List & Rolled Up to 12.2])
```
*Figure 12.2: Expense Management Flowchart*

**Acceptance Criteria 1**

The system shall allow Managers and Finance Officers to record and edit operational expenses with required field validations.

**Acceptance Criteria 2**

The system shall accept valid optional receipt attachments and reject invalid file types or oversized uploads.

**Acceptance Criteria 3**

Expense Management shall enforce Manager/Finance RBAC and organizational isolation.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid expense with category, amount > 0, and date must save; blank category/date or amount <= 0 must be blocked. | Valid: Utilities, ₱18,500, today; Invalid: Amount 0 or blank category. | Valid expense persists in the list; invalid inputs display validation errors. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Uploading a valid receipt attaches it to the expense; unsupported formats are rejected. | Valid: electric_bill.pdf (1 MB); Invalid: bill.exe. | Valid receipt stores and previews; invalid file is rejected. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Non-Manager/non-Finance roles attempting to create or edit expenses must receive 403 Forbidden. | Action: Driver or Encoder calls create-expense endpoint. | System returns 403 Forbidden. |

---

### User Story (12.2): Finance Management History

As a Warehouse Manager or Miller Manager, I want to view and filter a consolidated history of settled payables, paid reimbursements, and operational expenses in one unified table, so that I have complete oversight of organizational cash outflows.

#### High-Level Requirement

The system shall provide a Finance Management History view strictly for Warehouse and Miller Managers consolidating financial transactions across settled procurement payables (5.3), paid reimbursements (5.2), and operational expenses (12.1) for their organization.

Managers must be able to filter transactions by transaction type and date range, and open individual rows in a detail view.

Consistent with WBS Section 5, Finance Management History excludes removed tax-ledger dependencies and separate audit-trail panels.

#### High-Level Scenario

A Miller Manager opens Finance Management History, reviews payables, reimbursements, and expenses together in a single table, filters by date range for the current month, and clicks a settled payable row to inspect its details.

> **[Insert UI Screenshot Here]**  
> *Figure 12.3: Manager Consolidated Finance Management History Screen*

```mermaid
flowchart TD
  Start([Start]) --> Agg[Aggregate Payables 5.3, Reimbursements 5.2 & Expenses 12.1]
  Agg --> Table[Display Unified Finance History Table]
  Table --> Filter[Filter by Transaction Type & Date Range]
  Filter --> Detail[Open Transaction Detail View]
  Detail --> End([End])
```
*Figure 12.4: Finance Management History Flowchart*

**Acceptance Criteria 1**

The system shall consolidate settled payables, paid reimbursements, and operational expenses for the Manager's organization.

**Acceptance Criteria 2**

The system shall support filtering by transaction type and date range and viewing row details.

**Acceptance Criteria 3**

Unauthorized roles shall be blocked from accessing Finance Management History.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Finance History must list transactions from 5.2, 5.3, and 12.1 scoped to the Manager's organization. | Action: Manager opens Finance Management History after settling a payable, reimbursement, and expense. | All three transaction types appear accurately in one unified table. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Filtering by type and date range must show only matching rows and open detail modals cleanly. | Filter: Type = Reimbursements, current month; Action: Click a row. | Only matching reimbursements display and detail view opens accurately. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Non-Manager users calling Finance Management History must receive 403 Forbidden. | Action: Driver or Retailer requests Finance History endpoint. | System returns 403 Forbidden. |

---

### User Story (12.3): Payment History & Reports

As a Warehouse/Miller Procurement Officer or Finance Officer, I want to view settled supplier payment records and export filtered payment reports as PDF or CSV, so that supplier disbursements are verifiable and easy to share.

#### High-Level Requirement

The system shall provide a Payment History table for authenticated Procurement and Finance Officers listing all settled supplier payable payments (5.3) within their organization with supplier, batch number, amount, payment date, and reference.

Users must be able to search and filter payment records by supplier and date range.

Users must be able to export the currently filtered payment records as PDF or CSV, disabling export or alerting cleanly when zero records match.

#### High-Level Scenario

A Procurement Officer opens Payment History, filters for payments made to ABC Rice Mill during the past quarter, reviews the settled payable records, and exports a PDF payment report for supplier reconciliation.

> **[Insert UI Screenshot Here]**  
> *Figure 12.5: Supplier Payment History & Export Reports Screen*

```mermaid
flowchart TD
  Start([Start]) --> Load[Load Settled Supplier Payments 5.3]
  Load --> Filter[Search / Filter by Supplier & Date Range]
  Filter --> Export{Export PDF / CSV?}
  Export -- Yes --> Check{Records > 0?}
  Check -- No --> Alert[Display No Records to Export]
  Check -- Yes --> File[Download Filtered PDF / CSV Report]
  File --> End([End])
  Alert --> End
```
*Figure 12.6: Payment History & Reports Flowchart*

**Acceptance Criteria 1**

The system shall list settled supplier payment records scoped to the user's organization with supplier and date filters.

**Acceptance Criteria 2**

The system shall export filtered payment records as PDF or CSV and handle empty datasets cleanly.

**Acceptance Criteria 3**

Unauthorized roles shall be denied access to Payment History & Reports.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Payment History must list settled payables from 5.3 and filter accurately by supplier and date range. | Filter: Supplier = ABC Rice Mill, last 30 days. | Only matching settled payments for the user's organization are displayed. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Exporting filtered rows must download a valid PDF/CSV; zero matching rows must alert cleanly. | Test A: Export 5 matching records; Test B: Export filter with 0 results. | Test A downloads valid PDF/CSV with 5 rows; Test B informs user no records exist. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Non-Procurement/non-Finance roles calling Payment History must receive 403 Forbidden. | Action: Sales staff requests supplier payment history endpoint. | System returns 403 Forbidden. |

---

### User Story (12.4): Procurement Receiving & Fulfillment History

As a Warehouse/Miller Manager or Branch Manager, I want to monitor completed procurement goods receipts and completed delivery fulfillments within my organization or branch scope, so that I can oversee inbound quality and outbound delivery reliability.

#### High-Level Requirement

The system shall provide Manager Receiving History and Manager Fulfillment History views for Warehouse/Miller Managers and Branch Managers displaying finalized procurement goods receipts (3.5) and completed deliveries (11.5).

Data must be strictly scoped so Organization Managers see their organization's records while Branch Managers see only records belonging to their assigned branch.

Both history views must support filtering and render clean empty states when no records match.

#### High-Level Scenario

A Branch Manager opens Procurement Receiving & Fulfillment History to audit the week's inbound grain inspections and outbound retailer deliveries for their assigned branch, verifying passed/rejected quantities and delivery completion timestamps.

> **[Insert UI Screenshot Here]**  
> *Figure 12.7: Manager Procurement Receiving & Fulfillment History Screen*

```mermaid
flowchart TD
  Start([Start]) --> Scope[Resolve Organization or Branch Manager Scope]
  Scope --> View{Receiving History or Fulfillment History?}
  View -- Receiving --> Rec[Display Finalized Goods Receipts 3.5]
  View -- Fulfillment --> Ful[Display Completed Deliveries 11.5]
  Rec --> End([End])
  Ful --> End
```
*Figure 12.8: Procurement Receiving & Fulfillment History Flowchart*

**Acceptance Criteria 1**

The system shall display finalized procurement receiving records scoped to the Manager's organization or branch.

**Acceptance Criteria 2**

The system shall display completed delivery fulfillments scoped to the Manager's organization or branch.

**Acceptance Criteria 3**

Unauthorized non-Manager roles shall be denied access to Manager Receiving & Fulfillment History.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Manager Receiving History must show completed goods receipts with passed/rejected quantities scoped to branch/org. | Action: Branch Manager A opens Receiving History while Branch B also has receipts. | Only Branch A's completed goods receipts display. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Manager Fulfillment History must show completed deliveries with driver and timestamps scoped to branch/org. | Action: Manager opens Fulfillment History and applies date filter. | Matching completed deliveries display accurately; zero matches show an empty state. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Non-Manager roles accessing manager history endpoints must receive 403 Forbidden. | Action: Retailer calls Manager Fulfillment History endpoint. | System returns 403 Forbidden. |

---

### User Story (12.5): Performance Monitoring

As a Warehouse/Miller Manager or Branch Manager, I want to view sales-over-time charts, order completion rate charts, operational KPI summary cards, and customer online order ratings and reviews, so that I can track revenue, fulfillment efficiency, and customer satisfaction.

#### High-Level Requirement

The system shall provide a Performance Monitoring dashboard strictly for Managers and Branch Managers displaying aggregated POS and online sales over selectable time periods, order completion rates computed from order statuses, and operational KPI summary cards scoped to their organization or branch.

The dashboard must handle zero-sales or zero-order periods gracefully (rendering 0 / 0% / N/A without division or chart errors).

The dashboard must also surface customer online order star ratings, comments, and photo attachments submitted by Retailers (10.5) via the ratings list and OnlineOrderRatingModal.

#### High-Level Scenario

A Warehouse Manager opens Performance Monitoring, switches the Sales Over Time chart to Monthly view, checks the 94% Order Completion Rate and KPI cards, and opens OnlineOrderRatingModal to read recent 5-star Retailer reviews and view attached delivery photos.

> **[Insert UI Screenshot Here]**  
> *Figure 12.9: Manager Performance Monitoring & Order Ratings Screen*

```mermaid
flowchart TD
  Start([Start]) --> Load[Load Org/Branch Performance Metrics]
  Load --> Charts[Render Sales Over Time, Completion Rate & KPI Cards]
  Load --> Ratings[Load Customer Online Order Ratings 10.5]
  Ratings --> Modal[Open OnlineOrderRatingModal for Comments & Photos]
  Charts --> End([End])
  Modal --> End
```
*Figure 12.10: Performance Monitoring Flowchart*

**Acceptance Criteria 1**

The system shall accurately plot aggregated POS and online sales over selectable periods and compute order completion rates.

**Acceptance Criteria 2**

The system shall display role-scoped KPI summary cards and enforce Manager RBAC.

**Acceptance Criteria 3**

The system shall display Retailer online order ratings, comments, and photo attachments via OnlineOrderRatingModal.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Switching period filters must update Sales Over Time and Order Completion Rate charts accurately, handling zero-order periods cleanly. | Action: Switch Weekly -> Monthly; select empty future month. | Charts aggregate accurately; empty period shows 0 / 0% with no errors. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. KPI cards must reflect org/branch scope; non-Managers calling KPI endpoints must receive 403 Forbidden. | Action: Branch Manager views KPIs; Encoder calls Manager KPI endpoint. | Branch Manager sees only branch KPIs; Encoder receives 403 Forbidden. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Submitted Retailer ratings (10.5) must list cleanly and open full text/photos in OnlineOrderRatingModal. | Action: Click a submitted 5-star order rating row. | Modal displays star score, buyer, review comment, and attached photo. |

---

### User Story (12.6): Role-Based Dashboards

As an authenticated GrainRise user (any role), I want my landing dashboard to display role-specific KPI cards, pending actions awaiting me, a recent activity feed, and role-based in-app notifications, so that I immediately see my priorities upon signing in.

#### High-Level Requirement

The system shall provide per-role dashboard summary endpoints and landing dashboards for every active GrainRise role displaying role-tailored KPI cards, a Pending Actions widget with direct links to items awaiting the user's review/action, and a reverse-chronological Recent Activity feed.

The system shall also support role-based in-app notifications (matching verified backend notifications modules across Admin, Farmer, Miller, and Warehouse roles) allowing users to view operational alerts, see unread badge counts, and mark notifications as read.

Dashboard summaries and notifications must be strictly scoped to the authenticated user's role, organization/branch, and ownership, returning 403 Forbidden on cross-role or cross-user requests.

#### High-Level Scenario

A Warehouse Manager signs in and lands on their dashboard displaying monthly revenue KPI cards, 3 pending restock requests in Pending Actions, their latest approvals in Recent Activity, and an unread notification badge alerting them to a new restock order—which clears when they click and mark it read.

> **[Insert UI Screenshot Here]**  
> *Figure 12.11: Role-Based Dashboard (KPIs, Pending Actions, Activity & Notifications)*

```mermaid
flowchart TD
  Start([User Signs In 2.1]) --> Fetch[Fetch Role-Scoped Dashboard Summary & Notifications]
  Fetch --> KPI[Render Role KPI Cards]
  Fetch --> Pending[Render Pending Actions with Direct Links]
  Fetch --> Recent[Render Recent Activity Feed]
  Fetch --> Notif[Render In-App Notifications & Mark-as-Read]
  KPI --> End([End])
  Pending --> End
  Recent --> End
  Notif --> End
```
*Figure 12.12: Role-Based Dashboards Flowchart*

**Acceptance Criteria 1**

The system shall display accurate role-specific KPI cards and block cross-role dashboard API access.

**Acceptance Criteria 2**

The system shall display actionable Pending Actions and reverse-chronological Recent Activity with clean empty states.

**Acceptance Criteria 3**

The system shall deliver role-based in-app notifications with unread badge tracking and mark-as-read functionality.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Dashboard KPIs must reflect live scoped metrics for the user's role; calling another role's dashboard API must return 403. | Action: Warehouse Manager loads dashboard; Farmer calls Admin dashboard endpoint. | Manager sees accurate warehouse KPIs; Farmer receives 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Pending items must link directly to action screens and clear once resolved; new users see empty states. | Action: Resolve all pending items -> refresh dashboard. | Pending Actions updates to 'No pending actions' and Recent Activity lists latest completed actions. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Operational events must surface in the Notifications panel, decrement unread badge when marked read, and deny cross-user access. | Action: Trigger role event -> open Notifications -> Mark as Read; User B queries User A's notifications. | Notification appears and clears unread count on read; cross-user request returns 403. |

---

### User Story (12.7): Formal Accounting Statements [Planned] *(Planned)*

As a Warehouse/Miller Finance Officer or Manager, I want to generate and export formal Profit & Loss (Income Statement), Balance Sheet, and Cash Flow Statements from recorded sales, COGS, inventory, payables, reimbursements, and expenses, so that I can evaluate profitability, financial position, and liquidity.

#### High-Level Requirement

The system shall allow Finance Officers and Managers to generate and export (PDF/CSV) a Profit & Loss (Income Statement) for any valid reporting period (start date <= end date), computing revenue, COGS, operating expenses (reimbursements + expenses), and net income.

The system shall allow generating and exporting a Balance Sheet as of a chosen date aggregating inventory valuation, cash position, outstanding payables, and derived equity such that Assets = Liabilities + Equity.

The system shall allow generating and exporting a Cash Flow Statement tracking operating cash inflows (POS/online sales) and cash outflows (settled payables, expenses, reimbursements), strictly excluding unpaid payables from cash outflows and enforcing Finance/Manager RBAC.

#### High-Level Scenario

At quarter-end, a Warehouse Finance Officer selects the Q3 date range, generates the Income Statement, Balance Sheet (as of Sep 30), and Cash Flow Statement, verifies Assets = Liabilities + Equity, and exports all three statements as PDF for management review.

> **[Insert UI Screenshot Here]**  
> *Figure 12.13: Formal Accounting Statements (P&L, Balance Sheet, Cash Flow) Screen [Planned]*

```mermaid
flowchart TD
  Start([Start]) --> Type{Select Statement Type}
  Type -- Income Statement --> Date1[Select Period Start <= End -> Compute Rev, COGS, Exp, Net]
  Type -- Balance Sheet --> Date2[Select As-Of Date -> Compute Assets, Liabilities, Equity]
  Type -- Cash Flow --> Date3[Select Period -> Compute Cash Inflows & Settled Outflows]
  Date1 --> Export[Render Statement & Export PDF / CSV]
  Date2 --> Export
  Date3 --> Export
  Export --> End([End])
```
*Figure 12.14: Formal Accounting Statements Flowchart [Planned]*

**Acceptance Criteria 1**

The system shall generate and export accurate Profit & Loss (Income Statements) for valid date periods while blocking invalid ranges.

**Acceptance Criteria 2**

The system shall generate Balance Sheets satisfying Assets = Liabilities + Equity as of the selected date.

**Acceptance Criteria 3**

The system shall generate Cash Flow Statements on a cash basis (excluding unpaid payables) and enforce Finance/Manager RBAC.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid date range must compute revenue, COGS, operating expenses, and net income with PDF/CSV export; start > end must be blocked. | Valid: Jan 1–Mar 31; Invalid: Apr 1–Jan 1. | Valid period renders and exports accurately; invalid range displays validation error. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Balance Sheet as-of date must aggregate inventory, cash, outstanding payables, and equity balancing accurately. | Action: Generate Balance Sheet as of today. | Assets equal Liabilities + Equity and export succeeds. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Unpaid payables must be excluded from cash outflows; non-Finance/non-Manager roles must receive 403 Forbidden. | Test A: Unpaid payable exists in period; Test B: Driver calls statement endpoint. | Unpaid payable is excluded from outflows; Driver receives 403 Forbidden. |

---

### User Story (12.8): Automated Scheduled Email Reports [Planned] *(Planned)*

As a Warehouse/Miller Manager or Finance Officer, I want to configure recurring scheduled email reports (sales, finance, or inventory) and have the system automatically generate PDF/CSV reports and email them on schedule with delivery logging, so that stakeholders receive regular updates effortlessly.

#### High-Level Requirement

The system shall provide a Scheduled Email Reports CRUD interface strictly for Managers and Finance Officers to configure, edit, pause, and delete recurring report schedules specifying report type (sales, finance, inventory), format (PDF/CSV), frequency (daily/weekly/monthly), and validated recipient email addresses.

When an active schedule reaches its trigger time, a background job must generate the scoped PDF/CSV report, dispatch it via email to configured recipients, and log delivery status (Sent / Failed) with retry handling on failures.

Paused or deleted schedules must never dispatch emails, and invalid recipient emails or empty recipient lists must be blocked on save.

#### High-Level Scenario

A Warehouse Manager configures a weekly Monday 8:00 AM Sales & Finance PDF report addressed to management@warehouse.ph. Each Monday, the scheduler automatically generates the report, emails it, and logs status Sent; if the mail provider temporarily fails, it logs Failed and retries.

> **[Insert UI Screenshot Here]**  
> *Figure 12.15: Automated Scheduled Email Reports Configuration Screen [Planned]*

```mermaid
flowchart TD
  Start([Start]) --> Config[Configure Report Type, Frequency, Format & Recipients]
  Config --> Valid{Emails & Schedule Valid?}
  Valid -- No --> Err[Block & Show Validation Errors]
  Valid -- Yes --> Save[Save Active Schedule]
  Save --> Trigger[Scheduler Trigger Reached]
  Trigger --> Gen[Generate Scoped PDF/CSV & Send Email]
  Gen --> Ok{Email Sent?}
  Ok -- Yes --> LogS[Log Status: Sent]
  Ok -- No --> LogF[Log Status: Failed & Retry]
  LogS --> End([End])
  LogF --> End
```
*Figure 12.16: Automated Scheduled Email Reports Flowchart [Planned]*

**Acceptance Criteria 1**

The system shall allow Managers and Finance Officers to create, edit, pause, and delete report schedules with email and frequency validation.

**Acceptance Criteria 2**

Active schedules shall automatically generate and email PDF/CSV reports at their scheduled time and log Sent status.

**Acceptance Criteria 3**

Failed email dispatches shall log Failed with retry handling, and paused/deleted schedules shall not fire.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid schedule saves; invalid email format, empty recipients, or unauthorized roles must be blocked. | Valid: Weekly Sales PDF to manager@grainrise.ph; Invalid: 'not-an-email'. | Valid schedule persists; invalid email shows validation error; non-Manager/Finance gets 403. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Triggering an active schedule must generate the scoped report, dispatch email, and log Sent. | Action: Scheduler executes an active Weekly Sales schedule. | PDF/CSV is generated, emailed to recipients, and logged as Sent. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Simulated email failure must log Failed and retry; paused schedule must not dispatch. | Test A: Email provider error; Test B: Pause schedule before run time. | Test A logs Failed and queues retry; Test B sends zero emails. |

---
