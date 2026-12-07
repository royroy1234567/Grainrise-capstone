# Sprint 4: Returns Management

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
