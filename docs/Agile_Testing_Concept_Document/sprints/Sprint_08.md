# Sprint 8: Organization, Employee & Fleet Management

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
