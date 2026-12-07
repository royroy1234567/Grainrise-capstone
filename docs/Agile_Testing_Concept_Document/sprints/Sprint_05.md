# Sprint 5: Reimbursements & Payables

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
