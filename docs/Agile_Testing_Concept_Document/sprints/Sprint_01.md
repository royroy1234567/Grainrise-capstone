# Sprint 1: User Onboarding & Registration

### User Story (1.1): Users Registration (Miller, Warehouse Manager, Farmer, Retailer)

As a prospective supply chain partner (Miller, Warehouse Manager, Farmer, or Retailer), I want to register an account by selecting my role, verifying my contact via OTP, completing role-specific KYC/RSBSA and ID/face screening, accepting platform policies, and completing my profile on first login, so that I can securely access GrainRise and operate with verified credentials.

#### High-Level Requirement

The system shall provide a role-based registration portal allowing prospective users to register as a Miller, Warehouse Manager, Farmer, or Retailer. Upon selecting a role, the system must present a multi-step registration form capturing Personal Information, Address Information, and Account Details (email address, mobile number, and password meeting strength rules), while preventing duplicate email or mobile registrations and requiring explicit acceptance of the Privacy Policy, Terms & Conditions, and Fare Policy before submission.

The system must verify the registrant's email address or mobile number using a time-limited 6-digit One-Time Password (OTP) with a resend countdown timer and resend limit. Upon OTP verification, the system must guide the registrant through role-specific compliance steps: Millers, Warehouse Managers, and Retailers upload required KYC documents (PNG, JPG, JPEG, WEBP, PDF up to 10 MB) and undergo Philippine government ID OCR and live selfie face screening; Farmers submit their RSBSA registration number and supporting document, flagging the registration as For RSBSA Verification.

Upon valid submission, the system must create the account with status Pending for System Admin review. Once approved by an Admin, the newly activated user must be routed to the Complete Profile onboarding flow (/complete-profile) on first login to finalize required business or farm profile fields before accessing their role dashboard.

#### High-Level Scenario

A prospective partner opens the GrainRise registration portal, selects their role (Miller, Warehouse Manager, Farmer, or Retailer), and completes their personal, address, and account information while accepting the Privacy Policy, Terms & Conditions, and Fare Policy. They verify their email or mobile number via a 6-digit OTP, complete Philippine ID OCR and face screening, and submit role-specific KYC documents (or RSBSA details for Farmers). The system creates the account in Pending status for System Admin review. Once approved, the user signs in, completes any remaining profile details on /complete-profile, and enters their role dashboard.

> **[Insert UI Screenshot Here]**  
> *Figure 1.1: GrainRise User Registration Gateway*

```mermaid
flowchart TD
  Start([Start]) --> Role[Select Role & Fill Form]
  Role --> Policy{Policies Accepted & Valid?}
  Policy -- No --> Role
  Policy -- Yes --> OTP[Send & Verify 6-Digit OTP]
  OTP --> OTPValid{OTP Valid?}
  OTPValid -- No --> OTP
  OTPValid -- Yes --> KYC[Upload Role KYC / RSBSA & ID/Face Screening]
  KYC --> Submit[Create Pending Account]
  Submit --> Approve[Admin Approves Account]
  Approve --> Onboard[Complete Profile on First Login]
  Onboard --> End([Access Role Dashboard])
```
*Figure 1.2: GrainRise User Registration & Onboarding Flowchart*

**Acceptance Criteria 1**

The system shall validate all mandatory registration fields, password strength, unique email/mobile, and mandatory policy consent (Privacy Policy, Terms & Conditions, Fare Policy) across all roles.

**Acceptance Criteria 2**

The system shall verify the registrant's email or mobile number via a time-limited 6-digit OTP with resend cooldown and expiry handling.

**Acceptance Criteria 3**

The system shall validate role-specific KYC/RSBSA documents, execute Philippine ID OCR and face screening, create Pending accounts, and enforce first-login Complete Profile onboarding.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. The system must require all mandatory role-specific fields and policy consent before proceeding. | Action: Leave Last Name blank or leave Privacy Policy/Terms checkbox unchecked; click Next/Submit. | The system prevents progression, highlights missing fields, and displays clear field-level validation prompts. |
| 2. Email and mobile number must follow valid formats and not duplicate an existing account. | Valid: juan.delacruz@gmail.com / 09171234567; Invalid: juan@gmail,com or already registered email. | Invalid formats or duplicate email/mobile are rejected with specific validation errors. |
| 3. Password must meet complexity rules and match Confirm Password. | Valid: Farmer2026! (matching); Invalid: farmer1 or mismatched confirmation. | Real-time strength checks enforce policy; weak or mismatched passwords block progression. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. The system must send a 6-digit OTP to the selected email or mobile number and start a resend countdown. | Action: Select Email or SMS verification and click Send OTP. | A 6-digit OTP is delivered to the chosen contact and a resend countdown timer starts. |
| 2. The system must validate entered OTP and reject invalid, expired, or already-used codes. | Valid: active 6-digit OTP; Invalid: 000000 or expired OTP. | Valid OTP advances to the next step; invalid/expired OTP displays an error and blocks progression. |
| 3. The system must allow resending OTP after countdown expires while enforcing resend limits. | Action: Wait for timer to reach 00:00 and click Resend OTP; exceed max resend attempts. | A new OTP invalidates the prior code and resets the timer; exceeding the limit shows a cooldown message. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. The system must validate KYC/RSBSA document formats (PNG, JPG, JPEG, WEBP, PDF) and size limit (<= 10 MB) and flag Farmer accounts for RSBSA verification. | Valid: business_permit.pdf (2.4 MB) / RSBSA ID; Invalid: doc.bmp (15 MB). | Valid files upload with preview/remove options and Farmers are flagged For RSBSA Verification; invalid files show format/size errors. |
| 2. The system must screen uploaded Philippine government ID via OCR and live selfie verification. | Valid: Clear PhilSys/Driver's License + matching selfie; Invalid: Blurry ID or mismatched face. | Valid ID and face pass screening; unreadable OCR or mismatch displays a retry prompt without accepting unverified screening. |
| 3. Upon submission, the account must be created as Pending, and after Admin approval, first login must redirect to /complete-profile. | Action: Submit registration -> Admin approves -> User logs in for the first time. | Account is created as Pending; on first login after approval, user is routed to /complete-profile and must save required profile fields before accessing the dashboard. |

---
