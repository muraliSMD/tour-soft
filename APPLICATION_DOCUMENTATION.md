# PlayNexa — Application Modules & Flow Documentation

> **Application Name:** PlayNexa (`tor-soft` / `tour-soft`)  
> **Domain:** Multi-Tenant Sports (Badminton) Academy, Tournament & Live Match Management SaaS Platform  
> **Tech Stack:** Next.js 16 (App Router), React 19, MongoDB & Mongoose 9, Zustand 5, Tailwind CSS 4, JWT + bcryptjs, Nodemailer (OTP), Server-Sent Events (SSE), Meta WhatsApp Cloud API / `wa.me`

---

## 1. Architecture & Multi-Tenancy Overview

PlayNexa is a **multi-tenant SaaS platform** with **4 Role-Based Access Control (RBAC)** tiers and **slug-based tenant routing** (`/:slug/<section>` rewritten by `src/middleware.js` to `/dashboard/<section>`):

| Role | Scope | Access Level |
| :--- | :--- | :--- |
| **Platform Owner (`owner`)** | Global (Cross-Tenant) | Manages all Academies (tenants), subscriptions/activation status, Academy Admins, Demo Requests, Global Players Directory, Upcoming Tournaments, and Support Tickets. Can switch tenant context via `X-Tenant-Id` or `?tenantId=`. |
| **Academy Admin (`admin`)** | Single Locked Tenant (`tenantId`) | Full control of their academy: profile & settings, Tournaments, Knockout Draws & Brackets, Registrations, Teams, Indoor Players & Batches, Monthly Fees & WhatsApp Reminders, Attendance & Reports, Referees/Users, Partner/Community Tournaments, Live TV, and Support Tickets. |
| **Referee (`referee`)** | Single Locked Tenant (`tenantId`) | Views assigned tournaments & matches, runs Live Match Scoring (points, undo, target score confirmation, match timer with start/pause/auto-pause), opens Live TV, and submits Support Tickets. |
| **Player (`player`)** | Global (Not locked to one tenant) | Explores & registers for open/city tournaments, tracks own registrations & match history, manages Player Profile & Rankings, browses the Players Directory, and submits Support Tickets. |
| **Public / Guest (Unauthenticated)** | Public Pages & APIs | Views Landing, Features, Pricing, About, Contact, News, Badminton overview, Public Academies list/profiles, Public Tournament Details & Live Scores only (must sign in as Player to view Brackets, Matches & Participants), Public Registration pages, Live Scores page (real-time SSE), and submits Demo Requests. |

---

## 2. Implemented Modules Inventory

### Module 1: Public Marketing & Discovery Portal
* **Pages:**
  * `/` — Landing page (Hero Slider, Featured Tournaments, FAQs)
  * `/features`, `/pricing`, `/about`, `/contact`, `/badminton`, `/news`
  * `/academies`, `/academies/[id]` — Public academy directory & academy profile
  * `/tournaments/[id]`, `/tournamentdetails` — Public tournament listing & detail view (guests see Academy/Tournament Details + Live Scores only; Brackets, Full Matches, and Participants require Player sign-in)
  * `/tournaments/[id]/register`, `/register/[id]` — Public tournament registration forms
  * `/live` — Public real-time live scores viewer
* **APIs:**
  * `/api/public/tournaments`, `/api/public/tournaments/[id]`, `/api/public/tournaments/[id]/teams`
  * `/api/public/registrations`
  * `/api/public/live`, `/api/public/live/stream` (Server-Sent Events)
  * `/api/news`, `/api/locations` (country/state/city lookup via `country-state-city`)
  * `/api/demo-requests` (public lead capture)

---

### Module 2: Authentication, Email OTP Verification & Account Management
* **Pages:** `/login`, `/signup`, `/verify-email`, `/forgot-password`, `/dashboard/settings`
* **APIs:**
  * `/api/auth/register` — Rate-limited signup. Players receive a stateless signed `otpToken` + 6-digit email OTP (DB write happens only after OTP verification). Elevated roles (`admin`, `referee`) require an authenticated `owner`/`admin` JWT.
  * `/api/auth/verify-email` — Verifies 6-digit OTP, creates `User` + independent `PlayerProfile` (players can optionally update their Academy later in their Profile), and issues 30-day JWT.
  * `/api/auth/login` — Authenticates credentials, checks `user.isActive` and academy `isActive` status, returns JWT + tenant slug.
  * `/api/auth/check-email` — Email availability check.
  * `/api/auth/forgot-password` — Password reset flow.
  * `/api/profile` — Profile updates & password changes.
* **Security & Middleware (`src/lib/auth.js`, `src/lib/tenant.js`, `src/lib/rateLimit.js`):**
  * JWT Bearer authentication (`protect`), admin role enforcement (`requireAdmin`), strict tenant isolation (`resolveTenantContext`, `withTenantFilter`, `assertTenantAccess`), and automatic blocking of deactivated users or deactivated academy tenants.

---

### Module 3: Multi-Tenant Academy & Subscription Management
* **Models:** `Academy` (`tenantId`, `slug`, `location` GeoJSON, `sports`, `isVerified`, `isActive`, `subscription`)
* **Pages:**
  * `/dashboard/academies` — List academies (Owner sees all; Admin sees own)
  * `/dashboard/academies/create` — Create academy & generate unique `tenantId` (`ten_*`)
  * `/dashboard/academies/[id]` (Overview, `/profile`, `/settings`, `/team`)
* **APIs:**
  * `/api/academies`, `/api/academies/[id]`
  * `/api/academies/[id]/status` — Platform Owner activates/deactivates an academy tenant and manages `Basic` / `Pro` subscription plans (`trial`, `active`, `past_due`, `expired`, `cancelled`, manual activation, webhook signature verification ready in `src/lib/subscription.js`)
  * `/api/academies/[id]/members`, `/api/academies/[id]/tournaments`

---

### Module 4: User & Staff Management
* **Models:** `User` (`owner`, `admin`, `referee`, `player`)
* **Pages:** `/dashboard/users`, `/dashboard/admin/[id]`
* **APIs:** `/api/users`, `/api/users/[id]`, `/api/users/send-otp`
* **Capabilities:**
  * Platform Owner creates/manages Academy Admins and links them to tenants.
  * Academy Admin creates/manages tenant-scoped Referees and staff, toggles `isActive` status, and verifies emails via OTP.

---

### Module 5: Tournament Lifecycle, Brackets & Knockout Draw Engine
* **Models:** `Tournament`, `KnockoutDraw`, `Match`
* **Pages:**
  * `/dashboard/tournaments` & `/dashboard/tournaments/create`
  * `/dashboard/tournaments/[id]` — Overview
  * `/dashboard/tournaments/[id]/profile` & `/settings`
  * `/dashboard/tournaments/[id]/registrations` & `/participants` & `/register`
  * `/dashboard/tournaments/[id]/knockout-draw` — Seeded Knockout Draw Builder
  * `/dashboard/tournaments/[id]/brackets` — Visual Bracket Viewer (`BracketViewer.jsx`)
  * `/dashboard/tournaments/[id]/matches` & `/matches/[matchId]`
  * `/dashboard/community-tournaments` — Partner/Community tournaments shared across academies
  * `/dashboard/teams` — Teams overview
* **APIs:**
  * `/api/tournaments`, `/api/tournaments/[id]`, `/api/tournaments/community`
  * `/api/tournaments/[id]/start` — Generates Round 1 fixtures for **Knockout** or **League / Round Robin** (auto-calculates pools: `<11` teams → pool size 3; `11–12` → size 4; `>12` → min 4 pools, max 6 per pool)
  * `/api/tournaments/[id]/generate-playoffs` — Advances top league pool teams into knockout playoffs
  * `/api/tournaments/[id]/knockout-draw` — Ranking-seeded knockout draw generator, Bye placement, slot swapping (blocked if affected match has started), late-entry insertion into last Bye, draft → publish workflow with revision history
  * `/api/tournaments/[id]/reset` — Resets generated matches/draw
  * `/api/teams`
* **Key Rules:** Age category validation (`U-9` to `Veterans 45+`, `ageCutoffDate` via `src/lib/tournamentAge.js`), eligibility categories (`Open`, `Beginner`, `Non-Medalist`, `Intermediate`, `Medalist`, `Advanced / Pro`), registration scope (`open`, `city`, `internal`), shareable registration widget (`ShareRegistrationWidget.jsx`).

---

### Module 6: Tournament Registrations & Entry Fee Tracking
* **Models:** `Registration`
* **Pages:** `/dashboard/tournaments/[id]/registrations`, `/tournaments/[id]/register`, `/register/[id]`
* **APIs:**
  * `/api/tournaments/[id]/register`, `/api/tournaments/[id]/manual-register`, `/api/tournaments/[id]/registrations`, `/api/tournaments/[id]/partner-check` (validates doubles partner eligibility/duplicates)
  * `/api/registrations`, `/api/registrations/[id]`
  * `/api/registrations/[id]/approve`, `/api/registrations/[id]/reject`, `/api/registrations/[id]/mark-paid` (manual or online payment tracking)
  * `/api/player/registrations` — Logged-in player's registration history

---

### Module 7: Live Match Scoring, Referee Console & Real-Time Broadcast (Live TV)
* **Models:** `Match` (`scoreHistory`, `targetScore`, `targetScoreConfirmed`, `elapsedSeconds`, `timerRunning`, `autoPaused`)
* **Pages:**
  * `/dashboard/referee/matches` & `/dashboard/referee/tournaments/[id]` — Referee's assigned matches
  * `/dashboard/matches/[id]/score` — Live Scoring Console
  * `/dashboard/live-tv` — Full-screen Broadcast/Court Display (`LiveBroadcastScreen.jsx`)
  * `/live` — Public live scoreboard
* **APIs:**
  * `/api/matches`, `/api/matches/[id]`, `/api/matches/tournament/[id]`, `/api/matches/assigned`, `/api/matches/live`
  * `/api/matches/[id]/assign-referee`
  * `/api/matches/[id]/score` — Increments points, records `scoreHistory`, detects winner upon reaching `targetScore`, auto-advances knockout winners, emits SSE update
  * `/api/matches/[id]/undo` — Reverts last scored point from `scoreHistory`
  * `/api/matches/[id]/timer` — Start/pause/resume match timer
  * `/api/public/live/stream` — Real-time **Server-Sent Events (SSE)** backed by `src/lib/liveEvents.js`
* **Background Safety (`src/lib/autoPauseMatches.js`):** Automatically pauses stale running match timers after 1 hour of inactivity without double-counting elapsed time.

---

### Module 8: Indoor Academy Operations (Members, Batches, Attendance & Monthly Fees)
* **Models:** `Member` (`training` / `player`, `children` / `adult`, `fees[]`), `Batch`, `Attendance`
* **Pages:**
  * `/dashboard/indoor-players`, `/dashboard/indoor-players/add`, `/dashboard/indoor-players/[id]`
  * `/dashboard/indoor-players/attendance` — Daily batch attendance marking
  * `/dashboard/attendance/reports` — Attendance analytics & reports
  * `/dashboard/fees` — Monthly fee ledger & reminder dispatch
* **APIs:**
  * `/api/members`, `/api/members/[id]`, `/api/members/[id]/fees`
  * `/api/batches`, `/api/batches/[id]`
  * `/api/attendance` (unique per `tenantId + date + batch`)
  * `/api/fees` — Monthly fee status aggregation (`paid`, `partial`, `pending`, payment methods: `cash`, `upi`, `card`, `bank_transfer`, `other`)
  * `/api/fees/notify` — Hybrid **WhatsApp Fee Reminders** (`src/lib/whatsapp.js`): sends via **Meta WhatsApp Cloud API** if configured, or generates pre-filled `wa.me` click-to-chat links as fallback; tracks `lastNotifiedAt` & `notifyCount`.

---

### Module 9: Global Players Directory, Profiles & Ranking System
* **Models:** `PlayerProfile` (dedicated `players` collection)
* **Pages:**
  * `/dashboard/player` — Player Dashboard
  * `/dashboard/player/tournaments` — Explore & join tournaments
  * `/dashboard/player/directory` — Searchable global players directory
  * `/dashboard/player/profile` & `/dashboard/player/profile/[id]` — Player stats, bio, skill level, playing hand, match history
* **APIs:** `/api/players`, `/api/players/me`, `/api/players/[id]`
* **Ranking Engine (`src/lib/playerRanking.js`, `src/lib/playerMatchStats.js`):**
  * Awards placement points from completed tournaments: **Champion = 10,000 pts**, **Runner-Up = 8,000 pts**, **Semi-Finalist = 5,000 pts**.
  * Computes global rankings and combined pair points for seeding doubles knockout draws.

---

### Module 10: Notifications, Support Tickets, Demo Requests & Media Upload
* **Models:** `Notification`, `NotificationState`, `SupportTicket`, `DemoRequest`
* **Pages:**
  * `/dashboard/support` — Ticketing system with threaded replies (`open` → `in_progress` → `resolved` → `closed`)
  * `/dashboard/demo-requests` — Owner lead CRM (`new` → `contacted` → `demo_scheduled` → `converted` → `closed`)
  * Topbar notification bell (`Topbar.jsx`)
* **APIs:**
  * `/api/notifications` — Role/user/tenant-targeted notifications (`tournament_registration`, `community_tournament`, `fee_unpaid`, `support_ticket`, `support_reply`, `match`, `demo`) with per-user `readBy` & deduplication
  * `/api/support-tickets`, `/api/support-tickets/[id]`
  * `/api/demo-requests`, `/api/demo-requests/[id]`
  * `/api/upload` — Image upload handler (logos, banners, galleries)

---

## 3. End-to-End Application Flows (Flowchart Blueprint)

Use the diagrams and step-by-step flows below as the exact blueprint for building your flowchart.

### 3.1 Master Entry, Authentication & Role Routing Flow

```mermaid
flowchart TD
    A[Visitor Opens PlayNexa] --> B{Authenticated?}
    B -- No --> C[Public Portal: Home / Features / Pricing / Live Scores / Public Tournaments / Academies]
    C --> C1[Submit Demo Request]
    C --> C2[Public Tournament Registration]
    C --> D[Click Login / Signup]

    D --> E{Action?}
    E -- Player Signup --> F[POST /api/auth/register -> Generate 6-digit OTP + Signed otpToken]
    F --> G[Email OTP Sent via Nodemailer]
    G --> H[POST /api/auth/verify-email -> Verify OTP]
    H --> I[Create User + PlayerProfile in MongoDB -> Issue JWT]

    E -- Login --> J[POST /api/auth/login -> Validate Credentials]
    J --> K{User Active & Academy Tenant Active?}
    K -- No --> L[Block Access / Show Deactivated Message]
    K -- Yes --> M[Issue 30-Day JWT + Resolve Tenant Slug]

    I --> N[Middleware Rewrites /:slug/section -> /dashboard/section]
    M --> N
    B -- Yes --> N

    N --> O{User Role?}
    O -- owner --> P[Platform Owner Dashboard]
    O -- admin --> Q[Academy Admin Dashboard]
    O -- referee --> R[Referee Dashboard]
    O -- player --> S[Player Dashboard]
```

---

### 3.2 Platform Owner Flow (SaaS Governance & Onboarding)

```mermaid
flowchart LR
    O[Owner Dashboard] --> D1[Review Demo Requests]
    D1 --> D2[Update Lead Status: new -> contacted -> demo_scheduled -> converted]
    D2 --> A1[Create Academy & Auto-Generate tenantId]
    A1 --> A2[Create Academy Admin User linked to tenantId]
    A2 --> S1[Manage Subscription: Basic / Pro & Trial / Active]
    S1 --> S2{Subscription Valid?}
    S2 -- No --> S3[Deactivate Academy Tenant -> Blocks Admin/Referee Sessions]
    S2 -- Yes --> S4[Academy Active]
    O --> T1[Handle Support Tickets from Academies / Referees / Players]
    O --> U1[Monitor All Upcoming Tournaments & Global Players Directory]
```

---

### 3.3 Tournament & Live Match Lifecycle Flow (Core Engine)

```mermaid
flowchart TD
    T0[Admin Creates Tournament: Draft Status] --> T1[Configure Format, Event, Age/Eligibility Rules, Scope, Entry Fee]
    T1 --> T2[Share Registration Link / Open to Players & Partner Academies]

    T2 --> R1[Player Registers via Public Link / Player Dashboard OR Admin Manual Register]
    R1 --> R2[Partner Check & Age/City Eligibility Validation]
    R2 --> R3[Registration Created: status=pending, payment=pending]
    R3 --> R4[Admin Marks Paid & Approves Registration]

    R4 --> F1{Tournament Format?}
    F1 -- Knockout --> K1[Generate Seeded Knockout Draw using Global Player Rankings]
    K1 --> K2[Place Byes, Optional Slot Swap / Late Entry into Last Bye]
    K2 --> K3[Publish Draw -> Creates Live Match Records & Sets Tournament Active]

    F1 -- League / Round Robin --> L1[Start Tournament -> Auto-Split into Pools & Generate Pool Matches]
    L1 --> L2[Play Pool Matches]
    L2 --> L3[Generate Playoffs -> Advance Top Pool Teams to Knockout Stage]

    K3 --> M1[Admin Assigns Referees to Matches]
    L3 --> M1

    M1 --> M2[Referee Opens Match Scoring Console]
    M2 --> M3[Confirm Target Score e.g. 21 & Start Timer]
    M3 --> M4[Score Points / Undo Point / Pause-Resume Timer]
    M4 --> SSE[Emit Real-Time SSE Update -> Updates Live TV & Public /live Page]
    M4 --> M5{Auto-Pause >1h Idle?}
    M5 -- Yes --> M6[System Auto-Pauses Stale Timer]
    M4 --> M7{Target Score Reached?}
    M7 -- No --> M4
    M7 -- Yes --> M8[Match Completed -> Record Winner & Auto-Advance in Bracket]

    M8 --> M9{Final Match Completed?}
    M9 -- No --> M2
    M9 -- Yes --> M10[Tournament Completed -> Award Ranking Points: 10k / 8k / 5k -> Update Player Rankings]
```

---

### 3.4 Indoor Academy Operations Flow (Daily Management)

```mermaid
flowchart LR
    A[Academy Admin] --> B1[Create & Manage Batches]
    B1 --> M1[Add Indoor Players / Training Students]
    M1 --> AT1[Mark Daily Batch Attendance: Present / Absent]
    AT1 --> AT2[View Attendance Reports]

    M1 --> F1[Track Monthly Fees: Paid / Partial / Pending]
    F1 --> F2[Record Payment: Cash / UPI / Card / Bank]
    F1 --> F3{Fee Unpaid / Partial?}
    F3 -- Yes --> W1[Trigger WhatsApp Fee Reminder]
    W1 --> W2{Meta Cloud API Configured?}
    W2 -- Yes --> W3[Send Automated WhatsApp Message]
    W2 -- No --> W4[Generate Pre-Filled wa.me Click-to-Chat Link]
```

---

### 3.5 Player Journey Flow

```mermaid
flowchart LR
    P1[Signup without Academy + 6-Digit Email OTP Verification] --> P2[Auto-Create Independent PlayerProfile]
    P2 --> P3[Complete Profile: Optional Home Academy, Skill Level, Hand, Category, City]
    P3 --> P4[Explore Open / City Tournaments & View Brackets / Matches / Participants]
    P4 --> P5[Register Singles or Doubles with Partner Check]
    P5 --> P6[Track Approval & Payment Status]
    P6 --> P7[Play Matches & Follow Live Scores / Brackets]
    P7 --> P8[Earn Ranking Points & Appear on Global Players Directory]
```

---

## 4. Database Collections Summary (14 Mongoose Models)

| Collection / Model | Purpose | Tenant Scoped? |
| :--- | :--- | :---: |
| `User` | Accounts for `owner`, `admin`, `referee`, `player` | `admin`/`referee` locked to `tenantId` |
| `Academy` | Multi-tenant organizations, branding, GeoJSON location, subscription | Root Tenant (`tenantId`) |
| `Tournament` | Tournament metadata, rules, format, scope, status, slug | Yes (`tenantId`) |
| `Registration` | Team/player tournament entries, approval & payment tracking | Yes (`tenantId`) |
| `KnockoutDraw` | Seeded draw slots, byes, rounds, draft/published state, revision log | Yes (`tenantId`) |
| `Match` | Match scores, referee assignment, score history, timer & auto-pause | Yes (`tenantId`) |
| `Member` | Indoor academy students/players & monthly `fees[]` subdocuments | Yes (`tenantId`) |
| `Batch` | Training/playing time-slot batches per academy | Yes (`tenantId`) |
| `Attendance` | Daily batch attendance records (`tenantId + date + batch` unique) | Yes (`tenantId`) |
| `PlayerProfile` (`players`) | Global player profiles, stats, skill level, ranking identity | Optional (`tenantId`) |
| `Notification` | Targeted in-app notifications with read tracking & deduplication | Role / User / Tenant |
| `NotificationState` | User notification state tracking | Per User |
| `SupportTicket` (`support_tickets`) | Helpdesk tickets with threaded conversation messages | Optional (`tenantId`) |
| `DemoRequest` (`demo_requests`) | Public sales/demo leads managed by Platform Owner | Global |

---

## 5. Client State Stores (`src/store/`)

Zustand stores manage client-side state and API synchronization:
* `useAuthStore` — JWT session, active user, active tenant slug, login/logout
* `useAcademyStore` — Academy CRUD & active academy state
* `useTournamentStore` — Tournaments list, details, creation, start/reset
* `useRegistrationStore` — Registrations, approvals, manual entries, payment status
* `useMatchStore` — Matches, assigned referee matches, live scoring & undo
* `useMemberStore` — Indoor players/members & fee updates
* `useBatchStore` — Academy batches
* `useAttendanceStore` — Daily attendance & reports
* `useUserStore` — Staff/admin/referee management
* `usePopupStore` — Global toast/popup notifications
