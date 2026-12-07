# GRAINRISE – User Acceptance Testing (UAT) Test Scripts

| Item | Details |
|---|---|
| **System** | GRAINRISE – Rice Supply Chain Management Platform (Web + Mobile) |
| **Test Type** | User Acceptance Testing (UAT) |
| **Version** | 1.0 |
| **Prepared by** | ______________________ |
| **Test Period** | ______________________ |
| **Environment** | Web: `web-frontend` (React) · API: `backend` (Django) · Browser: Chrome (latest) · Mobile previews via `/…/mobile-preview` routes |

## How to use this document

1. Execute each test case in order per sprint. Some test cases depend on data created in earlier ones (noted in **Pre-condition**).
2. Record what actually happened in **Actual Result**.
3. Mark **Status** as `Pass`, `Fail`, or `Blocked`. For `Fail`/`Blocked`, write the issue in **Remarks** (attach screenshot filename).
4. Sign the acceptance sheet at the end of each sprint.

### Test Accounts (fill in before testing)

| Role | Login Page | Landing Route | Username / Email | Password |
|---|---|---|---|---|
| System Admin | `/admin-login` | `/admin/dashboard` | | |
| Farmer | `/login` | `/farmer/dashboard` | | |
| Retailer | `/login` | `/retailer/dashboard` | | |
| Warehouse Manager | `/login` | `/warehouse-manager/dashboard` | | |
| Warehouse Branch Manager | `/login` | `/branch-manager/dashboard` | | |
| Warehouse Encoder | `/login` | `/warehouse-encoder/dashboard` | | |
| Warehouse Procurement | `/login` | `/warehouse-procurement/dashboard` | | |
| Warehouse Logistics Coordinator | `/login` | `/warehouse-logistics/dashboard` | | |
| Warehouse Finance | `/login` | `/warehouse-finance/dashboard` | | |
| Warehouse Sales | `/login` | `/warehouse-sales/dashboard` | | |
| Warehouse Driver | `/login` | `/warehouse-driver/dashboard` | | |
| Miller Manager | `/login` | `/miller-manager/dashboard` | | |
| Miller Branch Manager | `/login` | `/miller-branch-manager/dashboard` | | |
| Miller Encoder | `/login` | `/supplier-encoder/dashboard` | | |
| Miller Procurement | `/login` | `/miller-procurement/dashboard` | | |
| Miller Logistics Coordinator | `/login` | `/miller-logistics/dashboard` | | |
| Miller Finance | `/login` | `/miller-finance/dashboard` | | |
| Miller Sales | `/login` | `/miller-sales/dashboard` | | |
| Miller Driver | `/login` | `/miller-driver/dashboard` | | |

**Status legend:** ✅ Pass · ❌ Fail · ⛔ Blocked

---

## Sprint 1: User Onboarding & Registration

### 1.1 Users Registration (Miller, Warehouse Manager, Farmer, Retailer — with OTP & role-specific KYC/RSBSA verification)
**Actor:** Guest user · **Path:** `/partner-with-us`, `/partner-with-us/verify-sms/:token`, `/partner-with-us/verify-email/:token`, `/retailer/mobile-register`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-01-001 | Register as Miller with SMS verification | Valid unused mobile no. & email | 1. Open `/partner-with-us`<br>2. Select Partner Role = Miller<br>3. Fill name, email, contact no., organization<br>4. Upload business permit / KYC document & government ID<br>5. Choose SMS verification, click Submit<br>6. Open SMS link / enter OTP | Verification sent message is shown; after verifying, registration is saved with status **Pending** for Admin review | | |
| UAT-01-002 | Register as Warehouse Manager with Email verification | Valid unused email | 1. Repeat UAT-01-001 with role = Warehouse<br>2. Choose Email verification<br>3. Click link in email | Email verified page shown; account saved as **Pending** | | |
| UAT-01-003 | Register as Farmer with RSBSA | Valid RSBSA no. | 1. Select role Farmer<br>2. Enter RSBSA number & farm details<br>3. Upload government ID<br>4. Submit & verify OTP | Farmer registration saved for RSBSA verification; confirmation shown | | |
| UAT-01-004 | Register as Retailer (mobile) | — | 1. Open `/retailer/mobile-register`<br>2. Fill store details & upload permit<br>3. Submit & verify OTP | Retailer account created / pending verification | | |
| UAT-01-005 | Required field validation | — | 1. Leave name, email, contact no. and role blank<br>2. Click Submit | Red field errors appear under each required field; form is not submitted | | |
| UAT-01-006 | Invalid phone / email format | — | 1. Enter `09123` as contact no. and `abc@` as email<br>2. Submit | "Invalid" field errors shown; submit blocked | | |
| UAT-01-007 | Missing KYC document | — | 1. Fill all fields but do not upload ID/document<br>2. Submit | Document upload field highlighted red; submit blocked | | |
| UAT-01-008 | Duplicate email / mobile | Email already registered | 1. Register using existing email | Error "email already registered" (or similar); no duplicate account | | |
| UAT-01-009 | Resend verification link/OTP | UAT-01-001 in progress | 1. Click Resend on the verification screen | New link/OTP sent; message "Your verification link is on its way…" displayed | | |
| UAT-01-010 | Expired / invalid verification token | — | 1. Open `/partner-with-us/verify-sms/invalidtoken` | Error message that link is invalid/expired; account not verified | | |
| UAT-01-011 | Complete profile after first login | Approved account, first login | 1. Login<br>2. Get redirected to `/complete-profile`<br>3. Fill missing fields & save | Profile saved; user redirected to role dashboard | | |
| UAT-01-012 | Philippine ID OCR & face screening | Registration in progress | 1. Upload Philippine government ID in `FaceScreeningModal`<br>2. Complete face capture | OCR extracts ID fields and verifies match; mismatch or unreadable ID prompts retry | | |
| UAT-01-013 | Privacy Policy, Terms & Fare Policy acceptance | — | 1. Open `/privacy-policy`, `/terms-and-conditions`, and policy modals<br>2. Try submitting registration without accepting terms | Policies display correctly; registration blocked until terms/policy are accepted | | |

---

## Sprint 2: Security & Access Control

### 2.1 Role-Based Access Control (RBAC) Login (Single gateway, account status check, role-restricted modules, lockout, & audit logs)
**Actor:** All users · **Path:** `/login`, `/admin-login`, `/forgot-password`, `/change-password`, `/login-assistance`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-02-001 | Successful login – role redirect | Active accounts for each role | 1. Open `/login`<br>2. Enter valid credentials per role<br>3. Click Login | User is redirected to the correct role dashboard (see Test Accounts table) | | |
| UAT-02-002 | Admin login gateway | Admin account | 1. Open `/admin-login`<br>2. Login | Redirected to `/admin/dashboard` | | |
| UAT-02-003 | Invalid credentials | — | 1. Enter wrong password<br>2. Login | Generic "Invalid credentials" message; no session created | | |
| UAT-02-004 | Pending account blocked | Account with status Pending | 1. Login with pending account | Message that account is pending approval; access denied | | |
| UAT-02-005 | Suspended / deactivated account blocked | Account deactivated by Admin | 1. Login | Message that account is suspended/deactivated; access denied | | |
| UAT-02-006 | Account lockout after repeated failed attempts | Active account | 1. Enter wrong password repeatedly (up to configured limit)<br>2. Try correct password | Account temporarily locked; lockout message shown; correct password rejected until lock expires | | |
| UAT-02-007 | Role-restricted module access | Logged in as Farmer | 1. Manually open `/warehouse-manager/dashboard` and `/admin/dashboard` in the URL bar | Access denied / redirected back to own dashboard or login | | |
| UAT-02-008 | Unauthenticated access | Logged out | 1. Open `/farmer/dashboard` directly | Redirected to `/login` | | |
| UAT-02-009 | Sidebar shows only role modules | Logged in as Warehouse Encoder | 1. Check sidebar menu | Only Encoder modules (Dashboard, Request Orders, Order History, Stock) appear | | |
| UAT-02-010 | Forgot password | Registered email | 1. Open `/forgot-password`<br>2. Enter email & submit<br>3. Follow reset link, set new password<br>4. Login with new password | Reset email received; new password works; old password rejected | | |
| UAT-02-011 | Change password (first login / sub-account) | Logged in | 1. Open `/change-password`<br>2. Enter current & new password (meets policy)<br>3. Save | Password updated; success message | | |
| UAT-02-012 | Logout & session end | Logged in | 1. Click Logout<br>2. Press browser Back | Session ended; protected pages not accessible | | |
| UAT-02-013 | Activity logging (backend) | Backend/DB access | 1. Perform login, account actions, and moderation events<br>2. Check `system_activity_logs` | Events are recorded with user, action and timestamp *(no frontend Admin viewer page)* | | |
| UAT-02-014 | Login Assistance | — | 1. Open `/login-assistance`<br>2. Submit recovery request | Request submitted; confirmation shown | | |
| UAT-02-015 | Payment security password & lockout | Finance/Manager logged in | 1. Initiate payout and enter wrong payment security password repeatedly<br>2. Use `PaymentSecurityForgotModal` OTP recovery | Account payout security locks for 15 minutes after repeated failures; OTP recovery resets payment security password | | |

---

## Sprint 3: Procurement, Ordering & Logistics

### 3.1 Inventory Restocking Request (Encoder creates order using demand forecast & auto-generated Batch Number)
**Actor:** Warehouse Encoder / Miller Encoder · **Path:** `/warehouse-encoder/requests`, `/warehouse-encoder/orders`, `/supplier-encoder/requests`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-03-001 | Create restock request | Encoder logged in; supplier exists | 1. Open New Request<br>2. Select supplier, rice variety, quantity<br>3. Review demand forecast suggestion<br>4. Submit | Request saved with status **Pending**; Batch Number auto-generated and displayed | | |
| UAT-03-002 | Demand forecast suggestion shown | Sales history exists | 1. Open New Request<br>2. Select variety | Suggested quantity based on demand forecast is shown | | |
| UAT-03-003 | Validation – zero/blank quantity | — | 1. Enter quantity 0 or blank<br>2. Submit | Validation error; request not saved | | |
| UAT-03-004 | Batch Number uniqueness | Two requests created | 1. Create two requests<br>2. Compare batch numbers in Order History | Batch numbers are unique | | |
| UAT-03-005 | View Order History | Requests exist | 1. Open Order History<br>2. Search/filter by status | Requests listed with batch no., supplier, status; filters work | | |

### 3.2 Manager Order Approval (Approve/Reject pending restock requests with mandatory rejection reason)
**Actor:** Warehouse / Miller Manager, Branch Manager · **Path:** `/warehouse-manager/order-approval`, `/branch-manager/order-approval`, `/miller-manager/order-approval`, `/miller-branch-manager/order-approval`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-03-006 | Approve pending request | UAT-03-001 done | 1. Open Order Approval<br>2. View request details<br>3. Click Approve & confirm | Status changes to **Approved**; request forwarded to supplier; Encoder sees updated status | | |
| UAT-03-007 | Reject with reason | Pending request | 1. Click Reject<br>2. Enter rejection reason<br>3. Confirm | Status **Rejected**; reason saved and visible to Encoder | | |
| UAT-03-008 | Reject without reason | Pending request | 1. Click Reject<br>2. Leave reason blank<br>3. Confirm | Validation error "reason is required"; status unchanged | | |
| UAT-03-009 | Branch scope | Branch Manager logged in | 1. Open Order Approval | Only requests from own branch are visible | | |

### 3.3 Supplier / Fulfiller Order Acceptance (Accept/Decline incoming orders based on capacity)
**Actor:** Miller (Supplier) / Farmer · **Path:** `/supplier-encoder/orders`, `/farmer/miller-orders`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-03-010 | Accept incoming order | Approved order from UAT-03-006 | 1. Open incoming orders<br>2. View details (qty, variety, buyer)<br>3. Click Accept | Status **Accepted**; order moves to logistics scheduling; buyer notified | | |
| UAT-03-011 | Decline order (insufficient capacity) | Incoming order | 1. Click Decline<br>2. Enter reason<br>3. Confirm | Status **Declined**; buyer sees reason | | |
| UAT-03-012 | Farmer rejects Miller order | Farmer has incoming Miller order | 1. Open `/farmer/miller-orders`<br>2. Sort Newest/Highest Quantity<br>3. Reject with reason | "Order Rejected" toast; blank reason shows "Validation Error" | | |
| UAT-03-013 | Accept order exceeding stock | Order qty > available stock | 1. Try to Accept | System blocks or warns about insufficient stock | | |

### 3.4 Logistics Scheduling & Delivery Management (Assign driver/vehicle & update In Transit / Delivered)
**Actor:** Logistics Coordinator, Driver · **Path:** `/warehouse-logistics/delivery-management`, `/miller-logistics/delivery-management`, `/…-driver/my-duties`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-03-014 | Schedule delivery | Accepted order; available driver & vehicle | 1. Open Delivery Management<br>2. Select order → Schedule<br>3. Assign driver, vehicle, date<br>4. Save | Delivery **Scheduled**; appears in driver's My Duties | | |
| UAT-03-015 | Vehicle capacity check | Vehicle capacity < order qty | 1. Assign small vehicle to large order | Warning / block on exceeding vehicle capacity | | |
| UAT-03-016 | Unavailable driver not selectable | Driver already on duty | 1. Open driver list | Busy/unavailable driver is disabled or flagged | | |
| UAT-03-017 | Update to In Transit | Scheduled delivery | 1. Driver/Coordinator sets status In Transit | Status **In Transit**; receiver sees update | | |
| UAT-03-018 | Mark Delivered | In Transit delivery | 1. Set Delivered, upload proof of delivery | Status **Delivered**; order available in Procurement Receiving Orders | | |

### 3.5 Procurement Quality Checking & Intake (Inspect delivered goods, record passed/rejected quantities with quality notes & photo evidence, & route passed stock to inventory)
**Actor:** Procurement Officer · **Path:** `/warehouse-procurement/receiving-orders`, `/warehouse-procurement/goods-receipt`, `/miller-procurement/…`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-03-019 | Inspect & receive all passed | Delivered order | 1. Open Receiving Orders → Mark as Received<br>2. Leave Quality Issue toggle OFF, enter Total Received<br>3. Submit | Goods Receipt created; full stock added to inventory | | |
| UAT-03-020 | Partial rejection with quality notes & photo | Delivered order | 1. Turn ON Quality Issue toggle<br>2. Enter Rejected qty (e.g., 20 out of 100)<br>3. Enter quality rejection reason (e.g., moisture, discoloration, damage) and upload photo evidence (JPG/PNG/WEBP)<br>4. Submit | Only passed qty (80) added to inventory; rejected qty (20) routed to Returns | | |
| UAT-03-021 | Rejected qty validation | — | 1. Enter negative rejected qty or rejected qty > total received | Validation error ("cannot be negative" / "cannot exceed total received"); submit blocked | | |
| UAT-03-022 | Receiving History | Receipts exist | 1. Open Receiving History, filter by date | Records listed correctly | | |

---

## Sprint 4: Returns Management

### 4.1 Record Rejected Goods for Return (Document rejected items with mandatory photos & route to Miller)
**Actor:** Procurement Officer · **Path:** `/warehouse-procurement/returns`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-04-001 | Record return with photos | UAT-03-020 done | 1. Open Returns → New Return<br>2. Select rejected batch, qty, reason<br>3. Upload photos<br>4. Submit | Return record created with status **Pending**; routed to Miller | | |
| UAT-04-002 | Photos mandatory | — | 1. Submit without photos | Validation error "photo required"; not saved | | |
| UAT-04-003 | Return qty > rejected qty | — | 1. Enter qty greater than rejected qty | Validation error | | |

### 4.2 Process Return Requests (Coordinate shipment to Miller & track Pending / Returned status)
**Actor:** Logistics Coordinator / Miller Procurement · **Path:** `/warehouse-logistics/product-returns`, `/miller-logistics/product-returns`, `/miller-procurement/returns`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-04-004 | View & filter Miller returns | Pending & returned items exist | 1. Open `/miller-procurement/returns`<br>2. Filter by **Pending** / **Returned** and sort (Batch A–Z, Newest/Oldest) | Matching return requests displayed with detail modal | | |
| UAT-04-005 | Update return status to Returned | Return delivered to Miller | 1. Complete return receipt on Miller side | Return status updates from **Pending** to **Returned** | | |

### 4.3 Manage Return Delivery (Schedule return pickup, track transit, & upload Proof of Delivery)
**Actor:** Logistics Coordinator, Driver · **Path:** `/warehouse-logistics/product-returns`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-04-006 | Schedule return pickup | Pending return | 1. Click Schedule Pickup<br>2. Assign driver, vehicle, date<br>3. Save | Return delivery **Scheduled**; appears in driver duties | | |
| UAT-04-007 | Track In Transit | Scheduled return | 1. Update to In Transit | Status reflected for both warehouse and Miller | | |
| UAT-04-008 | Upload Proof of Delivery | In Transit return | 1. Mark Delivered<br>2. Upload POD image | Status **Delivered**; POD viewable | | |
| UAT-04-009 | POD required | — | 1. Mark Delivered without POD | Validation error | | |

---

## Sprint 5: Reimbursements & Payables

### 5.1 Manage Employee/Driver Reimbursement Requests (Submit expenses by category with receipts)
**Actor:** Driver, Logistics Coordinator · **Path:** `/warehouse-driver/reimbursement`, `/miller-driver/reimbursement`, `/warehouse-logistics/reimbursement`, `/miller-logistics/reimbursement`, `/…/reimbursement-history`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-05-001 | Submit reimbursement request | Driver/Logistics logged in | 1. Open Reimbursement<br>2. Select category (Transportation & Travel, Meals & Allowances, Emergency, Equipment & Repair, Communication, Logistics, Office & Operating Supplies, or Others), amount, date, description<br>3. Upload/capture receipt (PNG/JPG/JPEG/WEBP ≤ 10 MB)<br>4. Submit | Request saved with status **Requested**; visible in Reimbursement History and Finance queue | | |
| UAT-05-002 | Category & receipt required | — | 1. Submit without category or receipt | "Category Required" / receipt validation error | | |
| UAT-05-003 | Unsupported file format / file too large | — | 1. Upload `.exe` or file > 10 MB | "Unsupported File Format" / "File Too Large" error | | |
| UAT-05-004 | Invalid amount | — | 1. Enter 0 / negative / text | Validation error | | |

### 5.2 Process Reimbursements (Mark as Paid via Xendit payout & track Payout Pending / Paid)
**Actor:** Finance · **Path:** `/warehouse-finance/reimburse`, `/miller-finance/reimburse`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-05-005 | Pay requested reimbursement (Mark as Paid) | UAT-05-001 done; requester has linked payment account | 1. Open Reimburse queue<br>2. Sort by price/category/requester<br>3. Click **Mark as Paid**, confirm payout | Xendit payout initiated; shows **Payout Pending** then updates to **Paid** upon completion; receipt modal shown | | |
| UAT-05-006 | Pending payout auto-refresh | Payout in pending state | 1. Wait for payout completion | Row automatically polls and transitions from **Payout Pending** to **Paid** | | |

### 5.3 Manage Procurement Payables (Auto-generate payables, Pay Now & generate payment receipt)
**Actor:** Finance / Manager · **Path:** `/warehouse-finance/payables`, `/miller-finance/payables`, `/warehouse-manager/payables`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-05-007 | Payable auto-generated | UAT-03-019 done | 1. Open Payables<br>2. Sort by Batch No., Supplier, Variant or Total | Payable listed with supplier, batch, variant and total amount | | |
| UAT-05-008 | Pay payable & view receipt | Open payable | 1. Click **Pay Now**<br>2. Complete payment in `WarehousePayNowModal` | Payment succeeds; payment receipt modal displayed; paid payable removed from unpaid list | | |

---

## Sprint 6: B2B Marketplace, Bidding & Contracts

### 6.1 Apply for Buyer Opportunity (Farmer)
**Actor:** Farmer · **Path:** `/farmer/contracts` → Opportunities tab

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-06-001 | Apply to Miller posting | Miller posting exists (UAT-06-012); farmer has inventory | 1. Open Opportunities<br>2. View posting<br>3. Select inventory & commit qty<br>4. E-sign & submit | Application saved as **Pending** in Applications tab | | |
| UAT-06-002 | Commit qty > available inventory | — | 1. Enter qty greater than inventory | Validation error | | |
| UAT-06-003 | E-signature required | — | 1. Submit without signing | Validation error | | |

### 6.2 Publish Open Bidding Offer (Farmer)
**Actor:** Farmer · **Path:** `/farmer/contracts` → Offers tab

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-06-004 | Publish bidding | Farmer inventory exists | 1. Create Bidding<br>2. Select product, qty, minimum price, deadline<br>3. Publish | Bidding **Open** and visible to Millers | | |
| UAT-06-005 | Invalid deadline / price | — | 1. Set past deadline or 0 price | Validation error | | |

### 6.3 Review & Accept Buyer Bidding Offer (Farmer)
**Actor:** Farmer · **Path:** `/farmer/contracts` → Offers tab

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-06-006 | Sort bids | ≥2 Miller bids (UAT-06-011) | 1. Open bidding, sort by highest price | Bids sorted correctly | | |
| UAT-06-007 | Accept winning bid | — | 1. Accept highest bid<br>2. E-sign | Winning bid **Accepted**; other bids auto-**Declined**; contract generated | | |

### 6.4 Sign and Execute Active Contract (Farmer)
**Actor:** Farmer · **Path:** `/farmer/contracts` → Current tab

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-06-008 | E-sign contract | Generated contract | 1. Open contract → Sign | Contract **Active** once both parties sign | | |
| UAT-06-009 | Track partial & full fulfillment | Active contract | 1. Record partial delivered qty<br>2. Record remaining qty and mark Completed when 100% | Status shows **Partially Fulfilled** during partial delivery and **Completed** at 100% | | |
| UAT-06-010 | Download contract PDF (Farmer) | Active/signed contract | 1. Open contract details<br>2. Click Download PDF | Contract PDF downloads with terms and both signatures | | |
| UAT-06-011 | Request void | Active contract | 1. Request Void with reason | Status **Void Requested**; Miller notified | | |

### 6.5 Submit Offer to Farmer Bidding (Miller)
**Actor:** Miller Manager · **Path:** `/miller-manager/contracts` (or `/miller/contracts`)

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-06-012 | Submit price offer | Open bidding (UAT-06-004) | 1. Browse open biddings<br>2. Enter offer price & qty<br>3. E-sign & submit | Offer saved **Pending**; visible to farmer | | |

### 6.6 Create Procurement Posting (Miller)
**Actor:** Miller Manager · **Path:** `/miller-manager/contracts` → Posting tab

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-06-013 | Publish posting | — | 1. Create Posting<br>2. Enter variety, qty needed, price, location, deadline<br>3. Publish | Posting visible in Farmer Opportunities | | |
| UAT-06-014 | Required fields | — | 1. Publish with blank fields | Validation errors | | |

### 6.7 Review & Approve Farmer Applications (Miller)
**Actor:** Miller Manager · **Path:** `/miller-manager/contracts`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-06-015 | Approve application | UAT-06-001 done | 1. Open applications<br>2. Check farmer details & distance<br>3. Approve | Application **Approved**; contract generated | | |
| UAT-06-016 | Reject application | — | 1. Reject with reason | Farmer sees **Rejected** with reason | | |

### 6.8 Manage Current Contract (Miller)
**Actor:** Miller Manager · **Path:** `/miller-manager/contracts` → Current Contracts tab

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-06-017 | Miller e-signs | Generated contract | 1. Open contract → Sign | Contract **Active** | | |
| UAT-06-018 | Monitor progress & download PDF | Active contract | 1. View progress<br>2. Click Download PDF | Fulfillment % shown; PDF downloads with both signatures | | |
| UAT-06-019 | Request void | — | 1. Request Void with reason | Status **Void Requested** | | |

---

## Sprint 7: Admin Account Management & Verification

### 7.1 Review Miller / Warehouse Registrations
**Actor:** Admin · **Path:** `/admin/dashboard`, `/admin/millers/:userId`, `/admin/warehouses`, `/admin/warehouses/:userId`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-07-001 | Approve Miller registration | UAT-01-001 done | 1. Open pending Miller<br>2. Review KYC documents<br>3. Approve | Status **Active**; user notified & can login | | |
| UAT-07-002 | Reject with reason | Pending Warehouse | 1. Reject, enter reason | Status **Rejected**; email with reason sent | | |
| UAT-07-003 | Reject without reason | — | 1. Reject with blank reason | Validation error | | |

### 7.2 Manage Farmer Accounts
**Actor:** Admin · **Path:** `/admin/farmers`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-07-004 | Verify RSBSA & activate | UAT-01-003 done | 1. Open farmer<br>2. Verify RSBSA<br>3. Activate | Farmer **Active** | | |
| UAT-07-005 | Deactivate / suspend | Active farmer | 1. Deactivate<br>2. Farmer tries to login | Login blocked (see UAT-02-005) | | |
| UAT-07-006 | Search & filter | — | 1. Search by name / filter by status | Correct results | | |

### 7.3 Manage Retailer & Supplier Accounts
**Actor:** Admin · **Path:** `/admin/retailers`, `/admin/suppliers`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-07-007 | View details & update status | Retailer exists | 1. Open retailer<br>2. Change status | Status saved and enforced at login | | |

### 7.4 Email Users
**Actor:** Admin · **Path:** `/admin/email-users`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-07-008 | Bulk email by role | — | 1. Select role (e.g. Farmers)<br>2. Enter subject & message<br>3. Send | Emails delivered to all users in that role | | |
| UAT-07-009 | Blank subject/body | — | 1. Send with blank fields | Validation error | | |

### 7.5 Profanity Management
**Actor:** Admin · **Path:** `/admin/profanity`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-07-010 | Add word | — | 1. Add prohibited word | "Word Added" toast; word listed | | |
| UAT-07-011 | Edit / delete word | Word exists | 1. Edit word → save<br>2. Delete word | "Word Updated" / "Word Deleted" toasts | | |
| UAT-07-012 | Filter applied | Word added | 1. Send a message containing the word | Word is masked/blocked | | |
| UAT-07-013 | Duplicate word | — | 1. Add existing word | Error "Save Failed" / duplicate message | | |

---

## Sprint 8: Organization, Employee & Fleet Management

### 8.1 Branch Management
**Actor:** Warehouse / Miller Manager · **Path:** `/warehouse-manager/branches`, `/miller-manager/branches`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-08-001 | Create branch | — | 1. Add Branch<br>2. Enter name, address, contact<br>3. Save | Branch listed as **Active** | | |
| UAT-08-002 | Edit / deactivate branch | Branch exists | 1. Edit details; set Inactive | Changes saved | | |

### 8.2 Employee Management
**Actor:** Manager · **Path:** `/warehouse-manager/branches/:branchId/employees`, `/miller-manager/branches/:branchId/employees`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-08-003 | Create sub-account | Branch exists | 1. Add Employee<br>2. Enter details, select role (Encoder/Finance/Logistics/Procurement/Sales/Driver/Branch Manager)<br>3. Save | Account created; credentials emailed; employee can login to role dashboard | | |
| UAT-08-004 | Duplicate email | — | 1. Use existing email | Validation error | | |
| UAT-08-005 | Deactivate employee | Active employee | 1. Set Inactive<br>2. Employee tries login | Login blocked | | |

### 8.3 Vehicle Management
**Actor:** Manager · **Path:** `/warehouse-manager/vehicle-management`, `/miller-manager/vehicle-management`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-08-006 | Register vehicle | — | 1. Add Vehicle: plate no., type, capacity<br>2. Save | Vehicle listed **Available** | | |
| UAT-08-007 | Duplicate plate no. | — | 1. Add same plate no. | Validation error | | |
| UAT-08-008 | Set Under Maintenance | Vehicle exists | 1. Change status | Vehicle not selectable in delivery scheduling | | |

### 8.4 Vehicle Assignee Management
**Actor:** Logistics Coordinator · **Path:** `/warehouse-logistics/vehicle-assignee-management`, `/miller-logistics/vehicle-assignee-management`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-08-009 | Assign driver to vehicle | Driver & vehicle exist | 1. Select vehicle → Assign driver → Save | Assignment saved; shown on driver dashboard | | |
| UAT-08-010 | Reassign / unassign | — | 1. Change assignee | Previous assignment ended | | |

### 8.5 Fare / Pass Fee Management
**Actor:** Manager · **Path:** `/warehouse-manager/fare-fee`, `/miller-manager/pass-fee`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-08-011 | Set fare rate | — | 1. Enter rate per km / route<br>2. Save | Rate saved and used to compute delivery fees | | |
| UAT-08-012 | Invalid rate | — | 1. Enter negative value | Validation error | | |

### 8.6 Online Payment Accounts
**Actor:** Manager / Logistics / Driver · **Path:** `/warehouse-manager/payment-accounts`, `/…-logistics/payment-accounts`, `/miller-driver/payment-accounts`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-08-013 | Add GCash / bank account | — | 1. Add account: type, name, number<br>2. Save | Account listed and selectable for payments | | |
| UAT-08-014 | Invalid account number | — | 1. Enter letters / wrong length | Validation error | | |

---

## Sprint 9: Supplier & Inventory Management

### 9.1 Supplier Management
**Actor:** Manager / Procurement · **Path:** `/warehouse-manager/suppliers`, `/miller-manager/suppliers`, `/warehouse-procurement/suppliers`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-09-001 | View GRAINRISE suppliers/farmers | Registered suppliers exist | 1. Open GRAINRISE tab<br>2. Open details | Read-only profile & transaction history shown | | |
| UAT-09-002 | Add Non-GRAINRISE supplier | — | 1. Open Non-GRAINRISE tab → Add<br>2. Enter contact details → Save | Supplier listed; selectable in restock requests | | |
| UAT-09-003 | Search supplier | — | 1. Search by name | Correct results | | |

### 9.2 Stock Management
**Actor:** Encoder · **Path:** `/warehouse-encoder/stock`, `/supplier-encoder/stock-management`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-09-004 | View & filter stock levels | Stock exists | 1. Open Stock Management<br>2. Filter by **In Stock**, **Low Stock**, **Out of Stock** and sort | Quantities and stock-level badges match inventory | | |
| UAT-09-005 | Add product with Shelf Location & archive/restore | — | 1. Add product with Variant, Supplier, Qty, Price & **Shelf Location**<br>2. Archive product → switch to **Archive** tab → Restore | Product saved with shelf location; moves cleanly between Active and Archive tabs | | |
| UAT-09-006 | Update unmilled stock to active stock (Miller Encoder) | Unmilled stock exists | 1. Open **Unmilled** tab → Update Unmilled<br>2. Enter qty ≤ unmilled stock, unit cost > 0, future expiry date & Shelf Location<br>3. Save | Stock moved to Active tab; invalid qty (> unmilled) or past expiry date blocked | | |

### 9.3 Farmer Inventory & Farm Management
**Actor:** Farmer · **Path:** `/farmer/farm-management`, `/farmer/farm-management/:id`, `/farmer/inventory`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-09-007 | Register farm & filter by Crop/Farm Status | — | 1. Add Farm: name, location (map), area, status (Active/Inactive)<br>2. Filter by Crop Status (`Available for Planting`, `Land Preparation`, `Planted and Growing`, `Harvested`, `Failed Crop`) | Farm saved; filters return matching farms | | |
| UAT-09-008 | Crop lifecycle actions & farm activity log | Farm exists | 1. Open Farm Details<br>2. Record Planting, Update Crop, Record Harvest (or Record Failed Crop)<br>3. Open Farm Activity Details modal | Crop status updates at each step; full activity log recorded and viewable | | |
| UAT-09-009 | Manage Farmer Inventory (variety, grade, moisture, archive) | Farm exists | 1. Add palay/rice stock with variety (incl. `Other / Specify`), grade, moisture, qty, price<br>2. Check stock-level dot (`In Stock`/`Low Stock`/`Out of Stock`) & sort<br>3. Archive & restore item | Inventory updated; Active Stock and Archive tabs work accurately | | |

### 9.4 Farmer Miller Orders
See UAT-03-012.

### 9.5 FIFO / FEFO Picking, Expiry Alerts & Spoilage Tracking *(Planned)*
**Actor:** Encoder, Warehouse/Miller Manager

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-09-010 | FIFO / FEFO batch recommendation | Multiple batches with different expiry dates | 1. Fulfill order | System recommends earliest-received / earliest-expiring batch first | | |
| UAT-09-011 | Near-expiry alerts & spoilage logging | Batch near expiry | 1. Check expiry alert badge<br>2. Log spoilage/shrinkage qty with reason | Alert shown; spoiled qty deducted from batch stock; blank reason blocked | | |

### 9.6 Storage Environmental Monitoring *(Planned)*
**Actor:** Warehouse Manager, Encoder

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-09-012 | Temperature & humidity logging and alerts | Branch exists | 1. Record temperature & humidity reading (in-range and out-of-range) | Readings saved; out-of-range reading triggers storage alert | | |
| UAT-09-013 | Pest & fumigation log | Branch exists | 1. Record pest inspection/fumigation date & notes | Log saved in history with next-schedule reminder | | |

### 9.7 Retailer Inventory Management
**Actor:** Retailer · **Path:** `/retailer/inventory`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-09-014 | View & filter retailer inventory | Retailer has received orders / stock | 1. Open `/retailer/inventory`<br>2. Search and filter by stock status | Store inventory matches received orders minus POS sales | | |

---

## Sprint 10: Sales, POS & Online Ordering

### 10.1 Point of Sale
**Actor:** Warehouse Sales, Miller Sales, Retailer, Farmer · **Path:** `/warehouse-sales/point-of-sale`, `/miller-sales/point-of-sale`, `/retailer/point-of-sale`, `/farmer/point-of-sale`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-10-001 | Complete walk-in sale | Stock available | 1. Add products to cart<br>2. Adjust qty<br>3. Enter cash received → Checkout | Total & change computed correctly; receipt generated; stock deducted | | |
| UAT-10-002 | Qty exceeds stock | — | 1. Enter qty > available | Blocked / warning | | |
| UAT-10-003 | Insufficient cash | — | 1. Enter cash < total | Checkout blocked | | |

### 10.2 Warehouse Marketplace Browsing
**Actor:** Retailer · **Path:** `/retailer/warehouse-marketplace`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-10-004 | Search & add to cart | Warehouse products listed | 1. Search "rice varieties, grades, or packaging"<br>2. Add item to cart | Matching products shown; cart count updates | | |

### 10.3 Retailer Checkout & Purchase
**Actor:** Retailer · **Path:** `/retailer/warehouse-marketplace`, `/retailer/my-purchases`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-10-005 | Place order | Cart has items | 1. Checkout<br>2. Select payment (COD/GCash/Bank) & address<br>3. Place Order | Order **Pending**; appears in My Purchases and in Warehouse Online Orders | | |
| UAT-10-006 | Empty cart checkout | — | 1. Checkout with empty cart | Blocked | | |

### 10.4 Manage Online Orders
**Actor:** Warehouse / Miller Sales · **Path:** `/warehouse-sales/online-orders`, `/miller-sales/online-orders`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-10-007 | Accept order | UAT-10-005 done | 1. Sort Newest First<br>2. View → Accept | Order **Accepted** and routed to Logistics | | |
| UAT-10-008 | Decline order | — | 1. Decline with reason | Retailer sees **Declined** + reason | | |

### 10.5 Retailer Order Tracking
**Actor:** Retailer · **Path:** `/retailer/order-tracking`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-10-009 | Track order status | Order accepted & scheduled | 1. Open Order Tracking | Status timeline Pending → Accepted → In Transit → Delivered matches logistics updates | | |
| UAT-10-010 | Confirm receipt | Delivered | 1. Click Order Received | Order **Completed**; inventory updated in Retailer Inventory | | |
| UAT-10-011 | Rate delivered online order | Completed order | 1. Submit 1–5 star rating, comment, and optional photo attachment | Rating saved and viewable by Seller/Manager in Performance Monitoring (`OnlineOrderRatingModal`) | | |

### 10.6 Retailer Product Returns
**Actor:** Retailer · **Path:** `/retailer/product-returns`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-10-012 | File return | Completed order | 1. New Return → select order item, qty, reason<br>2. Upload photos → Submit | Return **Pending**; visible to warehouse | | |
| UAT-10-013 | Photo / reason required | — | 1. Submit blank | Validation error | | |

### 10.7 Sales History
**Actor:** Sales / Manager / Retailer / Farmer · **Path:** `/…/sales-history`, `/farmer/transaction-history`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-10-014 | View & filter | Sales exist | 1. Filter by date / type (POS, Online) | Correct records & totals | | |
| UAT-10-015 | Export | — | 1. Click Export (CSV/PDF) | File downloads | | |

---

## Sprint 11: Driver Operations & Live Tracking

### 11.1 Driver Duty Management
**Actor:** Driver · **Path:** `/warehouse-driver/my-duties`, `/miller-driver/my-duties`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-11-001 | View assigned duty | UAT-03-014 done | 1. Open My Duties<br>2. Open duty details | Pickup/drop-off, items, vehicle, schedule displayed | | |
| UAT-11-002 | Update status | — | 1. Start trip (In Transit)<br>2. Mark Delivered with POD | Status synced to Logistics & receiver | | |

### 11.2 Live Delivery Tracking
**Actor:** Driver, Logistics, Receiver · **Path:** `/…-driver/live-tracking`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-11-003 | Share location | Location permission allowed | 1. Start trip<br>2. Open Live Tracking | Driver's current position shown on map and updates while moving | | |
| UAT-11-004 | Location permission denied | — | 1. Deny browser location | Friendly message asking to enable location | | |

### 11.3 Load Utilization Monitoring
**Actor:** Driver / Logistics

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-11-005 | Compute load % | Duty with qty & vehicle capacity | 1. Open dashboard Load Utilization | % = load ÷ capacity, displayed correctly | | |

### 11.4 Driver Payment Submission
**Actor:** Driver · **Path:** `/…-driver/payment-submission`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-11-006 | Submit COD collection | Delivered COD order | 1. Select delivery<br>2. Method = Cash on Delivery / GCash / Bank Transfer<br>3. Enter amount & proof → Submit | Status **Submitted**; Finance sees it | | |
| UAT-11-007 | Filter by status | — | 1. Filter Handled / Submitted | Correct list | | |

### 11.5 Driver Assigned & Fulfillment History
**Path:** `/…-driver/assigned-history`, `/…-logistics/fulfillment-history`

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-11-008 | View history | Completed deliveries | 1. Open history, view a record | Timestamps & POD displayed | | |

### 11.6 QR/Barcode Scanning & Supply-Chain Order Verification *(Planned – per proposal)*
**Actor:** Driver, Logistics Coordinator, Procurement Officer, Retailer

| TC ID | Test Scenario | Pre-condition | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-11-009 | Generate & print order/batch QR or barcode | Approved order / batch exists | 1. Open order/batch details<br>2. Generate & print QR/barcode label | Unique scannable QR/barcode generated for the order/batch | | |
| UAT-11-010 | Scan QR/barcode via device camera | Camera permission allowed | 1. Open camera scanner during dispatch, delivery, or intake<br>2. Scan valid QR/barcode | Order verified in real time; fulfillment status updated and scan timestamp logged | | |
| UAT-11-011 | Invalid / mismatched QR scan | — | 1. Scan an invalid or wrong-order QR/barcode | Clear validation error shown; order status unchanged | | |

---

## Sprint 12: Expenses, Reports & Performance Analytics

| TC ID | Test Scenario | Actor / Path | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-12-001 | Record expense | Manager/Finance · `/warehouse-manager/expenses`, `/warehouse-finance/expenses` | 1. Add Expense: category, amount, date, receipt<br>2. Save | Expense listed; totals updated | | |
| UAT-12-002 | Expense validation | Same | 1. Save with blank amount/category | Validation error | | |
| UAT-12-003 | Finance Management History | Manager · `/…-manager/finance-history` | 1. Open, filter by date/type | Consolidated payables, reimbursements and expenses listed | | |
| UAT-12-004 | Payment History report | Procurement/Finance · `/…/payment-history/report` | 1. Generate report<br>2. Export PDF/CSV | Report matches payment records | | |
| UAT-12-005 | Procurement Receiving History | Manager · `/…-manager/procurement-history` | 1. Open & filter | Received orders listed | | |
| UAT-12-006 | Fulfillment History | Manager · `/…-manager/fulfillment-history` | 1. Open & filter | Completed fulfillments listed | | |
| UAT-12-007 | Performance Monitoring & order ratings | Manager · `/…-manager/performance` | 1. Open page<br>2. Open an online order rating (`OnlineOrderRatingModal`) | "Sales Overtime (12 Months)" & order completion charts match data; star rating, comment & attachments display | | |
| UAT-12-008 | Role dashboards | Each role · `/…/dashboard` | 1. Login per role and view dashboard | KPI cards, pending actions & recent activity reflect real data | | |
| UAT-12-009 | Formal Accounting Statements *(Planned)* | Finance/Manager | 1. Generate Profit & Loss, Balance Sheet, and Cash Flow Statement for a period<br>2. Export PDF/CSV | Statements compute revenue, expenses, assets, liabilities & cash flows accurately | | |
| UAT-12-010 | Automated Scheduled Email Reports *(Planned)* | Manager/Finance | 1. Configure daily/weekly/monthly scheduled report with recipient emails<br>2. Verify scheduled dispatch | Report generates and emails recipients on schedule; delivery logged as Sent/Failed | | |

---

## Sprint 13: Forecasting & Decision Support

| TC ID | Test Scenario | Actor / Path | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-13-001 | Demand forecast | Farmer/Encoder · `/farmer/forecasting` | 1. Open Demand Forecasting<br>2. Select variety/period | Forecast chart & predicted demand displayed | | |
| UAT-13-002 | Climate forecast | Farmer · `/farmer/forecasting` (Climate) | 1. Select farm | Weather forecast & climate risk alerts for farm location | | |
| UAT-13-003 | Climate data unavailable | Same | 1. Choose location/date with no data | Fallback message shown (no crash) | | |
| UAT-13-004 | Price trend & yield | Farmer | 1. Open Forecast Insights | Price trend, yield history and insights displayed | | |

---

## Sprint 14: Communication, News & Announcements

| TC ID | Test Scenario | Actor / Path | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-14-001 | Send message | Any role · `/…/messages` | 1. Open conversation (e.g. Farmer ↔ Miller)<br>2. Send text/attachment | Message delivered in real time; recipient notified | | |
| UAT-14-002 | Profanity in message | Same | 1. Send prohibited word | Word masked/blocked (see UAT-07-012) | | |
| UAT-14-003 | Create & publish announcement | Admin · `/admin/announcements/manage` | 1. Create announcement, choose target roles, schedule<br>2. Publish | Visible only to targeted roles at scheduled time | | |
| UAT-14-004 | Create news article | Admin · `/admin/news-updates` | 1. Write/generate article, add image<br>2. Publish | Article shown in users' News & Updates | | |
| UAT-14-005 | Read news | Any role · `/…/news-updates/:id` | 1. Open article | Full article displayed | | |
| UAT-14-006 | Public article preview | Guest · `/public/news/:id`, `/public/announcements/:id` | 1. Open shared link while logged out | Article viewable without login | | |
| UAT-14-007 | Help Center / FAQs | Admin · `/admin/help-center`; Guest · `/faqs`, `/contact-support` | 1. Add FAQ<br>2. Guest views FAQ & submits support inquiry | FAQ visible; inquiry received by Admin | | |
| UAT-14-008 | Comment on article & report comment | Any role · `/…/news-updates/:id` | 1. Post comment (including profanity test)<br>2. Click Report on a comment (`ReportCommentModal`) | Comment posted with profanity filter applied; report submitted for Admin moderation | | |
| UAT-14-009 | Floating chatbot assistant | Any role / Guest | 1. Open `FloatingChatbot` widget<br>2. Ask a help/FAQ question | Chatbot responds with relevant guidance without blocking page interaction | | |

---

## Sprint 15: Mobile Application & Profile Settings

| TC ID | Test Scenario | Actor / Path | Test Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|---|
| UAT-15-001 | Mobile onboarding | Guest · `/startup-mobile` | 1. Open app<br>2. View splash & onboarding slides<br>3. Proceed to login | Smooth flow to login screen | | |
| UAT-15-002 | Farmer mobile app | Farmer · `/farmer-mobile` | 1. Navigate Farm, Inventory, Contracts, POS, Forecasting, Messages via bottom nav | All screens load with farmer's data | | |
| UAT-15-003 | Retailer mobile app | Retailer · `/retailer/mobile-login` → `/retailer/mobile-preview` | 1. Login<br>2. Browse marketplace, checkout, view orders, returns, sales history | All features work as on web | | |
| UAT-15-004 | Driver mobile app | Driver · `/warehouse-driver/mobile-preview`, `/miller-driver/mobile-preview` | 1. View duties, live tracking, update delivery, payments | Status changes sync to web | | |
| UAT-15-005 | Update profile | Any role · `/…/profile`, `/account-profile` | 1. Edit name, contact, photo → Save | Changes saved & shown in header | | |
| UAT-15-006 | Change password in profile | Same | 1. Enter wrong current password | Error; password unchanged | | |
| UAT-15-007 | Language preference | Same | 1. Switch English ↔ Filipino | UI labels (sidebar, pages) switch language and persist after reload | | |
| UAT-15-008 | Responsive layout | Any · web on phone size | 1. Open dashboard on mobile width | Layout adapts; no overlapping elements | | |
| UAT-15-009 | Personal data export (Download My Data) *(Planned)* | Any role · `/…/profile` | 1. Click Request My Data & confirm password/OTP | Downloadable JSON/CSV/ZIP archive of personal data generated with time-limited link | | |
| UAT-15-010 | Account deletion (Right-to-be-Forgotten) *(Planned)* | Any role · `/…/profile` | 1. Request deletion while active contract/unpaid payable exists (blocked)<br>2. Request deletion when clear | Blocked if obligations exist; otherwise deactivated for grace period and personal data anonymized after expiry | | |

---

## Defect Log

| Defect ID | TC ID | Description | Severity (Critical/High/Medium/Low) | Screenshot | Reported By | Date | Status |
|---|---|---|---|---|---|---|---|
| | | | | | | | |
| | | | | | | | |

## Test Summary

| Sprint | Total TC | Pass | Fail | Blocked | Pass Rate |
|---|---|---|---|---|---|
| 1 – Onboarding & Registration | 13 | | | | |
| 2 – Security & Access Control | 15 | | | | |
| 3 – Procurement, Ordering & Logistics | 22 | | | | |
| 4 – Returns Management | 9 | | | | |
| 5 – Reimbursements & Payables | 8 | | | | |
| 6 – B2B Marketplace, Bidding & Contracts | 19 | | | | |
| 7 – Admin Account Management | 13 | | | | |
| 8 – Organization, Employee & Fleet | 14 | | | | |
| 9 – Supplier & Inventory | 14 | | | | |
| 10 – Sales, POS & Online Ordering | 15 | | | | |
| 11 – Driver Operations & Live Tracking | 11 | | | | |
| 12 – Expenses, Reports & Analytics | 10 | | | | |
| 13 – Forecasting | 4 | | | | |
| 14 – Communication, News & Announcements | 9 | | | | |
| 15 – Mobile & Profile Settings | 10 | | | | |
| **Total** | **186** | | | | |

## UAT Sign-off

| Name | Role / Represents | Signature | Date | Decision (Accepted / Accepted w/ conditions / Rejected) |
|---|---|---|---|---|
| | Farmer representative | | | |
| | Miller representative | | | |
| | Warehouse representative | | | |
| | Retailer representative | | | |
| | Capstone Adviser | | | |
| | Project Manager / Developer | | | |
