# Sprint 14: Communication, News & Announcements

### User Story (14.1): In-App Messaging

As an authenticated GrainRise user (any role), I want to send and receive real-time in-app messages with other permitted roles, see live unread badge counts, and have prohibited words automatically filtered, so that supply-chain coordination stays fast and professional.

#### High-Level Requirement

The system shall provide a conversation list and chat window for authenticated users to send and receive direct messages with other permitted roles, blocking empty or whitespace-only messages and strictly isolating conversations to participants.

Messages must be delivered in real time over a live channel without manual page refresh, updating unread badge counts and notifications when the chat is closed, resetting unread count to zero when opened, and syncing missed messages upon reconnect.

Before saving and delivering any message, the system must apply the shared Profanity Filtering service (7.5) case-insensitively to mask or block prohibited terms while leaving clean messages unmodified.

#### High-Level Scenario

A Miller opens In-App Messaging to coordinate pickup timing with a contracted Farmer. Messages arrive in real time with unread count badges updating automatically; when a test message includes a word listed in Profanity Management, the filter masks/blocks it before delivery.

> **[Insert UI Screenshot Here]**  
> *Figure 14.1: Real-Time In-App Messaging & Unread Badges Screen*

```mermaid
flowchart TD
  Start([Start]) --> Conv[Select or Start Permitted Conversation]
  Conv --> Type[Type Message & Click Send]
  Type --> Empty{Non-Empty Message?}
  Empty -- No --> Block[Block Blank Message]
  Empty -- Yes --> Prof[Apply Shared Profanity Filter 7.5]
  Prof --> Save[Persist Message & Push Over Real-Time Channel]
  Save --> Badge[Update Unread Count -> Reset to 0 When Opened]
  Badge --> End([End])
```
*Figure 14.2: In-App Messaging Flowchart*

**Acceptance Criteria 1**

The system shall allow participants to send and receive direct messages while blocking blank messages and non-participant access.

**Acceptance Criteria 2**

Messages shall deliver in real time with live unread badge updates and reconnect synchronization.

**Acceptance Criteria 3**

The shared Profanity Filter (7.5) shall filter prohibited words case-insensitively before persisting messages.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Non-empty messages persist and display; blank messages are blocked; non-participants receive 403 Forbidden. | Test A: Send 'Pickup at 9 AM'; Test B: Send '   '; Test C: User C requests User A–B conversation. | Test A persists; Test B is blocked; Test C returns 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Online recipient receives messages immediately without refresh, unread count increments, and resets to 0 on opening. | Action: User A sends message while User B is on another page -> User B opens chat. | Unread badge increments in real time and resets to 0 when conversation is opened. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Prohibited words in any casing must be masked/blocked; clean messages deliver unmodified. | Prohibited word: 'badword'; Message: 'This is BADWORD test.' | Prohibited term is masked or blocked before saving and delivery. |

---

### User Story (14.2): Announcement Management & Publication

As a System Admin (publishing) and GrainRise user (reading), I want Admins to create, edit, schedule, and publish announcements targeted to specific user roles, so that relevant operational notices reach the right roles at the right time.

#### High-Level Requirement

The system shall provide an Announcement editor and management CRUD list strictly for System Admins requiring non-empty title, content, and at least one target user role.

Admins must be able to publish immediately or schedule a future publish timestamp. Scheduled announcements must remain hidden until their scheduled publish time arrives, then automatically become visible to targeted roles.

The announcements feed endpoint must filter strictly by the logged-in user's role so non-targeted roles never see announcements not meant for them.

#### High-Level Scenario

A System Admin drafts a system maintenance announcement targeted only to Warehouse Managers and Miller Managers and schedules it for tomorrow at 8:00 AM. It remains hidden until 8:00 AM, then appears on targeted Managers' dashboards while remaining hidden from Farmers and Retailers.

> **[Insert UI Screenshot Here]**  
> *Figure 14.3: Admin Announcement Management & Role Targeting Screen*

```mermaid
flowchart TD
  Start([Start]) --> Form[Admin Enters Title, Content, Target Roles & Publish/Schedule Time]
  Form --> Valid{Required Fields Valid?}
  Valid -- No --> Err[Block & Show Validation Errors]
  Valid -- Yes --> Save[Save Announcement]
  Save --> Time{Scheduled Time Reached?}
  Time -- No --> Hide[Remain Hidden from Users]
  Time -- Yes --> Show[Expose Strictly to Targeted User Roles]
  Show --> End([End])
```
*Figure 14.4: Announcement Management & Publication Flowchart*

**Acceptance Criteria 1**

The system shall allow System Admins to create, edit, and delete announcements with required-field validation while denying non-Admins.

**Acceptance Criteria 2**

Scheduled announcements shall remain hidden until the scheduled publish time arrives.

**Acceptance Criteria 3**

Published announcements shall be visible strictly to users in the selected target roles.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Blank title, content, or target roles must be blocked; non-Admins receive 403 Forbidden. | Test A: Blank title; Test B: Farmer calls create-announcement endpoint. | Blank fields show validation errors; Farmer receives 403 Forbidden. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Future-scheduled announcement must not appear before its publish time and must appear once reached. | Action: Schedule announcement for +5 minutes -> check before and after trigger time. | Hidden before scheduled time; automatically visible after scheduled time. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Announcement targeted to Farmers must appear for Farmers and not for Retailers. | Target Role: Farmer; Action: Log in as Farmer vs. Retailer. | Farmer sees announcement; Retailer does not. |

---

### User Story (14.3): News & Updates Management

As a System Admin (managing) and authenticated GrainRise user (reading & commenting), I want Admins to write, edit, publish, and unpublish news articles, and users to read published articles, post profanity-filtered comments, and report inappropriate comments for moderation, so that industry news and community discussions stay informative and safe.

#### High-Level Requirement

The system shall provide a News Management CRUD and publishing editor strictly for System Admins requiring non-empty title and content, supporting Publish/Unpublish states so draft or unpublished articles remain hidden from regular users.

Authenticated users must be able to browse published articles in reverse-chronological order and open full article pages.

Authenticated users must be able to post non-empty comments filtered through the shared Profanity Filter (7.5) and report inappropriate comments via the Report Comment modal for System Admin moderation (hide/delete).

#### High-Level Scenario

A System Admin publishes an article on NFA palay buying prices. Authenticated Farmers read the article and post comments (automatically filtered for profanity). When an off-topic abusive comment is reported via Report Comment, the System Admin moderates and removes it.

> **[Insert UI Screenshot Here]**  
> *Figure 14.5: News & Updates Feed, Comments & Report Moderation Screen*

```mermaid
flowchart TD
  Start([Start]) --> Admin[Admin Creates / Edits / Publishes Article]
  Admin --> Read[Users Read Published Articles Only]
  Read --> Comm[User Posts Non-Empty Comment -> Apply Profanity Filter 7.5]
  Comm --> Rep{Inappropriate Comment Reported?}
  Rep -- Yes --> Mod[Admin Moderates: Hide / Delete Reported Comment]
  Rep -- No --> End([End])
  Mod --> End
```
*Figure 14.6: News & Updates Management Flowchart*

**Acceptance Criteria 1**

The system shall allow System Admins to create, edit, publish, unpublish, and delete news articles while enforcing title/content validation and Admin RBAC.

**Acceptance Criteria 2**

Authenticated users shall browse and read published News & Updates articles in reverse-chronological order.

**Acceptance Criteria 3**

Comments shall be profanity-filtered, block empty submissions, and support user reporting and Admin moderation.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Blank title/content is blocked; unpublishing hides the article from users; non-Admins receive 403 Forbidden. | Action: Publish article -> verify user sees it -> Unpublish -> verify hidden. | Published article displays cleanly; unpublished article is hidden; non-Admin edit gets 403. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. News & Updates list must exclude drafts and render full article content on selection. | Action: Regular user opens News & Updates with 2 published and 1 draft article. | Only the 2 published articles appear in newest-first order. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Empty comment is blocked; profanity is filtered; reported comment can be hidden/deleted by Admin. | Action: Post comment with prohibited word; report comment -> Admin deletes it. | Profanity is filtered; reported comment is removed after Admin moderation. |

---

### User Story (14.4): Public Article Preview

As an unauthenticated Guest visitor, I want to open a shared public article link and read the published article in read-only mode without logging in, so that GrainRise news can be shared externally.

#### High-Level Requirement

The system shall expose a public read-only endpoint and frontend route rendering published News & Updates articles (14.3) without requiring authentication or redirecting to /login.

Requesting a public URL for an unpublished draft or nonexistent article ID must return a clean 404 Not Found response without exposing draft content.

Unauthenticated visitors on public preview pages must be kept in read-only mode (commenting disabled or prompting to sign in).

#### High-Level Scenario

A Farmer shares a GrainRise market-update article URL with a friend who has no account. Clicking the link opens the published article directly in read-only mode without a login gate; attempting to open a draft article URL returns 404 Not Found.

> **[Insert UI Screenshot Here]**  
> *Figure 14.7: Public Article Preview (Guest Read-Only) Screen*

```mermaid
flowchart TD
  Start([Guest Opens Shared Article URL]) --> Check{Article Exists & Published?}
  Check -- No --> NotFound[Return 404 Not Found Without Exposing Draft]
  Check -- Yes --> Render[Render Public Read-Only Article Without Login]
  Render --> Comment[Disable Commenting / Prompt Login]
  Comment --> End([End])
  NotFound --> End
```
*Figure 14.8: Public Article Preview Flowchart*

**Acceptance Criteria 1**

Shared URLs for published articles shall render cleanly in read-only mode without requiring login.

**Acceptance Criteria 2**

Unpublished draft or invalid article IDs shall return 404 Not Found without leaking draft content.

**Acceptance Criteria 3**

Unauthenticated guests shall be prevented from posting comments directly from public preview pages.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Opening a published article's public link in an incognito session must display the article without login redirect. | Action: Open /public/articles/<published-id> logged out. | Full published article renders cleanly in read-only mode. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Requesting a draft or nonexistent article ID must return 404 Not Found. | Action: Open public URL for a Draft article ID and a nonexistent ID. | 404 Not Found page displays and no draft content is exposed. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Comment input must be disabled or prompt login for unauthenticated visitors. | Action: Guest clicks comment area on public article page. | Commenting is blocked and user is prompted to log in. |

---

### User Story (14.5): Help Center

As a GrainRise user (seeking help) and System Admin (managing FAQs and support inquiries), I want to browse Admin-managed FAQs, submit and track support inquiries, and use the floating in-app chatbot assistant across pages, so that common questions and support issues are resolved efficiently.

#### High-Level Requirement

The system shall provide FAQ CRUD management strictly for System Admins (requiring non-empty question and answer) with changes immediately reflected on the user-facing Help Center FAQ page.

Users must be able to submit support inquiries with required fields (creating status Open), while System Admins review and update inquiry statuses (e.g., In Progress / Resolved), enforcing RBAC so non-Admins cannot view other users' inquiries or alter statuses.

The system shall mount a FloatingChatbot assistant widget across application pages that opens/closes non-disruptively without losing unsaved page state, answers quick help queries, and ignores empty submissions.

#### High-Level Scenario

A Retailer clicks the FloatingChatbot widget for quick navigation help, checks the Help Center FAQ page managed by Admins, and submits a support inquiry regarding a delivery question. A System Admin reviews the Open inquiry in the Admin queue and updates its status to Resolved.

> **[Insert UI Screenshot Here]**  
> *Figure 14.9: Help Center FAQs, Support Inquiries & Floating Chatbot Screen*

```mermaid
flowchart TD
  Start([User Needs Help]) --> Opt{FAQ, Chatbot, or Support Inquiry?}
  Opt -- FAQ --> Browse[Browse Admin-Managed FAQs]
  Opt -- Chatbot --> Bot[Open FloatingChatbot & Query Non-Disruptively]
  Opt -- Inquiry --> Form[Submit Required Inquiry Fields -> Status Open]
  Form --> Admin[Admin Reviews & Updates Status to In Progress / Resolved]
  Browse --> End([End])
  Bot --> End
  Admin --> End
```
*Figure 14.10: Help Center & Support Flowchart*

**Acceptance Criteria 1**

System Admins shall manage Help Center FAQs with validation, immediately updating the user FAQ page while blocking non-Admin edits.

**Acceptance Criteria 2**

Users shall submit support inquiries with required-field validation, and Admins shall review and update inquiry statuses.

**Acceptance Criteria 3**

The FloatingChatbot widget shall open/close cleanly across pages without disrupting page state or sending blank messages.

#### Test Scripts

**Test Scripts – Acceptance Criteria 1**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Admin FAQ CRUD updates user page immediately; empty Q&A is blocked; non-Admin edits return 403. | Action: Admin adds FAQ -> verify on user Help Center; Test blank question. | New FAQ displays to users; blank question fails validation; non-Admin edit gets 403. |

**Test Scripts – Acceptance Criteria 2**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Valid inquiry creates Open ticket; blank fields are blocked; Admin status update persists; non-Admin triage returns 403. | Action: User submits inquiry -> Admin sets Resolved; non-Admin tries updating status. | Ticket creates and updates cleanly; unauthorized triage returns 403. |

**Test Scripts – Acceptance Criteria 3**

| High-Level Requirement | Test Data | Expected Scenario |
|---|---|---|
| 1. Opening, querying, and closing FloatingChatbot must preserve underlying page state and block blank queries. | Action: Open chatbot on a form page, try blank send, send valid query, then close. | Blank send is ignored, valid query replies cleanly, and underlying form values remain intact. |

---
