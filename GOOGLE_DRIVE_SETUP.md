# ACES KBTCOE — Google Drive & Audit Media Storage Guide

This guide covers BOTH Google Drive integrations used by **ACES KBTCOE**:
1. **Past Events Gallery Archives (`/gallery`):** Public shared Google Drive folder links attached to albums.
2. **Permanent Payment Audit Vault (`backend/utils/googleDriveService.js`):** Automatically storing payment screenshots, verified total revenue CSVs, and attendance records directly in the **Google Drive of the Gmail account used for sending emails (`SMTP_USER`)**.

---

## 1. Public Event Gallery: Adding a Shared Google Drive Folder Link

Admins (`SUPER_ADMIN` or `ADMIN`) can attach any shared Google Drive folder inside the **Admin Control Panel**:

1. Upload your full event photo/video folder to Google Drive (`aces.kbtcoe@gmail.com` or committee account).
2. Right-click the folder -> **Share** -> Under **General access**, select **Anyone with the link -> Viewer**.
3. Copy the folder URL (e.g. `https://drive.google.com/drive/folders/1aBcDeFgHiJkLmNoPqRsTuVwXyZ123456`).
4. In the Admin Panel -> **Event Gallery** -> **New Event Album** (or **Add to Gallery** inside Past Events):
   - Paste the URL into **Google Drive Photos Link (Optional)** and upload highlight photos/videos (`JPG, JPEG, PNG, WEBP, MP4, WEBM`, max `50 MB`).
5. Visitors opening that album on `/gallery` get a smooth interactive image slider + lightbox plus an **Open Full Photos in Google Drive** button.

---

## 2. Permanent Audit Storage on Email Account's Gmail Drive

For departmental financial audits, closing any paid event preserves `isPaid`, `fee`, all attendance records, total verified revenue, and every uploaded payment screenshot (`PaymentProof.receiptData` binary in MongoDB + optional direct Gmail Google Drive sync).

Because standard GCP Service Accounts have 0 GB storage quota on personal `@gmail.com` drives, ACES uses either:

1. **Google Apps Script Web App Bridge (`GOOGLE_DRIVE_APPS_SCRIPT_URL`) — Recommended (2 Minutes, Zero GCP Billing):**
   - Deployed directly inside the sender Gmail account (`SMTP_USER`), storing receipt images and CSV audit summaries in `ACES_Event_Audit_Records/ACES_<EVENT_CODE>_Audit/` under that exact Gmail account's Drive.
   - Step-by-step paste-ready `Code.gs` script is documented in **[PRODUCTION_GUIDE.md](PRODUCTION_GUIDE.md#d-gmail-account-google-drive-setup-permanent-payment-screenshots--audit-archive)** and can be pasted inside **Admin Panel -> Website Contents -> Email Sender (SMTP) & Gmail Google Drive Payment Audit Storage**.
2. **Google Drive API v3 OAuth2 Refresh Token (`GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN`):**
   - Exchanges an OAuth2 refresh token owned by the sender Gmail user to create subfolders and stream receipts/CSVs straight into Drive via `backend/utils/googleDriveService.js`.

Never commit OAuth tokens or webhook secrets to Git (`backend/.env` and `backend/credentials/` are ignored in `.gitignore`).
