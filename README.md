# ACES KBTCOE — Departmental Club Operations, Event Ticketing & Audit Platform

> **Official Full-Stack Web Application & Operations Platform** for the **Association of Computer Engineering Students (ACES)**, Department of Computer Engineering, **MVPS's K.B.T. College of Engineering, Nashik**.

ACES KBTCOE is built as a complete, production-ready product combining a high-performance public club portal with an isolated Role-Based Access Control (RBAC) operations suite. It eliminates student account friction while guaranteeing financial auditability, sequential event serial ticketing, QR check-in attendance automation, resilient no-email operation, and persistent cloud media storage.

---

## Table of Contents
1. [Key Product Capabilities](#key-product-capabilities)
2. [Architecture & Code-Splitting Design](#architecture--code-splitting-design)
3. [Technology Stack](#technology-stack)
4. [Event Ticketing, Payment & QR Flow](#event-ticketing-payment--qr-flow)
5. [Project Directory Structure](#project-directory-structure)
6. [Local Development Quickstart](#local-development-quickstart)
7. [Environment Variables Reference](#environment-variables-reference)
8. [REST API Reference (`/api/v1`)](#rest-api-reference-apiv1)
9. [Automated Testing & Verification](#automated-testing--verification)
10. [Production Deployment & Operations Guides](#production-deployment--operations-guides)

---

## Key Product Capabilities

### Strictly 2 Administrative Roles (Zero Student Signup Friction)

| Persona | Routes / Access | Capabilities |
| :--- | :--- | :--- |
| **Public Visitors & Students** | `/`, `/about`, `/events`, `/events/:slug`, `/gallery`, `/team`, `/contact` | Browse events with A4 posters, register without login (solo or team), submit UPI UTR + payment screenshot, download/cache QR entry passes until the day after the event date, recover passes via Email + Phone, explore smooth sliding photo/video galleries & Drive links, and message the committee. |
| **Event Admin (`ADMIN`)** | `/login`, `/admin` *(Scoped Desk)* | Manage **Live Events Desk**, **Past Events Archive**, **Event Gallery & Highlights**, and **Messages / Inbox**. Upload A4 flyers & UPI payment QRs, verify/reject UPI proofs **with or without email**, scan QR passes via live webcam / screenshot / manual ID with automated attendance ticking & payment alerts, export serial-indexed CSVs, close & lock events, and sync event audits to Google Drive. |
| **Superadmin (`SUPER_ADMIN`)** | `/login`, `/admin` *(Full Platform CMS)* | All Event Admin features **plus**: **Team Hierarchy Builder** (Faculty Coordinators, President, Execs, Committee Members), **Website Contents CMS** (branding, logo, hero photo, club info, President notification inbox), **Admin Account Provisioning**, **Nodemailer SMTP ON/OFF Control & TCP Port Probe**, **Google Drive Audit Configuration**, and live **Cloudinary Free-Tier Storage Monitor**. |

---

## Architecture & Code-Splitting Design

### 1. Frontend Performance: React Router v7 Data Mode + Isolated Admin Bundle
The frontend uses **React Router v7 Data Mode** (`createBrowserRouter` in `frontend/src/app/router.jsx`) with per-route `lazy()` dynamic code splitting, `HydrateFallback` (`RouteLoadingFallback.jsx`), route `loader`/`action` functions, and `useNavigation()` transition indicators:

- **Zero Admin JS on Initial Public Loads:** `/login` and `/admin` live in `frontend/src/admin/adminRoutes.jsx` and `frontend/src/admin/AdminPortalRoute.jsx`. Vite Rollup `manualChunks` (`frontend/vite.config.js`) isolates `admin-portal` and `qr-scanner` (`html5-qrcode`) completely out of `dist/index.html` preloads and public routes.
- **On-Demand Heavy Modules:** Even inside `/admin`, heavy secondary tabs (`TeamHierarchyTab`, `EventGalleryTab`, `WebsiteContentsTab`, `ContactMessagesTab`, modals) use `React.lazy` + `Suspense`. The `html5-qrcode` scanner bundle downloads strictly when clicking **Scan QR Attendance**.
- **Verified Production Bundle Split (`npm run build`):**
  - Entry chunk (`index`): `~5.6 kB` (`~1.86 kB` gzip)
  - Shared core (`app-core`): `~29.1 kB` (`~9.2 kB` gzip)
  - Separate public page chunks (`HomePage`, `EventsPage`, `EventDetailPage`, `TeamPage`, `GalleryPage`, `ContactPage`, `AboutPage`): `8.5 – 44.7 kB` each, loaded per route
  - Isolated Admin Portal chunk (`admin-portal`): `~187.4 kB` (`~38.5 kB` gzip)
  - Isolated QR Scanner chunk (`qr-scanner` / `html5-qrcode`): `~350.7 kB` (`~104.5 kB` gzip)

### 2. Independent Media, Mail & Audit Pipelines
- **Cloudinary CDN (`backend/config/cloudinary.js`):** Primary persistent hosting for A4 event posters, UPI payment QR images, team portraits, branding logos, hero photos, and **Gallery images & videos** (with dynamic runtime env initialization via `import 'dotenv/config'` and chunked streaming via `upload_chunked_stream` for large videos/buffers `> 12 MB`), gracefully falling back to `/uploads/public/...` in unconfigured local dev.
- **Cloudinary Free-Tier Usage Telemetry:** Superadmins can monitor live Free-tier credit usage (`X / 25` monthly credits), storage consumed, **estimated storage remaining**, monthly bandwidth, asset/transformation counts, and upload caps (`10 MB` images, `100 MB` videos) directly from **Admin Panel -> Website Contents**.
- **Gmail Google Drive Audit Vault (`backend/utils/googleDriveService.js`):** Operates independently of SMTP via either a 2-minute **Google Apps Script Web App** bridge or **Google Drive API v3 OAuth2**, permanently archiving payment receipt images, attendance logs, and verified revenue summaries into the club Gmail account's Google Drive (`ACES_Event_Audit_Records/ACES-<CODE>_Audit/`).
- **Resilient Nodemailer SMTP (`backend/utils/emailService.js`):** Includes an Admin **SMTP ON/OFF Toggle** and live **TCP Port Reachability Probe** (`587`/`465`). On hosts blocking outbound SMTP ports (e.g. Render Free) or when turned OFF, all registrations, payment verifications, QR passes, and contact inquiries continue functioning cleanly without email failures.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 6, React Router DOM v7 (`createBrowserRouter` Data Mode), Tailwind CSS 3, Framer Motion 12, Lucide React, React Icons, `html5-qrcode` |
| **Backend** | Node.js (v18+, ESM), Express 5, MongoDB + Mongoose 8, Joi 17 validation, Multer (memory storage), Nodemailer 10, `qrcode`, JWT (`jsonwebtoken`) + `bcryptjs` |
| **Media & Storage** | Cloudinary SDK (`cloudinary`), MongoDB binary `PaymentProof` archival, Google Drive (Apps Script / OAuth2 v3) |
| **Dev & Testing** | Morgan (development-only HTTP logging; disabled in `NODE_ENV=production`), Nodemon, custom 78-assertion automated E2E API/RBAC test suite (`backend/test-api.js`) |

---

## Event Ticketing, Payment & QR Flow

```text
  Student Registers on /events/:slug
                │
                ▼
  Atomic Serial Ticket Code Assigned (starting at 01 per event):
  e.g. CODEQUEST -> ACES-CODEQUEST01, ACES-CODEQUEST02, ACES-CODEQUEST03...
                │
       ┌────────┴────────┐
       ▼                 ▼
  FREE EVENT         PAID EVENT (UTR + Receipt Screenshot Uploaded)
       │                 │
       │                 ├─► Status: WAITLISTED / PROOF_SUBMITTED
       │                 ├─► Confirmed Participant Count UNCHANGED
       │                 ├─► QR Pass LOCKED (Ref ID shown only)
       │                 └─► Receipt backed up to MongoDB + Cloudinary/Drive
       │                 │
       │                 ▼
       │         Admin Inspects Receipt & Approves Payment
       │         (With Email Pass OR Instant No-Email Confirmation)
       │                 │
       ▼                 ▼
  QR Entry Pass UNLOCKED & Cached Offline (until Event Date + 1 Day)
  + Inline QR Pass Emailed (when Nodemailer SMTP is Active)
                │
                ▼
  Admin Scans QR at Venue (Camera / Screenshot / Manual Serial ID)
  ├─► Valid Free or Verified Paid Pass ──► Attendance Automatically Ticked (✓ PRESENT)
  └─► Unverified / Rejected Paid Pass  ──► Entry Blocked + Audio/Visual PAYMENT ALERT
                │
                ▼
  Event Closed & Locked ──► Paid Metadata Preserved + Serial-Ordered Drive Audit CSVs Synced
```

---

## Project Directory Structure

```text
ACES-Website/
├── package.json                        # Root workspace scripts (dev, build, seed, test, verify)
├── README.md                           # Complete product documentation & API reference
├── PRODUCTION_GUIDE.md                 # Advanced production checklist, security, SMTP & Drive bridge code
├── BEGINNER_PRODUCTION_DEPLOYMENT_GUIDE.md # Complete step-by-step free deployment guide for beginners
├── GOOGLE_DRIVE_SETUP.md               # Public gallery Drive links & Gmail audit vault overview
├── assets/                             # Shared static brand assets
├── backend/
│   ├── .env.example                    # Backend environment variable template
│   ├── package.json                    # Backend Express 5 ESM dependencies
│   ├── server.js                       # Express 5 API server, security headers, CORS, rate limiters & health
│   ├── test-api.js                     # 78-assertion automated API, RBAC, serial & upload test suite
│   ├── config/
│   │   ├── db.js                       # MongoDB connection handler
│   │   └── cloudinary.js               # Dynamic Cloudinary upload, chunked video streaming & usage API
│   ├── init/seed.js                    # Non-destructive initial data, team, sample events & admin seeder
│   ├── middleware/
│   │   ├── authMiddleware.js           # JWT extraction + SUPER_ADMIN / ADMIN RBAC guards
│   │   ├── errorMiddleware.js          # Centralized Multer / Mongoose / JWT / AppError JSON handler
│   │   ├── rateLimitMiddleware.js      # Sliding-window IP limiter (auth, registrations, contact)
│   │   └── uploadMiddleware.js         # Multer memoryStorage uploaders (images, payment proofs, gallery videos)
│   ├── utils/
│   │   ├── AppError.js & WrapAsync.js  # Operational error class & async route wrapper
│   │   ├── emailService.js             # Nodemailer SMTP transporter, QR pass templates & TCP port probe
│   │   ├── eventCount.js               # Real-time confirmed registration counter (verified paid / free only)
│   │   ├── fileStorage.js              # Cloudinary CDN -> local disk /uploads/ fallback orchestrator
│   │   ├── googleDriveService.js       # Apps Script & OAuth2 Drive uploader for audit screenshots/CSVs
│   │   ├── ticketCode.js               # Atomic sequential serial code formatter (ACES-CODEQUEST01...)
│   │   └── validateRequest.js          # Joi body validation & ObjectId param guards
│   └── features/
│       ├── admin/                      # Admin stats & Superadmin user account management
│       ├── auth/                       # Admin login, session verify, refresh, password change & logout
│       ├── contact/                    # Visitor inquiries -> shared Dashboard Inbox + President email alert
│       ├── content/                    # Branding CMS, SMTP settings, port probe & Cloudinary usage stats
│       ├── events/                     # Event CRUD, poster/UPI QR uploads, serial counter & close lock
│       ├── gallery/                    # Past event albums, Drive folder links, cover/image/video uploads
│       ├── payments/                   # Proof storage, verification/rejection, screenshot proxy & Drive audit sync
│       ├── registrations/              # Guest 3-step registration, device status recovery, QR check-in & CSV export
│       └── team/                       # Hierarchical Staff Coordinator, President & Committee Member CMS
└── frontend/
    ├── .env.example                    # Frontend API URL configuration template
    ├── index.html                      # SPA HTML shell
    ├── package.json                    # Frontend React 19 / Vite 6 / Router v7 dependencies
    ├── vercel.json                     # SPA client-side routing rewrite rules
    ├── vite.config.js                  # Vite dev proxy & manualChunks (admin-portal / qr-scanner / app-core)
    ├── public/assets/                  # Public logos, committee portraits & event posters
    └── src/
        ├── App.jsx & main.jsx          # Root AuthProvider + RouterProvider mount
        ├── admin/                      # Separated Admin Portal routes & protected entry (adminRoutes.jsx)
        ├── app/                        # React Router v7 Data Mode setup (router.jsx & lazy routes.jsx)
        ├── auth/                       # AuthContext, token storage & ProtectedRoute guard
        ├── actions/                    # Data Mode route actions (loginAction, contactAction)
        ├── loaders/                    # Data Mode route loaders (home, events, eventDetail, team, gallery, admin)
        ├── components/                 # Layout (Navbar, Footer, RouteLoadingFallback) & Home showcase sections
        ├── pages/                      # Lazy-loaded pages (Home, About, Events, EventDetail, Gallery, Team, Contact, Login, AdminDashboard, ErrorPage)
        ├── services/api.js             # API client, protected binary fetch, CSV downloader & resolveMediaUrl()
        └── utils/                      # File validation, form validation & client registrationCache (expires event + 1d)
```

---

## Local Development Quickstart

### 1. Prerequisites
- **Node.js:** `v18+` (tested on Node `v22`)
- **MongoDB:** Running locally at `mongodb://localhost:27017` or a MongoDB Atlas cluster URI

### 2. Environment Setup
1. Copy `backend/.env.example` to `backend/.env` and configure `MONGODB_URI` plus JWT secrets (for local dev, defaults work out of the box with local MongoDB; set `SMTP_ENABLED=false` or Gmail credentials as needed).
2. Optionally copy `frontend/.env.example` to `frontend/.env` (`vite.config.js` proxies `/api` and `/uploads` to `http://localhost:5000` automatically in development).

### 3. Install Dependencies
```bash
npm run install:all
```

### 4. Seed Initial Club Data & Admin Accounts
Seeds default branding, 17 ACES committee members (`ACES KBTCOE 2026–27`), sample events/gallery albums, and initial Admin accounts (`$setOnInsert` safe):
```bash
npm run seed
```

Default local development accounts (rotate immediately before production):
- **Superadmin (`SUPER_ADMIN`):** `aces.kbtcoe@gmail.com` / `AcesAdmin@2026`
- **Event Admin (`ADMIN`):** `events.admin@kbtcoe.org` / `AcesEvent@2026`
- **Admin Login Portal:** [http://localhost:5173/login](http://localhost:5173/login)

### 5. Run Backend & Frontend Development Servers
Start Express API (port `5000`) and Vite React dev server (port `5173`) in separate terminals:
```bash
# Terminal 1 — Backend API
npm run dev:backend

# Terminal 2 — Frontend Vite Dev Server
npm run dev:frontend
```
Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## Environment Variables Reference

### Backend (`backend/.env`)

| Variable | Required? | Default / Notes |
| :--- | :--- | :--- |
| `NODE_ENV` | Recommended | `development` or `production` (`morgan` HTTP logging runs only when not `production`). |
| `PORT` | Optional | `5000` |
| `SERVE_FRONTEND` | Optional | Set `true` only for single-server monolith deployments serving `frontend/dist` directly from Express. |
| `MONGODB_URI` | **Yes** | MongoDB local or Atlas connection string (`mongodb://localhost:27017/aces_kbtcoe`). |
| `CLIENT_URL` / `CORS_ORIGINS` | **Prod Yes** | Exact allowed frontend origin(s) in `production` (comma-separated in `CORS_ORIGINS`). |
| `ACCESS_TOKEN_SECRET` / `REFRESH_TOKEN_SECRET` | **Prod Yes** | Strong 64+ hex secrets for signing Admin JWT access/refresh tokens. |
| `JWT_EXPIRES_IN` | Optional | `7d` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `PRESIDENT_EMAIL` | Optional | Initial admin seed & President contact inbox fallback address. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | **Prod Rec.** | Enables persistent Cloudinary CDN image/video storage and the Superadmin **Cloudinary Usage Monitor**. Falls back to local `/uploads/` if omitted. |
| `SMTP_ENABLED`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Optional | Nodemailer SMTP settings (`smtp.gmail.com:587`). Can also be managed & toggled ON/OFF live in **Website Contents**. |
| `EMAIL_FROM`, `REPLY_TO` | Optional | Formatted sender name/email and reply-to header. |
| `GOOGLE_DRIVE_OWNER_EMAIL` | Optional | Target club Gmail account owning the Drive Audit Archive (`aces.kbtcoe@gmail.com`). |
| `GOOGLE_DRIVE_APPS_SCRIPT_URL`, `GOOGLE_DRIVE_WEBHOOK_SECRET`, `GOOGLE_DRIVE_FOLDER_ID` | Optional | Option A (2-minute Apps Script bridge) for saving receipts & audit CSVs to Gmail Drive. |
| `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN` | Optional | Option B (Google Drive API v3 OAuth2) alternative to Apps Script. |

### Frontend (`frontend/.env`)

| Variable | Required? | Default / Notes |
| :--- | :--- | :--- |
| `VITE_API_URL` | **Split Prod** | Base backend API URL (e.g. `https://your-api.onrender.com/api/v1`) when deployed separately on Vercel. Defaults to `/api/v1`. |

---

## REST API Reference (`/api/v1`)

| Module | Endpoints | Access Control |
| :--- | :--- | :--- |
| **System Health** | `GET /health` | Public |
| **Auth** | `POST /auth/login`, `POST /auth/logout`, `GET /auth/refresh`, `GET /auth/me`, `PUT /auth/change-password` | Public login/refresh; Authenticated Admins |
| **Events** | `GET /events`, `GET /events/:slug`, `POST /events`, `PUT /events/:id`, `DELETE /events/:id`, `POST /events/upload-poster`, `POST /events/upload-payment-qr` | Read: Public • Write/Uploads: `ADMIN`, `SUPER_ADMIN` |
| **Registrations** | `POST /registrations`, `GET /registrations/status`, `GET /registrations/my`, `DELETE /registrations/:id`, `POST /registrations/scan-checkin`, `GET /registrations/event/:eventId`, `GET /registrations/event/:eventId/export`, `PATCH /registrations/:id/attendance` | Register & Device Status: Public • Attendees, Check-In, Attendance & CSV Export: `ADMIN`, `SUPER_ADMIN` |
| **Payments & Audit** | `POST /payments/submit-proof`, `GET /payments/my`, `GET /payments/screenshot/:id`, `GET /payments/admin/all`, `PATCH /payments/admin/:id/verify`, `POST /payments/admin/sync-drive/:eventId` | Owner/Admin Screenshot View • Queue, Verify/Reject & Drive Audit Sync: `ADMIN`, `SUPER_ADMIN` |
| **Gallery** | `GET /gallery/albums`, `GET /gallery/albums/:id`, `GET /gallery/legacy`, `GET /gallery/admin/all`, `POST /gallery/upload-cover`, `POST /gallery/albums`, `PUT /gallery/albums/:id`, `DELETE /gallery/albums/:id`, `POST /gallery/albums/:albumId/media`, `DELETE /gallery/albums/:albumId/media/:mediaId` | Public Read • Admin Upload/CRUD: `ADMIN`, `SUPER_ADMIN` |
| **Team Hierarchy** | `GET /team`, `GET /team/admin/all`, `POST /team/upload-photo`, `POST /team`, `PUT /team/:id`, `DELETE /team/:id`, `PATCH /team/reorder` | Public Read • Write/Reorder: Strictly `SUPER_ADMIN` |
| **Contact Inbox** | `POST /contact`, `GET /contact`, `PATCH /contact/:id`, `DELETE /contact/:id` | Public Submit • Shared Inbox Management: `ADMIN`, `SUPER_ADMIN` |
| **Website Contents, SMTP & Cloudinary** | `GET /content/public-email-status`, `GET /content/email-status`, `GET /content/cloudinary-usage`, `POST /content/check-smtp-port`, `POST /content/send-test-email`, `POST /content/upload-image`, `GET /content/:key`, `PUT /content/:key` | Public Key Read & Email Status • `email-status`: `ADMIN`, `SUPER_ADMIN` • Config, Uploads, Port Probe, Test Email & Cloudinary Telemetry: Strictly `SUPER_ADMIN` |
| **Admin Accounts & Stats** | `GET /admin/stats`, `GET /admin/users`, `POST /admin/users`, `PATCH /admin/users/:id`, `DELETE /admin/users/:id` | Stats: `ADMIN`, `SUPER_ADMIN` • Admin Account Management: Strictly `SUPER_ADMIN` |

---

## Automated Testing & Verification

### Run Automated Backend API, RBAC & Flow Suite (78 Assertions)
Requires MongoDB running at `MONGODB_URI` (defaults to `mongodb://localhost:27017/aces_kbtcoe`):
```bash
npm test
```
Verified coverage includes:
- System health endpoint (`/health`), event queries, and pure Team Hierarchy reads
- Strict 2-role RBAC enforcement (`403` when `ADMIN` accesses Website Contents, Cloudinary telemetry, Team Hierarchy CRUD, or Admin Account Management)
- Sequential serial code generation (`ACES-CODEQUEST01`, `02`, `03`...) starting at `01`
- Immediate Free QR pass unlock & automated attendance ticking on QR scan
- Strict Paid payment verification gate (pending paid registrations excluded from confirmed seat counts, QR locked until approved, `400` + `paymentAlert` on unverified scan, verified no-email & email approvals, retry proof resubmission)
- Closed-event preservation of `isPaid`/`fee`, permanent receipt accessibility, and serial-indexed Attendance / Payments CSV & Google Drive audit formatting
- Gallery album cover, image (`.png`/`.jpg`/`.webp`), and video (`.mp4`/`.webm`/`.mov`) uploads
- Superadmin Cloudinary usage telemetry & Nodemailer SMTP ON/OFF toggle + TCP port availability checks
- Shared Superadmin/Event Admin contact inbox, Joi input validation (`400`), and malformed `ObjectId` handling (`400`)

### Build Frontend Production Bundle
```bash
npm run build
```

### Run Complete Verification (Production Build + API Suite)
```bash
npm run verify
```

---

## Production Deployment & Operations Guides

- **[BEGINNER_PRODUCTION_DEPLOYMENT_GUIDE.md](BEGINNER_PRODUCTION_DEPLOYMENT_GUIDE.md)** — Complete beginner-friendly, click-by-click setup tutorial for deploying the entire stack 100% Free on **MongoDB Atlas M0**, **Cloudinary Free**, **Gmail Google Drive Apps Script (`Code.gs`)**, **Render Free (Backend)**, and **Vercel Free (Frontend)**.
- **[PRODUCTION_GUIDE.md](PRODUCTION_GUIDE.md)** — Pre-deployment security checklist, Render/Vercel and Nginx/PM2 deployment configuration, 7-day automated media retention details, and Admin operational runbook.
- **[GOOGLE_DRIVE_SETUP.md](GOOGLE_DRIVE_SETUP.md)** — How coordinators attach shared Google Drive gallery links and configure the Gmail account's permanent Google Drive payment & attendance audit vault.
