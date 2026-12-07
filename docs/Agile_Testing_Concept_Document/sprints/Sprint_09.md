# Sprint 9: Supplier & Inventory Management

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
