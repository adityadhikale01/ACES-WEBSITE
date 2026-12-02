# ACES KBTCOE — Production Deployment & Operations Guide

Use this checklist and operational handbook to take the **ACES KBTCOE** web platform cleanly from local development to a secure, persistent production deployment.

> **New to cloud hosting?** Follow our complete step-by-step **[BEGINNER_PRODUCTION_DEPLOYMENT_GUIDE.md](BEGINNER_PRODUCTION_DEPLOYMENT_GUIDE.md)** for exact click-by-click instructions across MongoDB Atlas, Cloudinary, Gmail Drive (`Code.gs`), Render Free, and Vercel Free.

---

## 1. Pre-Deployment Security Checklist

Complete every security step below **before** opening the production site to students and visitors:

1. **Generate Strong JWT Secrets:**
   Never keep development placeholder secrets in production. Generate two cryptographically random 64+ character hex secrets:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
   Set them in your backend environment as:
   - `ACCESS_TOKEN_SECRET=<random-secret-1>`
   - `REFRESH_TOKEN_SECRET=<random-secret-2>`

2. **Rotate Default Admin Passwords Immediately:**
   Default development credentials (`AcesAdmin@2026` / `AcesEvent@2026`) are intended only for initial local seeding.
   - Sign in as `SUPER_ADMIN` at `/login`, go to **Admin Panel -> Website Contents -> Admin Accounts**, create personal Superadmin/Event Admin accounts with strong passwords (or update via `PUT /api/v1/auth/change-password`), and delete any unused demo credentials.
   - The quick auto-fill credential helper box in [frontend/src/pages/LoginPage/LoginPage.jsx](frontend/src/pages/LoginPage/LoginPage.jsx) is gated behind `import.meta.env.DEV`, so production Vite builds (`npm run build`) automatically strip all default demo passwords from the client bundle.

3. **Configure Exact CORS Origin (`CLIENT_URL`):**
   In `NODE_ENV=production`, [backend/server.js](backend/server.js) restricts cross-origin API calls to `CLIENT_URL` and comma-separated `CORS_ORIGINS`.
   - Set `CLIENT_URL=https://your-production-domain.com` (exact origin, **no trailing slash**).
   - If using both `www` and apex domains, add both in `CORS_ORIGINS=https://aceskbtcoe.org,https://www.aceskbtcoe.org`.

4. **Confirm Production Rate Limiting & Security Headers:**
   Built directly into [backend/server.js](backend/server.js):
   - `trust proxy` enabled (`1` hop) for Render/Railway/Nginx/Cloudflare.
   - `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy: camera=(self)` (required so Event Admin QR Scanner camera works), and `Strict-Transport-Security` on HTTPS.
   - Automatic rate limiting (disabled only when `NODE_ENV=test`) on `/api/v1/auth/login` (25 req / 15 min per IP), `/api/v1/registrations`, and `/api/v1/contact` (40 req / 15 min per IP).
   - **No Production Morgan Logging:** `morgan` is configured strictly for local development (`devDependencies`) and is disabled when `NODE_ENV=production`.

### Required Production Dependencies
- **Backend production dependencies (`backend/package.json`):** `bcryptjs`, `cloudinary`, `cookie-parser`, `cors`, `dotenv`, `express`, `joi`, `jsonwebtoken`, `mongoose`, `multer`, `nodemailer`, `qrcode`.
- **Frontend production dependencies (`frontend/package.json`):** `framer-motion`, `html5-qrcode`, `lucide-react`, `react`, `react-dom`, `react-icons`, `react-router-dom`.

---

## 2. External Production Services Setup

### A. MongoDB Atlas (Production Database)
1. Create a free M0 or dedicated cluster on [MongoDB Atlas](https://www.mongodb.com/cloud/atlas).
2. Create a dedicated database user with read/write permissions on database `aces_kbtcoe`.
3. Under **Network Access**, allow your backend host outbound IPs (or `0.0.0.0/0` only alongside strong username/password authentication if using dynamic cloud PaaS IPs).
4. Copy the SRV connection string into `MONGODB_URI`:
   ```env
   MONGODB_URI=mongodb+srv://<user>:<password>@cluster0.xxxxx.mongodb.net/aces_kbtcoe?retryWrites=true&w=majority
   ```
5. Run one-time database seeding against your Atlas cluster from a trusted terminal:
   ```bash
   MONGODB_URI="mongodb+srv://..." npm run seed
   ```

### B. Cloudinary CDN (Required for Ephemeral Cloud Hosts)
> **Why this matters:** Platforms like Render (free/standard), Railway, Fly.io, and Heroku wipe local container disks (`uploads/`) on every deploy or restart. Without Cloudinary, uploaded A4 posters, UPI QRs, team portraits, payment screenshots, and gallery photos would vanish after a server restart.

1. Create an account at [Cloudinary](https://cloudinary.com/).
2. From the Cloudinary Dashboard, copy:
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
3. Set all three variables in `backend/.env` (or cloud provider env dashboard). The backend automatically detects them via `backend/config/cloudinary.js` and streams all uploaded files permanently to Cloudinary CDN instead of local disk.

### C. Nodemailer SMTP Email Delivery & Optional No-Email Mode
The ACES backend uses **Nodemailer SMTP** (`backend/utils/emailService.js`) with an integrated **Admin ON/OFF Toggle** and **live SMTP TCP port availability probe** (`587` / `465`):
- **When SMTP is ON & Port Open:** Sends rich HTML confirmation emails with inline QR entry passes, paid UPI approval/rejection notices, and President contact alerts.
- **When SMTP is OFF or Port Blocked (e.g. Render Free outbound SMTP restrictions):** Automatically operates cleanly without email — registrations immediately render & cache QR passes on the browser until after the event day, payments can be verified **without email**, visitor messages go straight to the shared **Superadmin & Event Admin Dashboard Inbox**, and Admin **Send Email** buttons are safely disabled.

To enable live Gmail SMTP delivery:
1. Enable **2-Step Verification** on the club Gmail account (`aces.kbtcoe@gmail.com`).
2. Generate a 16-character **Google App Password** at [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).
3. Configure in `backend/.env` or inside **Admin Panel -> Website Contents -> Email Service & SMTP Control**:
   ```env
   SMTP_ENABLED=true
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=aces.kbtcoe@gmail.com
   SMTP_PASS=your16charapppassword
   EMAIL_FROM="ACES KBTCOE" <aces.kbtcoe@gmail.com>
   REPLY_TO=aces.kbtcoe@gmail.com
   ```
4. Click **Test Port** and **Save & Verify SMTP Settings** in Website Contents. If your host blocks outbound SMTP ports, simply click **Turn SMTP OFF** — all website operations continue with zero errors.

---

### D. Gmail Account Google Drive Setup (Permanent Payment Screenshots & Audit Archive)

To permanently store **payment receipt screenshots**, **total collected revenue**, and **attendance CSVs** directly inside the **Google Drive of the exact Gmail account used to send emails** (`SMTP_USER` / e.g. `aces.kbtcoe@gmail.com`) until audit, configure either **Option A (Recommended 2-Minute Apps Script)** or **Option B (OAuth2 Drive API)**.

> Note: Every payment screenshot is **also stored permanently in MongoDB** (`PaymentProof.receiptData`) so receipts never vanish even before Drive sync runs.

#### Option A: 2-Minute Google Apps Script Web App (Recommended for `@gmail.com`)
Standard Google Cloud Service Accounts do not have personal Gmail Drive quota (`storageQuotaExceeded`). Deploying a tiny Web App inside your club Gmail account uploads files directly under that Gmail account's 15 GB+ Google Drive with zero GCP billing required:

1. Sign in to Google using your **sender Gmail account** (the exact email in `SMTP_USER`).
2. Open [script.google.com](https://script.google.com/) and click **New Project**, name it `ACES Event Audit Uploader`.
3. Paste the following script into `Code.gs` (replace `CHANGE_THIS_SECRET` with any random secret string):
   ```javascript
   const SHARED_SECRET = 'CHANGE_THIS_SECRET';

   function doPost(e) {
     try {
       const payload = JSON.parse(e.postData.contents);
       if (SHARED_SECRET && payload.secret !== SHARED_SECRET) {
         return ContentService.createTextOutput(JSON.stringify({ success: false, error: 'Unauthorized secret' }))
           .setMimeType(ContentService.MimeType.JSON);
       }

       const rootFolder = payload.rootFolderId
         ? DriveApp.getFolderById(payload.rootFolderId)
         : getOrCreateSubFolder(DriveApp.getRootFolder(), payload.rootFolderName || 'ACES_Event_Audit_Records');

       const eventFolder = getOrCreateSubFolder(rootFolder, payload.eventFolderName || 'ACES_Event_Audit');
       const decoded = Utilities.base64Decode(payload.base64Data);
       const blob = Utilities.newBlob(decoded, payload.mimeType || 'image/png', payload.fileName);
       const file = eventFolder.createFile(blob);

       return ContentService.createTextOutput(JSON.stringify({
         success: true,
         fileId: file.getId(),
         viewUrl: file.getUrl(),
         folderUrl: eventFolder.getUrl(),
         driveOwner: Session.getEffectiveUser().getEmail()
       })).setMimeType(ContentService.MimeType.JSON);
     } catch (err) {
       return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.message }))
         .setMimeType(ContentService.MimeType.JSON);
     }
   }

   function getOrCreateSubFolder(parent, name) {
     const iter = parent.getFoldersByName(name);
     return iter.hasNext() ? iter.next() : parent.createFolder(name);
   }
   ```
4. Click **Deploy -> New deployment -> Type: Web app**:
   - **Execute as:** `Me (<your-gmail-address>)`
   - **Who has access:** `Anyone` (requests are still protected by `SHARED_SECRET`)
   - Click **Deploy**, authorize Drive access once, and copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).
5. Save it either in `backend/.env` (`GOOGLE_DRIVE_APPS_SCRIPT_URL`, `GOOGLE_DRIVE_WEBHOOK_SECRET`, optional `GOOGLE_DRIVE_FOLDER_ID`) OR directly inside **Admin Panel -> Website Contents -> Email Sender (SMTP) & Gmail Google Drive Payment Audit Storage**.
6. Once connected:
   - Every new paid-event registration automatically archives the receipt image inside `ACES_Event_Audit_Records/ACES_<EVENT_CODE>_Audit/`.
   - Closing an event (`CLOSED` / `COMPLETED`) or clicking **Sync Audit & Receipts to Gmail Drive** inside **Past Events -> Payment Details** uploads any remaining screenshots plus complete **Attendance Record CSV** and **Successful Payments Audit CSV** (including **Total Collected Money**).

#### Option B: Google Cloud OAuth2 Refresh Token (Drive API v3)
If you prefer OAuth2 REST API uploads directly from Node.js (`backend/utils/googleDriveService.js`):
1. In [Google Cloud Console](https://console.cloud.google.com/), enable **Google Drive API**.
2. Create **OAuth 2.0 Client ID (Web Application)** under your club Gmail account, authorize scope `https://www.googleapis.com/auth/drive.file`, and obtain a permanent `refresh_token` for the sender Gmail user.
3. Set `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN`, and optional `GOOGLE_DRIVE_FOLDER_ID` in `backend/.env`.

---

## 3. Deployment Topologies

### Option A: Recommended Split Cloud Hosting (Vercel + Render / Railway)

#### Step 1 — Deploy Backend API (`backend/`) on Render or Railway
- **Root Directory:** `backend`
- **Build Command:** `npm install`
- **Start Command:** `npm start` (`node server.js`)
- **Health Check Path:** `/health`
- **Environment Variables:**
  ```env
  NODE_ENV=production
  PORT=5000
  SERVE_FRONTEND=false
  MONGODB_URI=<your-mongodb-atlas-uri>
  CLIENT_URL=https://aces-kbtcoe.vercel.app
  CORS_ORIGINS=https://aces-kbtcoe.vercel.app
  ACCESS_TOKEN_SECRET=<64+-char-secret>
  REFRESH_TOKEN_SECRET=<64+-char-secret>
  JWT_EXPIRES_IN=7d
  PRESIDENT_EMAIL=president.email@kbtcoe.org
  CLOUDINARY_CLOUD_NAME=<your-cloud-name>
  CLOUDINARY_API_KEY=<your-api-key>
  CLOUDINARY_API_SECRET=<your-api-secret>
  SMTP_ENABLED=true
  SMTP_HOST=smtp.gmail.com
  SMTP_PORT=587
  SMTP_USER=aces.kbtcoe@gmail.com
  SMTP_PASS=<your-16-char-google-app-password>
  EMAIL_FROM="ACES KBTCOE" <aces.kbtcoe@gmail.com>
  REPLY_TO=aces.kbtcoe@gmail.com
  GOOGLE_DRIVE_OWNER_EMAIL=aces.kbtcoe@gmail.com
  ```

#### Step 2 — Deploy Frontend (`frontend/`) on Vercel or Netlify
- **Root Directory:** `frontend`
- **Framework Preset:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **SPA Routing:** Included via [frontend/vercel.json](frontend/vercel.json) so direct page reloads on `/events/...`, `/gallery`, `/team`, `/admin` work cleanly without 404 errors.
- **Environment Variable:**
  ```env
  VITE_API_URL=https://your-backend-service.onrender.com/api/v1
  ```

---

### Option B: Single Full-Stack Server / College VPS (PM2 + Nginx)

If hosting both frontend and backend together on an Ubuntu VPS or dedicated Node instance:
1. Build the frontend bundle first:
   ```bash
   npm run install:all
   npm run build
   ```
2. Configure `backend/.env`:
   ```env
   NODE_ENV=production
   PORT=5000
   SERVE_FRONTEND=true
   CLIENT_URL=https://aces.kbtcoe.org
   MONGODB_URI=<mongodb-uri>
   ...
   ```
   When `SERVE_FRONTEND=true`, [backend/server.js](backend/server.js) automatically serves `frontend/dist` and handles SPA route fallbacks alongside `/api/v1/*` and `/health`.
3. Run under PM2 for process supervision & restarts:
   ```bash
   npm install -g pm2
   pm2 start backend/server.js --name aces-website
   pm2 save
   ```
4. Place Nginx with Let's Encrypt HTTPS (`certbot`) in front of `localhost:5000`, setting `client_max_body_size 55M;` so 50 MB A4 posters & gallery uploads succeed through the reverse proxy.

---

## 4. Production Smoke Test Checklist (After Go-Live)

Run through these checks on your live URL immediately after deployment:
1. `GET https://<api-domain>/health` returns HTTP `200` with `"status": "healthy"` and `"database": "connected"`.
2. Open `/` on desktop and mobile viewport and confirm compact Hero header, Staff Coordinator + President cards, zero duplicate group photo on mobile, minimal About pillars, and Events Preview render cleanly.
3. Submit a test message on `/contact` and confirm it arrives in the configured President email inbox.
4. Log in at `/login` as `SUPER_ADMIN`:
   - Verify `Website Contents -> Official Contact Details -> President Email ID` matches the current ACES President.
   - Verify `Team Hierarchy` lists the 2026–27 committee correctly.
5. Log in as `ADMIN` (or `SUPER_ADMIN`) and test Event Operations:
   - Create a temporary event -> upload A4 poster (`JPG/PNG/WEBP`) -> open public `/events/:slug` -> complete a guest registration -> confirm email QR ticket arrives -> scan QR pass via **Event Attendance QR Scanner** -> export CSV -> close/lock event (verify further attendance/registration actions are locked) -> delete temporary test event.
6. Confirm MongoDB `GET /api/v1/gallery/albums` displays past event albums and Google Drive links cleanly.

---

## 5. Club Administrator & Event Coordinator Runbook

- **Setting the President's Email for Visitor Contact Forms:**
  Superadmin updates **Website Contents -> Official Contact Details -> President Email ID** (or adds the `email` field on the `PRESIDENT` entry in **Team Hierarchy**). Resolution order: `branding.presidentEmail` -> `contact_details.presidentEmail` -> active `PRESIDENT` team member email -> `process.env.PRESIDENT_EMAIL` -> `aces.kbtcoe@gmail.com`.
- **Closing an Event After Completion:**
  Click **Close Event & Lock** inside Live Events Desk (or set status to `CLOSED` / `COMPLETED`). Closing permanently locks new public registrations, manual Check-In/Absent toggles, QR scanning, and payment verification decisions while preserving the full attendee & **Verified Payments Record CSV** and allowing event deletion anytime.
- **Upload Format & Size Limits Enforced in UI & Backend:**
  - **Club Logo:** `JPG, JPEG, PNG, WEBP, SVG` (Max `10 MB`)
  - **Main Hero / Group Image & Event Posters:** `JPG, JPEG, PNG, WEBP` (Max `50 MB`)
  - **Team Portraits, Album Covers & UPI QRs:** `JPG, JPEG, PNG, WEBP` (Max `20 MB`)
  - **Participant Payment Receipts:** `JPG, JPEG, PNG, WEBP` (Max `25 MB`)
  - **Gallery Album Media:** `JPG, JPEG, PNG, WEBP, MP4, WEBM` (Max `50 MB` per file)
