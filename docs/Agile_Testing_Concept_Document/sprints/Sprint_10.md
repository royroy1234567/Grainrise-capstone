# Sprint 10: Sales, POS & Online Ordering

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
