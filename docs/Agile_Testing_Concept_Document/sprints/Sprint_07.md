# Sprint 7: Admin Account Management & Verification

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
