# Sprint 11: Driver Operations & Live Tracking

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
