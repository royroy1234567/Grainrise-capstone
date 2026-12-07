# GrainRise – Capstone Project Agile Testing Concept Document

**University of Caloocan City – Computer Studies Department (Congress Campus)**  
**Course:** IS Elective 3  
**Submitted by:** Abanid, Kerbie Hector A. · Belmonte, Lance Christopher · Gamilla, Carl Roy S. · Serva, Riggie D.  
**Submitted to:** Prof. Dominador Solayao Jr. (Course Instructor)  
**Date:** September 2026  
**Scope Alignment:** Updated and completed across all **15 Sprints / 73 WBS Modules** based on `docs/WBS/GrainRise_WBS_Jira_Ready.md`. Four removed modules from the previous draft (`4.4 Process Product Replacements`, `4.5 Process Monetary Refunds`, `5.2 Verify Reimbursement Expenses`, `5.5 Manage Taxes and Financial Records`) have been removed, all Sprints 1–6 outdated workflows and copy-paste test script errors have been fixed, and all missing Sprints 7–15 modules have been completed.

## Table of Contents

- **Sprint 1: User Onboarding & Registration** (`sprints/Sprint_01.md`)
  - User Story (1.1): Users Registration (Miller, Warehouse Manager, Farmer, Retailer)
- **Sprint 2: Security & Access Control** (`sprints/Sprint_02.md`)
  - User Story (2.1): Role-Based Access Control (RBAC) Login
- **Sprint 3: Procurement, Ordering & Logistics** (`sprints/Sprint_03.md`)
  - User Story (3.1): Inventory Restocking Request
  - User Story (3.2): Manager Order Approval
  - User Story (3.3): Supplier / Fulfiller Order Acceptance
  - User Story (3.4): Logistics Scheduling & Delivery Management
  - User Story (3.5): Procurement Quality Checking & Intake
- **Sprint 4: Returns Management** (`sprints/Sprint_04.md`)
  - User Story (4.1): Record Rejected Goods for Return
  - User Story (4.2): Process Return Requests
  - User Story (4.3): Manage Return Delivery
- **Sprint 5: Reimbursements & Payables** (`sprints/Sprint_05.md`)
  - User Story (5.1): Manage Employee/Driver Reimbursement Requests
  - User Story (5.2): Process Reimbursements
  - User Story (5.3): Manage Procurement Payables
- **Sprint 6: B2B Marketplace, Bidding & Contracts** (`sprints/Sprint_06.md`)
  - User Story (6.1): Apply for Buyer Opportunity (Farmer)
  - User Story (6.2): Publish Open Bidding Offer (Farmer)
  - User Story (6.3): Review & Accept Buyer Bidding Offer (Farmer)
  - User Story (6.4): Sign and Execute Active Contract (Farmer)
  - User Story (6.5): Submit Offer to Farmer Bidding (Miller)
  - User Story (6.6): Create Procurement Posting (Miller)
  - User Story (6.7): Review & Approve Farmer Applications (Miller)
  - User Story (6.8): Manage Current Contract (Miller)
- **Sprint 7: Admin Account Management & Verification** (`sprints/Sprint_07.md`)
  - User Story (7.1): Review Miller / Warehouse Registrations
  - User Story (7.2): Manage Farmer Accounts
  - User Story (7.3): Manage Retailer & Supplier Accounts
  - User Story (7.4): Email Users
  - User Story (7.5): Profanity Management
- **Sprint 8: Organization, Employee & Fleet Management** (`sprints/Sprint_08.md`)
  - User Story (8.1): Branch Management
  - User Story (8.2): Employee Management
  - User Story (8.3): Vehicle Management
  - User Story (8.4): Vehicle Assignee Management
  - User Story (8.5): Fare / Pass Fee Management
  - User Story (8.6): Online Payment Accounts
- **Sprint 9: Supplier & Inventory Management** (`sprints/Sprint_09.md`)
  - User Story (9.1): Supplier Management
  - User Story (9.2): Stock Management
  - User Story (9.3): Farmer Inventory & Farm Management
  - User Story (9.4): Farmer Miller Orders
  - User Story (9.5): FIFO / FEFO Picking, Expiry Alerts & Spoilage Tracking [Planned]
  - User Story (9.6): Storage Environmental Monitoring [Planned]
  - User Story (9.7): Retailer Inventory Management
- **Sprint 10: Sales, POS & Online Ordering** (`sprints/Sprint_10.md`)
  - User Story (10.1): Point of Sale
  - User Story (10.2): Warehouse Marketplace Browsing
  - User Story (10.3): Retailer Checkout & Purchase
  - User Story (10.4): Manage Online Orders
  - User Story (10.5): Retailer Order Tracking
  - User Story (10.6): Retailer Product Returns
  - User Story (10.7): Sales History
- **Sprint 11: Driver Operations & Live Tracking** (`sprints/Sprint_11.md`)
  - User Story (11.1): Driver Duty Management
  - User Story (11.2): Live Delivery Tracking
  - User Story (11.3): Load Utilization Monitoring
  - User Story (11.4): Driver Payment Submission
  - User Story (11.5): Driver Assigned & Fulfillment History
  - User Story (11.6): QR/Barcode Scanning & Supply-Chain Order Verification [Planned]
- **Sprint 12: Expenses, Reports & Performance Analytics** (`sprints/Sprint_12.md`)
  - User Story (12.1): Expense Management
  - User Story (12.2): Finance Management History
  - User Story (12.3): Payment History & Reports
  - User Story (12.4): Procurement Receiving & Fulfillment History
  - User Story (12.5): Performance Monitoring
  - User Story (12.6): Role-Based Dashboards
  - User Story (12.7): Formal Accounting Statements [Planned]
  - User Story (12.8): Automated Scheduled Email Reports [Planned]
- **Sprint 13: Forecasting & Decision Support** (`sprints/Sprint_13.md`)
  - User Story (13.1): Demand Forecasting
  - User Story (13.2): Climate Forecasting
  - User Story (13.3): Price Trend & Yield Forecasting
- **Sprint 14: Communication, News & Announcements** (`sprints/Sprint_14.md`)
  - User Story (14.1): In-App Messaging
  - User Story (14.2): Announcement Management & Publication
  - User Story (14.3): News & Updates Management
  - User Story (14.4): Public Article Preview
  - User Story (14.5): Help Center
- **Sprint 15: Mobile Application & Profile Settings** (`sprints/Sprint_15.md`)
  - User Story (15.1): Mobile Onboarding & Login
  - User Story (15.2): Farmer Mobile App
  - User Story (15.3): Retailer Mobile App
  - User Story (15.4): Driver Mobile App
  - User Story (15.5): Account Profile Settings

---

## Sprint 1: User Onboarding & Registration

### User Story (1.1): Users Registration (Miller, Warehouse Manager, Farmer, Retailer)

As a prospective supply chain partner (Miller, Warehouse Manager, Farmer, or Retailer), I want to register an account by selecting my role, verifying my contact via OTP, completing role-specific KYC/RSBSA and ID/face screening, accepting platform policies, and completing my profile on first login, so that I can securely access GrainRise and operate with verified credentials.

#### High-Level Requirement

The system shall provide a role-based registration portal allowing prospective users to register as a Miller, Warehouse Manager, Farmer, or Retailer. Upon selecting a role, the system must present a multi-step registration form capturing Personal Information, Address Information, and Account Details (email address, mobile number, and password meeting strength rules), while preventing duplicate email or mobile registrations and requiring explicit acceptance of the Privacy Policy, Terms & Conditions, and Fare Policy before submission.

The system must verify the registrant's email address or mobile number using a time-limited 6-digit One-Time Password (OTP) with a resend countdown timer and resend limit. Upon OTP verification, the system must guide the registrant through role-specific compliance steps: Millers, Warehouse Managers, and Retailers upload required KYC documents (PNG, JPG, JPEG, WEBP, PDF up to 10 MB) and undergo Philippine government ID OCR and live selfie face screening; Farmers submit their RSBSA registration number and supporting document, flagging the registration as For RSBSA Verification.

Upon valid submission, the system must create the account with status Pending for System Admin review. Once approved by an Admin, the newly activated user must be routed to the Complete Profile onboarding flow (/complete-profile) on first login to finalize required business or farm profile fields before accessing their role dashboard.

#### High-Level Scenario

A prospective partner opens the GrainRise registration portal, selects their role (Miller, Warehouse Manager, Farmer, or Retailer), and completes their personal, address, and account information while accepting the Privacy Policy, Terms & Conditions, and Fare Policy. They verify their email or mobile number via a 6-digit OTP, complete Philippine ID OCR and face screening, and submit role-specific KYC documents (or RSBSA details for Farmers). The system creates the account in Pending status for System Admin review. Once approved, the user signs in, completes any remaining profile details on /complete-profile, and enters their role dashboard.

> **[Insert UI Screenshot Here]**  
> *Figure 1.1: GrainRise User Registration Gateway*

```mermaid
flowchart TD
  Start([Start]) --> Role[Select Role & Fill Form]
  Role --> Policy{Policies Accepted & Valid?}
  Policy -- No --> Role
  Policy -- Yes --> OTP[Send & Verify 6-Digit OTP]
  OTP --> OTPValid{OTP Valid?}
  OTPValid -- No --> OTP
  OTPValid -- Yes --> KYC[Upload Role KYC / RSBSA & ID/Face Screening]
  KYC --> Submit[Create Pending Account]
  Submit --> Approve[Admin Approves Account]
  Approve --> Onboard[Complete Profile on First Login]
  Onboard --> End([Access Role Dashboard])
```
*Figure 1.2: GrainRise User Registration & Onboarding Flowchart*

**Acceptance Criteria 1**

The system shall validate all mandatory registration fields, password strength, unique email/mobile, and mandatory policy consent (Privacy Policy, Terms & Conditions, Fare Policy) across all roles.

**Acceptance Criteria 2**

The system shall verify the registrant's email or mobile number via a time-limited 6-digit OTP with resend cooldown and expiry handling.

**Acceptance Criteria 3**

The system shall validate role-specific KYC/RSBSA documents, execute Philippine ID OCR and face screening, create Pending accounts, and enforce first-login Complete Profile onboarding.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. The system must require all mandatory role-specific fields and policy consent before proceeding. | Action: Leave Last Name blank or leave Privacy Policy/Terms checkbox unchecked; click Next/Submit. | The system prevents progression, highlights missing fields, and displays clear field-level validation prompts. |
| 2. Email and mobile number must follow valid formats and not duplicate an existing account. | Valid: juan.delacruz@gmail.com / 09171234567; Invalid: juan@gmail,com or already registered email. | Invalid formats or duplicate email/mobile are rejected with specific validation errors. |
| 3. Password must meet complexity rules and match Confirm Password. | Valid: Farmer2026! (matching); Invalid: farmer1 or mismatched confirmation. | Real-time strength checks enforce policy; weak or mismatched passwords block progression. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. The system must send a 6-digit OTP to the selected email or mobile number and start a resend countdown. | Action: Select Email or SMS verification and click Send OTP. | A 6-digit OTP is delivered to the chosen contact and a resend countdown timer starts. |
| 2. The system must validate entered OTP and reject invalid, expired, or already-used codes. | Valid: active 6-digit OTP; Invalid: 000000 or expired OTP. | Valid OTP advances to the next step; invalid/expired OTP displays an error and blocks progression. |
| 3. The system must allow resending OTP after countdown expires while enforcing resend limits. | Action: Wait for timer to reach 00:00 and click Resend OTP; exceed max resend attempts. | A new OTP invalidates the prior code and resets the timer; exceeding the limit shows a cooldown message. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. The system must validate KYC/RSBSA document formats (PNG, JPG, JPEG, WEBP, PDF) and size limit (<= 10 MB) and flag Farmer accounts for RSBSA verification. | Valid: business_permit.pdf (2.4 MB) / RSBSA ID; Invalid: doc.bmp (15 MB). | Valid files upload with preview/remove options and Farmers are flagged For RSBSA Verification; invalid files show format/size errors. |
| 2. The system must screen uploaded Philippine government ID via OCR and live selfie verification. | Valid: Clear PhilSys/Driver's License + matching selfie; Invalid: Blurry ID or mismatched face. | Valid ID and face pass screening; unreadable OCR or mismatch displays a retry prompt without accepting unverified screening. |
| 3. Upon submission, the account must be created as Pending, and after Admin approval, first login must redirect to /complete-profile. | Action: Submit registration -> Admin approves -> User logs in for the first time. | Account is created as Pending; on first login after approval, user is routed to /complete-profile and must save required profile fields before accessing the dashboard. |

---

## Sprint 2: Security & Access Control

### User Story (2.1): Role-Based Access Control (RBAC) Login

As a registered GrainRise user (System Admin, Farmer, Retailer, Warehouse/Miller Manager, Branch Manager, Encoder, Procurement, Logistics, Finance, Sales, or Driver), I want to authenticate through a secure login gateway with role-based access enforcement, account lockout, password recovery, and payment security verification, so that only authorized active users can access permitted modules and execute sensitive payouts.

#### High-Level Requirement

The system shall provide a single login gateway (/login, plus /admin-login for System Admin) authenticating registered users via email/username and password and redirecting authenticated users to their role-specific dashboard. Before issuing a session token, the system must verify account status and block login for Pending, Rejected, Suspended, or Deactivated accounts with status-specific messages while showing generic invalid-credential messages for wrong passwords or unknown accounts.

The system must enforce Role-Based Access Control (RBAC) across both frontend navigation/protected routes and backend API permission middleware, returning 401 Unauthorized for unauthenticated requests and 403 Forbidden for cross-role or cross-branch access attempts. All authentication and key security events must be recorded in system_activity_logs on the backend.

The system must enforce temporary account lockout after repeated consecutive failed login attempts (resetting on successful login or lock expiry), provide Forgot Password (/forgot-password) and Login Assistance (/login-assistance) recovery flows, and require Finance/Manager roles to verify a secondary Payment Security Password (with 15-minute failed-attempt lockout and OTP-based recovery) before executing financial payouts.

#### High-Level Scenario

A registered GrainRise user enters their credentials at the login gateway. The system verifies the credentials, confirms the account is Active, logs the event in system_activity_logs, and redirects the user to their role's dashboard showing only authorized sidebar menus. If the user attempts to navigate directly to another role's URL or API, access is denied with 403 Forbidden. Repeated failed logins trigger a temporary lockout, forgotten passwords are recovered via /forgot-password or /login-assistance, and Finance/Manager users verify their secondary payment security password before releasing payouts.

> **[Insert UI Screenshot Here]**  
> *Figure 2.1: GrainRise RBAC Login Gateway*

```mermaid
flowchart TD
  Start([Start]) --> Creds[Enter Credentials]
  Creds --> Valid{Valid Credentials?}
  Valid -- No --> Lock{Threshold Reached?}
  Lock -- Yes --> Locked[Lock Account & Show Remaining Time]
  Lock -- No --> Creds
  Valid -- Yes --> Status{Account Active?}
  Status -- No --> Block[Block Login & Show Status Notice]
  Status -- Yes --> RBAC[Issue Token, Log Event & Load Role Dashboard]
  RBAC --> End([End])
```
*Figure 2.2: GrainRise RBAC Authentication & Security Flowchart*

**Acceptance Criteria 1**

The system shall authenticate Active accounts via the login gateway, block non-Active accounts with status-specific notices, and show generic errors for invalid credentials.

**Acceptance Criteria 2**

The system shall strictly enforce Role-Based Access Control (RBAC) across UI routes and API endpoints, returning 401/403 for unauthorized requests.

**Acceptance Criteria 3**

The system shall enforce login lockout after repeated failures, provide Forgot Password and Login Assistance recovery, and enforce secondary Payment Security Password verification with OTP recovery.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid Active user credentials must authenticate and redirect to the role-specific dashboard while recording an audit entry. | Action: Log in with an Active Warehouse Manager account at /login. | Session/token is issued, login event is logged in system_activity_logs, and user lands on /warehouse-manager/dashboard. |
| 2. Invalid credentials must be rejected with a generic message without revealing account existence. | Valid email with wrong password, or unregistered email. | System displays a generic invalid-credentials error and grants no access. |
| 3. Pending, Rejected, Suspended, or Deactivated accounts must be blocked with status-specific messages. | Action: Attempt login with a Pending or Suspended account using correct password. | Login is blocked, no token is issued, and a status-specific message is displayed. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Sidebar navigation and landing workspace must display only modules permitted for the user's role. | Action: Log in as Warehouse Procurement Officer. | Sidebar shows Receiving Orders, Goods Receipt, Returns, Receiving History, Suppliers, and Payment History only. |
| 2. Direct navigation or API calls to unauthorized role routes must be blocked with 403 Forbidden. | Action: Logged-in Finance user navigates directly to /admin/dashboard or calls Admin API. | Backend returns 403 Forbidden and frontend redirects to an unauthorized screen. |
| 3. Unauthenticated access to protected routes or APIs must return 401 Unauthorized and redirect to login. | Action: Open /warehouse-manager/dashboard in a logged-out browser session. | User is redirected to /login and API returns 401 Unauthorized. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Repeated consecutive failed login attempts must temporarily lock the account and display remaining lock time. | Action: Enter wrong password repeatedly until lockout threshold is reached. | Account is temporarily locked, remaining lock time is shown, and counter resets upon valid login after expiry. |
| 2. Users must be able to reset forgotten passwords via time-limited reset link or submit a Login Assistance request. | Action: Request reset on /forgot-password with registered email; test expired token; submit /login-assistance. | Valid token updates password per policy; expired token is rejected; Login Assistance records the recovery ticket. |
| 3. Finance/Manager payouts must require a valid Payment Security Password with 15-minute failed-attempt lockout and OTP recovery. | Action: Enter wrong payment security password until locked; use PaymentSecurityForgotModal with OTP to reset. | Repeated failures trigger a 15-minute payout lockout; valid OTP resets the payment security password. |

---

## Sprint 3: Procurement, Ordering & Logistics

### User Story (3.1): Inventory Restocking Request

As a Warehouse Encoder or Miller Encoder, I want to create inventory restock requests specifying supplier, rice variety, and quantity assisted by demand-forecast suggestions and auto-generated unique batch numbers, and view my order history, so that low stock is replenished efficiently and traceably.

#### High-Level Requirement

The system shall provide a New Restock Request interface for authenticated Warehouse and Miller Encoders to select a supplier, rice variety, and numeric quantity (> 0). Upon request creation, the system must automatically generate a unique, non-editable Batch Number enforced at the database level and set the initial request status to Pending.

When the Encoder selects a rice variety, the system must query the Demand Forecasting module (13.1) to display a suggested restock quantity that the Encoder can optionally apply or manually adjust, while gracefully falling back to manual entry if forecast data is unavailable.

The system must also provide a Restock Order History table allowing Encoders to view, search, and filter all submitted restock requests by status, including any Manager rejection reasons.

#### High-Level Scenario

A Warehouse Encoder opens the New Request form, selects a supplier and rice variety, and reviews the demand-forecast-suggested quantity displayed for that variety. They apply the suggested quantity (or adjust it), verify the auto-generated Batch Number, and submit the request. The system saves the order in Pending status, routes it to the Manager Order Approval queue, and displays it in the Encoder's Restock Order History.

> **[Insert UI Screenshot Here]**  
> *Figure 3.1: Warehouse/Miller Encoder New Restock Request Screen*

```mermaid
flowchart TD
  Start([Start]) --> Select[Select Supplier & Rice Variety]
  Select --> Forecast[Display Demand Forecast Suggestion]
  Forecast --> Qty[Apply or Enter Quantity > 0]
  Qty --> Valid{Valid Inputs?}
  Valid -- No --> Qty
  Valid -- Yes --> Batch[Auto-Generate Unique Batch Number]
  Batch --> Save[Save Request as Pending]
  Save --> End([Visible in Order History & Manager Queue])
```
*Figure 3.2: Inventory Restocking Request Flowchart*

**Acceptance Criteria 1**

The system shall allow Encoders to create restock requests with valid supplier, rice variety, and quantity (> 0), automatically assigning a unique Batch Number and Pending status.

**Acceptance Criteria 2**

The system shall display a demand-forecast-suggested quantity for the selected rice variety and allow applying or manually overriding it.

**Acceptance Criteria 3**

The system shall provide a searchable, filterable Restock Order History scoped to the Encoder's facility/branch.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Creating a restock request with valid supplier, variety, and quantity (> 0) must save with status Pending and a unique Batch Number. | Supplier: ABC Rice Mill; Variety: Dinorado 50kg; Quantity: 500. | Request is created with status Pending, assigned a unique auto-generated Batch Number, and appears in Order History. |
| 2. Missing supplier/variety or quantity <= 0 must be blocked with field-level validation errors. | Quantity: 0 or -50; Supplier: blank. | Submission is blocked and clear validation messages highlight the invalid fields. |
| 3. Concurrent restock requests must never receive duplicate Batch Numbers. | Action: Submit two restock requests back-to-back. | Each request receives a distinct unique Batch Number enforced by the database. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Selecting a rice variety with available forecast data must display its suggested restock quantity. | Action: Select Dinorado 50kg (forecast data exists). | Suggested quantity for Dinorado 50kg is displayed alongside an Apply Suggestion control. |
| 2. Clicking Apply Suggestion must populate the quantity field while still permitting manual edits. | Action: Click Apply Suggestion (e.g., 450), then edit to 500. | Quantity populates with 450 and updates cleanly to 500 when edited. |
| 3. When no forecast data is available for a variety, the form must show a fallback notice without blocking manual entry. | Action: Select a newly added variety with no historical sales. | Informative fallback message is displayed and manual quantity submission succeeds. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Encoders must be able to view all submitted requests with Batch Number, supplier, variety, quantity, date, and status. | Action: Open Restock Order History. | Table lists submitted requests with accurate statuses and rejection reasons for rejected requests. |
| 2. Filtering by status or searching by Batch Number/supplier must show only matching records. | Filter: Status = Pending; Search: Batch number. | Only matching requests display; non-matching criteria show an empty-state message. |

---

### User Story (3.2): Manager Order Approval

As a Warehouse Manager, Miller Manager, or Branch Manager, I want to review pending restock requests within my organizational or branch scope and approve or reject them with a mandatory reason, so that only authorized procurement orders are forwarded to suppliers.

#### High-Level Requirement

The system shall provide an Order Approval queue for authenticated Warehouse Managers, Miller Managers, and Branch Managers displaying Pending restock requests filtered strictly by the Manager's organization or assigned branch, along with a detail modal showing full request information.

Managers must be able to Approve a pending request (with confirmation), transitioning its status from Pending to Approved, recording the approver and decision timestamp, and forwarding the order to the selected Supplier's incoming orders queue.

Managers must be able to Reject a pending request via a reject modal that enforces a mandatory non-empty rejection reason, transitioning status to Rejected, recording the reason and timestamp, making the reason visible to the requesting Encoder, and preventing the rejected order from reaching the supplier.

#### High-Level Scenario

A Warehouse Manager opens the Order Approval queue and reviews a Pending restock request submitted by an Encoder. After verifying the variety, supplier, and quantity in the detail modal, the Manager approves the request, which transitions to Approved and appears in the Supplier's incoming orders queue. For another request exceeding storage capacity, the Manager clicks Reject, enters a mandatory reason, and confirms—updating status to Rejected and showing the reason to the Encoder.

> **[Insert UI Screenshot Here]**  
> *Figure 3.3: Manager Order Approval Queue Screen*

```mermaid
flowchart TD
  Start([Start]) --> Queue[View Pending Requests in Scope]
  Queue --> Detail[Inspect Request Detail Modal]
  Detail --> Decision{Approve or Reject?}
  Decision -- Approve --> ConfirmA[Confirm Approval]
  ConfirmA --> Approved[Set Approved & Forward to Supplier]
  Decision -- Reject --> Reason{Reason Provided?}
  Reason -- No --> Block[Block Rejection]
  Reason -- Yes --> Rejected[Set Rejected & Store Reason for Encoder]
  Approved --> End([End])
  Rejected --> End
```
*Figure 3.4: Manager Order Approval Flowchart*

**Acceptance Criteria 1**

The system shall display all Pending restock requests strictly scoped to the Manager's organization or assigned branch, with full request details.

**Acceptance Criteria 2**

Approving a Pending restock request shall update status to Approved, record approver metadata, forward the order to the supplier, and prevent duplicate approvals.

**Acceptance Criteria 3**

Rejecting a Pending restock request shall require a non-empty reason, update status to Rejected, expose the reason to the Encoder, and exclude it from supplier queues.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Managers must view all Pending requests in their scope and open full details in a modal. | Action: Warehouse Manager opens Order Approval and clicks a Pending request. | Request detail modal shows Batch Number, Encoder, supplier, variety, quantity, and timestamp. |
| 2. Branch Managers must see only requests belonging to their assigned branch. | Action: Branch Manager of Branch A queries Order Approval while Branch B has pending requests. | Only Branch A requests are returned; Branch B requests are excluded. |
| 3. Non-Manager roles must be denied access to Order Approval. | Action: Encoder attempts to access Manager Order Approval endpoint. | System returns 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Confirming Approve must transition status to Approved and forward the order to the Supplier queue. | Action: Click Approve and confirm on a Pending request. | Status becomes Approved, approver and timestamp are saved, and the order appears in the Supplier's incoming orders. |
| 2. Attempting to re-approve an already decided request must be blocked. | Action: Send duplicate Approve request for an already Approved order. | System rejects duplicate transition and informs the user. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Rejection with an empty or whitespace-only reason must be blocked. | Action: Click Reject, leave reason blank (or spaces only), click Confirm. | System blocks rejection and displays a validation error requiring a reason. |
| 2. Rejection with a valid reason must save status Rejected, show the reason to the Encoder, and never forward to the supplier. | Reason: 'Quantity exceeds current warehouse storage capacity.' | Status updates to Rejected, reason appears in Encoder Order History, and order does not appear in Supplier queue. |

---

### User Story (3.3): Supplier / Fulfiller Order Acceptance

As a Miller Encoder or Miller Manager (Supplier/Fulfiller), I want to review incoming Manager-approved orders addressed to my facility and accept them based on available stock/capacity or decline them with a mandatory reason, so that only fulfillable orders proceed to logistics scheduling.

#### High-Level Requirement

The system shall provide an Incoming Orders interface for authenticated Miller Encoders and Miller Managers displaying only Manager-approved orders addressed to their facility, with a detail view showing buyer details, Batch Number, rice variety, and ordered quantity.

Before accepting an incoming order, the system must evaluate the supplier's available stock/capacity against the ordered quantity and display a capacity warning when stock is insufficient. Accepting an order transitions its status from Approved to Accepted, records the response timestamp, and releases the order to Logistics Scheduling.

Declining an incoming order must require a mandatory non-empty decline reason, transition the status to Declined, expose the reason to the buyer, and prevent the declined order from entering Logistics Scheduling.

#### High-Level Scenario

A Miller Manager opens Incoming Orders and inspects an Approved restock order from a Warehouse. Seeing sufficient milled stock available, the Miller clicks Accept, releasing the order to Logistics Scheduling. For another order where stock is insufficient, the system displays a capacity warning and the Miller clicks Decline, providing a mandatory reason so the Warehouse can source elsewhere.

> **[Insert UI Screenshot Here]**  
> *Figure 3.5: Miller Incoming Orders & Acceptance Screen*

```mermaid
flowchart TD
  Start([Start]) --> List[View Approved Incoming Orders]
  List --> Check[Check Available Stock / Capacity]
  Check --> Decision{Accept or Decline?}
  Decision -- Accept --> Warn{Capacity Sufficient?}
  Warn -- No --> ShowWarn[Display Capacity Warning]
  Warn -- Yes --> Accepted[Set Accepted & Release to Logistics]
  Decision -- Decline --> Reason{Decline Reason Provided?}
  Reason -- No --> Block[Block Decline]
  Reason -- Yes --> Declined[Set Declined & Store Reason]
  Accepted --> End([End])
  Declined --> End
```
*Figure 3.6: Supplier / Fulfiller Order Acceptance Flowchart*

**Acceptance Criteria 1**

The system shall display only Manager-approved incoming orders addressed to the authenticated Supplier/Fulfiller with complete order details.

**Acceptance Criteria 2**

Accepting an order shall check available stock/capacity, warn on insufficiency, transition status to Accepted, and release the order to Logistics Scheduling.

**Acceptance Criteria 3**

Declining an order shall require a mandatory reason, update status to Declined, and prevent progression to Logistics.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Incoming Orders must list only Approved orders addressed to the logged-in Miller. | Action: Miller logs in and opens Incoming Orders. | Only Approved orders for that Miller appear; Pending or other-Miller orders are excluded. |
| 2. Opening an order must show buyer details, Batch Number, variety, and quantity. | Action: Click an incoming order row. | Detail modal displays complete order specifications accurately. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Accepting an order with sufficient stock must transition status to Accepted and forward to Logistics Scheduling. | Available stock: 1,000 kg; Ordered: 500 kg; Action: Click Accept and confirm. | Status changes to Accepted with timestamp and order appears in Logistics Scheduling. |
| 2. When available stock is below ordered quantity, the UI must display a clear capacity warning. | Available stock: 200 kg; Ordered: 500 kg. | System displays an insufficient-capacity warning before acceptance. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Declining without a reason must be blocked. | Action: Click Decline, leave reason blank, click Confirm. | System blocks decline and prompts for a mandatory reason. |
| 2. Declining with a valid reason must update status to Declined and exclude the order from Logistics. | Reason: 'Milling schedule fully booked.' | Status becomes Declined, reason is visible to buyer, and order does not appear in Logistics Scheduling. |

---

### User Story (3.4): Logistics Scheduling & Delivery Management

As a Warehouse or Miller Logistics Coordinator (and assigned Driver), I want to schedule accepted orders by assigning an available driver, available vehicle within capacity, and delivery date, and update delivery status sequentially from Scheduled to In Transit and Delivered, so that goods are dispatched reliably and receivers know when shipments arrive.

#### High-Level Requirement

The system shall provide a Logistics Scheduling & Delivery Management interface for Logistics Coordinators displaying Accepted orders awaiting dispatch. When scheduling a delivery, the system must restrict dropdown selections to currently available drivers and available vehicles (excluding vehicles under maintenance or already assigned to conflicting trips), validate that order weight does not exceed vehicle capacity, and require a valid non-past delivery date.

Once scheduled, the system must create a linked delivery record in Scheduled status assigned to the chosen Driver. Both the Logistics Coordinator and the assigned Driver must be able to update delivery status strictly in sequential order: Scheduled -> In Transit -> Delivered, recording timestamps at each transition and propagating status updates to the linked order.

The system must block invalid out-of-order status transitions (such as marking Delivered directly from Scheduled) and restrict Driver status updates strictly to deliveries assigned to that Driver.

#### High-Level Scenario

A Logistics Coordinator opens Delivery Management, selects an Accepted order, and opens the Schedule Delivery modal. They select an available Driver, an available truck whose capacity covers the load, and a valid dispatch date, creating a Scheduled delivery. When the truck departs, the Coordinator or assigned Driver marks the delivery In Transit. Upon arrival at the destination, they mark it Delivered, propagating the Delivered status to the order so Procurement can begin quality inspection.

> **[Insert UI Screenshot Here]**  
> *Figure 3.7: Logistics Scheduling & Delivery Management Screen*

```mermaid
flowchart TD
  Start([Start]) --> Accepted[Select Accepted Order]
  Accepted --> Assign[Select Available Driver, Vehicle & Date]
  Assign --> Cap{Capacity & Inputs Valid?}
  Cap -- No --> Assign
  Cap -- Yes --> Sched[Create Scheduled Delivery]
  Sched --> Transit[Mark In Transit + Timestamp]
  Transit --> Deliv[Mark Delivered + Propagate to Order]
  Deliv --> End([Ready for Procurement Intake])
```
*Figure 3.8: Logistics Scheduling & Delivery Management Flowchart*

**Acceptance Criteria 1**

The system shall allow Logistics Coordinators to schedule Accepted orders using only available drivers and vehicles with sufficient load capacity and valid dates.

**Acceptance Criteria 2**

The system shall enforce sequential status transitions (Scheduled -> In Transit -> Delivered) with timestamps propagated to the linked order.

**Acceptance Criteria 3**

The system shall enforce role and assignment-ownership permissions on scheduling and status updates.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Scheduling with an available driver, sufficient-capacity vehicle, and valid date must create a Scheduled delivery linked to the order. | Order: 500 kg; Vehicle capacity: 2,000 kg (Available); Driver: Available; Date: tomorrow. | Delivery is created with status Scheduled and appears in the assigned Driver's duties. |
| 2. Vehicles under maintenance or with insufficient load capacity, or past dates, must be rejected. | Order: 3,000 kg with 2,000 kg vehicle; or past date. | Unavailable vehicles are excluded from selection; overloaded vehicle or past date displays a validation error. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Marking a Scheduled delivery In Transit and then Delivered must save timestamps and update the linked order status. | Action: Update Scheduled -> In Transit -> Delivered. | Each transition records a timestamp and propagates In Transit / Delivered to the linked order. |
| 2. Skipping In Transit to mark a Scheduled delivery directly as Delivered must be blocked. | Action: Attempt to set a Scheduled delivery directly to Delivered. | System blocks the invalid transition with a clear error message. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Only Logistics Coordinators may schedule deliveries; unauthorized roles must be denied. | Action: Sales or Encoder calls scheduling endpoint. | System returns 403 Forbidden. |
| 2. A Driver must only be able to update deliveries assigned to them. | Action: Driver B attempts to mark Driver A's delivery In Transit. | System denies the update with 403 Forbidden. |

---

### User Story (3.5): Procurement Quality Checking & Intake

As a Warehouse or Miller Procurement Officer, I want to inspect delivered orders, record passed and rejected quantities with quality rejection notes, automatically route passed stock into active inventory while flagging rejected stock for return, and view receiving history, so that only compliant grain enters stock and defects are documented.

#### High-Level Requirement

The system shall provide a Receiving Orders and Goods Receipt inspection interface for Procurement Officers displaying Delivered orders pending intake (excluding orders still Scheduled or In Transit). Selecting a delivered order must pre-populate ordered and delivered item specifications for inspection.

During inspection, the Procurement Officer must record non-negative passed and rejected quantities whose sum equals the delivered quantity. Whenever rejected quantity is greater than zero, the system must require quality rejection notes (e.g., moisture, discoloration, damaged sacks) before saving and prevent duplicate goods receipts for the same order.

Upon finalizing a goods receipt, the system must automatically post passed quantities to active inventory under the matching rice variant and batch number (9.2), mark rejected quantities as eligible for return recording (Sprint 4) without adding them to active stock, and list completed receipts in a filterable Receiving History table.

#### High-Level Scenario

A Warehouse Procurement Officer opens Receiving Orders, selects a Delivered shipment of 500 kg Dinorado rice, and inspects the sacks. Finding 470 kg compliant and 30 kg damp/damaged, they enter 470 kg passed, 30 kg rejected, and add the quality rejection note 'High moisture and torn sacks.' Upon saving, the system posts 470 kg into active inventory, flags 30 kg for Sprint 4 return recording, and logs the completed receipt in Receiving History.

> **[Insert UI Screenshot Here]**  
> *Figure 3.9: Procurement Receiving Orders & Quality Checking Screen*

```mermaid
flowchart TD
  Start([Start]) --> Queue[Open Delivered Orders Queue]
  Queue --> Inspect[Enter Passed & Rejected Qty + Notes]
  Inspect --> Recon{Passed + Rejected = Delivered & Notes Valid?}
  Recon -- No --> Inspect
  Recon -- Yes --> Save[Finalize Goods Receipt]
  Save --> Passed[Add Passed Qty to Active Inventory]
  Save --> Rej[Flag Rejected Qty for Sprint 4 Return]
  Passed --> End([Recorded in Receiving History])
  Rej --> End
```
*Figure 3.10: Procurement Quality Checking & Intake Flowchart*

**Acceptance Criteria 1**

The system shall display only Delivered orders pending inspection and validate that passed + rejected quantities equal the delivered quantity with mandatory notes for rejections.

**Acceptance Criteria 2**

Finalizing a goods receipt shall automatically add passed quantities to active inventory, exclude rejected quantities from stock, and flag rejected quantities for return.

**Acceptance Criteria 3**

The system shall provide a Receiving History table filterable by date range and status.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Only Delivered uninspected orders must appear in the Receiving Orders queue. | Action: Open Receiving Orders when Scheduled, In Transit, and Delivered orders exist. | Only Delivered uninspected orders appear as eligible for goods receipt. |
| 2. Passed + Rejected must equal Delivered quantity and rejection notes must be mandatory when Rejected > 0. | Delivered: 500 kg; Test A: Passed 400 + Rejected 50; Test B: Passed 470 + Rejected 30 with blank notes. | Both invalid submissions are blocked with clear reconciliation/notes validation errors. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Passed quantity must increment active stock per variant/batch while rejected quantity is flagged for Sprint 4 return. | Delivered: 500 kg; Passed: 470 kg; Rejected: 30 kg (Reason: 'Moisture damage'). | Active inventory increases by 470 kg only; 30 kg is flagged available for return recording. |
| 2. Full rejection (Passed = 0) must add zero units to inventory and prevent duplicate intake of the same order. | Delivered: 500 kg; Passed: 0; Rejected: 500 kg; then attempt re-inspection. | Zero units enter inventory, 500 kg is flagged for return, and duplicate inspection is blocked. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Completed goods receipts must appear in Receiving History with Batch Number, supplier, passed/rejected quantities, and status. | Action: Open Receiving History and apply date and status filters. | Only matching goods receipts display; non-matching filters show an empty state. |

---

## Sprint 4: Returns Management

### User Story (4.1): Record Rejected Goods for Return

As a Warehouse or Miller Procurement Officer, I want to create a return record from goods-receipt rejected items with mandatory photographic evidence and automatically route it to the supplying Miller, so that defective goods are formally documented and visible to the supplier.

#### High-Level Requirement

The system shall allow Procurement Officers to create a return record pre-filled from a finalized goods receipt's rejected items (supplier, Batch Number, rice variety, and available rejected quantity). The system must validate that the return quantity is greater than zero and does not exceed the remaining unreturned rejected quantity, and disable return creation on receipts with zero rejected items.

The system must require at least one valid photo attachment (supported image format and within size limits) with preview and remove options before a return record can be submitted.

Upon valid submission, the system must create the return record with status Pending and automatically route it to the supplying Miller's Returns queue (isolated per Miller) where the Miller can inspect rejected quantities, rejection notes, and uploaded defect photos.

#### High-Level Scenario

A Procurement Officer opens a goods receipt with 30 kg of rejected rice and clicks Create Return. The form pre-fills the supplier, batch, variety, and 30 kg rejected quantity. The officer uploads two photos of the damaged sacks and submits. The system saves the return record in Pending status and automatically displays it in the supplying Miller's Returns queue.

> **[Insert UI Screenshot Here]**  
> *Figure 4.1: Procurement Record Rejected Goods for Return Screen*

```mermaid
flowchart TD
  Start([Start]) --> Receipt[Select Goods Receipt with Rejected Qty]
  Receipt --> Form[Prefill Supplier, Batch, Variety & Rejected Qty]
  Form --> Photos[Upload >= 1 Defect Photo]
  Photos --> Valid{Qty <= Rejected & Photo Valid?}
  Valid -- No --> Form
  Valid -- Yes --> Save[Create Return Record as Pending]
  Save --> Route[Route to Supplying Miller Returns Queue]
  Route --> End([End])
```
*Figure 4.2: Record Rejected Goods for Return Flowchart*

**Acceptance Criteria 1**

The system shall pre-fill return forms from goods-receipt rejected items and enforce that return quantity does not exceed available rejected quantity.

**Acceptance Criteria 2**

The system shall require at least one valid photo attachment with preview/remove controls before submitting a return record.

**Acceptance Criteria 3**

Submitted return records shall automatically route to the supplying Miller's Returns queue with strict tenant isolation.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Opening Create Return from a goods receipt must pre-fill supplier, batch, variety, and rejected quantity. | Goods Receipt with 30 kg rejected Dinorado. | Return form pre-populates supplier, Batch Number, variety, and 30 kg cap. |
| 2. Return quantity exceeding available rejected quantity or <= 0 must be blocked. | Rejected qty: 30 kg; Entered return qty: 35 kg or 0 kg. | System blocks submission with a quantity-limit validation error. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Submitting a return record with zero photos must be blocked. | Action: Fill valid quantity, attach no photos, click Submit Return. | System blocks submission and displays an error requiring at least one photo. |
| 2. Valid image files must preview and upload; unsupported formats or oversized files must be rejected. | Valid: defect_1.jpg (2 MB); Invalid: defect_1.bmp (15 MB). | Valid photo previews and saves; invalid file displays a format/size validation error. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. A submitted return must appear immediately in the supplying Miller's Returns list with status Pending and viewable photos. | Action: Submit return for Miller A; log in as Miller A and Miller B. | Miller A sees the Pending return with notes and photos; Miller B does not see Miller A's return. |

---

### User Story (4.2): Process Return Requests

As a Warehouse Logistics Coordinator or Miller Procurement Officer, I want to coordinate return shipments linked to return deliveries and track return request statuses from Pending to Returned, so that both buyer and supplier have clear visibility until defective goods are returned.

#### High-Level Requirement

The system shall provide a Product Returns list for Warehouse Logistics Coordinators displaying all pending return records along with their linked return delivery status (4.3), assigned driver/vehicle, and transit progress.

The system shall provide a Miller Returns list with status filtering (Pending / Returned), sorting, and a return detail view displaying defect notes, uploaded photos, and linked shipment status.

When the linked return delivery is completed with Proof of Delivery (4.3), the system must automatically transition the return request status from Pending to Returned. Consistent with approved scope, only Pending and Returned return states are supported (no separate refund or replacement sub-workflows).

#### High-Level Scenario

A Warehouse Logistics Coordinator reviews pending Product Returns and verifies each return is linked to a scheduled return delivery. On the supplier side, the Miller opens their Returns list, filters by Pending, inspects the defect photos and transit status, and sees the return automatically update to Returned once the Driver uploads Proof of Delivery at the mill.

> **[Insert UI Screenshot Here]**  
> *Figure 4.3: Process Return Requests & Miller Returns Screen*

```mermaid
flowchart TD
  Start([Start]) --> Queue[View Pending Product Returns]
  Queue --> Link[Link Return to Scheduled Return Delivery 4.3]
  Link --> MillerView[Miller Filters & Inspects Return Details]
  MillerView --> POD{Return Delivery POD Completed?}
  POD -- No --> Wait[Status Remains Pending]
  POD -- Yes --> Done[Update Return Status to Returned]
  Done --> End([End])
```
*Figure 4.4: Process Return Requests Flowchart*

**Acceptance Criteria 1**

The system shall allow Logistics Coordinators to view product returns linked to their scheduled return deliveries and enforce RBAC.

**Acceptance Criteria 2**

The system shall allow Millers to view, filter, sort, and inspect incoming return requests in Pending and Returned statuses.

**Acceptance Criteria 3**

Completing the linked return delivery with Proof of Delivery shall automatically transition the return status from Pending to Returned.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Product Returns list must show shipment status, linked delivery reference, and driver/vehicle details. | Action: Logistics Coordinator opens Product Returns for a return with scheduled pickup. | Return row displays linked delivery status, driver, and vehicle accurately. |
| 2. Unauthorized roles must be denied access to return shipment coordination. | Action: Sales user accesses Logistics return coordination endpoint. | System returns 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Miller Returns list must support filtering by status (Pending / Returned) and sorting. | Action: Filter by Pending, then switch to Returned. | Only returns matching the selected status are displayed in sorted order. |
| 2. Opening a return detail must display rejected quantities, defect notes, and attached photos. | Action: Click a Pending return record. | Detail view renders full item details, rejection reason, and photo gallery. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Return status must transition to Returned automatically when return delivery is marked Delivered with POD. | Action: Driver uploads POD and completes return delivery (4.3). | Return request status updates immediately from Pending to Returned on both Warehouse and Miller views. |

---

### User Story (4.3): Manage Return Delivery

As a Warehouse Logistics Coordinator or assigned Driver, I want to schedule return pickups with an available driver and vehicle, track return transit milestones, and require Proof of Delivery (POD) upload upon completion, so that rejected goods are verifiably returned to the Miller.

#### High-Level Requirement

The system shall allow Logistics Coordinators to schedule a return pickup on any Pending return record by reusing the delivery scheduling service with delivery_type = Return, assigning an available driver, an available vehicle with sufficient capacity, and a valid pickup date, while preventing duplicate pickup scheduling for the same return.

The system must display a synchronized return delivery status timeline progressing sequentially from Scheduled to In Transit to Delivered, rejecting out-of-order status transitions.

Before a return delivery can be marked Delivered, the assigned Driver or Logistics Coordinator must upload a valid Proof of Delivery (POD) image. Storing the POD marks the return delivery Delivered and synchronizes the linked return record status to Returned.

#### High-Level Scenario

A Logistics Coordinator clicks Schedule Pickup on a Pending return, assigns an available driver and vehicle, and sets the pickup date. When the driver departs, the status updates to In Transit on both the delivery timeline and return record. Upon arriving at the Miller's facility, the Driver uploads a signed Proof of Delivery photo and marks the return Delivered, automatically updating the return record to Returned.

> **[Insert UI Screenshot Here]**  
> *Figure 4.5: Logistics Return Delivery Scheduling & POD Screen*

```mermaid
flowchart TD
  Start([Start]) --> Sched[Schedule Return Pickup: Driver, Vehicle, Date]
  Sched --> Transit[Update Return Delivery to In Transit]
  Transit --> POD{Valid POD Uploaded?}
  POD -- No --> Block[Block Delivered Transition]
  POD -- Yes --> Delivered[Store POD, Mark Delivered & Sync Return to Returned]
  Delivered --> End([End])
```
*Figure 4.6: Manage Return Delivery Flowchart*

**Acceptance Criteria 1**

The system shall allow scheduling return pickups with available drivers/vehicles and prevent duplicate pickups on the same return.

**Acceptance Criteria 2**

The system shall track return delivery transit sequentially (Scheduled -> In Transit -> Delivered) and synchronize status with the return record.

**Acceptance Criteria 3**

The system shall require a valid Proof of Delivery (POD) upload from the assigned Driver or Logistics Coordinator before marking a return delivery Delivered.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Scheduling a pickup with valid driver, vehicle, and date must create a Return-type delivery in Scheduled status. | Action: Click Schedule Pickup on Pending return; assign available driver, vehicle, and tomorrow's date. | Return delivery is created with status Scheduled and linked to the return record. |
| 2. Missing fields, past dates, or duplicate pickup scheduling on an already-scheduled return must be blocked. | Action: Attempt to schedule a second pickup on a return that already has an active delivery. | System prevents duplicate scheduling with a clear message. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Updating return delivery to In Transit must update the status timeline with timestamp. | Action: Mark Scheduled return delivery as In Transit. | Timeline reflects In Transit with timestamp across Logistics and return views. |
| 2. Attempting to mark a Scheduled return delivery directly as Delivered must be blocked. | Action: Try setting Scheduled return delivery directly to Delivered. | System blocks the invalid transition. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Attempting to mark a return delivery Delivered without uploading a POD must be blocked. | Action: Click Mark Delivered on an In Transit return without attaching a file. | System blocks completion and prompts that POD is required. |
| 2. Uploading a valid POD image must mark delivery Delivered and sync the return record to Returned; unauthorized drivers must be blocked. | Valid: pod_return.jpg (1.8 MB) by assigned driver; Unauthorized: different driver. | Assigned driver completes delivery and return updates to Returned; unassigned driver receives 403 Forbidden. |

---

## Sprint 5: Reimbursements & Payables

### User Story (5.1): Manage Employee/Driver Reimbursement Requests

As a Warehouse or Miller Driver or Logistics Coordinator, I want to submit reimbursement requests with expense category, amount, date, description, and mandatory receipt attachments, and track my request history, so that operational out-of-pocket expenses are repaid promptly by Finance.

#### High-Level Requirement

The system shall provide a Reimbursement Request form for authenticated Drivers and Logistics Coordinators to submit operational expense claims specifying expense category (required), amount (> 0), expense date (non-future), and description. Upon submission, the system must create the claim with status Requested directly in the Finance reimbursement queue.

The system must require at least one receipt attachment via file upload or device camera capture, validating allowed formats (PNG, JPG, JPEG, WEBP) and maximum file size (10 MB) and linking stored receipts to the request.

The system must provide a Reimbursement History table scoped strictly to the logged-in requester's own submissions, supporting status filtering (Requested, Payout Pending, Paid) and receipt preview.

#### High-Level Scenario

A Driver incurs fuel expenses during a delivery and opens the Reimbursement Request form. They select the fuel expense category, enter the amount and expense date, capture a photo of the gas receipt, and submit. The system validates the receipt format/size, saves the request with status Requested directly for Finance disbursement, and displays it in the Driver's Reimbursement History.

> **[Insert UI Screenshot Here]**  
> *Figure 5.1: Driver / Logistics Reimbursement Request Screen*

```mermaid
flowchart TD
  Start([Start]) --> Form[Enter Category, Amount, Date & Description]
  Form --> Receipt[Upload / Capture Receipt PNG/JPG/JPEG/WEBP <= 10MB]
  Receipt --> Valid{All Fields & Receipt Valid?}
  Valid -- No --> Form
  Valid -- Yes --> Save[Create Request with Status Requested]
  Save --> Hist[Display in Requester History & Finance Queue]
  Hist --> End([End])
```
*Figure 5.2: Employee/Driver Reimbursement Request Flowchart*

**Acceptance Criteria 1**

The system shall validate required reimbursement fields (category, amount > 0, valid date) and create claims in Requested status.

**Acceptance Criteria 2**

The system shall require a valid receipt attachment (PNG, JPG, JPEG, WEBP up to 10 MB) via upload or camera capture.

**Acceptance Criteria 3**

The system shall display a filterable Reimbursement History isolated to the logged-in user's own requests.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Submitting valid category, positive amount, valid date, description, and receipt must create a Requested claim. | Category: Fuel; Amount: 500.00; Date: today; Receipt: gas_receipt.jpg (2 MB). | Claim is created with status Requested and appears in Finance queue and requester history. |
| 2. Missing category, amount <= 0, or future date must be blocked with validation errors. | Amount: -100 or 0; Date: tomorrow; Category: blank. | Submission is blocked with clear field-level validation prompts. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Submitting without a receipt must be blocked. | Action: Fill all text fields, attach no receipt, click Submit. | System blocks submission and displays an error requiring a receipt. |
| 2. Unsupported file types or files exceeding 10 MB must be rejected. | Invalid: receipt.bmp (12 MB) or receipt.exe. | System rejects the file and displays allowed formats (PNG/JPG/JPEG/WEBP) and 10 MB limit. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Users must view and filter only their own reimbursement requests by status. | Action: Driver A opens Reimbursement History and filters by Paid. | Only Driver A's Paid claims appear; other employees' claims are never exposed. |

---

### User Story (5.2): Process Reimbursements

As a Warehouse or Miller Finance Officer, I want to process requested reimbursements via Xendit disbursement to the requester's registered payment account using my payment security password and track Payout Pending statuses until settled as Paid, so that employees are repaid securely without duplicate payouts.

#### High-Level Requirement

The system shall provide a Reimbursement Processing queue for authenticated Finance Officers listing Requested claims with sorting, receipt inspection, and a Mark as Paid action. Executing a disbursement must require verifying the Finance Officer's secondary Payment Security Password (2.1.10) and disbursing via the Xendit payout provider to the requester's registered online payment account (8.6).

While a disbursement awaits asynchronous settlement from Xendit, the system must display the claim in Payout Pending status, disable re-triggering payout to prevent duplicate disbursements, and automatically poll/update the status to Paid upon settlement confirmation.

If the requester has no valid payment account or the payout provider returns an error, the system must retain the claim as unpaid, log the failed attempt, and display a clear error message. Non-Finance roles must be denied access.

#### High-Level Scenario

A Finance Officer opens the Reimbursements queue, inspects a Driver's Requested fuel claim and receipt, clicks Mark as Paid, and enters their Payment Security Password. The system triggers a Xendit disbursement to the Driver's registered GCash/bank account, displays Payout Pending while settling, and automatically updates the row to Paid once confirmed.

> **[Insert UI Screenshot Here]**  
> *Figure 5.3: Finance Reimbursement Processing & Xendit Payout Screen*

```mermaid
flowchart TD
  Start([Start]) --> Queue[Select Requested Reimbursement]
  Queue --> Auth{Payment Security Password Valid?}
  Auth -- No --> Deny[Block Payout / Lockout Check]
  Auth -- Yes --> Xendit[Initiate Xendit Payout to Account 8.6]
  Xendit --> Pending[Set Status Payout Pending & Lock Retry]
  Pending --> Poll{Payout Settled?}
  Poll -- Yes --> Paid[Update Status to Paid]
  Poll -- Failed --> Err[Show Error & Keep Unpaid]
  Paid --> End([End])
  Err --> End
```
*Figure 5.4: Process Reimbursements Flowchart*

**Acceptance Criteria 1**

The system shall allow Finance Officers to disburse Requested reimbursements via Xendit after Payment Security Password verification and mark settled claims as Paid.

**Acceptance Criteria 2**

The system shall display Payout Pending state during asynchronous settlement and automatically refresh status to Paid on confirmation.

**Acceptance Criteria 3**

The system shall handle missing payment accounts and Xendit provider failures cleanly without marking claims Paid.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid Payment Security Password and valid requester payment account must initiate Xendit disbursement and record payout attempt. | Action: Finance clicks Mark as Paid on Requested claim and enters valid payment security password. | Xendit disbursement is triggered, payout attempt is logged, and status transitions to Payout Pending / Paid. |
| 2. Non-Finance users or duplicate payout attempts on already-Paid claims must be blocked. | Action: Logistics user calls payout endpoint; Finance retries already Paid claim. | Unauthorized user gets 403 Forbidden; duplicate payout is blocked. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Claims awaiting provider settlement must show Payout Pending with payout action disabled. | Action: Trigger disbursement that settles asynchronously. | Row shows Payout Pending and disables Mark as Paid until finalized. |
| 2. Polling/webhook settlement confirmation must automatically update the row to Paid. | Action: Xendit returns Completed status for pending payout. | Row updates to Paid automatically without manual intervention. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Missing payment account or Xendit error must display an informative error and leave the claim unpaid. | Requester has no registered GCash/bank account, or Xendit returns payout failure. | Claim is not marked Paid and a clear error message is shown for follow-up. |

---

### User Story (5.3): Manage Procurement Payables

As a Warehouse or Miller Finance Officer (or Manager), I want procurement payables to be automatically generated from finalized goods receipts based on passed quantities and agreed unit prices, and be able to settle payables via Pay Now to generate a payment receipt, so that supplier obligations are accurately tracked and paid.

#### High-Level Requirement

The system shall automatically generate a procurement payable whenever a Procurement Officer finalizes a goods receipt with passed quantity > 0 (3.5), persisting supplier, Batch Number, rice variety, passed quantity, and computed total (passed quantity × agreed unit price). Rejected units must be strictly excluded from payable calculations, and 100% rejected receipts (0 passed) must generate no payable.

The system shall provide a sortable Payables table for Finance Officers with a Pay Now modal gated by the Payment Security Password (2.1.10). Settling a payable records the payment transaction, removes the settled payable from the unpaid queue, and displays a payment receipt.

The system must handle payment or loading errors gracefully (leaving unpaid payables in the queue on failure), prevent duplicate payments on already settled payables, and restrict settlement endpoints to authorized Finance roles.

#### High-Level Scenario

After a Procurement Officer finalizes a goods receipt with 470 kg passed (and 30 kg rejected) at ₱45/kg, the system automatically creates a procurement payable of ₱21,150 for the supplier. A Finance Officer opens the Payables table, clicks Pay Now, verifies their Payment Security Password, and confirms payment. The system records the payment, removes the payable from the unpaid list, and displays the payment receipt.

> **[Insert UI Screenshot Here]**  
> *Figure 5.5: Finance Procurement Payables & Pay Now Screen*

```mermaid
flowchart TD
  Start([Goods Receipt Finalized 3.5]) --> Check{Passed Qty > 0?}
  Check -- No --> Skip[No Payable Generated]
  Check -- Yes --> Gen[Auto-Generate Payable: Passed Qty x Unit Price]
  Gen --> PayNow[Finance Opens Pay Now & Enters Payment Security Password]
  PayNow --> Exec{Payment Succeeded?}
  Exec -- No --> Err[Show Error & Keep Unpaid]
  Exec -- Yes --> Clear[Record Payment, Remove from Unpaid & Show Receipt]
  Clear --> End([End])
  Skip --> End
```
*Figure 5.6: Manage Procurement Payables Flowchart*

**Acceptance Criteria 1**

The system shall automatically generate procurement payables from goods-receipt passed quantities and agreed unit prices, excluding rejected quantities.

**Acceptance Criteria 2**

The system shall allow Finance Officers to settle an unpaid payable via Pay Now (with Payment Security Password), remove it from the unpaid queue, and display a payment receipt.

**Acceptance Criteria 3**

The system shall handle payment errors without losing unpaid records and enforce Finance RBAC.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Finalizing a goods receipt with passed quantity > 0 must auto-create a payable for passed quantity × unit price. | Goods Receipt: 470 kg passed, 30 kg rejected, agreed price ₱45/kg. | Payable is created for ₱21,150 linked to supplier, batch, and variant (30 kg rejected excluded). |
| 2. Finalizing a 100% rejected goods receipt (passed = 0) must not create a payable. | Goods Receipt: 0 kg passed, 500 kg rejected. | No payable record is generated. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid Pay Now confirmation must record payment, remove the payable from the unpaid table, and show a receipt. | Action: Finance clicks Pay Now on unpaid payable and enters valid Payment Security Password. | Payment is saved, row is removed from unpaid queue, and payment receipt displays transaction details. |
| 2. Duplicate settlement of an already paid payable must be rejected. | Action: Re-submit payment request for an already settled payable ID. | System blocks duplicate transaction. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Gateway or network failure during payment must keep the payable in the unpaid queue and display an error. | Action: Simulate payment failure in Pay Now modal. | Clear error message is shown and payable remains unpaid. |
| 2. Non-Finance roles must be blocked from settling procurement payables. | Action: Encoder calls Pay Now endpoint. | System returns 403 Forbidden. |

---

## Sprint 6: B2B Marketplace, Bidding & Contracts

### User Story (6.1): Apply for Buyer Opportunity (Farmer)

As a Farmer, I want to browse published Miller procurement postings and submit an application committing registered palay/rice inventory with my e-signature, so that I can secure formal supply contracts with verified buyers.

#### High-Level Requirement

The system shall display an Opportunities feed for authenticated Farmers listing all currently Published and unexpired Miller procurement postings (6.6) with variety, required quantity, buying price, and deadline, excluding closed or expired postings from active application.

Opening an opportunity shall provide an Application form allowing the Farmer to select a registered inventory item (9.3), enter a committed quantity (> 0 and <= available uncommitted inventory), and sign using the shared e-signature pad component (draw, clear, confirm).

Upon valid submission, the system must store the e-signature with signer identity and timestamp, create the application with status Pending, reserve the committed inventory quantity to prevent over-commitment, and block non-Farmer users from applying.

#### High-Level Scenario

A Farmer opens Contracts > Opportunities, selects a Miller's published posting for 500 kg of Jasmine Rice, and clicks Apply. They choose their registered Jasmine Rice stock, commit 500 kg, draw and confirm their e-signature, and submit. The system reserves the 500 kg, records the signed application as Pending, and forwards it to the Miller for review.

> **[Insert UI Screenshot Here]**  
> *Figure 6.1: Farmer Buyer Opportunity Application Screen*

```mermaid
flowchart TD
  Start([Start]) --> Browse[Browse Published Miller Postings]
  Browse --> Select[Select Registered Inventory & Commit Qty]
  Select --> Sign[Draw & Confirm E-Signature]
  Sign --> Valid{Qty <= Available & Signed?}
  Valid -- No --> Select
  Valid -- Yes --> Save[Create Pending Application & Reserve Qty]
  Save --> End([End])
```
*Figure 6.2: Apply for Buyer Opportunity Flowchart*

**Acceptance Criteria 1**

The system shall display all active Published Miller procurement postings to Farmers and disallow applying to closed or expired postings.

**Acceptance Criteria 2**

The system shall validate committed quantity against available registered inventory and prevent over-commitment.

**Acceptance Criteria 3**

The system shall require a confirmed e-signature, reserve committed inventory, and save the application in Pending status.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Active Published postings must appear in the Farmer Opportunities list with full details. | Action: Farmer opens Opportunities feed when Published and Closed postings exist. | Only Published unexpired postings are active for application; closed postings disable Apply. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Committed quantity exceeding available inventory or <= 0 must be blocked. | Available inventory: 500 kg; Committed qty: 600 kg or 0 kg. | System blocks submission with an insufficient-inventory validation error. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Submitting without an e-signature must be blocked. | Action: Fill valid inventory/quantity, leave e-signature blank, click Submit. | System blocks submission and prompts for an e-signature. |
| 2. Valid signed submission must create a Pending application and reserve the committed quantity. | Action: Commit 500 kg, draw/confirm e-signature, submit. | Application is saved as Pending with signer timestamp and 500 kg is reserved. |

---

### User Story (6.2): Publish Open Bidding Offer (Farmer)

As a Farmer, I want to publish an open bidding listing from my registered palay or rice inventory with a starting price and future deadline and view my published listings with received bid counts, so that Millers can compete with price offers.

#### High-Level Requirement

The system shall provide a Create Open Bidding form for authenticated Farmers to list registered palay/rice stock (9.3) specifying quantity (<= available inventory), starting/minimum price (> 0), and a future bidding deadline.

Upon valid submission, the system must publish the bidding with status Open so it becomes immediately discoverable in Miller Open Biddings (6.5).

The system shall provide a My Biddings list scoped strictly to the logged-in Farmer displaying each listing's variety, quantity, deadline, status (Open/Closed), and total number of received bids.

#### High-Level Scenario

A Farmer opens Contracts > Offers, clicks Create Open Bidding, selects 1,000 kg of registered palay stock, sets a starting price of ₱23/kg and a 7-day deadline, and publishes. The listing appears as Open in My Biddings with 0 bids received and becomes visible to Millers for competitive bidding.

> **[Insert UI Screenshot Here]**  
> *Figure 6.3: Farmer Publish Open Bidding Screen*

```mermaid
flowchart TD
  Start([Start]) --> Form[Select Inventory, Qty, Starting Price & Deadline]
  Form --> Valid{Qty <= Stock, Price > 0, Future Deadline?}
  Valid -- No --> Form
  Valid -- Yes --> Pub[Publish Bidding as Open]
  Pub --> List[Display in My Biddings & Miller Feed]
  List --> End([End])
```
*Figure 6.4: Publish Open Bidding Offer Flowchart*

**Acceptance Criteria 1**

The system shall validate bidding quantity within available inventory, positive price, and future deadline before publishing.

**Acceptance Criteria 2**

Valid submission shall publish the listing in Open status visible to Millers.

**Acceptance Criteria 3**

My Biddings shall list only the logged-in Farmer's listings with accurate bid counts and empty-state handling.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Quantity above available stock, price <= 0, or past deadline must be blocked. | Stock: 1,000 kg; Input: Qty 1,500 kg, Price -5, Deadline yesterday. | System highlights invalid fields and prevents publication. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid bidding form must publish with status Open and appear in Miller Open Biddings. | Qty: 1,000 kg; Price: ₱23/kg; Deadline: today + 7 days. | Bidding is published with status Open and appears in both My Biddings and Miller feed. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. My Biddings must isolate records per Farmer and display accurate bid counts. | Action: Farmer A views My Biddings while Farmer B also has open biddings. | Only Farmer A's listings and bid counts are displayed. |

---

### User Story (6.3): Review & Accept Buyer Bidding Offer (Farmer)

As a Farmer, I want to review and sort received Miller bids by price, quantity, or date and accept the winning offer via e-signature so that competing bids are automatically declined, the bidding closes, and a formal contract is generated.

#### High-Level Requirement

The system shall display all received Miller bids for a Farmer's open bidding listing with sorting controls by price, quantity, and submission date, and an empty state when no bids exist.

Selecting a winning Pending bid and clicking Accept must require the Farmer to sign using the shared e-signature component (6.1). Upon confirmation, the system must execute atomically in a single transaction: mark the winning bid Accepted, automatically decline all other Pending bids on that listing, close the bidding, and invoke the contract generation service to create a contract in Awaiting Signatures status.

The system must prevent accepting bids on an already Closed bidding or rolling back partial state if an error occurs.

#### High-Level Scenario

A Farmer opens their open bidding for 1,000 kg Jasmine Rice with three Miller offers, sorts by Highest Price, selects the ₱26/kg offer, and clicks Accept. After drawing and confirming their e-signature, the system marks that bid Accepted, auto-declines the other two bids, closes the bidding, and generates a contract in Awaiting Signatures status.

> **[Insert UI Screenshot Here]**  
> *Figure 6.5: Farmer Review & Accept Bidding Offers Screen*

```mermaid
flowchart TD
  Start([Start]) --> Sort[View & Sort Received Bids]
  Sort --> Pick[Select Winning Bid & Click Accept]
  Pick --> Sign{E-Signature Confirmed?}
  Sign -- No --> Block[Block Acceptance]
  Sign -- Yes --> Tx[Atomic Transaction: Accept Bid, Auto-Decline Others, Close Bidding & Generate Contract]
  Tx --> End([Contract in Awaiting Signatures])
```
*Figure 6.6: Review & Accept Buyer Bidding Offer Flowchart*

**Acceptance Criteria 1**

The system shall display received bids for a Farmer's bidding and support sorting by price, quantity, and date.

**Acceptance Criteria 2**

Accepting a winning bid shall require a valid e-signature and block acceptance on closed biddings.

**Acceptance Criteria 3**

Confirming acceptance shall atomically accept the winning bid, auto-decline all remaining bids, close the bidding, and generate a contract in Awaiting Signatures status.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Sorting received bids by price, quantity, or date must reorder the list accurately. | Bids: ₱22/kg, ₱26/kg, ₱24/kg; Action: Sort by Highest Price. | Bids display in order ₱26/kg, ₱24/kg, ₱22/kg. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Attempting to accept a bid without drawing an e-signature must be blocked. | Action: Click Accept, leave signature pad blank, click Confirm. | System blocks acceptance and prompts for e-signature. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Accepting Bid #2 out of 3 bids must close the bidding, auto-decline Bids #1 and #3, and create a contract. | Bidding with 3 Pending bids; Action: Farmer signs and accepts Bid #2. | Bid #2 = Accepted, Bids #1 & #3 = Declined, Bidding = Closed, and Contract created in Awaiting Signatures. |

---

### User Story (6.4): Sign and Execute Active Contract (Farmer)

As a Farmer, I want to e-sign generated contracts, track partial and full fulfillment quantities, mark fully fulfilled contracts as Completed, download signed contract PDFs, and request contract voids with a mandatory reason, so that my agreements are legally executed and tracked through closure.

#### High-Level Requirement

The system shall allow Farmers to view and e-sign contracts in Awaiting Signatures status; once both Farmer and Miller have signed, the system must automatically transition the contract status to Active.

For Active or Partially Fulfilled contracts, the system must allow recording fulfilled quantities (> 0 and <= remaining contract quantity), displaying Partially Fulfilled / Completed progress indicators, and allowing Mark Completed only when total fulfilled quantity equals the contracted quantity.

The system must allow Farmers to download a generated contract PDF containing terms and captured signatures (contractPdfGenerator), and to submit a Request to Void with a mandatory non-empty reason (setting status to Void Requested) while disabling void on Completed or Voided contracts.

#### High-Level Scenario

A Farmer opens a newly generated contract in Awaiting Signatures status, e-signs it so it becomes Active once the Miller also signs, and downloads a PDF copy. As deliveries are made, the Farmer records partial fulfillment quantities until 100% is fulfilled, then clicks Mark Completed to formally close the contract.

> **[Insert UI Screenshot Here]**  
> *Figure 6.7: Farmer Active Contract Execution & PDF Screen*

```mermaid
flowchart TD
  Start([Contract Generated]) --> Sign[Farmer E-Signs Contract]
  Sign --> Both{Both Parties Signed?}
  Both -- Yes --> Active[Status Becomes Active]
  Active --> Action{Fulfill or Void?}
  Action -- Fulfill --> Qty[Record Fulfilled Qty <= Remaining]
  Qty --> Full{Fulfilled = Contracted?}
  Full -- No --> Partial[Status: Partially Fulfilled]
  Full -- Yes --> Complete[Mark Completed & Download PDF]
  Action -- Void --> Reason[Submit Mandatory Void Reason -> Void Requested]
  Complete --> End([End])
  Reason --> End
```
*Figure 6.8: Farmer Sign & Execute Active Contract Flowchart*

**Acceptance Criteria 1**

The system shall allow Farmers to e-sign contracts and automatically activate contracts once both parties have signed, while enabling contract PDF download.

**Acceptance Criteria 2**

The system shall track partial fulfillment quantities, block over-fulfillment, and allow Mark Completed only when fulfilled quantity equals contracted quantity.

**Acceptance Criteria 3**

The system shall require a non-empty reason to request contract void and disable void on Completed or Voided contracts.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Farmer e-signing a contract when Miller has signed must transition status to Active and allow PDF download. | Action: Farmer draws/confirms e-signature on Awaiting Signatures contract, then clicks Download PDF. | Contract becomes Active with timestamps and downloads a readable PDF with terms and signatures. |
| 2. Non-party users must be blocked from signing or downloading another Farmer's contract. | Action: Farmer B requests Farmer A's contract PDF. | System returns 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Recording fulfillment above remaining quantity or marking Completed before 100% fulfillment must be blocked. | Contracted: 500 kg; Fulfilled: 300 kg; Test A: Record +300 kg; Test B: Click Mark Completed. | Both invalid actions are blocked with clear validation errors. |
| 2. Recording remaining 200 kg (total 500 kg) must allow Mark Completed and lock further edits. | Fulfilled: 500/500 kg; Action: Click Mark Completed. | Contract transitions to Completed and locks further fulfillment edits. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Void request with blank reason must be blocked; valid reason must update status to Void Requested. | Test A: Blank reason; Test B: Reason 'Force majeure crop loss.' | Blank reason is blocked; valid reason sets status to Void Requested. |

---

### User Story (6.5): Submit Offer to Farmer Bidding (Miller)

As a Miller Manager, I want to browse and filter open farmer bidding listings and submit a signed price offer, so that I can compete for palay or rice supply directly from Farmers.

#### High-Level Requirement

The system shall display an Open Biddings list for authenticated Miller Managers showing all currently Open, unexpired farmer biddings with search and filter controls, excluding closed or expired biddings from active bidding.

Selecting an open bidding shall allow the Miller to submit a price offer (> 0) accompanied by a confirmed e-signature using the shared e-signature component (6.1).

Upon valid submission, the system must create the bid with status Pending linked to the bidding, while blocking price <= 0, missing e-signature, closed biddings, or non-Miller roles.

#### High-Level Scenario

A Miller Manager opens Open Biddings, filters by rice variety, selects an Open farmer bidding for 1,000 kg Jasmine Rice, enters a buying offer of ₱26/kg, provides their e-signature, and submits. The bid is recorded as Pending and immediately becomes visible to the Farmer.

> **[Insert UI Screenshot Here]**  
> *Figure 6.9: Miller Open Biddings & Submit Offer Screen*

```mermaid
flowchart TD
  Start([Start]) --> Browse[Browse & Filter Open Farmer Biddings]
  Browse --> Offer[Enter Price > 0 & Confirm E-Signature]
  Offer --> Valid{Bidding Open, Price > 0 & Signed?}
  Valid -- No --> Offer
  Valid -- Yes --> Save[Create Bid with Status Pending]
  Save --> End([Visible to Farmer for Selection])
```
*Figure 6.10: Submit Offer to Farmer Bidding Flowchart*

**Acceptance Criteria 1**

The system shall display all Open unexpired farmer biddings with filtering and exclude closed/expired listings from active bidding.

**Acceptance Criteria 2**

The system shall validate positive offered price, open bidding status, and mandatory e-signature before saving a Pending bid.

**Acceptance Criteria 3**

The system shall restrict bid submission strictly to authenticated Miller roles.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Filtering Open Biddings must display only matching Open unexpired listings. | Action: Filter by variety Jasmine when Open and Closed biddings exist. | Only Open unexpired Jasmine biddings appear. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Price <= 0, blank e-signature, or bidding on a Closed listing must be blocked. | Price: 0 or -10; or blank signature; or expired listing. | Submission is blocked with specific validation errors. |
| 2. Valid price and confirmed e-signature on an Open bidding must create a Pending bid. | Price: ₱26/kg + confirmed e-signature on Open listing. | Bid is saved as Pending and appears in the Farmer's received bids. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Non-Miller users attempting to submit a bid must be denied access. | Action: Retailer calls Miller submit-offer endpoint. | System returns 403 Forbidden. |

---

### User Story (6.6): Create Procurement Posting (Miller)

As a Miller Manager, I want to create and publish procurement postings specifying rice variety, required quantity, buying price, and deadline, so that Farmers can discover my buying requirements and apply.

#### High-Level Requirement

The system shall provide a Create Procurement Posting form and My Postings list for authenticated Miller Managers requiring valid variety, quantity (> 0), price (> 0), and a future deadline.

Upon valid submission, the system must create the posting with status Published, display it in the Miller's My Postings list, and expose it immediately on the Farmer Opportunities feed (6.1).

The system must block missing required fields, non-positive quantities/prices, past deadlines, and unauthorized non-Miller roles.

#### High-Level Scenario

A Miller Manager opens Contracts > Postings, clicks Create Posting, enters 1,000 kg of Unmilled Palay (Dinorado) at ₱23/kg with a 7-day application deadline, and publishes. The posting appears in My Postings as Published and is immediately visible to Farmers in Buyer Opportunities.

> **[Insert UI Screenshot Here]**  
> *Figure 6.11: Miller Create Procurement Posting Screen*

```mermaid
flowchart TD
  Start([Start]) --> Form[Enter Variety, Qty, Price & Future Deadline]
  Form --> Valid{All Fields Valid?}
  Valid -- No --> Form
  Valid -- Yes --> Pub[Create Posting as Published]
  Pub --> Feed[Expose on Farmer Opportunities Feed 6.1]
  Feed --> End([End])
```
*Figure 6.12: Create Procurement Posting Flowchart*

**Acceptance Criteria 1**

The system shall validate required posting fields (variety, quantity > 0, price > 0, future deadline) before publishing.

**Acceptance Criteria 2**

Valid submission shall publish the posting in My Postings and make it visible on the Farmer Opportunities feed.

**Acceptance Criteria 3**

The system shall restrict procurement posting creation to authorized Miller Manager roles.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Missing fields, quantity/price <= 0, or past deadline must be blocked. | Quantity: 0; Price: -10; Deadline: yesterday. | Publication is blocked and invalid fields are highlighted. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Publishing a valid posting must display it in My Postings and on Farmer Opportunities. | Variety: Dinorado; Qty: 1,000 kg; Price: ₱23/kg; Deadline: today + 7 days. | Posting saves with status Published and appears in Farmer Opportunities. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Non-Miller users attempting to create a posting must receive 403 Forbidden. | Action: Farmer calls create-posting endpoint. | System denies access with 403 Forbidden. |

---

### User Story (6.7): Review & Approve Farmer Applications (Miller)

As a Miller Manager, I want to review farmer applications for my procurement postings, inspect the computed distance between each applicant's farm and my mill, and approve an eligible application to automatically generate a contract, so that I select the most feasible supply partner.

#### High-Level Requirement

The system shall list all farmer applications submitted to a Miller Manager's own procurement postings (strictly isolated by posting owner), with a detail view showing committed inventory, farmer profile, and e-signature confirmation.

When both the farmer's farm profile (9.3) and the Miller's location have valid map coordinates, the system must compute and display the distance between the farm and the mill; if coordinates are missing, it must display a clean 'Distance unavailable' fallback.

Approving a Pending farmer application must update the application status to Approved and invoke the shared contract generation service (6.3) to create a contract in Awaiting Signatures status while preventing duplicate contract generation on already-decided applications.

#### High-Level Scenario

A Miller Manager opens their procurement posting, reviews incoming Pending farmer applications, and checks the computed distance from each applicant's farm to the mill. Selecting a nearby farmer with sufficient committed stock, the Miller clicks Approve, updating the application to Approved and automatically generating a contract in Awaiting Signatures status.

> **[Insert UI Screenshot Here]**  
> *Figure 6.13: Miller Review & Approve Farmer Applications Screen*

```mermaid
flowchart TD
  Start([Start]) --> List[Open Posting Applications List]
  List --> Detail[Inspect Application & Computed Farm Distance]
  Detail --> Approve[Click Approve Application]
  Approve --> Eligible{Application Pending & Owner Valid?}
  Eligible -- No --> Block[Block Duplicate / Unauthorized Action]
  Eligible -- Yes --> Gen[Set Approved & Auto-Generate Contract]
  Gen --> End([Contract in Awaiting Signatures])
```
*Figure 6.14: Review & Approve Farmer Applications Flowchart*

**Acceptance Criteria 1**

The system shall display farmer applications tied strictly to the Miller's own procurement postings with full committed inventory details.

**Acceptance Criteria 2**

The system shall compute and display farm-to-mill distance when coordinates exist, or show a graceful fallback when missing.

**Acceptance Criteria 3**

Approving a Pending application shall generate a single contract in Awaiting Signatures status and block duplicate approvals.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Only applications belonging to the logged-in Miller's posting must be viewable. | Action: Miller A views own posting; Miller B requests Miller A's applications endpoint. | Miller A sees all applications for their posting; Miller B receives 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid farm and mill coordinates must display distance; missing coordinates must display 'Distance unavailable'. | Test A: Farm & mill with valid lat/lng; Test B: Farm without coordinates. | Test A shows computed km distance; Test B displays 'Distance unavailable' without errors. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Approving a Pending application must create a contract; re-approving must be blocked. | Action: Approve Pending application, then attempt to approve it again. | First approval creates contract in Awaiting Signatures; second attempt is blocked. |

---

### User Story (6.8): Manage Current Contract (Miller)

As a Miller Manager, I want to e-sign generated contracts, monitor contract fulfillment progress, download signed contract PDFs, and request contract voids with a mandatory reason, so that my farmer supply agreements are legally executed and properly tracked.

#### High-Level Requirement

The system shall provide a Current Contracts list and contract detail view for authenticated Miller Managers reusing the shared contract services (6.4), allowing the Miller to e-sign contracts awaiting their signature and transitioning the contract to Active once both parties have signed.

The system must display live fulfillment progress indicators synchronized with Farmer fulfillment updates (Partially Fulfilled / Completed) and allow downloading a formal contract PDF containing terms and both parties' signatures.

The system must allow the Miller to submit a Request to Void with a mandatory non-empty reason (updating status to Void Requested) while disabling void on Completed/Voided contracts and enforcing party-only access.

#### High-Level Scenario

A Miller Manager opens Current Contracts, selects a contract in Awaiting Signatures status, draws and confirms their e-signature (activating the contract since the Farmer already signed), and downloads the signed PDF. As the Farmer records deliveries, the Miller monitors the updated fulfillment progress bar until completion, or submits a void request with a reason if an issue prevents execution.

> **[Insert UI Screenshot Here]**  
> *Figure 6.15: Miller Current Contracts Management Screen*

```mermaid
flowchart TD
  Start([Start]) --> Open[Open Current Contract Detail]
  Open --> Sign{Miller Signature Pending?}
  Sign -- Yes --> ESign[Miller E-Signs -> Active if Both Signed]
  Sign -- No --> Monitor[Monitor Fulfillment Progress & Download PDF]
  ESign --> Monitor
  Monitor --> Void{Request Void?}
  Void -- Yes --> Reason[Submit Mandatory Reason -> Void Requested]
  Void -- No --> End([End])
  Reason --> End
```
*Figure 6.16: Miller Manage Current Contract Flowchart*

**Acceptance Criteria 1**

The system shall allow Millers to e-sign generated contracts and transition contracts to Active once both Farmer and Miller have signed.

**Acceptance Criteria 2**

The system shall display accurate fulfillment progress synchronized with Farmer updates and allow downloading signed contract PDFs.

**Acceptance Criteria 3**

The system shall require a non-empty reason for Miller void requests, disable void on Completed/Voided contracts, and block non-party access.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Miller e-signing a contract already signed by the Farmer must activate the contract; blank signature must be blocked. | Test A: Submit blank signature; Test B: Draw/confirm Miller e-signature. | Blank signature is blocked; valid signature transitions contract to Active. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Fulfillment progress must reflect Farmer updates and Download PDF must export terms and signatures. | Action: Farmer logs 300/500 kg; Miller refreshes Current Contracts and clicks Download PDF. | Progress displays 300/500 kg (Partially Fulfilled) and PDF downloads cleanly. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Blank void reason must be blocked; valid reason must set Void Requested; non-party access must be denied. | Test A: Blank void reason; Test B: Valid reason; Test C: Different Miller requests contract. | Blank reason blocked; valid reason sets Void Requested; non-party receives 403 Forbidden. |

---

## Sprint 7: Admin Account Management & Verification

### User Story (7.1): Review Miller / Warehouse Registrations

As a System Admin, I want to review pending Miller and Warehouse Manager registrations along with their uploaded KYC documents and approve accounts to activate them or reject them with a mandatory emailed reason, so that only verified businesses operate on GrainRise.

#### High-Level Requirement

The system shall provide a Registration Review queue and detail view with an inline KYC document viewer strictly for authenticated System Admins, listing pending Miller and Warehouse Manager registrations.

Approving a Pending registration must transition the account status to Active, send an activation confirmation email to the registrant, enable subsequent login (2.1), and prevent duplicate approvals.

Rejecting a Pending registration must require a mandatory non-empty rejection reason, update status to Rejected, email the reason to the applicant, and keep login blocked (2.1).

#### High-Level Scenario

A System Admin signs in at /admin-login, opens Pending Miller/Warehouse Registrations, inspects an applicant's uploaded business permit and ID in the document viewer, and clicks Approve—activating the account and sending an activation email. For an incomplete application, the Admin clicks Reject, enters the missing-document reason, and confirms so the applicant receives the rejection email.

> **[Insert UI Screenshot Here]**  
> *Figure 7.1: Admin Miller & Warehouse Registration Review Screen*

```mermaid
flowchart TD
  Start([Start]) --> Queue[View Pending Registrations & KYC Documents]
  Queue --> Decision{Approve or Reject?}
  Decision -- Approve --> Active[Set Account Active & Send Activation Email]
  Decision -- Reject --> Reason{Rejection Reason Entered?}
  Reason -- No --> Block[Block Rejection]
  Reason -- Yes --> Rej[Set Account Rejected & Email Reason]
  Active --> End([End])
  Rej --> End
```
*Figure 7.2: Review Miller / Warehouse Registrations Flowchart*

**Acceptance Criteria 1**

The system shall allow System Admins to view pending Miller/Warehouse registrations and preview uploaded KYC documents while blocking non-Admins.

**Acceptance Criteria 2**

Approving a registration shall set status Active, send an activation email, and allow the user to log in.

**Acceptance Criteria 3**

Rejecting a registration shall require a non-empty reason, set status Rejected, email the reason, and block login.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Admin must see pending registrations and preview KYC files; non-Admins must get 403 Forbidden. | Action: System Admin opens detail view; Warehouse Manager calls Admin review endpoint. | Admin previews KYC documents cleanly; non-Admin receives 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Approving a Pending account must activate it, send email, and allow login. | Action: Click Approve on Pending Miller registration, then log in as that Miller. | Status becomes Active, email is dispatched, and Miller login succeeds. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Blank rejection reason must be blocked; valid reason must set Rejected and block login. | Test A: Blank reason; Test B: Reason 'Expired business permit.' | Blank reason is blocked; valid reason sets Rejected, emails applicant, and blocks login. |

---

### User Story (7.2): Manage Farmer Accounts

As a System Admin, I want to search and filter farmer accounts, verify their RSBSA details and documents, and activate, deactivate, or suspend accounts, so that farmer credentials and platform access are properly governed.

#### High-Level Requirement

The system shall provide a Farmer Management list for System Admins supporting keyword search and status filtering, displaying farmer contact details, RSBSA verification status, and account status.

For farmer accounts flagged For RSBSA Verification (1.1), the Admin must be able to inspect submitted RSBSA numbers and supporting documents and mark them Verified, disabling duplicate verification once verified.

The Admin must be able to Activate, Deactivate, or Suspend farmer accounts with a confirmation dialog, with status changes immediately enforced at login (2.1).

#### High-Level Scenario

A System Admin searches Farmer Management for a newly registered farmer flagged For RSBSA Verification, inspects their RSBSA number and uploaded ID, and clicks Verify to mark RSBSA Verified. When a policy violation occurs on another account, the Admin suspends the account with confirmation, immediately blocking login.

> **[Insert UI Screenshot Here]**  
> *Figure 7.3: Admin Farmer Account Management & RSBSA Screen*

```mermaid
flowchart TD
  Start([Start]) --> Search[Search & Filter Farmer Accounts]
  Search --> Action{Verify RSBSA or Change Status?}
  Action -- Verify RSBSA --> Inspect[Inspect RSBSA Number & Docs -> Mark Verified]
  Action -- Change Status --> Confirm[Confirm Activate / Deactivate / Suspend]
  Confirm --> Enforce[Persist Status & Enforce at Login 2.1]
  Inspect --> End([End])
  Enforce --> End
```
*Figure 7.4: Manage Farmer Accounts Flowchart*

**Acceptance Criteria 1**

The system shall allow System Admins to search and filter farmer accounts while denying non-Admin access.

**Acceptance Criteria 2**

The system shall allow System Admins to inspect and mark farmer RSBSA details as Verified.

**Acceptance Criteria 3**

Activating, deactivating, or suspending a farmer account shall require confirmation and be enforced at login.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Search and status filters must return only matching farmer accounts; non-Admins get 403. | Filter: Status = Pending; Search: farmer name. | Matching farmer accounts display; non-Admin request returns 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Clicking Verify on a farmer flagged For RSBSA Verification must update status to Verified and disable duplicate verification. | Action: Inspect RSBSA document and click Verify. | RSBSA status becomes Verified and Verify button is disabled. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Suspending or deactivating a farmer must block their login; cancelling confirmation leaves status unchanged. | Action: Suspend farmer (confirm) -> attempt farmer login. | Status updates to Suspended and login is blocked with Suspended notice. |

---

### User Story (7.3): Manage Retailer & Supplier Accounts

As a System Admin, I want to view registered Retailer and Supplier business details and update their account statuses (Active, Suspended, Deactivated), so that commercial participants remain compliant with platform policies.

#### High-Level Requirement

The system shall provide Retailer Management and Supplier Management list and detail pages strictly for System Admins displaying business registration details, contact information, KYC documents, and current account status.

System Admins must be able to update a Retailer or Supplier account status (Active, Suspended, Deactivated) with confirmation, immediately enforcing login restrictions (2.1) for Suspended or Deactivated accounts.

Consistent with WBS Section 5 scope, account detail views focus on business details and status governance without an embedded per-account activity log panel.

#### High-Level Scenario

A System Admin opens Retailer Management, inspects a retailer's business details and status, and suspends an inactive/non-compliant store account. When that retailer attempts to log in, the login gateway blocks access with a Suspended status message.

> **[Insert UI Screenshot Here]**  
> *Figure 7.5: Admin Retailer & Supplier Management Screen*

```mermaid
flowchart TD
  Start([Start]) --> List[Open Retailer / Supplier Management List]
  List --> Detail[Inspect Business & KYC Details]
  Detail --> Status[Select New Status & Confirm]
  Status --> Save[Update Status & Enforce at Login 2.1]
  Save --> End([End])
```
*Figure 7.6: Manage Retailer & Supplier Accounts Flowchart*

**Acceptance Criteria 1**

The system shall allow System Admins to list and inspect Retailer and Supplier business details while blocking non-Admins.

**Acceptance Criteria 2**

Updating a Retailer or Supplier status to Suspended or Deactivated shall persist immediately and block login.

**Acceptance Criteria 3**

Reactivating a previously Deactivated or Suspended account shall restore login eligibility.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Admin must view Retailer/Supplier lists and business details; non-Admins receive 403 Forbidden. | Action: Admin opens Retailer detail; Retailer calls Admin endpoint. | Business details load for Admin; Retailer gets 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Suspending a Retailer must immediately block their login. | Action: Set Retailer status to Suspended -> attempt Retailer login. | Status updates to Suspended and login gateway blocks access. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Setting a Suspended account back to Active must allow successful login. | Action: Admin sets account Active -> user logs in. | User authenticates and lands on their dashboard. |

---

### User Story (7.4): Email Users

As a System Admin, I want to compose and send direct emails to selected users or batched bulk emails to all users of selected roles, so that important notices and operational communications reach the intended recipients reliably.

#### High-Level Requirement

The system shall provide an Email Users compose interface strictly for System Admins supporting both direct user selection via a user picker and bulk targeting by one or more user roles with a send confirmation dialog.

The system must require at least one recipient (or target role), a non-empty subject, and a non-empty body before dispatching emails through the email service.

The system must log email dispatch results, handle provider failures or zero-recipient role selections gracefully with clear feedback, and deny non-Admin access.

#### High-Level Scenario

A System Admin opens Email Users, selects the Farmer role to announce an upcoming RSBSA verification drive, enters a subject and message body, and confirms the bulk send dialog. The system dispatches batched emails to all active Farmers and logs the delivery result.

> **[Insert UI Screenshot Here]**  
> *Figure 7.7: Admin Email Users (Direct & Bulk) Screen*

```mermaid
flowchart TD
  Start([Start]) --> Mode{Direct or Bulk by Role?}
  Mode -- Direct --> Pick[Select Users, Subject & Body]
  Mode -- Bulk --> Role[Select Target Roles, Subject & Body]
  Pick --> Valid{Required Fields Valid?}
  Role --> Valid
  Valid -- No --> Block[Show Validation Errors]
  Valid -- Yes --> Confirm[Confirm & Dispatch via Email Service]
  Confirm --> Log[Log Result & Show Delivery Summary]
  Log --> End([End])
```
*Figure 7.8: Admin Email Users Flowchart*

**Acceptance Criteria 1**

The system shall validate recipients/roles, subject, and body before allowing direct or bulk email dispatch.

**Acceptance Criteria 2**

Direct emails shall dispatch to selected users and log send results, handling provider errors cleanly.

**Acceptance Criteria 3**

Bulk role emails shall require confirmation, send in batches to active role members, and handle zero-recipient roles gracefully.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Blank recipients/roles, subject, or body must block sending with validation errors. | Action: Click Send with empty subject or no recipient selected. | System blocks dispatch and highlights missing fields. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid direct email must send via email service and log outcome; provider failure must report error clearly. | Recipient: 1 active user; Subject & Body filled. | Email dispatches and logs success; simulated failure logs error and alerts Admin. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Selecting a role and confirming must batch-send emails; empty role must show an informative notice. | Test A: Role with active users; Test B: Role with 0 users. | Test A dispatches batched emails; Test B displays 'No eligible recipients' without server error. |

---

### User Story (7.5): Profanity Management

As a System Admin, I want to search, add, edit, and delete prohibited words used by the shared profanity filtering service, so that inappropriate language is automatically masked or blocked across in-app messages and news/announcement comments.

#### High-Level Requirement

The system shall provide a Profanity Management CRUD interface strictly for System Admins to search, add, edit, and delete prohibited words.

The system must block empty words and case-insensitive duplicate entries when adding or editing prohibited words.

Changes to the prohibited words list must immediately update the shared profanity filtering service applied across In-App Messaging (14.1) and News/Announcement Comments (14.3).

#### High-Level Scenario

A System Admin opens Profanity Management, adds a new prohibited word to the list, and verifies that attempting to add the same word in different casing is blocked as a duplicate. When a user subsequently sends a message or comment containing that word, the shared profanity filter automatically masks or blocks it.

> **[Insert UI Screenshot Here]**  
> *Figure 7.9: Admin Profanity Management Word List Screen*

```mermaid
flowchart TD
  Start([Start]) --> List[Open Prohibited Words List]
  List --> Action[Add, Edit, or Delete Word]
  Action --> Valid{Non-Empty & Unique Case-Insensitive?}
  Valid -- No --> Err[Block & Show Validation Error]
  Valid -- Yes --> Save[Persist Word List & Update Shared Filter Service]
  Save --> End([Applied to Messages 14.1 & Comments 14.3])
```
*Figure 7.10: Profanity Management Flowchart*

**Acceptance Criteria 1**

The system shall allow System Admins to search, add, edit, and delete prohibited words while denying non-Admin access.

**Acceptance Criteria 2**

The system shall block empty and case-insensitive duplicate prohibited words.

**Acceptance Criteria 3**

Prohibited words saved in Profanity Management shall be immediately enforced by the shared filter in messages and comments.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Admin CRUD operations must persist and update the word list; non-Admins receive 403 Forbidden. | Action: Add 'badword1', edit to 'badword2', delete; Farmer calls endpoint. | Admin CRUD succeeds cleanly; Farmer receives 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Blank input or duplicate word in different casing must be rejected. | Existing: 'badword'; Input: '' or 'BADWORD'. | System blocks submission with duplicate/empty validation errors. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Adding a word must immediately mask or block that word in In-App Messaging and News comments. | Action: Add 'spamword', then send message containing 'SPAMWORD'. | Shared profanity filter masks or blocks 'SPAMWORD' before saving. |

---

## Sprint 8: Organization, Employee & Fleet Management

### User Story (8.1): Branch Management

As a Warehouse Manager or Miller Manager, I want to create, update, and toggle the Active/Inactive status of my organization's branches, so that multi-branch facilities are accurately configured for operations without losing historical data.

#### High-Level Requirement

The system shall provide a Branch Management list and form strictly for Warehouse Managers and Miller Managers to create new branches and edit existing branch details (name, address, contact) scoped to their own organization.

Managers must be able to toggle a branch's status between Active and Inactive with confirmation. Inactive branches must be excluded or clearly flagged from new active assignments while preserving historical operational records.

Consistent with WBS Section 5, Branch Manager user accounts are created under Employee Management (8.2) rather than directly inside Branch Management.

#### High-Level Scenario

A Warehouse Manager opens Branch Management, creates a new Quezon City branch with address and contact details, and later toggles a temporarily closed branch to Inactive so new orders are not routed there while retaining its past records.

> **[Insert UI Screenshot Here]**  
> *Figure 8.1: Warehouse/Miller Branch Management Screen*

```mermaid
flowchart TD
  Start([Start]) --> List[Open Organization Branch List]
  List --> Action{Create/Edit or Toggle Status?}
  Action -- Create/Edit --> Valid{Required Fields Valid?}
  Valid -- No --> Err[Show Validation Errors]
  Valid -- Yes --> Save[Save Branch Under Organization]
  Action -- Toggle Status --> Confirm[Confirm Active / Inactive Toggle]
  Confirm --> Update[Persist Branch Status]
  Save --> End([End])
  Update --> End
```
*Figure 8.2: Branch Management Flowchart*

**Acceptance Criteria 1**

The system shall allow Managers to create and update branches with required-field validation scoped strictly to their own organization.

**Acceptance Criteria 2**

The system shall allow toggling branch status between Active and Inactive while preserving historical records.

**Acceptance Criteria 3**

The system shall enforce cross-organization isolation and Manager RBAC on Branch Management.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Creating/updating a branch with valid details must save under the Manager's organization; blank required fields must be blocked. | Valid: Name 'QC Branch', valid address/contact; Invalid: blank name. | Valid branch saves and appears in list; blank name blocks submission with validation prompt. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Setting a branch to Inactive must persist status and exclude it from new active selections while keeping past records viewable. | Action: Toggle QC Branch from Active to Inactive and confirm. | Branch status updates to Inactive; historical transactions remain accessible. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Attempting to edit another organization's branch or accessing as a non-Manager must return 403 Forbidden. | Action: Manager A edits Manager B's branch ID; Encoder calls create branch. | Both unauthorized requests return 403 Forbidden. |

---

### User Story (8.2): Employee Management

As a Warehouse Manager or Miller Manager, I want to register employee sub-accounts assigned to specific operational roles and branches and update their roles or Active/Deactivated statuses, so that staff access matches their responsibilities.

#### High-Level Requirement

The system shall allow Warehouse Managers and Miller Managers to register employee sub-accounts specifying required details, a unique email address, an operational role (Branch Manager, Encoder, Procurement, Logistics, Finance, Sales, Driver), and an assigned branch, sending login credentials to the employee.

The system must block duplicate email addresses across GrainRise and require all mandatory fields before creating a sub-account.

Managers must be able to update an employee's role (immediately applying RBAC rules from 2.1) or deactivate/reactivate their account (enforced at login by 2.1), strictly scoped to their own organization.

#### High-Level Scenario

A Warehouse Manager registers a new Warehouse Encoder sub-account assigned to the Main Branch; the system validates email uniqueness, creates the account, and emails login credentials. Later, when an employee transitions to Procurement, the Manager updates their role so their dashboard and permissions reflect Procurement on next access.

> **[Insert UI Screenshot Here]**  
> *Figure 8.3: Employee Sub-Account Management Screen*

```mermaid
flowchart TD
  Start([Start]) --> Action{Register or Edit Employee?}
  Action -- Register --> Form[Enter Details, Unique Email, Role & Branch]
  Form --> Valid{Unique Email & Fields Valid?}
  Valid -- No --> Form
  Valid -- Yes --> Create[Create Sub-Account & Send Credentials]
  Action -- Edit --> Change[Update Role or Active/Deactivated Status]
  Change --> RBAC[Apply RBAC & Login Enforcement 2.1]
  Create --> End([End])
  RBAC --> End
```
*Figure 8.4: Employee Management Flowchart*

**Acceptance Criteria 1**

The system shall allow Managers to register employee sub-accounts with role and branch assignments while blocking duplicate emails.

**Acceptance Criteria 2**

Updating an employee's role or status shall immediately reflect in RBAC permissions and login enforcement.

**Acceptance Criteria 3**

The system shall deny non-Manager roles and cross-organization employee modifications.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid employee registration must create a sub-account and send credentials; duplicate email must be blocked. | Valid: new.encoder@warehouse.ph, Role: Warehouse Encoder; Invalid: already-registered email. | Valid sub-account is created with credentials sent; duplicate email shows validation error. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Changing an employee's role or setting status to Deactivated must enforce new RBAC / block login. | Action: Change Encoder to Procurement; Deactivate employee -> attempt login. | Role permissions update cleanly; deactivated employee is blocked from signing in. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Non-Managers or Managers from other organizations attempting to edit an employee must receive 403 Forbidden. | Action: Finance user calls register-employee endpoint. | System returns 403 Forbidden. |

---

### User Story (8.3): Vehicle Management

As a Warehouse Manager or Miller Manager, I want to register and edit fleet vehicles with unique plate numbers, vehicle types, and load capacities, and update their maintenance statuses, so that only roadworthy vehicles are scheduled for delivery.

#### High-Level Requirement

The system shall provide a Vehicle Management list and form strictly for Warehouse and Miller Managers to register and edit vehicles with a unique plate number, vehicle type, and positive load capacity (> 0).

Managers must be able to update a vehicle's maintenance status (e.g., Available vs. Under Maintenance). Vehicles marked Under Maintenance must be automatically excluded from Logistics delivery scheduling (3.4) until set back to Available.

The system must block duplicate plate numbers, non-positive capacities, and unauthorized non-Manager access.

#### High-Level Scenario

A Miller Manager registers a 6-wheeler truck with plate number ABC-1234 and 5,000 kg capacity. When the truck requires brake servicing, the Manager updates its status to Under Maintenance, automatically excluding it from Logistics scheduling until repairs finish and it is restored to Available.

> **[Insert UI Screenshot Here]**  
> *Figure 8.5: Fleet Vehicle Management Screen*

```mermaid
flowchart TD
  Start([Start]) --> Action{Register/Edit or Maintenance?}
  Action -- Register/Edit --> Form[Enter Unique Plate, Type & Capacity > 0]
  Form --> Valid{Unique Plate & Capacity > 0?}
  Valid -- No --> Form
  Valid -- Yes --> Save[Save Fleet Vehicle]
  Action -- Maintenance --> Maint[Update Status: Available / Under Maintenance]
  Maint --> Sync[Exclude Unavailable Vehicles from Scheduling 3.4]
  Save --> End([End])
  Sync --> End
```
*Figure 8.6: Vehicle Management Flowchart*

**Acceptance Criteria 1**

The system shall allow Managers to register and edit vehicles while enforcing unique plate numbers and positive capacity (> 0).

**Acceptance Criteria 2**

Setting a vehicle to Under Maintenance shall exclude it from Logistics scheduling until restored to Available.

**Acceptance Criteria 3**

The system shall restrict Vehicle Management strictly to authorized Manager roles.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid vehicle registration must save; duplicate plate number or capacity <= 0 must be blocked. | Valid: Plate ABC-1234, Capacity 5000; Invalid: Duplicate ABC-1234 or Capacity 0. | Valid vehicle saves; duplicate plate or non-positive capacity displays validation errors. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Vehicles marked Under Maintenance must not appear in Logistics scheduling dropdowns. | Action: Set ABC-1234 to Under Maintenance -> open Logistics Schedule Delivery modal. | ABC-1234 is excluded from schedulable vehicles until set back to Available. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Non-Manager roles attempting to create or edit vehicles must be denied. | Action: Driver calls create-vehicle endpoint. | System returns 403 Forbidden. |

---

### User Story (8.4): Vehicle Assignee Management

As a Warehouse or Miller Logistics Coordinator, I want to assign, reassign, or unassign drivers to fleet vehicles and view real-time driver and vehicle availability badges, so that every dispatch uses conflict-free resources.

#### High-Level Requirement

The system shall provide a Vehicle Assignment board for Logistics Coordinators to pair active Drivers (8.2) with registered Vehicles (8.3) and unassign pairings when needed.

The system must prevent double-assignment by blocking attempts to assign a driver or vehicle that is already actively assigned without unassigning first.

The system must automatically derive and display real-time availability badges for drivers and vehicles based on current assignments, vehicle maintenance status (8.3), and active In Transit deliveries.

#### High-Level Scenario

A Logistics Coordinator opens the Vehicle Assignment board, checks availability badges to find an unassigned driver and an Available truck, and pairs them. When another truck goes under maintenance or a driver starts an In Transit trip, their badges automatically display Unavailable.

> **[Insert UI Screenshot Here]**  
> *Figure 8.7: Logistics Vehicle Assignee & Availability Board*

```mermaid
flowchart TD
  Start([Start]) --> Board[View Assignment Board & Availability Badges]
  Board --> Pair[Assign / Reassign / Unassign Driver & Vehicle]
  Pair --> Conflict{Driver or Vehicle Already Assigned?}
  Conflict -- Yes --> Block[Block Conflicting Assignment]
  Conflict -- No --> Save[Persist Pairing & Refresh Availability Badges]
  Save --> End([End])
```
*Figure 8.8: Vehicle Assignee Management Flowchart*

**Acceptance Criteria 1**

The system shall allow Logistics Coordinators to assign and unassign drivers to vehicles while blocking conflicting active assignments.

**Acceptance Criteria 2**

Unassigning a driver-vehicle pairing shall return both resources to Available status.

**Acceptance Criteria 3**

Availability badges shall accurately reflect assignments, vehicle maintenance status, and active deliveries.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Assigning an unassigned driver to an unassigned vehicle must succeed; assigning an already-assigned driver/vehicle must be blocked. | Test A: Free driver + free vehicle; Test B: Already-assigned driver + another vehicle. | Test A saves pairing; Test B is blocked with a conflict validation error. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Unassigning an active pair must release both driver and vehicle for reassignment. | Action: Click Unassign on an existing driver-vehicle pair. | Pairing is removed and both show Available badges. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Vehicle under maintenance or driver on an In Transit delivery must display Unavailable. | Action: Mark vehicle Under Maintenance or start delivery In Transit -> refresh board. | Badges immediately display Unavailable. |

---

### User Story (8.5): Fare / Pass Fee Management

As a Warehouse Manager or Miller Manager, I want to configure delivery fare rates by distance or route and manage pass-through fees, so that delivery charges are calculated transparently and consistently.

#### High-Level Requirement

The system shall provide Fare Rate and Pass-Through Fee CRUD interfaces strictly for Warehouse and Miller Managers.

Managers must be able to create, update, and delete distance/route-based delivery fare rates and supplementary pass-through fees (such as toll or handling fees), enforcing non-negative numeric values (>= 0) and required route/fee name fields.

Deleting or modifying a fee must apply to future calculations without altering past completed transaction records.

#### High-Level Scenario

A Warehouse Manager opens Fare / Pass Fee Management, defines a delivery fare rate per kilometer for Metro Manila routes, and adds a standard toll pass-through fee. Negative values are blocked, and all saved rates immediately appear in the fare schedule.

> **[Insert UI Screenshot Here]**  
> *Figure 8.9: Fare & Pass-Through Fee Management Screen*

```mermaid
flowchart TD
  Start([Start]) --> Tab{Fare Rates or Pass-Through Fees?}
  Tab --> Form[Add / Edit Route Rate or Fee Name & Amount]
  Form --> Valid{Required Fields & Rate >= 0?}
  Valid -- No --> Err[Block & Show Validation Error]
  Valid -- Yes --> Save[Save Rate/Fee Without Altering Past Records]
  Save --> End([End])
```
*Figure 8.10: Fare / Pass Fee Management Flowchart*

**Acceptance Criteria 1**

The system shall allow Managers to create, update, and delete delivery fare rates with non-negative validation.

**Acceptance Criteria 2**

The system shall allow Managers to manage pass-through fees without altering historical completed transactions.

**Acceptance Criteria 3**

The system shall restrict fare and pass-through fee management to authorized Manager roles.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid non-negative fare rates must save; negative rates or blank routes must be blocked. | Valid: Route 'Zone A', Rate ₱500; Invalid: Rate -100. | Valid fare saves and lists; negative rate displays validation error. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Creating, editing, or deleting a pass-through fee must validate non-negative amounts and preserve historical records. | Valid: 'Expressway Toll', ₱250; Action: Delete fee after completed order. | Fee is removed from future orders while past order totals remain unchanged. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Non-Manager roles attempting to edit fare/pass fees must receive 403 Forbidden. | Action: Sales staff calls fare-rate update endpoint. | System returns 403 Forbidden. |

---

### User Story (8.6): Online Payment Accounts

As a Warehouse/Miller Manager, Logistics Coordinator, or Driver, I want to register and manage my GCash or bank payment accounts with format validation, so that reimbursements, payables, and online order payouts are disbursed accurately.

#### High-Level Requirement

The system shall provide an Online Payment Accounts management page allowing Managers, Logistics Coordinators, and Drivers to add, edit, and delete GCash or bank accounts used for disbursements and payments.

The system must validate required fields and enforce account-number format rules specific to the selected account type (e.g., valid Philippine mobile number format for GCash; valid bank account number format for Bank).

Payment accounts must be strictly isolated per owning user/organization so unauthorized users cannot view or modify another party's payment accounts.

#### High-Level Scenario

A Driver opens Online Payment Accounts, selects GCash, enters their account name and 11-digit mobile number, and saves. Finance can now disburse approved reimbursements (5.2) directly to that verified GCash account via Xendit.

> **[Insert UI Screenshot Here]**  
> *Figure 8.11: Online Payment Accounts (GCash / Bank) Screen*

```mermaid
flowchart TD
  Start([Start]) --> Open[Open Online Payment Accounts]
  Open --> Form[Select Type GCash/Bank, Enter Name & Account No.]
  Form --> Valid{Format Valid for Selected Type?}
  Valid -- No --> Err[Show Format Validation Error]
  Valid -- Yes --> Save[Save Payment Account for Owner]
  Save --> End([Available for Payouts 5.2 / 5.3])
```
*Figure 8.12: Online Payment Accounts Flowchart*

**Acceptance Criteria 1**

The system shall allow authorized roles to create, update, and delete GCash and bank payment accounts.

**Acceptance Criteria 2**

The system shall validate account number formats per selected account type and block blank required fields.

**Acceptance Criteria 3**

The system shall strictly isolate payment accounts to their owning user/organization.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid GCash and Bank accounts must save and display in the user's payment account list. | GCash: 09171234567, Name 'Juan Cruz'; Bank: BDO, Account 001234567890. | Accounts persist and appear ready for payout selection. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Malformed GCash numbers or blank account names must be blocked. | GCash: '12345' or letters. | System displays type-specific format validation errors. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Attempting to read or edit another user's payment account must return 403 Forbidden. | Action: Driver B requests Driver A's payment account ID. | System denies access with 403 Forbidden. |

---

## Sprint 9: Supplier & Inventory Management

### User Story (9.1): Supplier Management

As a Warehouse Manager, Miller Manager, or Procurement Officer, I want to view registered GRAINRISE suppliers in read-only mode, add and manage non-GRAINRISE external supplier contacts, and inspect each supplier's transaction history, so that all procurement partners are organized in one directory.

#### High-Level Requirement

The system shall provide a Supplier Management directory with two tabs: GRAINRISE Suppliers (verified active platform suppliers displayed in read-only detail mode) and Non-GRAINRISE Suppliers (full contact CRUD isolated per organization).

Adding or editing a Non-GRAINRISE supplier must validate required contact details (business name, contact person, phone/email, address).

Each supplier's detail view must aggregate and display their historical restock orders (3.1) and settled procurement payments (5.3) within the user's organization, showing a clean empty state if none exist.

#### High-Level Scenario

A Warehouse Procurement Officer checks the GRAINRISE Suppliers tab to review verified partner millers, adds a local off-platform miller under Non-GRAINRISE Suppliers, and opens a supplier's detail page to review past restock orders and settled payable payments.

> **[Insert UI Screenshot Here]**  
> *Figure 9.1: Supplier Management (GRAINRISE & External) Screen*

```mermaid
flowchart TD
  Start([Start]) --> Tab{GRAINRISE or Non-GRAINRISE Tab?}
  Tab -- GRAINRISE --> Read[View Read-Only Registered Supplier Profiles]
  Tab -- Non-GRAINRISE --> CRUD[Add / Edit / Delete External Supplier Contact]
  Read --> Hist[Inspect Aggregated Order & Payment History]
  CRUD --> Hist
  Hist --> End([End])
```
*Figure 9.2: Supplier Management Flowchart*

**Acceptance Criteria 1**

The system shall list active registered GRAINRISE suppliers in read-only detail mode for authorized Manager/Procurement roles.

**Acceptance Criteria 2**

The system shall support Non-GRAINRISE external supplier CRUD with contact validation and strict organization isolation.

**Acceptance Criteria 3**

Supplier detail pages shall aggregate and display past restock orders and payable payments for that supplier.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. GRAINRISE Suppliers tab must display verified platform suppliers with non-editable profiles. | Action: Manager opens a GRAINRISE supplier profile. | Profile details render in read-only mode without edit controls. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid external supplier saves for the user's org only; missing contact details are blocked. | Valid: External supplier with full contact info; Invalid: blank phone/name. | Valid contact saves and is invisible to other organizations; invalid input is blocked. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Opening a supplier detail must show matching orders and payments, or an empty state if none exist. | Action: Open supplier with completed orders and supplier with zero history. | Transactions list accurately; zero-history supplier shows a clean empty state. |

---

### User Story (9.2): Stock Management

As a Warehouse Encoder or Miller Encoder, I want to monitor stock levels per variant and batch with automatic Low Stock/Out of Stock flags, manage products with shelf locations and archive/restore actions, and (for Miller Encoders) convert unmilled stock to active milled stock, so that inventory remains accurate and sellable.

#### High-Level Requirement

The system shall display active inventory per variant and batch scoped to the Encoder's facility/branch, supporting search, sorting, stock-level filters, and automatic status badges (In Stock, Low Stock when below threshold, Out of Stock at 0) that clear automatically upon replenishment.

Encoders must be able to add, view, archive, restore, and delete inventory products specifying required variant, supplier, quantity, price, and shelf location. Consistent with WBS Section 5, manual stock-adjustment-with-reason logs are excluded.

Miller Encoders must additionally have an Unmilled tab and Update Unmilled modal to move unmilled stock into active milled inventory by entering processed quantity (<= available unmilled stock), unit cost (> 0), future expiry date, and shelf location—strictly restricted to Miller Encoders.

#### High-Level Scenario

A Miller Encoder opens Stock Management, filters by Low Stock to identify varieties needing replenishment, archives a discontinued product, and opens the Unmilled tab to convert 500 kg of unmilled palay into active milled rice with unit cost, future expiry date, and shelf location A-03.

> **[Insert UI Screenshot Here]**  
> *Figure 9.3: Stock Management & Unmilled-to-Active Conversion Screen*

```mermaid
flowchart TD
  Start([Start]) --> View[Monitor Stock Levels: In Stock / Low / Out]
  View --> Action{Product CRUD or Unmilled Conversion?}
  Action -- Product CRUD --> Prod[Add / View / Archive / Restore with Shelf Location]
  Action -- Unmilled Miller Only --> Mill[Enter Qty <= Unmilled, Cost > 0, Future Expiry & Shelf]
  Mill --> Convert[Deduct Unmilled & Add Active Milled Stock]
  Prod --> End([End])
  Convert --> End
```
*Figure 9.4: Stock Management Flowchart*

**Acceptance Criteria 1**

The system shall display facility-scoped stock per variant/batch with search, sort, filters, and automatic Low Stock / Out of Stock flagging.

**Acceptance Criteria 2**

The system shall support adding, viewing, archiving, restoring, and deleting products with mandatory shelf location and field validations.

**Acceptance Criteria 3**

Miller Encoders shall be able to convert unmilled stock to active milled stock with strict boundary validations and Miller-only RBAC.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Items below threshold must show Low Stock, 0-qty items Out of Stock, and replenish back to In Stock. | Action: Reduce stock below threshold, then to 0, then replenish via goods receipt. | Badges transition accurately: In Stock -> Low Stock -> Out of Stock -> In Stock. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid product saves with shelf location and can be archived/restored; missing required fields are blocked. | Action: Add product with Shelf A-01 -> Archive -> Restore; Test blank shelf location. | Archive/restore moves item between Active and Archive tabs; blank required fields block save. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Quantity <= unmilled, unit cost > 0, future expiry, and shelf location must succeed; invalid inputs or Warehouse Encoder access must be blocked. | Unmilled: 500 kg; Test A: Convert 300 kg valid; Test B: Convert 600 kg or past expiry; Test C: Warehouse Encoder calls endpoint. | Test A deducts 300 kg unmilled and adds 300 kg active; Test B fails validation; Test C returns 403. |

---

### User Story (9.3): Farmer Inventory & Farm Management

As a Farmer, I want to register and manage my farm profiles with map coordinates, track crop lifecycles (planting, updates, harvest yield, or failed crops) with an activity log, and manage my palay/rice inventory with archive/restore and sorting, so that my farm production and sellable stock are accurately maintained.

#### High-Level Requirement

The system shall provide a Farm Management module for authenticated Farmers to create and edit farm profiles with map location coordinates and Active/Inactive status, filterable by Crop Status and Farm Status, strictly isolated per Farmer.

Farmers must be able to record crop lifecycle events per farm—Record Planting, Update Crop, Record Harvest (with yield > 0 and harvest date >= planting date), and Record Failed Crop (with mandatory failure reason)—and review all events in a chronological Farm Activity timeline.

The system shall provide a Farmer Inventory module with Active Stock / Archive tabs, stock-level indicators (In Stock, Low Stock, Out of Stock), sorting (Newest, Stock Highest/Lowest), and CRUD modals validating variety, grade, moisture, quantity (>= 0), and price (> 0).

#### High-Level Scenario

A Farmer registers a 2-hectare farm lot using the map location picker, records planting of Dinorado palay, logs harvest yield after 110 days, reviews the Farm Activity timeline, and lists the harvested palay in Farmer Inventory with grade, moisture level, and price ready for bidding or POS sales.

> **[Insert UI Screenshot Here]**  
> *Figure 9.5: Farmer Farm Management, Crop Lifecycle & Inventory Screen*

```mermaid
flowchart TD
  Start([Start]) --> Farm[Register / Edit Farm Profile with Map Coordinates]
  Farm --> Crop[Record Planting -> Update -> Harvest or Failed Crop]
  Crop --> Log[View Chronological Farm Activity Log]
  Crop --> Inv[Manage Palay/Rice Inventory: Add / Edit / Archive / Sort]
  Inv --> End([Ready for Bidding 6.2 & POS 10.1])
```
*Figure 9.6: Farmer Inventory & Farm Management Flowchart*

**Acceptance Criteria 1**

The system shall allow Farmers to create, edit, and filter farm profiles with validated coordinates and owner isolation.

**Acceptance Criteria 2**

The system shall enforce valid crop lifecycle dates, harvest yield, and mandatory failure reasons while logging all actions chronologically.

**Acceptance Criteria 3**

The system shall support Farmer palay/rice inventory CRUD, sorting, stock-level badges, and Active/Archive tabs.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid farm profile with map coordinates must save and filter by Crop/Farm status; missing coordinates or cross-farmer edits must be blocked. | Action: Create farm with map pin; filter by Active; Farmer B tries editing Farmer A's farm. | Farm saves and filters accurately; cross-farmer edit returns 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Planting -> Harvest (date >= planting, yield > 0) or Failed Crop (mandatory reason) must persist and appear in Farm Activity log. | Test A: Harvest date earlier than planting; Test B: Failed crop with blank reason; Test C: Valid harvest. | Tests A & B are blocked; Test C saves and appears in chronological activity timeline. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid inventory item saves with badges and supports sorting/archiving/restoring; negative qty or price <= 0 is blocked. | Action: Add valid item -> sort Stock Highest -> Archive -> Restore; Test price = 0. | Valid operations succeed cleanly; invalid price/qty displays validation errors. |

---

### User Story (9.4): Farmer Miller Orders

As a Farmer, I want to view and sort incoming procurement orders from Millers and accept or reject them with a mandatory reason, so that Millers know promptly whether I can fulfill their orders.

#### High-Level Requirement

The system shall display incoming approved Miller orders addressed strictly to the logged-in Farmer, supporting sorting by Newest, Oldest, and Quantity and opening full order specifications in a detail modal.

Farmers must be able to Accept an incoming order or Reject it with a mandatory non-empty reason, reusing the shared fulfiller acceptance/decline service (3.3).

The system must block blank rejection reasons, prevent duplicate decisions on already accepted/rejected orders, and isolate orders per Farmer.

#### High-Level Scenario

A Farmer opens Miller Orders, sorts incoming orders by Quantity, inspects a Miller's order for 400 kg palay, and accepts it. For another order exceeding remaining harvest stock, the Farmer clicks Reject and enters a mandatory reason visible to the Miller.

> **[Insert UI Screenshot Here]**  
> *Figure 9.7: Farmer Incoming Miller Orders Screen*

```mermaid
flowchart TD
  Start([Start]) --> List[View & Sort Incoming Miller Orders]
  List --> Detail[Inspect Order Detail Modal]
  Detail --> Decision{Accept or Reject?}
  Decision -- Accept --> Acc[Set Accepted via Shared Service 3.3]
  Decision -- Reject --> Reason{Rejection Reason Entered?}
  Reason -- No --> Block[Block Rejection]
  Reason -- Yes --> Rej[Set Declined & Store Reason]
  Acc --> End([End])
  Rej --> End
```
*Figure 9.8: Farmer Miller Orders Flowchart*

**Acceptance Criteria 1**

The system shall list only incoming Miller orders addressed to the logged-in Farmer with sorting by newest, oldest, and quantity.

**Acceptance Criteria 2**

Accepting a Pending Miller order shall update status to Accepted and prevent duplicate decisions.

**Acceptance Criteria 3**

Rejecting a Miller order shall require a non-empty reason stored and visible to the Miller.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Sorting must reorder accurately and isolate orders per Farmer. | Action: Sort by Quantity; verify Farmer B cannot view Farmer A's orders. | Orders reorder accurately and tenant isolation is strictly enforced. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Clicking Accept and confirming must set status Accepted; re-accepting/re-rejecting must be blocked. | Action: Accept Pending order, then attempt to reject the same order. | Status updates to Accepted and subsequent decision attempts are blocked. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Blank rejection reason must be blocked; valid reason must save and update status. | Test A: Blank reason; Test B: Reason 'Insufficient harvest stock.' | Blank reason is blocked; valid reason persists and displays to the Miller. |

---

### User Story (9.5): FIFO / FEFO Picking, Expiry Alerts & Spoilage Tracking [Planned] *(Planned)*

As a Warehouse or Miller Encoder, Sales staff, or Manager, I want stock batches recommended in FIFO/FEFO order during fulfillment, near-expiry and expired batch alerts, and spoilage/shrinkage logging with automatic stock deduction, so that grain waste is minimized and inventory losses are auditable.

#### High-Level Requirement

The system shall sort and recommend active stock batches in First-Expired, First-Out (FEFO) / First-In, First-Out (FIFO) order based on expiry and receipt dates during order fulfillment, excluding expired batches from default picking recommendations and falling back to FIFO when no expiry date is set.

The system must automatically detect batches within the configured near-expiry threshold or past expiration and display Near-Expiry and Expired badges/alerts on Stock Management.

Encoders and Managers must be able to log spoiled or shrunk stock per batch with a valid quantity (> 0 and <= available batch stock) and mandatory reason, automatically deducting the logged quantity from active batch stock and recording it in spoilage history.

#### High-Level Scenario

While fulfilling an order, an Encoder sees the earliest-expiring batch recommended first under FEFO. On Stock Management, a batch within the near-expiry threshold displays an amber Near-Expiry alert. After discovering 15 kg of water-damaged rice, the Encoder logs a spoilage entry with reason, automatically deducting 15 kg from that batch.

> **[Insert UI Screenshot Here]**  
> *Figure 9.9: FIFO/FEFO Picking, Expiry Alerts & Spoilage Log Screen [Planned]*

```mermaid
flowchart TD
  Start([Start]) --> Eval[Evaluate Batch Expiry & Receipt Dates]
  Eval --> Pick[Recommend Batches in FEFO / FIFO Order]
  Eval --> Alert[Display Near-Expiry / Expired Alerts]
  Alert --> Spoil[Log Spoilage/Shrinkage Qty <= Batch Stock + Reason]
  Spoil --> Deduct[Deduct from Batch Stock & Record History]
  Pick --> End([End])
  Deduct --> End
```
*Figure 9.10: FIFO/FEFO Picking, Expiry Alerts & Spoilage Flowchart [Planned]*

**Acceptance Criteria 1**

The system shall recommend stock batches in FEFO/FIFO order and exclude expired batches from default picking.

**Acceptance Criteria 2**

The system shall display Near-Expiry and Expired badges/alerts based on configured expiry thresholds.

**Acceptance Criteria 3**

Logging spoilage/shrinkage shall require a valid quantity (<= available batch stock) and mandatory reason, deducting from batch stock.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Active batches with different expiry/receipt dates must sort earliest-expiry first; expired batches must be flagged and excluded. | Batch A (expires in 10 days), Batch B (expires in 40 days), Batch C (expired yesterday). | Batch A is recommended first, Batch B second, and Batch C is flagged Expired and excluded. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Batches within threshold must show Near-Expiry; past-expiry batches must show Expired; healthy batches show no alert. | Batches at +5 days, -2 days, and +90 days from today. | Badges accurately reflect Near-Expiry, Expired, and normal states. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid spoilage log must deduct from batch stock and appear in history; quantity above stock or blank reason must be blocked. | Batch stock: 100 kg; Test A: Log 15 kg 'Water damage'; Test B: Log 150 kg or blank reason. | Test A deducts batch to 85 kg and logs history; Test B is blocked with validation errors. |

---

### User Story (9.6): Storage Environmental Monitoring [Planned] *(Planned)*

As a Warehouse Manager or Warehouse Encoder, I want to log and chart warehouse storage temperature and humidity with out-of-range alerts and record pest inspections and fumigation schedules, so that stored grain stays protected from mold and pests.

#### High-Level Requirement

The system shall provide a Temperature & Humidity Monitoring log form and chart for Warehouse Managers and Encoders, validating numeric ranges (e.g., humidity 0–100%) and automatically flagging out-of-range alerts when readings exceed safe grain storage thresholds.

The system shall provide a Pest & Fumigation Logging CRUD table strictly for Warehouse Managers requiring inspection/treatment date and notes, with optional next-scheduled date reminders.

Unauthorized roles must be denied access to environmental monitoring and fumigation management endpoints.

#### High-Level Scenario

A Warehouse Encoder records daily storage temperature (27°C) and relative humidity (78%), triggering an out-of-range humidity alert on the monitoring chart. The Warehouse Manager reviews the alert and logs a scheduled fumigation treatment with notes and a next-inspection reminder date.

> **[Insert UI Screenshot Here]**  
> *Figure 9.11: Storage Temperature, Humidity & Fumigation Log Screen [Planned]*

```mermaid
flowchart TD
  Start([Start]) --> Type{Temp/Humidity or Pest/Fumigation?}
  Type -- Temp/Humidity --> Read[Enter Numeric Temp & Humidity]
  Read --> Bounds{Within Physical Bounds?}
  Bounds -- No --> Err[Block Invalid Reading]
  Bounds -- Yes --> Threshold[Save Reading, Plot Chart & Flag Out-of-Range Alerts]
  Type -- Pest/Fumigation --> Pest[Manager Logs Date, Treatment, Notes & Next Reminder]
  Threshold --> End([End])
  Pest --> End
```
*Figure 9.12: Storage Environmental Monitoring Flowchart [Planned]*

**Acceptance Criteria 1**

The system shall validate numeric temperature/humidity readings, store them with timestamps, and update monitoring charts.

**Acceptance Criteria 2**

Readings outside safe grain storage thresholds shall trigger visible out-of-range alerts.

**Acceptance Criteria 3**

Warehouse Managers shall be able to log pest inspections and fumigation schedules with mandatory date and notes.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid numeric readings must save and plot; non-numeric or out-of-bounds values (e.g., humidity > 100%) must be blocked. | Valid: 26°C, 60% RH; Invalid: humidity 120% or 'warm'. | Valid reading plots on chart; invalid reading shows validation error. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Logging temperature or humidity outside safe bounds must flag an alert on the log and chart. | Reading: 38°C, 85% RH. | Out-of-range warning badge/alert displays prominently. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid pest/fumigation log saves with optional next-schedule reminder; blank date/notes or non-Manager access is blocked. | Test A: Valid log with next date; Test B: Blank notes; Test C: Driver calls endpoint. | Test A saves with reminder; Test B fails validation; Test C returns 403 Forbidden. |

---

### User Story (9.7): Retailer Inventory Management

As a Retailer, I want to view, search, filter, and manage my store's rice inventory with automatic stock updates from delivered online orders and walk-in POS sales, so that my retail stock levels stay accurate.

#### High-Level Requirement

The system shall provide a Retailer Inventory page scoped strictly to the authenticated Retailer's store, supporting product search, stock-level filters, and product detail management.

The system must automatically synchronize Retailer inventory quantities when the Retailer's online purchase orders are delivered (10.5) and when walk-in POS sales are completed (10.1).

Manual updates to store product details must validate non-negative prices and quantities and prevent cross-retailer data access.

#### High-Level Scenario

A Retailer receives a delivered online order of 100 kg Dinorado rice, sees their store inventory automatically increment by 100 kg, sells 10 kg through POS, and verifies their Retailer Inventory immediately reflects 90 kg remaining.

> **[Insert UI Screenshot Here]**  
> *Figure 9.13: Retailer Store Inventory Management Screen*

```mermaid
flowchart TD
  Start([Start]) --> View[View & Filter Store Inventory]
  View --> Sync1[Online Order Delivered 10.5 -> Increment Stock]
  View --> Sync2[POS Sale Completed 10.1 -> Deduct Stock]
  View --> Edit[Update Store Product Details]
  Edit --> Valid{Qty & Price Valid?}
  Valid -- No --> Err[Show Validation Error]
  Valid -- Yes --> Save[Persist Changes]
  Sync1 --> End([End])
  Sync2 --> End
  Save --> End
```
*Figure 9.14: Retailer Inventory Management Flowchart*

**Acceptance Criteria 1**

The system shall display, search, and filter store rice inventory strictly isolated to the logged-in Retailer.

**Acceptance Criteria 2**

Retailer inventory shall automatically increment upon online order delivery and decrement upon POS checkout.

**Acceptance Criteria 3**

Updating retailer product details shall block negative prices or quantities.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Retailer must view/filter only their own store inventory; cross-retailer queries must be denied. | Action: Retailer A filters by Low Stock; Retailer B queries Retailer A's inventory ID. | Retailer A sees matching store items; Retailer B receives 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Delivered order (+100 kg) and POS sale (-10 kg) must update store quantity accurately. | Starting stock: 50 kg -> Deliver +100 kg -> Sell -10 kg. | Inventory updates to 150 kg then 140 kg accurately. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Entering negative price or quantity must block saving with validation errors. | Price: -50; Quantity: -5. | System blocks save and displays field-level validation errors. |

---

## Sprint 10: Sales, POS & Online Ordering

### User Story (10.1): Point of Sale

As a Warehouse Sales staff, Miller Sales staff, Retailer, or Farmer, I want to add available products to a POS cart, compute totals and change automatically, complete checkout with automatic stock deduction, and generate a printable receipt, so that walk-in sales are fast and inventory stays accurate.

#### High-Level Requirement

The system shall provide a Point of Sale product grid and cart for authenticated Warehouse Sales, Miller Sales, Retailers, and Farmers, computing line subtotals, grand total, and change due in real time while blocking quantities exceeding available stock and payments tendered below the grand total.

Confirming checkout on a non-empty valid cart must persist the completed sale, automatically deduct sold quantities from the seller's inventory (9.2 / 9.3 / 9.7), and render a printable sales receipt with itemized totals and transaction reference.

The system must prevent empty-cart checkout and safely abort checkout if concurrent stock depletion makes requested quantities unavailable.

#### High-Level Scenario

A Warehouse Sales clerk selects 5 sacks of Dinorado rice in POS, enters ₱12,000 tendered against an ₱11,250 total, sees ₱750 change computed automatically, and completes checkout. The system records the sale, deducts 5 sacks from warehouse stock, and displays a printable receipt.

> **[Insert UI Screenshot Here]**  
> *Figure 10.1: Point of Sale (POS) Checkout & Receipt Screen*

```mermaid
flowchart TD
  Start([Start]) --> Add[Add Available Products to POS Cart]
  Add --> Calc[Compute Subtotal, Total & Change]
  Calc --> Valid{Qty <= Stock & Tender >= Total?}
  Valid -- No --> Err[Block & Show Validation Error]
  Valid -- Yes --> Save[Save Sale & Deduct Inventory 9.2/9.3/9.7]
  Save --> Receipt[Display & Print Sales Receipt]
  Receipt --> End([End])
```
*Figure 10.2: Point of Sale Flowchart*

**Acceptance Criteria 1**

The system shall compute POS cart subtotals, grand total, and change accurately while blocking over-stock quantities and insufficient payments.

**Acceptance Criteria 2**

Completing POS checkout shall record the sale, deduct sold stock from inventory, and display a printable receipt.

**Acceptance Criteria 3**

The system shall prevent empty-cart checkout and handle concurrent stock depletion without allowing negative inventory.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Adding quantity above available stock or tendering less than grand total must be blocked. | Stock: 10 sacks; Test A: Add 15 sacks; Test B: Total ₱1,000, Tender ₱500. | Both invalid actions are blocked with clear validation errors. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid checkout must save the sale, decrement seller inventory, and generate a printable receipt. | Action: Checkout 5 sacks (stock 20) with valid tender. | Sale is recorded, inventory updates to 15 sacks, and receipt displays itemized totals. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Empty cart checkout must be disabled; concurrent stock shortage at submit must abort cleanly. | Test A: Click Checkout with empty cart; Test B: Stock drops below cart qty before submit. | Empty checkout is blocked; concurrent shortage aborts without negative stock. |

---

### User Story (10.2): Warehouse Marketplace Browsing

As a Retailer, I want to search and filter warehouse rice products by variety, grade, and packaging and add products to a persistent shopping cart within available stock limits, so that I can prepare online restock orders conveniently.

#### High-Level Requirement

The system shall provide a Warehouse Marketplace product grid for authenticated Retailers supporting keyword search and filtering by rice variety, grade, and packaging, with an empty state when no listings match.

Retailers must be able to add in-stock products to a persistent cart drawer and adjust item quantities while blocking quantities exceeding available warehouse stock or <= 0.

Cart items must persist across sessions so Retailers retain their cart after logging out and back in.

#### High-Level Scenario

A Retailer opens the Warehouse Marketplace, filters for Grade A Dinorado 25kg sacks, adds 10 sacks to their cart drawer, adjusts quantity to 12 within available stock, logs out, and finds the 12 sacks still in their cart upon returning.

> **[Insert UI Screenshot Here]**  
> *Figure 10.3: Retailer Warehouse Marketplace & Cart Drawer Screen*

```mermaid
flowchart TD
  Start([Start]) --> Search[Search & Filter by Variety, Grade, Packaging]
  Search --> Add[Add Product / Edit Qty in Cart Drawer]
  Add --> Cap{0 < Qty <= Available Stock?}
  Cap -- No --> Err[Block & Show Max Available Stock]
  Cap -- Yes --> Persist[Persist Cart Items Across Sessions]
  Persist --> End([Ready for Checkout 10.3])
```
*Figure 10.4: Warehouse Marketplace Browsing Flowchart*

**Acceptance Criteria 1**

The system shall allow Retailers to search and filter warehouse rice listings by variety, grade, and packaging with empty-state support.

**Acceptance Criteria 2**

The system shall validate cart quantities against available warehouse stock and persist cart contents across sessions.

**Acceptance Criteria 3**

The system shall restrict marketplace cart actions to authenticated Retailer accounts.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Filters must display only matching in-stock listings; unmatched filters must show an empty state. | Filter: Variety = Dinorado, Packaging = 25kg; then unmatched keyword. | Matching listings display accurately; unmatched search shows empty state with clear-filters option. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Entering quantity above available stock must be blocked; valid cart items must persist after re-login. | Stock: 20; Test A: Set qty 25; Test B: Set qty 10 -> Logout -> Login. | Qty 25 is blocked; qty 10 remains in cart after re-login. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Non-Retailer roles attempting to manipulate Retailer cart endpoints must be denied. | Action: Driver calls Retailer cart API. | System returns 403 Forbidden. |

---

### User Story (10.3): Retailer Checkout & Purchase

As a Retailer, I want to place an online order from my cart by selecting a payment method and delivery address and view my placed orders in My Purchases, so that I can replenish my store inventory online.

#### High-Level Requirement

The system shall provide a Retailer Checkout page that converts a non-empty cart (10.2) into a Pending online order once a valid payment method and delivery address are selected, clearing the cart and showing confirmation.

Checkout must block empty carts, missing payment method or delivery address, and concurrent stock depletion detected at submission time.

The system shall provide a My Purchases list and order detail view isolated strictly to the logged-in Retailer displaying order ID, date, items, payment method, delivery address, total, and current status.

#### High-Level Scenario

A Retailer proceeds from their cart to Checkout, selects COD and confirms their store delivery address, and clicks Place Order. The system validates stock, creates the order in Pending status, clears the cart, and displays it in My Purchases.

> **[Insert UI Screenshot Here]**  
> *Figure 10.5: Retailer Checkout & My Purchases Screen*

```mermaid
flowchart TD
  Start([Cart Non-Empty]) --> Form[Select Payment Method & Delivery Address]
  Form --> Valid{Address, Payment & Stock Valid?}
  Valid -- No --> Err[Block Checkout & Show Error]
  Valid -- Yes --> Order[Create Pending Online Order & Clear Cart]
  Order --> Hist[Display Order in My Purchases]
  Hist --> End([End])
```
*Figure 10.6: Retailer Checkout & Purchase Flowchart*

**Acceptance Criteria 1**

The system shall block checkout on empty carts, missing delivery address/payment method, or insufficient stock at submit.

**Acceptance Criteria 2**

Valid checkout shall create a Pending online order, clear the cart, and display confirmation.

**Acceptance Criteria 3**

My Purchases shall display all placed orders and details isolated strictly to the logged-in Retailer.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Submitting checkout with empty cart or missing address/payment method must be blocked. | Action: Submit checkout with blank delivery address or empty cart. | System blocks order placement and displays field-level validation errors. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid checkout must create a Pending order and empty the Retailer's cart. | Non-empty cart + valid payment method + valid store address -> Place Order. | Order is created in Pending status, cart is cleared, and confirmation appears. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Retailer must view only their own orders and details; accessing another Retailer's order ID must return 403. | Action: Retailer A opens My Purchases; Retailer B requests Retailer A's order ID. | Retailer A views full order details; Retailer B receives 403 Forbidden. |

---

### User Story (10.4): Manage Online Orders

As a Warehouse Sales or Miller Sales staff, I want to review incoming retailer online orders, accept or decline them with a mandatory decline reason, and automatically route accepted orders to Logistics Scheduling, so that online purchases are fulfilled promptly.

#### High-Level Requirement

The system shall provide a sortable Online Orders table and detail view strictly for Warehouse Sales and Miller Sales displaying incoming retailer orders addressed to their facility.

Sales staff must be able to Accept a Pending order (transitioning status to Accepted and automatically creating a pending delivery record in Logistics Scheduling 3.4) or Decline it with a mandatory non-empty reason visible to the Retailer (creating no delivery record).

The system must block blank decline reasons, prevent duplicate accept/decline transitions on already decided orders, and deny unauthorized non-Sales roles.

#### High-Level Scenario

A Warehouse Sales clerk opens Online Orders, inspects a Pending order from a local Retailer, verifies stock availability, and clicks Accept. The order status updates to Accepted and automatically appears in Logistics Scheduling for driver assignment.

> **[Insert UI Screenshot Here]**  
> *Figure 10.7: Sales Manage Online Orders Queue Screen*

```mermaid
flowchart TD
  Start([Start]) --> Queue[Review Incoming Retailer Orders]
  Queue --> Decision{Accept or Decline?}
  Decision -- Accept --> Acc[Set Accepted & Auto-Create Pending Delivery 3.4]
  Decision -- Decline --> Reason{Decline Reason Entered?}
  Reason -- No --> Block[Block Decline]
  Reason -- Yes --> Dec[Set Declined & Store Reason; No Delivery Created]
  Acc --> End([End])
  Dec --> End
```
*Figure 10.8: Manage Online Orders Flowchart*

**Acceptance Criteria 1**

The system shall display incoming retailer online orders scoped to the Sales staff's facility with sorting and detail views.

**Acceptance Criteria 2**

Accepting a Pending online order shall transition status to Accepted and automatically route a pending delivery to Logistics Scheduling.

**Acceptance Criteria 3**

Declining an order shall require a non-empty reason, notify/update the Retailer view, and never create a Logistics delivery.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Sales staff must view and sort facility orders; non-Sales unauthorized roles must get 403 Forbidden. | Action: Warehouse Sales opens Online Orders and sorts by date; Driver calls endpoint. | Orders sort and open details cleanly; Driver gets 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Accepting a Pending order must create a pending delivery in Logistics Scheduling and prevent duplicate acceptance. | Action: Click Accept on Pending order -> check Logistics Scheduling queue. | Order status is Accepted and linked pending delivery appears in Logistics Scheduling. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Blank decline reason must be blocked; valid reason must set Declined without creating a delivery. | Test A: Blank reason; Test B: Reason 'Item out of stock.' | Blank reason is blocked; valid decline updates Retailer view and skips Logistics. |

---

### User Story (10.5): Retailer Order Tracking

As a Retailer, I want to track my online order's status timeline from Pending to Delivered synchronized with delivery updates and submit a 1-to-5 star rating with comment and optional photo after delivery, so that I know when my stock arrives and can review supplier quality.

#### High-Level Requirement

The system shall provide an Order Tracking timeline combining order and delivery statuses (Pending, Accepted, Scheduled, In Transit, Delivered) with timestamps, strictly isolated to the owning Retailer.

Once an online order reaches Delivered status and has not yet been rated, the Retailer must be able to submit a 1-to-5 star rating, optional text comment, and optional valid photo attachment linked to the order and surfaced in Manager Performance Monitoring (12.5).

The system must block star ratings outside 1–5, invalid/oversized photo attachments, rating undelivered orders, and submitting duplicate ratings for the same order.

#### High-Level Scenario

A Retailer tracks their online order timeline as it moves from Accepted to In Transit and Delivered. Once Delivered, the Retailer clicks Rate Order, selects 5 stars, writes a short quality comment with a photo of the sacks, and submits—making the review visible in the Warehouse Manager's Performance Monitoring.

> **[Insert UI Screenshot Here]**  
> *Figure 10.9: Retailer Order Tracking Timeline & Rating Modal Screen*

```mermaid
flowchart TD
  Start([Order Placed]) --> Track[View Synced Timeline: Pending -> In Transit -> Delivered]
  Track --> Deliv{Order Delivered & Unrated?}
  Deliv -- No --> Disable[Rating Disabled]
  Deliv -- Yes --> Rate[Submit 1-5 Star Rating, Comment & Optional Photo]
  Rate --> Valid{Rating 1-5 & Attachment Valid?}
  Valid -- No --> Rate
  Valid -- Yes --> Save[Save Rating & Surface in Performance Monitoring 12.5]
  Save --> End([End])
  Disable --> End
```
*Figure 10.10: Retailer Order Tracking & Rating Flowchart*

**Acceptance Criteria 1**

The system shall display an accurate, owner-isolated order status timeline synchronized with Logistics delivery updates.

**Acceptance Criteria 2**

The system shall allow Retailers to submit a 1–5 star rating, comment, and optional valid photo on Delivered unrated orders.

**Acceptance Criteria 3**

The system shall block out-of-range ratings, invalid attachments, pre-delivery ratings, and duplicate ratings.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Delivery status changes (In Transit / Delivered) must reflect accurately on the Retailer's timeline; other Retailers must be blocked. | Action: Driver marks order In Transit -> Delivered; Retailer A refreshes; Retailer B requests order. | Retailer A sees updated timeline with timestamps; Retailer B gets 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid 1–5 star rating with valid photo must save and appear in Manager Performance Monitoring (12.5). | Rating: 5 stars; Comment: 'Clean sacks, fast delivery'; Photo: valid JPG. | Rating saves cleanly and displays in Manager ratings view. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Rating an In Transit order, submitting 0/6 stars, or rating a second time must be blocked. | Test A: Order In Transit; Test B: 0 stars; Test C: Already rated order. | All invalid rating attempts are blocked with clear validation/state messages. |

---

### User Story (10.6): Retailer Product Returns

As a Retailer, I want to file a product return request for damaged or incorrect delivered items with a mandatory reason and photographic evidence, so that defective deliveries are formally documented for return handling.

#### High-Level Requirement

The system shall allow authenticated Retailers to file return requests on Delivered online orders (disabling return filing on undelivered orders), reusing the shared return and photo storage service (4.1).

Filing a return must require a valid return quantity (> 0 and <= ordered quantity), a non-empty reason, and at least one valid photo attachment within allowed image formats and size limits.

Submitted return requests must appear in the Retailer's Returns list with status tracking and strict retailer isolation.

#### High-Level Scenario

After receiving a delivered online order with two torn sacks, a Retailer opens Returns, selects the delivered order, enters return quantity 2 sacks, types the defect reason, uploads a photo of the torn sacks, and submits the return request.

> **[Insert UI Screenshot Here]**  
> *Figure 10.11: Retailer Product Return Request Screen*

```mermaid
flowchart TD
  Start([Delivered Online Order]) --> Form[Select Item, Qty <= Ordered, Reason & >= 1 Photo]
  Form --> Valid{Order Delivered, Qty Valid, Reason & Photo Provided?}
  Valid -- No --> Err[Block & Show Validation Errors]
  Valid -- Yes --> Save[Create Retailer Return Request via Shared Storage 4.1]
  Save --> End([Listed in Retailer Returns])
```
*Figure 10.12: Retailer Product Returns Flowchart*

**Acceptance Criteria 1**

The system shall allow filing product returns only on Delivered orders owned by the logged-in Retailer.

**Acceptance Criteria 2**

Filing a retailer return shall validate return quantity (<= ordered), mandatory reason, and at least one valid photo.

**Acceptance Criteria 3**

Valid return submissions shall persist and display in the Retailer's Returns list.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Undelivered orders must disable filing a return; Delivered orders must open the return form. | Test A: Order in In Transit status; Test B: Order in Delivered status. | In Transit disables return filing; Delivered enables the return form. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Missing reason, zero photos, invalid file type, or quantity above ordered must be blocked. | Ordered: 5 sacks; Test A: Return 6 sacks; Test B: Blank reason; Test C: 0 photos. | All invalid submissions are blocked with field-level validation messages. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Submitting a valid return with reason and photo must create the record and list it. | Qty: 2 sacks; Reason: 'Torn sacks'; Photo: torn.jpg (1.5 MB). | Return record is created and appears in Retailer Returns list. |

---

### User Story (10.7): Sales History

As a Warehouse/Miller Sales staff, Manager, Retailer, or Farmer, I want to view, filter (by date range and sale type), and export (CSV/PDF) my completed POS sales, online sales, and transaction history, so that I can reconcile revenue and share financial records.

#### High-Level Requirement

The system shall provide a Sales / Transaction History table scoped strictly to the authenticated user's role and facility (covering POS sales, online sales, and Farmer transaction history), displaying transaction ID, date, sale type, items, and total amount.

Users must be able to filter history by date range (blocking start date > end date) and sale type.

Users must be able to export the currently filtered sales history as CSV or PDF, disabling export or alerting cleanly when zero records match.

#### High-Level Scenario

A Warehouse Manager opens Sales History, filters for the past month's Online Sales, reviews the matching completed orders, and clicks Export CSV to download a clean spreadsheet for monthly accounting.

> **[Insert UI Screenshot Here]**  
> *Figure 10.13: Sales & Transaction History Table and Export Screen*

```mermaid
flowchart TD
  Start([Start]) --> View[Load Scoped Completed Sales & Transactions]
  View --> Filter[Filter by Date Range & Sale Type]
  Filter --> Range{Start Date <= End Date?}
  Range -- No --> Err[Show Date Range Error]
  Range -- Yes --> Show[Display Matching Records]
  Show --> Export{Export CSV / PDF?}
  Export -- Yes --> HasRows{Records > 0?}
  HasRows -- No --> Empty[Alert No Records to Export]
  HasRows -- Yes --> Down[Download Filtered CSV / PDF]
  Down --> End([End])
```
*Figure 10.14: Sales History & Export Flowchart*

**Acceptance Criteria 1**

The system shall display role-scoped completed POS sales, online sales, and Farmer transaction history with date and type filters.

**Acceptance Criteria 2**

The system shall export filtered sales history cleanly to CSV or PDF and handle empty datasets gracefully.

**Acceptance Criteria 3**

Sales history endpoints shall strictly enforce role and organization isolation.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Filtering by valid date range and sale type must display matching scoped records; start > end date must be blocked. | Test A: Valid range + POS filter; Test B: Start date after end date. | Test A shows matching POS sales; Test B shows validation error. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Exporting filtered records must download a valid CSV/PDF containing only filtered rows; zero-row export must alert cleanly. | Test A: Export 10 filtered rows; Test B: Export filter with 0 matches. | Test A downloads valid file with 10 rows; Test B disables export or alerts 'No records to export'. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Users must never see transactions belonging to another organization, branch, or farmer. | Action: Farmer A queries Sales/Transaction History API. | Only Farmer A's own transactions are returned. |

---

## Sprint 11: Driver Operations & Live Tracking

### User Story (11.1): Driver Duty Management

As a Warehouse Driver or Miller Driver, I want to view my assigned deliveries (standard and return) with full duty details and update delivery statuses sequentially from my duties screen, so that I can execute my daily routes and keep dispatch updated.

#### High-Level Requirement

The system shall provide a My Duties list and duty detail view strictly for authenticated Warehouse and Miller Drivers, displaying only deliveries assigned to the logged-in Driver (including Standard and Return deliveries) with order reference, destination, scheduled date, vehicle, and status.

Drivers must be able to update assigned delivery statuses sequentially (Scheduled -> In Transit -> Delivered) directly from their duties using the shared delivery status service (3.4), requiring POD upload for Return deliveries (4.3).

Consistent with WBS Section 5, there is no separate 'Accept Duty' step—assigned deliveries appear immediately in Scheduled status, and cross-driver access is blocked.

#### High-Level Scenario

A Warehouse Driver opens My Duties, reviews two assigned deliveries for the day, opens the first duty to check the destination and load details, taps Mark In Transit when departing, and marks it Delivered upon arrival.

> **[Insert UI Screenshot Here]**  
> *Figure 11.1: Driver My Duties & Status Update Screen*

```mermaid
flowchart TD
  Start([Start]) --> Duties[View Assigned Deliveries in My Duties]
  Duties --> Detail[Open Duty Detail: Destination, Cargo & Vehicle]
  Detail --> Transit[Mark In Transit via Shared Service 3.4]
  Transit --> Deliv[Mark Delivered + POD if Return 4.3]
  Deliv --> End([End])
```
*Figure 11.2: Driver Duty Management Flowchart*

**Acceptance Criteria 1**

The system shall display only deliveries assigned to the authenticated Driver with complete duty details and empty-state support.

**Acceptance Criteria 2**

Drivers shall be able to update assigned delivery statuses sequentially (Scheduled -> In Transit -> Delivered) via the shared delivery status service.

**Acceptance Criteria 3**

Return deliveries completed from Driver Duties shall enforce mandatory POD upload.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Driver must see only own assigned duties; accessing another Driver's duty must return 403 Forbidden. | Action: Driver A opens My Duties; Driver B requests Driver A's duty ID. | Driver A views own duties accurately; Driver B receives 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Sequential status updates must succeed with timestamps; out-of-order transitions must be blocked. | Test A: Scheduled -> In Transit -> Delivered; Test B: Scheduled -> Delivered directly. | Test A updates status and timestamps; Test B is blocked. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Attempting to mark a Return duty Delivered without POD must be blocked. | Action: Driver taps Mark Delivered on an In Transit Return duty without uploading POD. | System blocks completion and prompts for POD upload. |

---

### User Story (11.2): Live Delivery Tracking

As a Driver, Logistics Coordinator, or authorized Receiver, I want Drivers to broadcast real-time GPS coordinates during active In Transit deliveries and authorized viewers to monitor the live marker and route on a map, so that shipment progress is transparent.

#### High-Level Requirement

During an active In Transit delivery, the Driver's interface must capture device geolocation and periodically transmit GPS coordinates to the backend, automatically stopping transmission when the delivery is marked Delivered.

If the Driver denies device location permission or GPS is unavailable, the UI must display a clear permission/hardware error and recovery instructions without crashing.

Authorized Logistics Coordinators and Receivers (strictly scoped to their own delivery/facility) must be able to monitor the driver's live marker and route on a map, with a last-known-location or 'Location unavailable' fallback if signal drops.

#### High-Level Scenario

Once a Driver marks a delivery In Transit and grants GPS permission, their device streams coordinates to GrainRise. Both the Logistics Coordinator and the receiving Retailer open the live tracking map to watch the delivery marker move along the route until arrival.

> **[Insert UI Screenshot Here]**  
> *Figure 11.3: Live Delivery GPS Tracking Map Screen*

```mermaid
flowchart TD
  Start([Delivery In Transit]) --> Perm{GPS Permission Granted?}
  Perm -- No --> Prompt[Show Permission Error & Instructions]
  Perm -- Yes --> Stream[Ingest Live GPS Coordinates]
  Stream --> Map[Authorized Logistics / Receiver Monitors Live Map]
  Map --> Done{Marked Delivered?}
  Done -- No --> Stream
  Done -- Yes --> Stop[Stop GPS Transmission]
  Stop --> End([End])
```
*Figure 11.4: Live Delivery Tracking Flowchart*

**Acceptance Criteria 1**

The system shall capture and ingest Driver GPS coordinates during active In Transit deliveries and stop upon delivery completion.

**Acceptance Criteria 2**

Denied location permission or lost signal shall be handled gracefully with clear user messages.

**Acceptance Criteria 3**

Live tracking maps shall enforce viewer authorization strictly per delivery/organization.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Active In Transit delivery with GPS permission must stream coordinates and stop once Delivered. | Action: Start In Transit with GPS granted -> complete delivery. | Coordinates ingest while In Transit and stop automatically when marked Delivered. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Denying GPS permission must show a clear notice without crashing; signal loss on viewer map must show fallback. | Test A: Deny browser/device GPS; Test B: Open map with no fresh coordinates. | Clear permission notice on driver side; last-known/unavailable fallback on viewer map. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Unauthorized Receiver requesting another customer's live tracking feed must receive 403 Forbidden. | Action: Retailer B queries live location for Retailer A's delivery. | System returns 403 Forbidden. |

---

### User Story (11.3): Load Utilization Monitoring

As a Logistics Coordinator or Driver, I want to see the automatically computed vehicle load utilization percentage (trip load divided by vehicle capacity) on duty and logistics dashboards, so that vehicles are loaded efficiently without overloading.

#### High-Level Requirement

The system shall compute vehicle load utilization per trip as (total assigned trip load / registered vehicle capacity) × 100% using fleet capacity data from Vehicle Management (8.3) and delivery loads from Logistics Scheduling (3.4).

The utilization indicator must display clearly on both the Logistics dashboard and the Driver's duty view, highlighting high/full utilization as load approaches 100%.

Trips with zero assigned load must display 0% cleanly without division or NaN errors.

#### High-Level Scenario

A Logistics Coordinator schedules 1,600 kg of rice onto a 2,000 kg capacity truck; both the Logistics dashboard and the assigned Driver's duty screen display an 80% load utilization indicator.

> **[Insert UI Screenshot Here]**  
> *Figure 11.5: Vehicle Load Utilization Monitoring Indicator Screen*

```mermaid
flowchart TD
  Start([Delivery Trip Assigned]) --> Read[Fetch Total Trip Load & Vehicle Capacity 8.3]
  Read --> Calc[Compute Utilization = Load / Capacity x 100%]
  Calc --> Display[Render Utilization Badge on Logistics & Driver Dashboards]
  Display --> High{Approaching 100%?}
  High -- Yes --> Warn[Highlight High / Full Capacity]
  High -- No --> Normal[Display Standard Utilization]
  Warn --> End([End])
  Normal --> End
```
*Figure 11.6: Load Utilization Monitoring Flowchart*

**Acceptance Criteria 1**

The system shall accurately compute load utilization percentage from total trip load and vehicle capacity.

**Acceptance Criteria 2**

High or full load utilization shall be visually highlighted on duty and logistics views.

**Acceptance Criteria 3**

Zero-load trips shall display 0% gracefully without math or rendering errors.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Assigned load divided by vehicle capacity must display exact utilization percentage. | Trip load: 1,500 kg; Vehicle capacity: 2,000 kg. | Utilization indicator displays 75% on both Logistics and Driver screens. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Load at or near 100% capacity must display a high/full-capacity visual indicator. | Trip load: 2,000 kg; Vehicle capacity: 2,000 kg. | Utilization displays 100% with high/full-capacity highlight. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Vehicle with 0 kg assigned must render 0% cleanly. | Trip load: 0 kg; Vehicle capacity: 2,000 kg. | Indicator displays 0% with no NaN or error. |

---

### User Story (11.4): Driver Payment Submission

As a Warehouse Driver or Miller Driver (and Finance Officer), I want Drivers to record COD, GCash, or Bank payment collections per delivery (with mandatory proof for digital payments) and submit them to Finance, so that delivery remittances are accurately reconciled.

#### High-Level Requirement

The system shall provide a Collection recording form for Drivers to log COD, GCash, or Bank collections per assigned delivery, validating positive amounts (> 0) and requiring a valid proof-of-payment image upload whenever GCash or Bank is selected.

Drivers must be able to submit recorded collections to Finance, transitioning status to Handled/Submitted and preventing duplicate re-submission or edits once submitted.

Finance Officers must be able to view and filter submitted driver collections by status, inspecting amounts, payment methods, and attached proofs.

#### High-Level Scenario

After delivering a COD/GCash retailer order, the Driver records the GCash payment of ₱15,000, uploads a screenshot of the GCash transfer receipt, and submits the collection to Finance. The Finance Officer sees the Handled/Submitted entry in their submissions view and verifies the proof.

> **[Insert UI Screenshot Here]**  
> *Figure 11.7: Driver Payment Collection & Finance Submissions Screen*

```mermaid
flowchart TD
  Start([Delivery Payment Collected]) --> Form[Select COD / GCash / Bank & Enter Amount > 0]
  Form --> Proof{GCash/Bank? Proof Attached?}
  Proof -- Missing --> Err[Block & Require Payment Proof]
  Proof -- Valid --> Save[Save Collection]
  Save --> Sub[Submit to Finance -> Status Handled/Submitted]
  Sub --> Fin[Visible & Filterable in Finance View]
  Fin --> End([End])
```
*Figure 11.8: Driver Payment Submission Flowchart*

**Acceptance Criteria 1**

The system shall validate positive collection amounts and require proof-of-payment attachments for GCash and Bank collections.

**Acceptance Criteria 2**

Submitting a collection to Finance shall update status to Handled/Submitted and lock against duplicate submissions.

**Acceptance Criteria 3**

Finance Officers shall view and filter submitted driver collections along with payment proofs.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Amount <= 0 or GCash/Bank without proof must be blocked; COD with valid amount or GCash with proof must save. | Test A: GCash ₱5,000 with no proof; Test B: GCash ₱5,000 with valid JPG proof; Test C: COD ₱5,000. | Test A is blocked; Tests B and C save cleanly. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Submitting a collection must update status and prevent re-submission or editing. | Action: Submit saved collection, then try editing/re-submitting it. | Status updates to Handled/Submitted and further edits/re-submissions are blocked. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Submitted collections must appear in Finance view filterable by status with viewable proofs. | Action: Finance opens Driver Payment Submissions and filters by Submitted. | Matching submissions display accurately with amount, method, and proof preview. |

---

### User Story (11.5): Driver Assigned & Fulfillment History

As a Driver or Logistics Coordinator, I want to view completed deliveries with completion timestamps and Proof of Delivery (POD) images, so that past fulfillments can be verified and audited.

#### High-Level Requirement

The system shall provide a Fulfillment History list and detail view for Drivers (scoped strictly to their own completed deliveries) and Logistics Coordinators (scoped to their facility/branch).

Selecting a completed delivery must display completion timestamps, cargo details, delivery type, and an inline Proof of Delivery viewer displaying uploaded POD images.

Unauthorized cross-driver or cross-organization access attempts must be denied with 403 Forbidden.

#### High-Level Scenario

A Logistics Coordinator opens Fulfillment History to confirm when a return delivery reached a Miller, selects the completed delivery row, and inspects the completion timestamp and uploaded Proof of Delivery photo.

> **[Insert UI Screenshot Here]**  
> *Figure 11.9: Driver & Logistics Fulfillment History with POD Viewer Screen*

```mermaid
flowchart TD
  Start([Start]) --> List[Open Scoped Completed Deliveries List]
  List --> Select[Select Completed Delivery]
  Select --> Detail[View Timestamps, Cargo Details & POD Image Viewer]
  Detail --> End([End])
```
*Figure 11.10: Driver Assigned & Fulfillment History Flowchart*

**Acceptance Criteria 1**

The system shall list completed deliveries strictly within the user's role scope (own deliveries for Driver; facility/branch for Logistics).

**Acceptance Criteria 2**

Opening a completed delivery shall display accurate completion timestamps and render uploaded Proof of Delivery images.

**Acceptance Criteria 3**

The system shall display an empty state when no completed deliveries exist.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Driver A must see only own completed deliveries; requesting Driver B's history must return 403. | Action: Driver A opens Fulfillment History and requests Driver B's delivery ID. | Own deliveries display; cross-driver request returns 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Completed delivery detail must display timestamps and open the POD viewer cleanly. | Action: Click a completed delivery that has an uploaded POD photo. | Timestamps and POD image display clearly without broken links. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. A new Driver with zero completed deliveries must see an informative empty state. | Action: Newly created Driver opens Fulfillment History. | Clean empty-state notice is displayed. |

---

### User Story (11.6): QR/Barcode Scanning & Supply-Chain Order Verification [Planned] *(Planned)*

As a Logistics Coordinator, Encoder, Driver, Procurement Officer, or Retailer, I want to generate printable unique QR/barcodes for orders and batches, scan them via standard device cameras to verify shipments and update fulfillment milestones in real time, and review the scan verification trail, so that handoffs are fast and tamper-evident.

#### High-Level Requirement

The system shall generate consistent, unique QR/barcode identifiers linked to confirmed procurement orders and batch numbers and display printable QR/barcode labels for Encoders and Logistics Coordinators.

Drivers, Procurement Officers, and Retailers must be able to scan order/batch QR/barcodes using a standard phone or laptop camera (with graceful camera-permission error handling) to validate the order and update fulfillment status in real time, rejecting invalid, mismatched, or already-verified codes.

Every successful scan must be logged with user, role, status transition, and timestamp and displayed as a chronological verification trail on order and delivery details for Logistics Coordinators and Managers.

#### High-Level Scenario

A Logistics Coordinator prints a QR label for an accepted procurement batch. At dispatch and arrival, the Driver and receiving Procurement Officer scan the label using their standard smartphone camera; the system validates the batch, updates fulfillment status in real time, and appends each timestamped scan to the order's verification trail.

> **[Insert UI Screenshot Here]**  
> *Figure 11.11: QR/Barcode Label Generation, Camera Scanner & Verification Trail Screen [Planned]*

```mermaid
flowchart TD
  Start([Order / Batch Confirmed]) --> Gen[Generate & Print Unique QR/Barcode Label]
  Gen --> Cam[Open Device Camera Scanner]
  Cam --> Valid{Valid, Unscanned & Matching Order?}
  Valid -- No --> Err[Reject Scan & Show Error]
  Valid -- Yes --> Update[Update Fulfillment Status & Log Scan Event]
  Update --> Trail[Display Verification Trail to Logistics / Manager]
  Trail --> End([End])
```
*Figure 11.12: QR/Barcode Scanning & Order Verification Flowchart [Planned]*

**Acceptance Criteria 1**

The system shall generate consistent unique printable QR/barcode labels per order/batch for authorized Encoder/Logistics roles.

**Acceptance Criteria 2**

Scanning a valid QR/barcode via standard device camera shall verify the order and update status while rejecting invalid, mismatched, or already-verified codes.

**Acceptance Criteria 3**

The system shall record and display a chronological verification trail (user, role, milestone, timestamp) scoped to authorized Logistics/Manager roles.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Generating a QR/barcode must produce a unique consistent code per order/batch and render a printable label. | Action: Open confirmed order detail twice and click Print QR Label. | Same unique QR/barcode renders consistently and prints cleanly. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid scan updates status in real time; invalid/mismatched/duplicate scans or denied camera permission show clear errors. | Test A: Valid order QR; Test B: Wrong order QR or already-scanned QR; Test C: Denied camera. | Test A updates milestone; Test B rejects scan; Test C prompts to enable camera. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Successful scans must appear in order/delivery verification history; unauthorized cross-org viewers must be blocked. | Action: Scan at dispatch and arrival -> Manager opens order detail. | Both scan events list chronologically with scanner, role, transition, and timestamp. |

---

## Sprint 12: Expenses, Reports & Performance Analytics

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

## Sprint 13: Forecasting & Decision Support

### User Story (13.1): Demand Forecasting

As a Farmer or Warehouse/Miller Encoder, I want to view predicted rice and palay demand charts generated from historical sales and receive demand-forecast suggestions inside restock requests, so that production and replenishment decisions are data-driven.

#### High-Level Requirement

The system shall train and run a scheduled demand forecasting model on historical POS (10.1) and online order (10.4) sales datasets, storing predicted demand outputs per rice variety and time horizon.

Authenticated Farmers and Warehouse/Miller Encoders must be able to view predicted demand charts on the Demand Forecasting page, with a clear 'Insufficient data for forecast' notice when historical sales are too sparse.

The demand forecast endpoint must integrate directly with Inventory Restocking Request (3.1) to populate suggested restock quantities per variety while degrading gracefully if forecast data is unavailable.

#### High-Level Scenario

A Warehouse Encoder opens Demand Forecasting to inspect predicted monthly demand for Dinorado and Jasmine rice based on historical sales. When they switch to New Restock Request (3.1) and select Dinorado, the forecast endpoint automatically suggests the recommended restock quantity.

> **[Insert UI Screenshot Here]**  
> *Figure 13.1: Demand Forecasting Chart & Restock Suggestion Screen*

```mermaid
flowchart TD
  Start([Historical Sales 10.1 / 10.4]) --> Model[Run Scheduled Demand Forecasting Model]
  Model --> Store[Store Predicted Demand per Variety]
  Store --> Chart[Display Forecast Charts to Farmer / Encoder]
  Store --> Restock[Supply Suggested Qty to Restock Form 3.1]
  Chart --> End([End])
  Restock --> End
```
*Figure 13.2: Demand Forecasting Flowchart*

**Acceptance Criteria 1**

The system shall display predicted demand charts per rice variety from historical sales and handle insufficient data gracefully.

**Acceptance Criteria 2**

The demand forecast endpoint shall supply accurate suggested restock quantities to Module 3.1 without blocking manual entry if unavailable.

**Acceptance Criteria 3**

Demand forecasting endpoints shall enforce organization and role access control.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Varieties with sufficient historical sales must plot forecast charts; sparse varieties must display an insufficient-data notice. | Test A: Dinorado (12 months sales); Test B: Brand-new variety (0 sales). | Dinorado renders forecast chart; new variety displays 'Insufficient data for forecast' cleanly. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Selecting a variety in Restock Request (3.1) must display its forecast suggestion or fall back gracefully. | Action: Select Dinorado in 3.1 with forecast available vs. forecast unavailable. | Forecast quantity displays accurately when available; manual entry remains functional on fallback. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Unauthorized roles or cross-organization forecast queries must be denied. | Action: Driver requests Warehouse demand forecast endpoint. | System returns 403 Forbidden. |

---

### User Story (13.2): Climate Forecasting

As a Farmer, I want to view localized weather forecasts for each of my registered farms and receive automated climate risk alerts, so that I can schedule planting and harvesting safely around severe weather.

#### High-Level Requirement

The system shall integrate with an external weather/climate data provider (caching responses) to display multi-day localized weather forecasts per registered farm using its stored map coordinates (9.3).

If the external climate provider is unavailable and no fresh cache exists, or if a farm lacks coordinates, the UI must display a clear fallback or location-update prompt without crashing.

The system must evaluate incoming weather forecasts against configured climate risk rules (e.g., heavy rainfall, typhoon, extreme heat) and display prominent climate risk alerts when thresholds are crossed, without showing false alerts during normal weather.

#### High-Level Scenario

A Farmer opens Climate Forecasting, selects their Nueva Ecija farm lot, and views the 7-day localized weather forecast. Because heavy typhoon rainfall is forecasted within 48 hours, the system displays a high-priority Climate Risk Alert advising protective harvest action.

> **[Insert UI Screenshot Here]**  
> *Figure 13.3: Farmer Climate Forecasting & Risk Alerts Screen*

```mermaid
flowchart TD
  Start([Start]) --> Farm[Select Registered Farm with Coordinates 9.3]
  Farm --> Fetch[Fetch External Weather API / Cache]
  Fetch --> Avail{Weather Data Available?}
  Avail -- No --> Fallback[Display Fallback / Update-Coordinates Notice]
  Avail -- Yes --> Render[Render Multi-Day Farm Weather Forecast]
  Render --> Rules{Crosses Climate Risk Rules?}
  Rules -- Yes --> Alert[Display Prominent Climate Risk Alerts]
  Rules -- No --> Normal[Display Normal Forecast]
  Alert --> End([End])
  Normal --> End
  Fallback --> End
```
*Figure 13.4: Climate Forecasting Flowchart*

**Acceptance Criteria 1**

The system shall display localized multi-day weather forecasts for farms with valid coordinates using cached external provider data.

**Acceptance Criteria 2**

The system shall handle missing farm coordinates and unavailable external weather APIs gracefully.

**Acceptance Criteria 3**

The system shall evaluate forecasts against climate risk rules and display alerts only when risk thresholds are exceeded.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Selecting a farm with valid coordinates must display its multi-day weather forecast cleanly. | Farm with valid lat/lng coordinates and reachable weather API. | Multi-day localized weather forecast renders accurately for that farm. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Missing coordinates or external API outage must display an informative fallback without crashing. | Test A: Farm without coordinates; Test B: Simulated weather API timeout. | Test A prompts to update farm location; Test B shows fallback message. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Severe weather forecasts must trigger risk alerts; normal forecasts must show zero false alerts. | Test A: Heavy rainfall/typhoon forecast; Test B: Clear mild forecast. | Test A displays Climate Risk Alert; Test B shows no risk alerts. |

---

### User Story (13.3): Price Trend & Yield Forecasting

As a Farmer, I want to view historical and forecasted rice/palay market price trends, my farm's harvest yield history and yield forecast, and a consolidated Forecast Insights summary panel, so that I can plan seasonal output and sell at optimal prices.

#### High-Level Requirement

The system shall display interactive market price trend charts for authenticated Farmers filterable by rice/palay variety and timeframe, with a clean empty state when no price data matches.

The system shall compute and chart forecasted harvest yields from the Farmer's recorded harvest history (9.3), displaying an informative notice when harvest history is insufficient for forecasting.

The system shall provide a Forecast Insights panel summarizing key takeaways across demand, climate, price, and yield forecasts, rendering available insights even if one underlying source is temporarily unavailable.

#### High-Level Scenario

A Farmer reviews Price Trend Forecasting to see Dinorado palay prices trending upward next month, checks their Yield History & Forecast chart computed from past harvests, and reads the consolidated Forecast Insights panel before scheduling their next bidding listing.

> **[Insert UI Screenshot Here]**  
> *Figure 13.5: Farmer Price Trend, Yield Forecast & Insights Screen*

```mermaid
flowchart TD
  Start([Start]) --> Price[Render Filterable Market Price Trend Chart]
  Start --> Yield[Compute Yield Forecast from Harvest History 9.3]
  Price --> Insights[Aggregate Consolidated Forecast Insights Panel]
  Yield --> Insights
  Insights --> End([End])
```
*Figure 13.6: Price Trend & Yield Forecasting Flowchart*

**Acceptance Criteria 1**

The system shall render filterable market price trend charts with empty-state handling.

**Acceptance Criteria 2**

The system shall compute and chart yield history and forecasted yield from recorded farm harvests, handling sparse history gracefully.

**Acceptance Criteria 3**

The Forecast Insights panel shall summarize available signals resiliently even if one forecast source is temporarily unavailable.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Selecting variety/timeframe must render accurate price trend charts; unmatched filter must show empty state. | Filter: Variety = Dinorado, Last 6 Months; then unmatched variety. | Price chart plots accurately; unmatched filter displays empty-state notice. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Sufficient harvest logs must display yield history + forecast; insufficient logs must show an informative notice. | Test A: Farmer with 4+ harvest records; Test B: New Farmer with 0 harvests. | Test A renders history and forecast; Test B informs Farmer more harvest records are needed. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Insights panel must render highlights and remain resilient if one underlying source fails. | Action: Open Forecast Insights while weather API is temporarily unavailable. | Demand, price, and yield insights still display while indicating climate data is unavailable. |

---

## Sprint 14: Communication, News & Announcements

### User Story (14.1): In-App Messaging

As an authenticated GrainRise user (any role), I want to send and receive real-time in-app messages with other permitted roles, see live unread badge counts, and have prohibited words automatically filtered, so that supply-chain coordination stays fast and professional.

#### High-Level Requirement

The system shall provide a conversation list and chat window for authenticated users to send and receive direct messages with other permitted roles, blocking empty or whitespace-only messages and strictly isolating conversations to participants.

Messages must be delivered in real time over a live channel without manual page refresh, updating unread badge counts and notifications when the chat is closed, resetting unread count to zero when opened, and syncing missed messages upon reconnect.

Before saving and delivering any message, the system must apply the shared Profanity Filtering service (7.5) case-insensitively to mask or block prohibited terms while leaving clean messages unmodified.

#### High-Level Scenario

A Miller opens In-App Messaging to coordinate pickup timing with a contracted Farmer. Messages arrive in real time with unread count badges updating automatically; when a test message includes a word listed in Profanity Management, the filter masks/blocks it before delivery.

> **[Insert UI Screenshot Here]**  
> *Figure 14.1: Real-Time In-App Messaging & Unread Badges Screen*

```mermaid
flowchart TD
  Start([Start]) --> Conv[Select or Start Permitted Conversation]
  Conv --> Type[Type Message & Click Send]
  Type --> Empty{Non-Empty Message?}
  Empty -- No --> Block[Block Blank Message]
  Empty -- Yes --> Prof[Apply Shared Profanity Filter 7.5]
  Prof --> Save[Persist Message & Push Over Real-Time Channel]
  Save --> Badge[Update Unread Count -> Reset to 0 When Opened]
  Badge --> End([End])
```
*Figure 14.2: In-App Messaging Flowchart*

**Acceptance Criteria 1**

The system shall allow participants to send and receive direct messages while blocking blank messages and non-participant access.

**Acceptance Criteria 2**

Messages shall deliver in real time with live unread badge updates and reconnect synchronization.

**Acceptance Criteria 3**

The shared Profanity Filter (7.5) shall filter prohibited words case-insensitively before persisting messages.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Non-empty messages persist and display; blank messages are blocked; non-participants receive 403 Forbidden. | Test A: Send 'Pickup at 9 AM'; Test B: Send '   '; Test C: User C requests User A–B conversation. | Test A persists; Test B is blocked; Test C returns 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Online recipient receives messages immediately without refresh, unread count increments, and resets to 0 on opening. | Action: User A sends message while User B is on another page -> User B opens chat. | Unread badge increments in real time and resets to 0 when conversation is opened. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Prohibited words in any casing must be masked/blocked; clean messages deliver unmodified. | Prohibited word: 'badword'; Message: 'This is BADWORD test.' | Prohibited term is masked or blocked before saving and delivery. |

---

### User Story (14.2): Announcement Management & Publication

As a System Admin (publishing) and GrainRise user (reading), I want Admins to create, edit, schedule, and publish announcements targeted to specific user roles, so that relevant operational notices reach the right roles at the right time.

#### High-Level Requirement

The system shall provide an Announcement editor and management CRUD list strictly for System Admins requiring non-empty title, content, and at least one target user role.

Admins must be able to publish immediately or schedule a future publish timestamp. Scheduled announcements must remain hidden until their scheduled publish time arrives, then automatically become visible to targeted roles.

The announcements feed endpoint must filter strictly by the logged-in user's role so non-targeted roles never see announcements not meant for them.

#### High-Level Scenario

A System Admin drafts a system maintenance announcement targeted only to Warehouse Managers and Miller Managers and schedules it for tomorrow at 8:00 AM. It remains hidden until 8:00 AM, then appears on targeted Managers' dashboards while remaining hidden from Farmers and Retailers.

> **[Insert UI Screenshot Here]**  
> *Figure 14.3: Admin Announcement Management & Role Targeting Screen*

```mermaid
flowchart TD
  Start([Start]) --> Form[Admin Enters Title, Content, Target Roles & Publish/Schedule Time]
  Form --> Valid{Required Fields Valid?}
  Valid -- No --> Err[Block & Show Validation Errors]
  Valid -- Yes --> Save[Save Announcement]
  Save --> Time{Scheduled Time Reached?}
  Time -- No --> Hide[Remain Hidden from Users]
  Time -- Yes --> Show[Expose Strictly to Targeted User Roles]
  Show --> End([End])
```
*Figure 14.4: Announcement Management & Publication Flowchart*

**Acceptance Criteria 1**

The system shall allow System Admins to create, edit, and delete announcements with required-field validation while denying non-Admins.

**Acceptance Criteria 2**

Scheduled announcements shall remain hidden until the scheduled publish time arrives.

**Acceptance Criteria 3**

Published announcements shall be visible strictly to users in the selected target roles.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Blank title, content, or target roles must be blocked; non-Admins receive 403 Forbidden. | Test A: Blank title; Test B: Farmer calls create-announcement endpoint. | Blank fields show validation errors; Farmer receives 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Future-scheduled announcement must not appear before its publish time and must appear once reached. | Action: Schedule announcement for +5 minutes -> check before and after trigger time. | Hidden before scheduled time; automatically visible after scheduled time. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Announcement targeted to Farmers must appear for Farmers and not for Retailers. | Target Role: Farmer; Action: Log in as Farmer vs. Retailer. | Farmer sees announcement; Retailer does not. |

---

### User Story (14.3): News & Updates Management

As a System Admin (managing) and authenticated GrainRise user (reading & commenting), I want Admins to write, edit, publish, and unpublish news articles, and users to read published articles, post profanity-filtered comments, and report inappropriate comments for moderation, so that industry news and community discussions stay informative and safe.

#### High-Level Requirement

The system shall provide a News Management CRUD and publishing editor strictly for System Admins requiring non-empty title and content, supporting Publish/Unpublish states so draft or unpublished articles remain hidden from regular users.

Authenticated users must be able to browse published articles in reverse-chronological order and open full article pages.

Authenticated users must be able to post non-empty comments filtered through the shared Profanity Filter (7.5) and report inappropriate comments via the Report Comment modal for System Admin moderation (hide/delete).

#### High-Level Scenario

A System Admin publishes an article on NFA palay buying prices. Authenticated Farmers read the article and post comments (automatically filtered for profanity). When an off-topic abusive comment is reported via Report Comment, the System Admin moderates and removes it.

> **[Insert UI Screenshot Here]**  
> *Figure 14.5: News & Updates Feed, Comments & Report Moderation Screen*

```mermaid
flowchart TD
  Start([Start]) --> Admin[Admin Creates / Edits / Publishes Article]
  Admin --> Read[Users Read Published Articles Only]
  Read --> Comm[User Posts Non-Empty Comment -> Apply Profanity Filter 7.5]
  Comm --> Rep{Inappropriate Comment Reported?}
  Rep -- Yes --> Mod[Admin Moderates: Hide / Delete Reported Comment]
  Rep -- No --> End([End])
  Mod --> End
```
*Figure 14.6: News & Updates Management Flowchart*

**Acceptance Criteria 1**

The system shall allow System Admins to create, edit, publish, unpublish, and delete news articles while enforcing title/content validation and Admin RBAC.

**Acceptance Criteria 2**

Authenticated users shall browse and read published News & Updates articles in reverse-chronological order.

**Acceptance Criteria 3**

Comments shall be profanity-filtered, block empty submissions, and support user reporting and Admin moderation.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Blank title/content is blocked; unpublishing hides the article from users; non-Admins receive 403 Forbidden. | Action: Publish article -> verify user sees it -> Unpublish -> verify hidden. | Published article displays cleanly; unpublished article is hidden; non-Admin edit gets 403. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. News & Updates list must exclude drafts and render full article content on selection. | Action: Regular user opens News & Updates with 2 published and 1 draft article. | Only the 2 published articles appear in newest-first order. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Empty comment is blocked; profanity is filtered; reported comment can be hidden/deleted by Admin. | Action: Post comment with prohibited word; report comment -> Admin deletes it. | Profanity is filtered; reported comment is removed after Admin moderation. |

---

### User Story (14.4): Public Article Preview

As an unauthenticated Guest visitor, I want to open a shared public article link and read the published article in read-only mode without logging in, so that GrainRise news can be shared externally.

#### High-Level Requirement

The system shall expose a public read-only endpoint and frontend route rendering published News & Updates articles (14.3) without requiring authentication or redirecting to /login.

Requesting a public URL for an unpublished draft or nonexistent article ID must return a clean 404 Not Found response without exposing draft content.

Unauthenticated visitors on public preview pages must be kept in read-only mode (commenting disabled or prompting to sign in).

#### High-Level Scenario

A Farmer shares a GrainRise market-update article URL with a friend who has no account. Clicking the link opens the published article directly in read-only mode without a login gate; attempting to open a draft article URL returns 404 Not Found.

> **[Insert UI Screenshot Here]**  
> *Figure 14.7: Public Article Preview (Guest Read-Only) Screen*

```mermaid
flowchart TD
  Start([Guest Opens Shared Article URL]) --> Check{Article Exists & Published?}
  Check -- No --> NotFound[Return 404 Not Found Without Exposing Draft]
  Check -- Yes --> Render[Render Public Read-Only Article Without Login]
  Render --> Comment[Disable Commenting / Prompt Login]
  Comment --> End([End])
  NotFound --> End
```
*Figure 14.8: Public Article Preview Flowchart*

**Acceptance Criteria 1**

Shared URLs for published articles shall render cleanly in read-only mode without requiring login.

**Acceptance Criteria 2**

Unpublished draft or invalid article IDs shall return 404 Not Found without leaking draft content.

**Acceptance Criteria 3**

Unauthenticated guests shall be prevented from posting comments directly from public preview pages.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Opening a published article's public link in an incognito session must display the article without login redirect. | Action: Open /public/articles/<published-id> logged out. | Full published article renders cleanly in read-only mode. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Requesting a draft or nonexistent article ID must return 404 Not Found. | Action: Open public URL for a Draft article ID and a nonexistent ID. | 404 Not Found page displays and no draft content is exposed. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Comment input must be disabled or prompt login for unauthenticated visitors. | Action: Guest clicks comment area on public article page. | Commenting is blocked and user is prompted to log in. |

---

### User Story (14.5): Help Center

As a GrainRise user (seeking help) and System Admin (managing FAQs and support inquiries), I want to browse Admin-managed FAQs, submit and track support inquiries, and use the floating in-app chatbot assistant across pages, so that common questions and support issues are resolved efficiently.

#### High-Level Requirement

The system shall provide FAQ CRUD management strictly for System Admins (requiring non-empty question and answer) with changes immediately reflected on the user-facing Help Center FAQ page.

Users must be able to submit support inquiries with required fields (creating status Open), while System Admins review and update inquiry statuses (e.g., In Progress / Resolved), enforcing RBAC so non-Admins cannot view other users' inquiries or alter statuses.

The system shall mount a FloatingChatbot assistant widget across application pages that opens/closes non-disruptively without losing unsaved page state, answers quick help queries, and ignores empty submissions.

#### High-Level Scenario

A Retailer clicks the FloatingChatbot widget for quick navigation help, checks the Help Center FAQ page managed by Admins, and submits a support inquiry regarding a delivery question. A System Admin reviews the Open inquiry in the Admin queue and updates its status to Resolved.

> **[Insert UI Screenshot Here]**  
> *Figure 14.9: Help Center FAQs, Support Inquiries & Floating Chatbot Screen*

```mermaid
flowchart TD
  Start([User Needs Help]) --> Opt{FAQ, Chatbot, or Support Inquiry?}
  Opt -- FAQ --> Browse[Browse Admin-Managed FAQs]
  Opt -- Chatbot --> Bot[Open FloatingChatbot & Query Non-Disruptively]
  Opt -- Inquiry --> Form[Submit Required Inquiry Fields -> Status Open]
  Form --> Admin[Admin Reviews & Updates Status to In Progress / Resolved]
  Browse --> End([End])
  Bot --> End
  Admin --> End
```
*Figure 14.10: Help Center & Support Flowchart*

**Acceptance Criteria 1**

System Admins shall manage Help Center FAQs with validation, immediately updating the user FAQ page while blocking non-Admin edits.

**Acceptance Criteria 2**

Users shall submit support inquiries with required-field validation, and Admins shall review and update inquiry statuses.

**Acceptance Criteria 3**

The FloatingChatbot widget shall open/close cleanly across pages without disrupting page state or sending blank messages.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Admin FAQ CRUD updates user page immediately; empty Q&A is blocked; non-Admin edits return 403. | Action: Admin adds FAQ -> verify on user Help Center; Test blank question. | New FAQ displays to users; blank question fails validation; non-Admin edit gets 403. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid inquiry creates Open ticket; blank fields are blocked; Admin status update persists; non-Admin triage returns 403. | Action: User submits inquiry -> Admin sets Resolved; non-Admin tries updating status. | Ticket creates and updates cleanly; unauthorized triage returns 403. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Opening, querying, and closing FloatingChatbot must preserve underlying page state and block blank queries. | Action: Open chatbot on a form page, try blank send, send valid query, then close. | Blank send is ignored, valid query replies cleanly, and underlying form values remain intact. |

---

## Sprint 15: Mobile Application & Profile Settings

### User Story (15.1): Mobile Onboarding & Login

As a Guest or registered mobile user (Farmer, Retailer, or Driver), I want to view the mobile splash screen and onboarding carousel, sign in via the shared RBAC API, and register new accounts with OTP verification from the mobile app, so that I can onboard and access GrainRise from my smartphone.

#### High-Level Requirement

On first launch, the mobile application shall display a branded splash screen followed by a swipeable onboarding carousel with Skip and Get Started actions leading to mobile login/registration, while returning users with a valid session bypass onboarding directly to their role home screen.

The mobile login screen must integrate with the shared RBAC authentication API (2.1), securely storing on-device sessions, routing to the user's role mobile home screen, displaying account status/lockout errors, and handling offline/network errors gracefully.

Mobile registration screens must integrate with the shared registration, policy-acceptance, and OTP endpoints (1.1), preserving entered form values on validation or network retry errors.

#### High-Level Scenario

A new Farmer installs GrainRise Mobile, swipes through the onboarding slides, taps Get Started, registers with OTP verification, and after approval signs in on the mobile login screen to land directly on the Farmer Mobile home screen.

> **[Insert UI Screenshot Here]**  
> *Figure 15.1: Mobile Splash, Onboarding Slides, Login & Registration Screens*

```mermaid
flowchart TD
  Start([Launch Mobile App]) --> Sess{Valid Saved Session?}
  Sess -- Yes --> Home[Land on Role Mobile Home Screen]
  Sess -- No --> Splash[Splash & Onboarding Carousel -> Skip / Get Started]
  Splash --> Choice{Login or Register?}
  Choice -- Login --> Auth[Authenticate via RBAC API 2.1 -> Store Session]
  Choice -- Register --> Reg[Register + Policy + OTP via API 1.1 -> Pending]
  Auth --> Home
  Home --> End([End])
  Reg --> End
```
*Figure 15.2: Mobile Onboarding & Login Flowchart*

**Acceptance Criteria 1**

The mobile app shall display splash and swipeable onboarding slides on first launch and bypass them for returning authenticated users.

**Acceptance Criteria 2**

Mobile login shall authenticate via RBAC API (2.1), handle status/lockout errors, and display network-offline notices gracefully.

**Acceptance Criteria 3**

Mobile registration shall integrate with Sprint 1 registration/OTP APIs and preserve form inputs on validation or network retry.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. First launch shows splash and onboarding with Skip/Get Started; returning valid session goes straight to home. | Test A: Fresh app launch -> tap Skip; Test B: Relaunch while logged in. | Test A routes to login; Test B lands directly on role mobile home. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Active mobile credentials route to role home; invalid/locked/offline attempts show clear messages without crashing. | Test A: Active Farmer login; Test B: Airplane mode login. | Test A lands on Farmer Mobile home; Test B shows network error prompt. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid mobile registration + OTP creates Pending account; inline errors preserve entered fields. | Action: Submit registration with invalid email -> fix -> verify OTP. | Inline error preserves form fields; corrected submission + OTP creates Pending account. |

---

### User Story (15.2): Farmer Mobile App

As a Farmer using the mobile app, I want mobile-optimized screens for Farm & Inventory, Contracts (with touch e-signature and PDF download), POS, Forecasting, and In-App Messaging, so that I can manage all farm and sales workflows directly from the field.

#### High-Level Requirement

The Farmer Mobile App shall provide responsive, touch-friendly mobile screens integrated with backend APIs for Farm & Inventory (9.3), Contracts (Sprint 6, supporting touch e-signature and mobile PDF download), Point of Sale (10.1), Forecasting (Sprint 13), and In-App Messaging (14.1).

All screens must adapt cleanly to small mobile viewports without overlapping controls or horizontal clipping, handle mobile keyboard overlap in chat, and keep web and mobile data synchronized in real time.

Network drops, background-to-foreground app resumes, and checkout retries must be handled safely with offline/retry banners and duplicate-submission protection.

#### High-Level Scenario

While at their farm, a Farmer opens GrainRise Mobile to update a crop harvest, draws their e-signature on screen to execute a Miller contract, records a farm-gate walk-in POS sale, checks weather risk alerts, and replies to a Miller in mobile chat.

> **[Insert UI Screenshot Here]**  
> *Figure 15.3: Farmer Mobile App Screens (Farm, Contracts, POS, Forecasting, Messages)*

```mermaid
flowchart TD
  Start([Farmer Mobile Home]) --> Nav{Select Mobile Module}
  Nav --> Farm[Farm & Inventory Screens 9.3]
  Nav --> Cont[Contracts + Touch E-Sign & PDF Sprint 6]
  Nav --> POS[Mobile POS Checkout 10.1]
  Nav --> Fore[Responsive Forecasting Charts Sprint 13]
  Nav --> Chat[Mobile Real-Time Messaging 14.1]
  Farm --> Sync[Sync with Backend & Handle Offline Retry]
  Cont --> Sync
  POS --> Sync
  Fore --> Sync
  Chat --> Sync
  Sync --> End([End])
```
*Figure 15.4: Farmer Mobile App Workflow Flowchart*

**Acceptance Criteria 1**

Farmer Mobile Farm, Inventory, and Contracts screens shall render cleanly on mobile viewports, support touch e-signature and PDF download, and sync with web.

**Acceptance Criteria 2**

Farmer Mobile POS and Forecasting screens shall adapt cleanly to small screens and prevent duplicate checkout submissions on network retry.

**Acceptance Criteria 3**

Farmer Mobile Messages shall handle mobile keyboard layout cleanly and resync missed messages on app foreground resume.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Updating inventory and e-signing a contract via touch on mobile must persist and reflect on web. | Action: Edit stock and touch-sign a contract on mobile viewport -> refresh web. | No clipped controls; stock and signed status sync immediately on web; PDF downloads cleanly. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Mobile POS completes sale with duplicate-submit guard; Forecasting charts render without horizontal clipping. | Action: Complete POS sale on mobile; open Demand/Climate charts on 375px width. | Sale deducts stock once with mobile receipt; charts fit cleanly with retry fallback. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Chat input remains visible above on-screen keyboard and syncs new messages after resuming from background. | Action: Focus chat input; background app while message arrives -> resume. | Input stays unobstructed and missed message syncs immediately upon resume. |

---

### User Story (15.3): Retailer Mobile App

As a Retailer using the mobile app, I want mobile-optimized screens for Warehouse Marketplace & Checkout, Order Tracking & Ratings, Store Inventory, Product Returns (with mobile camera upload), and Sales History, so that I can manage store procurement and sales from my smartphone.

#### High-Level Requirement

The Retailer Mobile App shall provide mobile-optimized screens integrated with backend APIs for Marketplace & Checkout (10.2–10.3), Order Tracking & Ratings (10.5), Retailer Inventory (9.7), Product Returns (10.6), and Sales History (10.7).

Mobile rating and return screens must support capturing photos via device camera or gallery selection while handling denied camera/gallery permissions gracefully without crashing.

Checkout and form actions must prevent duplicate order submissions during network instability and keep cart/inventory synchronized with web.

#### High-Level Scenario

From their store counter, a Retailer browses the Warehouse Marketplace on mobile, checks out a rice restock order, tracks delivery on the Orders screen, files a return with a smartphone camera photo for one damaged sack, and reviews daily Sales History.

> **[Insert UI Screenshot Here]**  
> *Figure 15.5: Retailer Mobile App Screens (Marketplace, Orders, Inventory, Returns, Sales)*

```mermaid
flowchart TD
  Start([Retailer Mobile Home]) --> Nav{Select Mobile Module}
  Nav --> Mkt[Marketplace & Checkout 10.2-10.3]
  Nav --> Ord[Order Tracking & Rating 10.5]
  Nav --> Inv[Store Inventory 9.7]
  Nav --> Ret[Returns + Mobile Camera Upload 10.6]
  Nav --> Hist[Sales History 10.7]
  Mkt --> Sync[Sync with Backend & Safe Retry]
  Ord --> Sync
  Inv --> Sync
  Ret --> Sync
  Hist --> Sync
  Sync --> End([End])
```
*Figure 15.6: Retailer Mobile App Workflow Flowchart*

**Acceptance Criteria 1**

Retailer Mobile Marketplace, Checkout, and Inventory screens shall render responsively, sync persistent cart/stock, and prevent duplicate order placement.

**Acceptance Criteria 2**

Retailer Mobile Orders and Returns screens shall support device camera/gallery photo uploads and handle denied permissions gracefully.

**Acceptance Criteria 3**

Retailer Mobile Sales History shall display filterable transactions and clean empty states on small screens.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Mobile cart persists across navigation, checkout prevents duplicate orders on network error, and inventory syncs on refresh. | Action: Add to cart -> checkout on mobile -> pull-to-refresh Inventory. | Layout is clean, cart persists, and inventory reflects accurate counts. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Taking/selecting a defect photo submits return; denying camera permission shows clear prompt without crashing. | Test A: Grant camera & file return; Test B: Deny camera on optional rating photo. | Test A uploads photo and creates return; Test B still allows rating submission without crash. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Date filters render cleanly on mobile viewports and show an empty state when zero sales match. | Action: Filter Sales History on mobile for a date with 0 sales. | Readable empty state displays with no layout overflow. |

---

### User Story (15.4): Driver Mobile App

As a Warehouse Driver or Miller Driver using the mobile app, I want mobile-optimized Duty List & Delivery Management screens (with camera POD), a Live GPS Tracking screen, and a Payments Collection screen, so that I can execute deliveries, share GPS, and submit remittances from the road.

#### High-Level Requirement

The Driver Mobile App shall provide touch-friendly screens integrated with Driver Duty Management (11.1 & 4.3, including mobile camera POD upload), Live Delivery Tracking (11.2, using native device GPS with active-tracking indicator), and Driver Payment Submission (11.4, supporting camera/gallery proof upload for GCash/Bank).

Denied camera or GPS permissions must be handled gracefully with clear instructions to enable permissions without crashing the app.

Status updates and payment submissions must preserve form state on network loss, show retryable error prompts, and prevent duplicate submissions or false status displays.

#### High-Level Scenario

A Driver opens GrainRise Driver Mobile, taps Mark In Transit on an assigned delivery, enables GPS live tracking during transit, captures a POD photo upon arrival, records a GCash collection with camera proof, and submits the collection to Finance.

> **[Insert UI Screenshot Here]**  
> *Figure 15.7: Driver Mobile App Screens (Duties, Live GPS Tracking, Payments)*

```mermaid
flowchart TD
  Start([Driver Mobile Home]) --> Duties[Duty List & Status Updates + Camera POD 11.1/4.3]
  Duties --> GPS[Live GPS Tracking Screen 11.2]
  Duties --> Pay[Record & Submit Collections + Proof 11.4]
  GPS --> Guard[Handle GPS/Camera Permissions & Network Retry]
  Pay --> Guard
  Guard --> End([End])
```
*Figure 15.8: Driver Mobile App Workflow Flowchart*

**Acceptance Criteria 1**

Driver Mobile Duty screens shall support touch-friendly sequential status updates, mobile camera POD capture, and safe network error handling.

**Acceptance Criteria 2**

Driver Mobile Live Tracking screen shall stream device GPS when permitted and display clear instructions if GPS is denied or off.

**Acceptance Criteria 3**

Driver Mobile Payments screen shall capture GCash/Bank proof via mobile camera/gallery and prevent duplicate submissions.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Status updates and POD camera capture work smoothly; network drop shows retry prompt without faking updated status. | Action: Update delivery status on mobile; simulate offline submit. | Online update syncs cleanly; offline submit preserves prior status and prompts retry. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Granted GPS displays active-tracking indicator and streams coordinates; denied GPS shows clear enable prompt. | Test A: Grant location permission; Test B: Deny location permission. | Test A streams coordinates cleanly; Test B displays clear instructions without crash. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Mobile payment submission uploads proof cleanly and preserves input on network retry. | Action: Record GCash collection with camera photo and submit to Finance. | Collection submits once with proof attached and appears in Finance view. |

---

### User Story (15.5): Account Profile Settings

As an authenticated GrainRise user (web or mobile), I want to update my profile information, change my password securely, persist my English/Filipino language preference, and (planned Data Privacy Act compliance) request a personal data export or account deletion with grace period, so that my account, language, and privacy rights are under my control.

#### High-Level Requirement

The system shall allow any authenticated user (web or mobile) to update their own profile information (name, contact details, profile photo) with format and duplicate-email validation and immediate header refresh, strictly blocking cross-user profile edits.

Users must be able to change their password by verifying their current password and entering a compliant new password, and switch interface language between English and Filipino with persistence across reloads and sessions.

For Data Privacy Act compliance (Planned – pending UAT confirmation for 15.5.7 & 15.5.8): users shall be able to request a downloadable copy of their personal data (JSON/CSV/ZIP via identity-verified time-limited link) and request account deletion with a cancellation grace period, blocking deletion while active contracts, pending deliveries, or unpaid payables/reimbursements exist and anonymizing personal/KYC data while preserving financial ledger integrity.

#### High-Level Scenario

A Farmer opens Account Profile Settings, updates their contact number and profile photo (immediately updating the top header), switches the interface language from English to Filipino and reloads to verify persistence, and updates their account password after verifying their current password.

> **[Insert UI Screenshot Here]**  
> *Figure 15.9: Account Profile Settings, Password & Language Preference Screen*

```mermaid
flowchart TD
  Start([Account Profile Settings]) --> Opt{Profile, Password, Language, or Privacy?}
  Opt -- Profile --> Prof[Validate & Save Name/Contact/Photo -> Refresh Header]
  Opt -- Password --> Pwd[Verify Current Password & Policy -> Update Password]
  Opt -- Language --> Lang[Switch English / Filipino -> Persist Across Sessions]
  Opt -- Privacy Planned --> Priv[Verify Identity -> Download My Data or Delete Account with Grace Period]
  Prof --> End([End])
  Pwd --> End
  Lang --> End
  Priv --> End
```
*Figure 15.10: Account Profile Settings Flowchart*

**Acceptance Criteria 1**

The system shall allow users to update their own profile details with validation and immediate header refresh, and enforce current-password and complexity checks on password change.

**Acceptance Criteria 2**

Switching interface language between English and Filipino shall update UI labels immediately and persist across page reloads and sessions.

**Acceptance Criteria 3**

[Planned] Data Privacy Act features shall require identity verification for Download My Data and enforce obligation checks and grace-period anonymization for Delete Account.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid profile update reflects in header; invalid email/phone or cross-user edit is blocked. | Action: Update name/photo -> Save; Test wrong current password on Change Password. | Profile updates immediately in header; wrong current password blocks change and keeps old password. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Switching English <-> Filipino must translate sidebar/page labels and persist after reload/re-login. | Action: Switch to Filipino -> hard reload page -> log out and back in. | UI labels remain in Filipino after reload and re-login. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Download My Data generates a verified time-limited archive; Delete Account blocks active contracts/unpaid obligations and anonymizes after grace period. | Test A: Request Download My Data with valid password/OTP; Test B: Request Delete Account while an Active contract exists. | Test A provides time-limited download link; Test B blocks deletion and lists blocking obligations. |

---
