# ACES KBTCOE — Complete Beginner's Free Production Deployment Guide

Welcome! This step-by-step guide walks a **complete beginner** through deploying the entire **ACES KBTCOE** platform onto **100% Free-Tier Cloud Services** with zero monthly infrastructure cost:

| Component | Free Platform | Role in ACES KBTCOE |
| :--- | :--- | :--- |
| **Frontend Website** | **Vercel (Free Hobby)** | Serves the React 19 + Vite SPA globally with fast edge caching & automatic route code splitting. |
| **Backend API** | **Render (Free Web Service)** | Runs Node.js + Express 5 API, RBAC auth, serial ticketing, QR attendance scanner & 7-day cleanup job. |
| **Database** | **MongoDB Atlas (Free M0 — 512 MB)** | Stores events, team hierarchy, registrations, gallery albums, contact inbox & audit ledgers. |
| **Dynamic Images & Videos** | **Cloudinary (Free — 25 Credits/mo)** | Permanently hosts A4 posters, UPI QR codes, team portraits, club logos & gallery photos/videos. |
| **Permanent Event Audits** | **Club Gmail Google Drive (15 GB Free)** | Permanently archives complete event summaries (`.json`), attendance CSVs, revenue CSVs & payment receipt images (`ACES_Event_Audit_Records/`), freeing Cloudinary & Atlas storage 7 days after events end. |

---

## Before You Start (Prerequisites)
1. Push your `ACES-Website` repository to a **GitHub** account (public or private).
2. Keep a dedicated club Gmail address ready (e.g., `aces.kbtcoe@gmail.com`) — you will use it for Gmail Drive audit backups (and optionally Gmail SMTP).
3. Keep a Notepad / Password Manager window open to temporarily copy keys while setting up each platform. **Never commit `.env` files or secrets to GitHub.**

---

## Step 1: Set Up Database on MongoDB Atlas (Free M0)

Render servers are stateless and do not include a built-in MongoDB database. We use MongoDB Atlas Free Tier (`M0`, 512 MB):

1. Go to [https://www.mongodb.com/cloud/atlas](https://www.mongodb.com/cloud/atlas) and click **Try Free** -> Sign in with Google or email.
2. When asked to create a cluster:
   - Choose **M0 Free** tier.
   - Provider: **AWS** (Region: `Mumbai (ap-south-1)` for fastest speed in India).
   - Cluster Name: `aces-cluster` -> Click **Create Deployment**.
3. **Create Database User (Security -> Database Access):**
   - Username: `aces_admin`
   - Password: Click **Autogenerate Secure Password** (avoid `@`, `#`, `/` characters, or URL-encode them) and save it in your Notepad!
   - Role: **Read and write to any database** -> Click **Add User**.
4. **Allow Cloud Connections (Security -> Network Access):**
   - Click **Add IP Address** -> Click **Allow Access From Anywhere (`0.0.0.0/0`)** -> Click **Confirm**.
   *(Required because Render Free servers use dynamic outbound IP addresses.)*
5. **Copy Your Connection String:**
   - Go to **Database -> Connect -> Drivers**.
   - Copy the URI string:
     `mongodb+srv://aces_admin:<db_password>@aces-cluster.xxxxx.mongodb.net/?retryWrites=true&w=majority`
   - **IMPORTANT:** Insert the database name `aces_kbtcoe` right before `?` and replace `<db_password>` with your real password:
     ```text
     mongodb+srv://aces_admin:YOUR_PASSWORD@aces-cluster.xxxxx.mongodb.net/aces_kbtcoe?retryWrites=true&w=majority
     ```
   Save this as **`MONGODB_URI`**.

---

## Step 2: Set Up Dynamic Image & Video Storage on Cloudinary (Free)

Free servers on Render erase local files inside `uploads/` every time the server sleeps or redeploys. Cloudinary permanently hosts your images and videos on a fast CDN:

1. Go to [https://cloudinary.com](https://cloudinary.com) and click **Sign Up For Free** (Free plan includes **25 monthly credits**; max **10 MB per image** and **100 MB per video**).
2. Open the **Programmable Media -> Dashboard** page.
3. Copy these 3 values into your Notepad:
   - **Cloud Name** -> `CLOUDINARY_CLOUD_NAME`
   - **API Key** -> `CLOUDINARY_API_KEY`
   - **API Secret** (click the eye icon to reveal) -> `CLOUDINARY_API_SECRET`

> Once deployed, your Superadmin panel (**Admin Panel -> Website Contents -> Cloudinary Media Storage & Free-Tier Usage**) automatically displays live Free-tier storage consumed and **Estimated Storage Remaining**!

---

## Step 3: Set Up Permanent Audit Archive on Club Gmail Google Drive (Free 15 GB)

After any event ends (+7 days in `production`), ACES automatically saves **all event details, attendance records, revenue totals, and participant payment screenshots** to your club Gmail account's Google Drive — and then **deletes heavy payment receipt images from Cloudinary & MongoDB Atlas** to keep both Free tiers clean!

1. Log into Google Chrome with your **club Gmail account** (e.g., `aces.kbtcoe@gmail.com`).
2. Go to [https://script.google.com/](https://script.google.com/) and click **New Project**.
3. Rename the project (top-left) to `ACES Event Audit Uploader`.
4. Replace all text in `Code.gs` with the exact script below (change `SHARED_SECRET` to any strong password/secret you invent):

```javascript
const SHARED_SECRET = 'CHANGE_THIS_TO_A_RANDOM_SECRET';

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    if (SHARED_SECRET && payload.secret !== SHARED_SECRET) {
      return ContentService.createTextOutput(
        JSON.stringify({ success: false, error: 'Unauthorized secret' })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    const rootFolder = payload.rootFolderId
      ? DriveApp.getFolderById(payload.rootFolderId)
      : getOrCreateSubFolder(
          DriveApp.getRootFolder(),
          payload.rootFolderName || 'ACES_Event_Audit_Records'
        );

    const eventFolder = getOrCreateSubFolder(
      rootFolder,
      payload.eventFolderName || 'ACES_Event_Audit'
    );

    const decoded = Utilities.base64Decode(payload.base64Data);
    const blob = Utilities.newBlob(
      decoded,
      payload.mimeType || 'image/png',
      payload.fileName
    );
    const file = eventFolder.createFile(blob);

    return ContentService.createTextOutput(
      JSON.stringify({
        success: true,
        fileId: file.getId(),
        viewUrl: file.getUrl(),
        folderUrl: eventFolder.getUrl(),
        driveOwner: Session.getEffectiveUser().getEmail(),
      })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ success: false, error: err.message })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

function getOrCreateSubFolder(parent, name) {
  const iter = parent.getFoldersByName(name);
  if (iter.hasNext()) return iter.next();
  return parent.createFolder(name);
}
```

5. Click the **Save** icon (`Ctrl + S`).
6. Click **Deploy (top-right blue button) -> New deployment**:
   - Click the gear icon next to "Select type" -> Choose **Web app**.
   - Description: `ACES Audit Drive Bridge`
   - **Execute as:** `Me (<your Gmail address>)`
   - **Who has access:** `Anyone` *(Required so Render server can send files; protected by `SHARED_SECRET`)*
   - Click **Deploy** -> Click **Authorize access** -> Select your Gmail -> If Google says *"Google hasn't verified this app"*, click **Advanced -> Go to ACES Event Audit Uploader (unsafe) -> Allow**.
7. Copy the generated **Web app URL** (`https://script.google.com/macros/s/.../exec`):
   - `GOOGLE_DRIVE_APPS_SCRIPT_URL` = `<the Web App URL>`
   - `GOOGLE_DRIVE_WEBHOOK_SECRET` = `<the exact SHARED_SECRET you entered>`
   - `GOOGLE_DRIVE_OWNER_EMAIL` = `<your club Gmail address>`

> You can also paste/update these directly inside **Admin Panel -> Website Contents -> Google Drive Payment Receipt & Audit Archive** after logging in!

---

## Step 4: Deploy Backend API on Render (Free Web Service)

1. Go to [https://render.com](https://render.com) and sign in with your **GitHub** account.
2. Click **New + -> Web Service** (or **New + -> Blueprint** using the included [`render.yaml`](render.yaml) file!).
3. If setting up manually as a **Web Service**:
   - Select your `ACES-Website` repository.
   - **Name:** `aces-kbtcoe-api`
   - **Region:** Singapore (or closest to your users)
   - **Branch:** `main`
   - **Root Directory:** `backend` *(Very important!)*
   - **Runtime:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** **Free**
   - Under **Advanced -> Health Check Path:** `/health`
4. Scroll to **Environment Variables** and add these exact keys:

| Key | Value |
| :--- | :--- |
| `NODE_ENV` | `production` |
| `SERVE_FRONTEND` | `false` |
| `MONGODB_URI` | Your Step 1 Atlas URI (ending in `/aces_kbtcoe?...`) |
| `CLIENT_URL` | Temporary placeholder `https://aces-kbtcoe.vercel.app` *(Update right after Step 5!)* |
| `ACCESS_TOKEN_SECRET` | Random 64-character hex string (see command below) |
| `REFRESH_TOKEN_SECRET` | Another different random 64-character hex string |
| `JWT_EXPIRES_IN` | `7d` |
| `CLOUDINARY_CLOUD_NAME` | From Step 2 |
| `CLOUDINARY_API_KEY` | From Step 2 |
| `CLOUDINARY_API_SECRET` | From Step 2 |
| `SMTP_ENABLED` | `false` *(Recommended on Render Free because Render Free blocks outbound SMTP ports 587/465; QR passes still unlock in browser without email!)* |
| `GOOGLE_DRIVE_OWNER_EMAIL` | Your club Gmail address |
| `GOOGLE_DRIVE_APPS_SCRIPT_URL` | Your Step 3 Apps Script `/exec` URL |
| `GOOGLE_DRIVE_WEBHOOK_SECRET` | Your Step 3 `SHARED_SECRET` |
| `ADMIN_EMAIL` | Your Superadmin email (e.g., `aces.kbtcoe@gmail.com`) |
| `ADMIN_PASSWORD` | A strong initial Superadmin password |
| `PRESIDENT_EMAIL` | Club President notification email |

*Tip — generate strong secrets locally in PowerShell/Terminal:*
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

5. Click **Create Web Service**.
6. Wait 2–3 minutes for Render to finish building and show **"Your service is live 🎉"**.
7. Copy your live Render URL at the top-left (e.g., `https://aces-kbtcoe-api.onrender.com`).
8. Test it in your browser by visiting:
   `https://aces-kbtcoe-api.onrender.com/health`
   It should return `"status": "healthy"` and `"database": "connected"`.

---

## Step 5: Deploy Frontend Website on Vercel (Free Hobby)

1. Go to [https://vercel.com](https://vercel.com) and sign in with your **GitHub** account.
2. Click **Add New... -> Project** and import your `ACES-Website` repository.
3. Configure **Project Settings**:
   - **Framework Preset:** `Vite`
   - **Root Directory:** Click **Edit** and select **`frontend`** *(Very important!)*
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Expand **Environment Variables** and add:
   - **Name:** `VITE_API_URL`
   - **Value:** `https://aces-kbtcoe-api.onrender.com/api/v1` *(Use your exact Render URL from Step 4 + `/api/v1`, NO trailing slash!)*
5. Click **Deploy**.
6. Once complete (approx. 1 minute), copy your live Vercel URL (e.g., `https://aces-kbtcoe.vercel.app`).

### Connect Vercel <-> Render CORS (Final Mandatory Link!)
1. Go back to **Render Dashboard -> your backend service -> Environment**.
2. Update `CLIENT_URL` to your exact Vercel URL from Step 5 (e.g., `https://aces-kbtcoe.vercel.app`, **no trailing slash**).
   *(If you later attach a custom domain like `https://aceskbtcoe.org`, also set `CORS_ORIGINS=https://aces-kbtcoe.vercel.app,https://aceskbtcoe.org`.)*
3. Click **Save Changes** (Render automatically restarts cleanly).

---

## Step 6: Seed Initial Club Data & Admin Login

Run one-time initial database seeding from your computer against your MongoDB Atlas URI (or via Render Shell):

### Option A: From Your Computer Terminal
1. Temporarily set `MONGODB_URI` in your terminal to your Atlas URI (do NOT save production URI in a public file) and run:
```powershell
# PowerShell example:
$env:MONGODB_URI="mongodb+srv://aces_admin:YOUR_PASSWORD@aces-cluster.xxxxx.mongodb.net/aces_kbtcoe?retryWrites=true&w=majority"
npm run seed
```
2. Visit `https://your-site.vercel.app/login` and sign in!
3. Immediately go to **Admin Panel -> Website Contents -> Admin Accounts**, create strong personal Superadmin & Event Admin accounts (and change any default seeded passwords!).

---

## Step 7: Post-Deployment Verification Checklist

Verify every feature live on your Vercel site:
1. **Home & Events (`/`, `/events`, `/events/:slug`):** Public pages load smoothly; Admin routes only download when opening `/login` or `/admin`.
2. **Free Event Registration:** Registers guest student, assigns `ACES-<CODE>01`, shows QR Entry Pass immediately on-screen & caches in browser.
3. **Paid Event Registration:** Accepts UPI UTR + payment screenshot (`JPG/PNG/WEBP` <= 10 MB), uploads receipt to Cloudinary + Gmail Drive (`ACES-<CODE>_Audit/`), locks QR until verified by Admin.
4. **Admin Operations Desk (`/admin`):**
   - Inspects pending payment -> clicks **Verify Payment (Without Email or With Email)** -> confirms participant pass unlocks!
   - Scans QR pass in **Scan QR Attendance** -> ticks `ATTENDED` automatically for verified/free passes, blocks unverified passes with red **Payment Alert**.
   - **Past Events Tab -> Sync Audit & Receipts to Gmail Drive:** Verifies saved **Gmail Drive Audit Folder Link** appears directly below the Sync Audit button.
5. **7-Day Automated Storage Savings:** Events 7+ days after `endDate` automatically sync full JSON summary + CSVs + receipts to Gmail Drive and purge payment images from Cloudinary & MongoDB Atlas (`PaymentProof.receiptData`).
6. **Superadmin Cloudinary Monitor:** Check **Website Contents -> Cloudinary Media Storage & Free-Tier Usage** to see live remaining Free-tier storage!

---

## Common Beginner Troubleshooting FAQ

| Issue | Likely Cause & Exact Fix |
| :--- | :--- |
| **CORS / Network Error on Vercel login or API calls** | Check `CLIENT_URL` on Render matches your exact Vercel URL (`https://...vercel.app`, HTTPS, no trailing `/`), and `VITE_API_URL` on Vercel ends with `/api/v1`. Re-deploy Vercel if you changed `VITE_API_URL`! |
| **First page load on Render takes ~30–50 seconds** | Normal **Render Free** sleep behavior after 15 min of inactivity. You can set a free external ping monitor (like UptimeRobot) on `https://<your-render-url>/health` every 14 minutes to keep it warm during event registration hours! |
| **Emails fail / time out on Render Free** | Render Free blocks outbound SMTP ports (`587`/`465`). Turn **SMTP OFF** inside **Admin Panel -> Website Contents -> Email Service** (or set `SMTP_ENABLED=false`). All registrations, QR passes, and payment verifications continue working seamlessly in No-Email mode! |
| **Gallery video or large photo upload fails** | Cloudinary Free tier enforces **max 10 MB per image** and **max 100 MB per video**. Ensure `CLOUDINARY_*` keys are saved on Render. |
| **Google Apps Script Drive upload fails ("non-JSON response")** | Re-deploy your Apps Script Web App with **Execute as: Me** and **Who has access: Anyone**, and verify `GOOGLE_DRIVE_WEBHOOK_SECRET` matches `SHARED_SECRET`. |
| **Refreshing `/events/codequest` on Vercel gives 404** | Ensure **Root Directory** on Vercel was set to `frontend` so [`frontend/vercel.json`](frontend/vercel.json) SPA rewrites apply. |
