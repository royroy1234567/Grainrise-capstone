# Sprint 6: B2B Marketplace, Bidding & Contracts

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
