# Sprint 2: Security & Access Control

### User Story (2.1): Role-Based Access Control (RBAC) Login

As a registered GrainRise user (System Admin, Farmer, Retailer, Warehouse/Miller Manager, Branch Manager, Encoder, Procurement, Logistics, Finance, Sales, or Driver), I want to authenticate through a secure login gateway with role-based access enforcement, account lockout, password recovery, and payment security verification, so that only authorized active users can access permitted modules and execute sensitive payouts.

#### High-Level Requirement

The system shall provide a single login gateway (/login, plus /admin-login for System Admin) authenticating registered users via email/username and password and redirecting authenticated users to their role-specific dashboard. Before issuing a session token, the system must verify account status and block login for Pending, Rejected, Suspended, or Deactivated accounts with status-specific messages while showing generic invalid-credential messages for wrong passwords or unknown accounts.

The system must enforce Role-Based Access Control (RBAC) across both frontend navigation/protected routes and backend API permission middleware, returning 401 Unauthorized for unauthenticated requests and 403 Forbidden for cross-role or cross-branch access attempts. All authentication and key security events must be recorded in system_activity_logs on the backend.

The system must enforce temporary account lockout after repeated consecutive failed login attempts (resetting on successful login or lock expiry), provide Forgot Password (/forgot-password) and Login Assistance (/login-assistance) recovery flows, and require Finance/Manager roles to verify a secondary Payment Security Password (with 15-minute failed-attempt lockout and OTP-based recovery) before executing financial payouts.

#### High-Level Scenario

A registered GrainRise user enters their credentials at the login gateway. The system verifies the credentials, confirms the account is Active, logs the event in system_activity_logs, and redirects the user to their role's dashboard showing only authorized sidebar menus. If the user attempts to navigate directly to another role's URL or API, access is denied with 403 Forbidden. Repeated failed logins trigger a temporary lockout, forgotten passwords are recovered via /forgot-password or /login-assistance, and Finance/Manager users verify their secondary payment security password before releasing payouts.

> **[Insert UI Screenshot Here]**  
> *Figure 2.1: GrainRise RBAC Login Gateway*

```mermaid
flowchart TD
  Start([Start]) --> Creds[Enter Credentials]
  Creds --> Valid{Valid Credentials?}
  Valid -- No --> Lock{Threshold Reached?}
  Lock -- Yes --> Locked[Lock Account & Show Remaining Time]
  Lock -- No --> Creds
  Valid -- Yes --> Status{Account Active?}
  Status -- No --> Block[Block Login & Show Status Notice]
  Status -- Yes --> RBAC[Issue Token, Log Event & Load Role Dashboard]
  RBAC --> End([End])
```
*Figure 2.2: GrainRise RBAC Authentication & Security Flowchart*

**Acceptance Criteria 1**

The system shall authenticate Active accounts via the login gateway, block non-Active accounts with status-specific notices, and show generic errors for invalid credentials.

**Acceptance Criteria 2**

The system shall strictly enforce Role-Based Access Control (RBAC) across UI routes and API endpoints, returning 401/403 for unauthorized requests.

**Acceptance Criteria 3**

The system shall enforce login lockout after repeated failures, provide Forgot Password and Login Assistance recovery, and enforce secondary Payment Security Password verification with OTP recovery.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid Active user credentials must authenticate and redirect to the role-specific dashboard while recording an audit entry. | Action: Log in with an Active Warehouse Manager account at /login. | Session/token is issued, login event is logged in system_activity_logs, and user lands on /warehouse-manager/dashboard. |
| 2. Invalid credentials must be rejected with a generic message without revealing account existence. | Valid email with wrong password, or unregistered email. | System displays a generic invalid-credentials error and grants no access. |
| 3. Pending, Rejected, Suspended, or Deactivated accounts must be blocked with status-specific messages. | Action: Attempt login with a Pending or Suspended account using correct password. | Login is blocked, no token is issued, and a status-specific message is displayed. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Sidebar navigation and landing workspace must display only modules permitted for the user's role. | Action: Log in as Warehouse Procurement Officer. | Sidebar shows Receiving Orders, Goods Receipt, Returns, Receiving History, Suppliers, and Payment History only. |
| 2. Direct navigation or API calls to unauthorized role routes must be blocked with 403 Forbidden. | Action: Logged-in Finance user navigates directly to /admin/dashboard or calls Admin API. | Backend returns 403 Forbidden and frontend redirects to an unauthorized screen. |
| 3. Unauthenticated access to protected routes or APIs must return 401 Unauthorized and redirect to login. | Action: Open /warehouse-manager/dashboard in a logged-out browser session. | User is redirected to /login and API returns 401 Unauthorized. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Repeated consecutive failed login attempts must temporarily lock the account and display remaining lock time. | Action: Enter wrong password repeatedly until lockout threshold is reached. | Account is temporarily locked, remaining lock time is shown, and counter resets upon valid login after expiry. |
| 2. Users must be able to reset forgotten passwords via time-limited reset link or submit a Login Assistance request. | Action: Request reset on /forgot-password with registered email; test expired token; submit /login-assistance. | Valid token updates password per policy; expired token is rejected; Login Assistance records the recovery ticket. |
| 3. Finance/Manager payouts must require a valid Payment Security Password with 15-minute failed-attempt lockout and OTP recovery. | Action: Enter wrong payment security password until locked; use PaymentSecurityForgotModal with OTP to reset. | Repeated failures trigger a 15-minute payout lockout; valid OTP resets the payment security password. |

---
