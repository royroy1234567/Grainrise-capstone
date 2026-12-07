# Sprint 3: Procurement, Ordering & Logistics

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
