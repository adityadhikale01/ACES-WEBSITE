# ACES KBTCOE — Official Departmental Event & Club Management Website

Official full-stack web application for **ACES KBTCOE** (*Association of Computer Engineering Students'*), Department of Computer Engineering, MVPS's K.B.T. College of Engineering, Nashik.

Built as a streamlined, production-ready club operations and event management platform with frictionless guest event registration, UPI proof verification (with both email-based and instant without-email confirmation), browser-cached QR passes (retained until the day after the event date), live camera QR check-in with payment verification alerts, past event revenue archives, hierarchical team management, gallery albums with Google Drive links, and a shared visitor-to-committee Dashboard Inbox + optional President email alerts.

---

## Core Architecture & Access Model

### Strictly 2 Administrative Roles (Zero Student Account Friction)
- **Public Visitors / Students (`/events`, `/events/:slug`, `/gallery`, `/team`, `/about`, `/contact`):**
  - View dynamically managed **Staff / Faculty Coordinator & President** highlights on Homepage and full committee hierarchy on `/team`.
  - Browse upcoming & concluded events with A4 posters and instant 3-step registration (no student signup/login required).
  - Submit UPI UTR references and payment receipt screenshots (`JPG, JPEG, PNG, WEBP`) for paid events — backed up persistently in MongoDB & synced directly to the club Gmail's Google Drive for permanent audit retention.
  - Access event QR entry passes right on screen and cached in the browser until the day after the event date (plus receive automated QR pass emails when Nodemailer SMTP is enabled & port is open).
  - Submit visitor inquiries on `/contact` (posted immediately to the shared **Superadmin & Event Admin Dashboard Inbox**, and emailed to the ACES President when SMTP is active).
  - Explore past event galleries with an interactive smooth sliding photo carousel, fullscreen lightbox, and Google Drive high-res links on `/gallery`.
- **Event Admin (`ADMIN` role):**
  - Scoped to event operations & committee inquiries: **Live Events Desk**, **Past Events Archive**, **Event Gallery**, and **Messages / Inbox**.
  - Create/edit/delete events (with A4 poster flyers and UPI payment QR uploads), verify/reject UPI payments **with or without email**, scan participant QR passes via camera/image upload/manual ID with live **Payment Verified / Alert** indicators, export attendee & verified payment CSVs, close & lock completed events, view/resolve visitor messages, and manage gallery albums + Drive links.
- **Superadmin (`SUPER_ADMIN` role):**
  - Complete platform access across all Event Admin tools **plus**:
    - **Team Hierarchy Builder:** Add, edit, reorder, and publish faculty advisors, President, Vice Presidents, Execution Leads, and Committee Members directly (including setting the President's email ID for contact notifications).
    - **Website Contents CMS & Admin Access:** Live upload official club logo (`JPG, PNG, WEBP, SVG`) and main hero/group photo, edit club info/contact details/President inquiry inbox email, toggle **Nodemailer SMTP ON/OFF** & test port availability (`587`/`465`), configure independent Google Drive audit backups, and create/delete `ADMIN` or `SUPER_ADMIN` logins.

---

## Technology Stack

### Frontend (`frontend/`)
- **Framework & Tooling:** React 19 (JSX) + Vite 6
- **Routing & Code Splitting (React Router v7 Data Mode):** Uses `createBrowserRouter`, per-route `lazy()` dynamic code splitting, `HydrateFallback` (`RouteLoadingFallback.jsx`), route `loader`/`action` functions, and `useNavigation()` transition indicators.
- **Separated Admin Portal Bundle:** Login (`/login`), Protected Admin Portal (`/admin`), Admin route loader, all AdminDashboard tabs, and the `html5-qrcode` camera scanner (`qr-scanner` chunk) live in isolated on-demand chunks (`frontend/src/admin/adminRoutes.jsx`, `AdminPortalRoute.jsx`, and `vite.config.js` `manualChunks`) — **zero Admin or QR-scanner JS is loaded on public visitor pages** (`dist/index.html` preloads only public core bundles).
- **Styling & UI:** Tailwind CSS 3 (`#050b14` Midnight Technical Theme) + Framer Motion (`framer-motion`) + `lucide-react` + `react-icons` (responsive mobile-first layout across public pages & admin panel cards)
- **QR & Validation:** `html5-qrcode` (lazy-loaded on scanner open for live webcam & screenshot QR decoding), shared client-side file format/size validation (`frontend/src/utils/fileValidation.js`), and form validation (`frontend/src/utils/formValidation.js`)

### Backend (`backend/`)
- **Runtime & Framework:** Node.js (`v18+`) + Express 5 (ESM)
- **Database & ODM:** MongoDB (`mongoose`)
- **Request Logging:** **Morgan** (`morgan`) HTTP request logger in local development only (disabled in production)
- **Request Validation:** Joi schemas (`joi`) across all write routes + MongoDB `ObjectId` parameter checks + centralized Express error handling
- **Security & Auth:** `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `cors`, `dotenv`, `SUPER_ADMIN`/`ADMIN` RBAC guards, HTTP security headers, and sliding-window rate limiting on login/contact/registration routes
- **Sequential Serial Passes, QR Flow & Drive Audit:** Atomic sequential serial pass codes starting from `01` per event (e.g., `ACES-CODEQUEST01`, `ACES-CODEQUEST02`, `ACES-CODEQUEST03`, generated via `backend/utils/ticketCode.js`), immediate QR pass issue & email dispatch for Free events without Admin verification, strict payment-verification gating before QR pass unlock on Paid events, automatic attendance ticking on QR scan, `nodemailer` SMTP (with Admin ON/OFF switch & TCP port check), `multer` + `cloudinary` / local fallback, and serial-indexed Google Drive audit archiving (`backend/utils/googleDriveService.js`)

> **Production Dependency Footprint:** All unused UI libraries (`@mui/*`, `leaflet`, `canvas-confetti`, etc.) and dead `activities` / `membership` / `multer-storage-cloudinary` modules have been removed, and Admin routes are split out via React Router Data Mode `lazy()` so public initial page loads stay fast and minimal.

---

## Folder Structure

```text
ACES-Website/
├── package.json                  # Unified root workspace scripts
├── README.md                     # Project overview & local quickstart
├── PRODUCTION_GUIDE.md           # Production deployment & operations handbook
├── GOOGLE_DRIVE_SETUP.md         # Google Drive gallery & folder setup guide
├── assets/                       # Shared repository visual assets
├── backend/
│   ├── .env.example              # Backend environment template
│   ├── server.js                 # Express 5 API server, security headers & health endpoint
│   ├── test-api.js               # Automated API, RBAC, serial code, QR flow & validation test suite
│   ├── config/                   # MongoDB connection & Cloudinary CDN setup
│   ├── init/seed.js              # Non-destructive initial data & admin account seeder
│   ├── middleware/               # Auth/RBAC, global error handler, Multer upload & rate limiter
│   ├── utils/                    # Joi validator, AppError, WrapAsync, fileStorage, emailService, ticketCode
│   └── features/                 # Feature modules (auth, admin, events, registrations, payments, team, gallery, contact, content)
└── frontend/
    ├── .env.example              # Frontend environment template
    ├── vercel.json               # SPA routing rewrite rules for Vercel
    ├── vite.config.js            # Vite dev proxy & isolated chunk splitting (public vs admin-portal vs qr-scanner)
    ├── public/assets/            # Public branding, team & committee photos
    └── src/
        ├── admin/                # Separated Admin Portal routes & lazy boundary (adminRoutes.jsx, AdminPortalRoute.jsx)
        ├── app/                  # React Router Data Mode setup (createBrowserRouter, HydrateFallback & lazy routes)
        ├── auth/                 # AuthContext, token storage & ProtectedRoute guard
        ├── components/           # Layout (Navbar, Footer, RouteLoadingFallback) & Home sections
        ├── loaders/              # React Router Data Mode route loaders
        ├── actions/              # React Router Data Mode route actions
        ├── pages/                # Lazy-loaded pages (Home, About, Events, EventDetail, Gallery, Team, Contact, Login, AdminDashboard)
        ├── services/api.js       # Fetch client with Bearer token auth, CSV download & media URL resolver
        └── utils/                # File upload, form validation & client registration cache helpers
```

---

## Local Development Quickstart

### 1. Prerequisites
- **Node.js:** `v18+` (tested on Node `v22`)
- **MongoDB:** Running locally on `mongodb://localhost:27017` or a MongoDB Atlas cluster URI

### 2. Environment Setup
Create environment files from the templates:
- Copy `backend/.env.example` to `backend/.env` and update `MONGODB_URI`, `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, and (if enabling live SMTP email) `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, or set `SMTP_ENABLED=false` to operate cleanly without outbound email.
- Optionally copy `frontend/.env.example` to `frontend/.env` (the default Vite dev server proxies `/api` and `/uploads` cleanly to `http://localhost:5000`).

### 3. Install Dependencies
```bash
npm run install:all
```

### 4. Seed Initial Club Data & Admin Accounts
Populates the default branding/contact details, ACES 2026–27 team hierarchy, sample events/gallery, and initial Superadmin & Event Admin accounts (`$setOnInsert` safe):
```bash
npm run seed
```

Default development admin accounts (change passwords immediately before going live):
- **Superadmin:** `aces.kbtcoe@gmail.com` / `AcesAdmin@2026`
- **Event Admin:** `events.admin@kbtcoe.org` / `AcesEvent@2026`
- **Admin Login Portal:** [http://localhost:5173/login](http://localhost:5173/login)

### 5. Run Development Servers
Start backend and frontend in separate terminals:
```bash
# Terminal 1 — Express API Server (port 5000)
npm run dev:backend

# Terminal 2 — Vite React Dev Server (port 5173)
npm run dev:frontend
```
Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## Testing & Production Verification

### Run Automated Backend API & Validation Suite
Requires MongoDB reachable at `MONGODB_URI` (or `mongodb://localhost:27017/aces_kbtcoe`):
```bash
npm test
```
Tests cover:
- Health endpoint (`/health`), public events & hierarchical team APIs
- Strict removal of legacy self-registration / member application endpoints (`404`)
- 2-role RBAC guards (`ADMIN` blocked from Website Contents, Team Hierarchy & Admin Management with `403`)
- Sequential event serial ticket generation (`ACES-CODEQUEST01`, `02`, `03`...) & serial-indexed CSV / Google Drive audit exports
- Free event instant QR pass issuance & automatic attendance ticking on scan vs Paid event payment-verification gating & `paymentAlert` protection
- Admin Dashboard event creation (including empty slug/optional dates), update & unconditional delete
- Paid event UPI proof queue, closed/past-event locks on registration, manual attendance, QR scanner & payment verification (`400`)
- Direct visitor contact inquiry -> shared Superadmin/Admin inbox + optional ACES President email dispatch
- Joi request validation & malformed ObjectId `400` handling across all write modules

### Build Frontend Bundle for Production
```bash
npm run build
```

### Run Full Verification (Build + API Tests)
```bash
npm run verify
```

---

## Production Deployment & Further Guides
- **[PRODUCTION_GUIDE.md](PRODUCTION_GUIDE.md)** — Complete production checklist, MongoDB Atlas, Cloudinary CDN, Gmail App Password SMTP setup, Render/Vercel split deploy vs single-server Nginx/PM2 deploy, and admin runbook.
- **[GOOGLE_DRIVE_SETUP.md](GOOGLE_DRIVE_SETUP.md)** — How admins attach Google Drive event archives in Gallery Management and optional GCP Service Account instructions.
