# Sprint 15: Mobile Application & Profile Settings

### User Story (15.1): Mobile Onboarding & Login

As a Guest or registered mobile user (Farmer, Retailer, or Driver), I want to view the mobile splash screen and onboarding carousel, sign in via the shared RBAC API, and register new accounts with OTP verification from the mobile app, so that I can onboard and access GrainRise from my smartphone.

#### High-Level Requirement

On first launch, the mobile application shall display a branded splash screen followed by a swipeable onboarding carousel with Skip and Get Started actions leading to mobile login/registration, while returning users with a valid session bypass onboarding directly to their role home screen.

The mobile login screen must integrate with the shared RBAC authentication API (2.1), securely storing on-device sessions, routing to the user's role mobile home screen, displaying account status/lockout errors, and handling offline/network errors gracefully.

Mobile registration screens must integrate with the shared registration, policy-acceptance, and OTP endpoints (1.1), preserving entered form values on validation or network retry errors.

#### High-Level Scenario

A new Farmer installs GrainRise Mobile, swipes through the onboarding slides, taps Get Started, registers with OTP verification, and after approval signs in on the mobile login screen to land directly on the Farmer Mobile home screen.

> **[Insert UI Screenshot Here]**  
> *Figure 15.1: Mobile Splash, Onboarding Slides, Login & Registration Screens*

```mermaid
flowchart TD
  Start([Launch Mobile App]) --> Sess{Valid Saved Session?}
  Sess -- Yes --> Home[Land on Role Mobile Home Screen]
  Sess -- No --> Splash[Splash & Onboarding Carousel -> Skip / Get Started]
  Splash --> Choice{Login or Register?}
  Choice -- Login --> Auth[Authenticate via RBAC API 2.1 -> Store Session]
  Choice -- Register --> Reg[Register + Policy + OTP via API 1.1 -> Pending]
  Auth --> Home
  Home --> End([End])
  Reg --> End
```
*Figure 15.2: Mobile Onboarding & Login Flowchart*

**Acceptance Criteria 1**

The mobile app shall display splash and swipeable onboarding slides on first launch and bypass them for returning authenticated users.

**Acceptance Criteria 2**

Mobile login shall authenticate via RBAC API (2.1), handle status/lockout errors, and display network-offline notices gracefully.

**Acceptance Criteria 3**

Mobile registration shall integrate with Sprint 1 registration/OTP APIs and preserve form inputs on validation or network retry.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. First launch shows splash and onboarding with Skip/Get Started; returning valid session goes straight to home. | Test A: Fresh app launch -> tap Skip; Test B: Relaunch while logged in. | Test A routes to login; Test B lands directly on role mobile home. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Active mobile credentials route to role home; invalid/locked/offline attempts show clear messages without crashing. | Test A: Active Farmer login; Test B: Airplane mode login. | Test A lands on Farmer Mobile home; Test B shows network error prompt. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid mobile registration + OTP creates Pending account; inline errors preserve entered fields. | Action: Submit registration with invalid email -> fix -> verify OTP. | Inline error preserves form fields; corrected submission + OTP creates Pending account. |

---

### User Story (15.2): Farmer Mobile App

As a Farmer using the mobile app, I want mobile-optimized screens for Farm & Inventory, Contracts (with touch e-signature and PDF download), POS, Forecasting, and In-App Messaging, so that I can manage all farm and sales workflows directly from the field.

#### High-Level Requirement

The Farmer Mobile App shall provide responsive, touch-friendly mobile screens integrated with backend APIs for Farm & Inventory (9.3), Contracts (Sprint 6, supporting touch e-signature and mobile PDF download), Point of Sale (10.1), Forecasting (Sprint 13), and In-App Messaging (14.1).

All screens must adapt cleanly to small mobile viewports without overlapping controls or horizontal clipping, handle mobile keyboard overlap in chat, and keep web and mobile data synchronized in real time.

Network drops, background-to-foreground app resumes, and checkout retries must be handled safely with offline/retry banners and duplicate-submission protection.

#### High-Level Scenario

While at their farm, a Farmer opens GrainRise Mobile to update a crop harvest, draws their e-signature on screen to execute a Miller contract, records a farm-gate walk-in POS sale, checks weather risk alerts, and replies to a Miller in mobile chat.

> **[Insert UI Screenshot Here]**  
> *Figure 15.3: Farmer Mobile App Screens (Farm, Contracts, POS, Forecasting, Messages)*

```mermaid
flowchart TD
  Start([Farmer Mobile Home]) --> Nav{Select Mobile Module}
  Nav --> Farm[Farm & Inventory Screens 9.3]
  Nav --> Cont[Contracts + Touch E-Sign & PDF Sprint 6]
  Nav --> POS[Mobile POS Checkout 10.1]
  Nav --> Fore[Responsive Forecasting Charts Sprint 13]
  Nav --> Chat[Mobile Real-Time Messaging 14.1]
  Farm --> Sync[Sync with Backend & Handle Offline Retry]
  Cont --> Sync
  POS --> Sync
  Fore --> Sync
  Chat --> Sync
  Sync --> End([End])
```
*Figure 15.4: Farmer Mobile App Workflow Flowchart*

**Acceptance Criteria 1**

Farmer Mobile Farm, Inventory, and Contracts screens shall render cleanly on mobile viewports, support touch e-signature and PDF download, and sync with web.

**Acceptance Criteria 2**

Farmer Mobile POS and Forecasting screens shall adapt cleanly to small screens and prevent duplicate checkout submissions on network retry.

**Acceptance Criteria 3**

Farmer Mobile Messages shall handle mobile keyboard layout cleanly and resync missed messages on app foreground resume.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Updating inventory and e-signing a contract via touch on mobile must persist and reflect on web. | Action: Edit stock and touch-sign a contract on mobile viewport -> refresh web. | No clipped controls; stock and signed status sync immediately on web; PDF downloads cleanly. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Mobile POS completes sale with duplicate-submit guard; Forecasting charts render without horizontal clipping. | Action: Complete POS sale on mobile; open Demand/Climate charts on 375px width. | Sale deducts stock once with mobile receipt; charts fit cleanly with retry fallback. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Chat input remains visible above on-screen keyboard and syncs new messages after resuming from background. | Action: Focus chat input; background app while message arrives -> resume. | Input stays unobstructed and missed message syncs immediately upon resume. |

---

### User Story (15.3): Retailer Mobile App

As a Retailer using the mobile app, I want mobile-optimized screens for Warehouse Marketplace & Checkout, Order Tracking & Ratings, Store Inventory, Product Returns (with mobile camera upload), and Sales History, so that I can manage store procurement and sales from my smartphone.

#### High-Level Requirement

The Retailer Mobile App shall provide mobile-optimized screens integrated with backend APIs for Marketplace & Checkout (10.2–10.3), Order Tracking & Ratings (10.5), Retailer Inventory (9.7), Product Returns (10.6), and Sales History (10.7).

Mobile rating and return screens must support capturing photos via device camera or gallery selection while handling denied camera/gallery permissions gracefully without crashing.

Checkout and form actions must prevent duplicate order submissions during network instability and keep cart/inventory synchronized with web.

#### High-Level Scenario

From their store counter, a Retailer browses the Warehouse Marketplace on mobile, checks out a rice restock order, tracks delivery on the Orders screen, files a return with a smartphone camera photo for one damaged sack, and reviews daily Sales History.

> **[Insert UI Screenshot Here]**  
> *Figure 15.5: Retailer Mobile App Screens (Marketplace, Orders, Inventory, Returns, Sales)*

```mermaid
flowchart TD
  Start([Retailer Mobile Home]) --> Nav{Select Mobile Module}
  Nav --> Mkt[Marketplace & Checkout 10.2-10.3]
  Nav --> Ord[Order Tracking & Rating 10.5]
  Nav --> Inv[Store Inventory 9.7]
  Nav --> Ret[Returns + Mobile Camera Upload 10.6]
  Nav --> Hist[Sales History 10.7]
  Mkt --> Sync[Sync with Backend & Safe Retry]
  Ord --> Sync
  Inv --> Sync
  Ret --> Sync
  Hist --> Sync
  Sync --> End([End])
```
*Figure 15.6: Retailer Mobile App Workflow Flowchart*

**Acceptance Criteria 1**

Retailer Mobile Marketplace, Checkout, and Inventory screens shall render responsively, sync persistent cart/stock, and prevent duplicate order placement.

**Acceptance Criteria 2**

Retailer Mobile Orders and Returns screens shall support device camera/gallery photo uploads and handle denied permissions gracefully.

**Acceptance Criteria 3**

Retailer Mobile Sales History shall display filterable transactions and clean empty states on small screens.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Mobile cart persists across navigation, checkout prevents duplicate orders on network error, and inventory syncs on refresh. | Action: Add to cart -> checkout on mobile -> pull-to-refresh Inventory. | Layout is clean, cart persists, and inventory reflects accurate counts. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Taking/selecting a defect photo submits return; denying camera permission shows clear prompt without crashing. | Test A: Grant camera & file return; Test B: Deny camera on optional rating photo. | Test A uploads photo and creates return; Test B still allows rating submission without crash. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Date filters render cleanly on mobile viewports and show an empty state when zero sales match. | Action: Filter Sales History on mobile for a date with 0 sales. | Readable empty state displays with no layout overflow. |

---

### User Story (15.4): Driver Mobile App

As a Warehouse Driver or Miller Driver using the mobile app, I want mobile-optimized Duty List & Delivery Management screens (with camera POD), a Live GPS Tracking screen, and a Payments Collection screen, so that I can execute deliveries, share GPS, and submit remittances from the road.

#### High-Level Requirement

The Driver Mobile App shall provide touch-friendly screens integrated with Driver Duty Management (11.1 & 4.3, including mobile camera POD upload), Live Delivery Tracking (11.2, using native device GPS with active-tracking indicator), and Driver Payment Submission (11.4, supporting camera/gallery proof upload for GCash/Bank).

Denied camera or GPS permissions must be handled gracefully with clear instructions to enable permissions without crashing the app.

Status updates and payment submissions must preserve form state on network loss, show retryable error prompts, and prevent duplicate submissions or false status displays.

#### High-Level Scenario

A Driver opens GrainRise Driver Mobile, taps Mark In Transit on an assigned delivery, enables GPS live tracking during transit, captures a POD photo upon arrival, records a GCash collection with camera proof, and submits the collection to Finance.

> **[Insert UI Screenshot Here]**  
> *Figure 15.7: Driver Mobile App Screens (Duties, Live GPS Tracking, Payments)*

```mermaid
flowchart TD
  Start([Driver Mobile Home]) --> Duties[Duty List & Status Updates + Camera POD 11.1/4.3]
  Duties --> GPS[Live GPS Tracking Screen 11.2]
  Duties --> Pay[Record & Submit Collections + Proof 11.4]
  GPS --> Guard[Handle GPS/Camera Permissions & Network Retry]
  Pay --> Guard
  Guard --> End([End])
```
*Figure 15.8: Driver Mobile App Workflow Flowchart*

**Acceptance Criteria 1**

Driver Mobile Duty screens shall support touch-friendly sequential status updates, mobile camera POD capture, and safe network error handling.

**Acceptance Criteria 2**

Driver Mobile Live Tracking screen shall stream device GPS when permitted and display clear instructions if GPS is denied or off.

**Acceptance Criteria 3**

Driver Mobile Payments screen shall capture GCash/Bank proof via mobile camera/gallery and prevent duplicate submissions.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Status updates and POD camera capture work smoothly; network drop shows retry prompt without faking updated status. | Action: Update delivery status on mobile; simulate offline submit. | Online update syncs cleanly; offline submit preserves prior status and prompts retry. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Granted GPS displays active-tracking indicator and streams coordinates; denied GPS shows clear enable prompt. | Test A: Grant location permission; Test B: Deny location permission. | Test A streams coordinates cleanly; Test B displays clear instructions without crash. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Mobile payment submission uploads proof cleanly and preserves input on network retry. | Action: Record GCash collection with camera photo and submit to Finance. | Collection submits once with proof attached and appears in Finance view. |

---

### User Story (15.5): Account Profile Settings

As an authenticated GrainRise user (web or mobile), I want to update my profile information, change my password securely, persist my English/Filipino language preference, and (planned Data Privacy Act compliance) request a personal data export or account deletion with grace period, so that my account, language, and privacy rights are under my control.

#### High-Level Requirement

The system shall allow any authenticated user (web or mobile) to update their own profile information (name, contact details, profile photo) with format and duplicate-email validation and immediate header refresh, strictly blocking cross-user profile edits.

Users must be able to change their password by verifying their current password and entering a compliant new password, and switch interface language between English and Filipino with persistence across reloads and sessions.

For Data Privacy Act compliance (Planned – pending UAT confirmation for 15.5.7 & 15.5.8): users shall be able to request a downloadable copy of their personal data (JSON/CSV/ZIP via identity-verified time-limited link) and request account deletion with a cancellation grace period, blocking deletion while active contracts, pending deliveries, or unpaid payables/reimbursements exist and anonymizing personal/KYC data while preserving financial ledger integrity.

#### High-Level Scenario

A Farmer opens Account Profile Settings, updates their contact number and profile photo (immediately updating the top header), switches the interface language from English to Filipino and reloads to verify persistence, and updates their account password after verifying their current password.

> **[Insert UI Screenshot Here]**  
> *Figure 15.9: Account Profile Settings, Password & Language Preference Screen*

```mermaid
flowchart TD
  Start([Account Profile Settings]) --> Opt{Profile, Password, Language, or Privacy?}
  Opt -- Profile --> Prof[Validate & Save Name/Contact/Photo -> Refresh Header]
  Opt -- Password --> Pwd[Verify Current Password & Policy -> Update Password]
  Opt -- Language --> Lang[Switch English / Filipino -> Persist Across Sessions]
  Opt -- Privacy Planned --> Priv[Verify Identity -> Download My Data or Delete Account with Grace Period]
  Prof --> End([End])
  Pwd --> End
  Lang --> End
  Priv --> End
```
*Figure 15.10: Account Profile Settings Flowchart*

**Acceptance Criteria 1**

The system shall allow users to update their own profile details with validation and immediate header refresh, and enforce current-password and complexity checks on password change.

**Acceptance Criteria 2**

Switching interface language between English and Filipino shall update UI labels immediately and persist across page reloads and sessions.

**Acceptance Criteria 3**

[Planned] Data Privacy Act features shall require identity verification for Download My Data and enforce obligation checks and grace-period anonymization for Delete Account.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid profile update reflects in header; invalid email/phone or cross-user edit is blocked. | Action: Update name/photo -> Save; Test wrong current password on Change Password. | Profile updates immediately in header; wrong current password blocks change and keeps old password. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Switching English <-> Filipino must translate sidebar/page labels and persist after reload/re-login. | Action: Switch to Filipino -> hard reload page -> log out and back in. | UI labels remain in Filipino after reload and re-login. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Download My Data generates a verified time-limited archive; Delete Account blocks active contracts/unpaid obligations and anonymizes after grace period. | Test A: Request Download My Data with valid password/OTP; Test B: Request Delete Account while an Active contract exists. | Test A provides time-limited download link; Test B blocks deletion and lists blocking obligations. |

---
