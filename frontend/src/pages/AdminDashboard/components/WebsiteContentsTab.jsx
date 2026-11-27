import { useState } from "react";
import {
  Image as ImageIcon,
  UploadCloud,
  RefreshCw,
  Globe,
  Phone,
  Shield,
  Plus,
  Trash2,
  Mail,
  ChevronDown,
  CheckCircle2,
  AlertCircle,
  X,
  HardDrive,
} from "lucide-react";
import { api } from "../../../services/api.js";
import {
  ALLOWED_IMAGE_ACCEPT,
  ALLOWED_LOGO_ACCEPT,
  validateUploadFile,
} from "../../../utils/fileValidation.js";
import { isValidEmail } from "../../../utils/formValidation.js";

export function WebsiteContentsTab({
  branding,
  setBranding,
  usersList,
  currentUserId,
  emailSettings,
  setEmailSettings,
  onReload,
}) {
  const [uploadingType, setUploadingType] = useState(null); // "logo" | "groupPhoto"
  const [savingBranding, setSavingBranding] = useState(false);
  const [saveMessage, setSaveMessage] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);

  // Admin account creator state
  const [newAdminForm, setNewAdminForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "ADMIN",
  });
  const [creatingAdmin, setCreatingAdmin] = useState(false);

  // Compact optional SMTP drawer
  const [showSmtp, setShowSmtp] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);

  const handleImageUpload = async (file, type) => {
    if (!file) return;
    setErrorMessage(null);
    setSaveMessage(null);

    const check =
      type === "logo"
        ? validateUploadFile(file, {
            maxSizeMB: 10,
            allowSvg: true,
            allowedExtensions: ["jpg", "jpeg", "png", "webp", "svg"],
            label: "Club logo",
          })
        : validateUploadFile(file, {
            maxSizeMB: 50,
            label: "Main Hero / Group Image",
          });

    if (!check.valid) {
      setErrorMessage(check.error);
      return;
    }

    try {
      setUploadingType(type);
      const fd = new FormData();
      fd.append("image", file);
      const res = await api.content.uploadImage(fd, type);
      if (res.success && (res.imageUrl || res.url)) {
        const url = res.imageUrl || res.url;
        setBranding((prev) => ({
          ...prev,
          [type === "logo" ? "logoUrl" : "groupPhotoUrl"]: url,
        }));
        setSaveMessage(
          `${type === "logo" ? "Club Logo" : "Main Hero / Group Image"} updated live on the website!`
        );
      }
    } catch (err) {
      setErrorMessage(err.message || "Failed to upload image");
    } finally {
      setUploadingType(null);
    }
  };

  const handleSaveWebsiteContents = async (e) => {
    e.preventDefault();
    setErrorMessage(null);
    setSaveMessage(null);
    if (branding.contactEmail && !isValidEmail(branding.contactEmail)) {
      setErrorMessage("Please enter a valid Contact Email address.");
      return;
    }
    if (branding.presidentEmail && !isValidEmail(branding.presidentEmail)) {
      setErrorMessage("Please enter a valid President Email ID.");
      return;
    }
    try {
      setSavingBranding(true);
      await api.content.update("branding", branding);
      setSaveMessage("Website contents, hero info, and contact details updated successfully!");
    } catch (err) {
      setErrorMessage(err.message || "Failed to save website contents");
    } finally {
      setSavingBranding(false);
    }
  };

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    setErrorMessage(null);
    setSaveMessage(null);
    if (!newAdminForm.name?.trim() || newAdminForm.name.trim().length < 2) {
      setErrorMessage("Admin full name must be at least 2 characters.");
      return;
    }
    if (!isValidEmail(newAdminForm.email)) {
      setErrorMessage("Please enter a valid email address for the new admin.");
      return;
    }
    if (!newAdminForm.password || newAdminForm.password.length < 6) {
      setErrorMessage("Initial password must be at least 6 characters long.");
      return;
    }
    try {
      setCreatingAdmin(true);
      await api.admin.createUser(newAdminForm);
      setNewAdminForm({ name: "", email: "", password: "", role: "ADMIN" });
      setSaveMessage("New admin login created successfully!");
      onReload();
    } catch (err) {
      setErrorMessage(err.message || "Failed to create admin user");
    } finally {
      setCreatingAdmin(false);
    }
  };

  const handleDeleteAdmin = async (id, name) => {
    if (!window.confirm(`Remove admin access for ${name}?`)) return;
    setErrorMessage(null);
    setSaveMessage(null);
    try {
      await api.admin.deleteUser(id);
      setSaveMessage(`Admin access removed for ${name}.`);
      onReload();
    } catch (err) {
      setErrorMessage(err.message || "Failed to remove admin user");
    }
  };

  const handleSaveEmailSettings = async (e) => {
    e.preventDefault();
    setErrorMessage(null);
    setSaveMessage(null);
    try {
      setSavingEmail(true);
      await api.content.update("email_settings", emailSettings);
      setSaveMessage("Automated event ticket email settings saved.");
    } catch (err) {
      setErrorMessage(err.message || "Failed to save email settings");
    } finally {
      setSavingEmail(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-white/10 pb-4">
        <h2 className="text-lg font-bold text-white">Website Contents & Admin Access</h2>
        <p className="text-xs text-slate-400">
          Superadmin workspace to manage the main website image, official logo, club info, contact details, and Admin logins.
        </p>
      </div>

      {saveMessage && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={15} />
            <span>{saveMessage}</span>
          </div>
          <button type="button" onClick={() => setSaveMessage(null)} className="text-emerald-300 hover:text-white">
            <X size={14} />
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0 text-rose-400" />
            <span>{errorMessage}</span>
          </div>
          <button type="button" onClick={() => setErrorMessage(null)} className="text-rose-300 hover:text-white">
            <X size={14} />
          </button>
        </div>
      )}

      {/* SECTION 1: MAIN IMAGE & LOGO */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Official Club Logo */}
        <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <ImageIcon size={16} className="text-electric-cyan" />
            <span>Official Club Logo</span>
          </div>
          <div className="flex items-center gap-4">
            <div className="w-24 h-24 rounded-2xl bg-navy-950 border border-white/15 p-2 flex items-center justify-center overflow-hidden shrink-0">
              <img
                src={branding.logoUrl || "/assets/aces-logo.jpeg"}
                alt="Club Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="flex-1 space-y-2 text-xs">
              <p className="text-slate-400">
                Displayed in Navbar, Footer, Intro animation, and Emails.
              </p>
              <p className="text-[11px] text-slate-400">
                Allowed formats: <span className="text-slate-200 font-semibold">JPG, JPEG, PNG, WEBP, SVG</span> &bull; Max size: <span className="text-slate-200 font-semibold">10 MB</span>
              </p>
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-electric-blue/20 hover:bg-electric-blue/30 border border-electric-blue/40 text-electric-cyan font-bold cursor-pointer">
                {uploadingType === "logo" ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" />
                    <span>Uploading...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud size={14} />
                    <span>Change Logo</span>
                  </>
                )}
                <input
                  type="file"
                  accept={ALLOWED_LOGO_ACCEPT}
                  className="hidden"
                  disabled={uploadingType === "logo"}
                  onChange={(e) => {
                    const selected = e.target.files?.[0];
                    e.target.value = "";
                    if (selected) handleImageUpload(selected, "logo");
                  }}
                />
              </label>
            </div>
          </div>
        </div>

        {/* Main Hero / Group Photo */}
        <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <ImageIcon size={16} className="text-amber-400" />
            <span>Main Hero & Group Photograph</span>
          </div>
          <div className="flex items-center gap-4">
            <div className="w-36 h-24 rounded-2xl bg-navy-950 border border-white/15 overflow-hidden shrink-0">
              <img
                src={branding.groupPhotoUrl || "/assets/aces-team.jpg"}
                alt="Main Club Photo"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex-1 space-y-2 text-xs">
              <p className="text-slate-400">
                Featured as the Main Hero image on Home page and Committee Photo on Team page.
              </p>
              <p className="text-[11px] text-slate-400">
                Allowed formats: <span className="text-slate-200 font-semibold">JPG, JPEG, PNG, WEBP</span> &bull; Max size: <span className="text-slate-200 font-semibold">50 MB</span>
              </p>
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-bold cursor-pointer">
                {uploadingType === "groupPhoto" ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" />
                    <span>Uploading...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud size={14} />
                    <span>Change Main Image</span>
                  </>
                )}
                <input
                  type="file"
                  accept={ALLOWED_IMAGE_ACCEPT}
                  className="hidden"
                  disabled={uploadingType === "groupPhoto"}
                  onChange={(e) => {
                    const selected = e.target.files?.[0];
                    e.target.value = "";
                    if (selected) handleImageUpload(selected, "groupPhoto");
                  }}
                />
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2 & 3: CLUB INFO & CONTACT DETAILS FORM */}
      <form onSubmit={handleSaveWebsiteContents} className="space-y-6 text-xs">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Club Info */}
          <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-white border-b border-white/10 pb-2">
              <Globe size={16} className="text-electric-cyan" />
              <span>Basic Website & Hero Details</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-300 block mb-1">Club Name</label>
                <input
                  type="text"
                  value={branding.clubName || ""}
                  onChange={(e) => setBranding({ ...branding, clubName: e.target.value })}
                  className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-300 block mb-1">Academic Term</label>
                <input
                  type="text"
                  placeholder="2026 - 27"
                  value={branding.academicYear || ""}
                  onChange={(e) => setBranding({ ...branding, academicYear: e.target.value })}
                  className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-300 block mb-1">Full Organization Title</label>
                <input
                  type="text"
                  value={branding.fullName || ""}
                  onChange={(e) => setBranding({ ...branding, fullName: e.target.value })}
                  className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-300 block mb-1">Hero Headline / Tagline</label>
                <input
                  type="text"
                  value={branding.tagline || ""}
                  onChange={(e) => setBranding({ ...branding, tagline: e.target.value })}
                  className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-300 block mb-1">Department</label>
                <input
                  type="text"
                  value={branding.department || ""}
                  onChange={(e) => setBranding({ ...branding, department: e.target.value })}
                  className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-300 block mb-1">College / Institution</label>
                <input
                  type="text"
                  value={branding.college || ""}
                  onChange={(e) => setBranding({ ...branding, college: e.target.value })}
                  className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-300 block mb-1">Hero Subtitle / Description</label>
                <textarea
                  rows={2}
                  value={branding.heroDescription || ""}
                  onChange={(e) => setBranding({ ...branding, heroDescription: e.target.value })}
                  className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                />
              </div>
            </div>
          </div>

          {/* Contact Details */}
          <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-white border-b border-white/10 pb-2">
              <Phone size={16} className="text-emerald-400" />
              <span>Official Contact Details</span>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Contact Email</label>
                  <input
                    type="email"
                    value={branding.contactEmail || ""}
                    onChange={(e) => setBranding({ ...branding, contactEmail: e.target.value })}
                    className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Phone / Helpline</label>
                  <input
                    type="text"
                    value={branding.contactPhone || ""}
                    onChange={(e) => setBranding({ ...branding, contactPhone: e.target.value })}
                    className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                  />
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-1.5">
                <label className="font-semibold text-amber-200 flex items-center gap-1.5">
                  <Mail size={13} className="text-amber-400" />
                  <span>President Email ID (Receives Contact Messages)</span>
                </label>
                <input
                  type="email"
                  placeholder="president.aces@kbtcoe.org"
                  value={branding.presidentEmail || ""}
                  onChange={(e) => setBranding({ ...branding, presidentEmail: e.target.value })}
                  className="w-full px-3 py-2 bg-navy-950 border border-amber-500/30 rounded-xl text-white"
                />
                <p className="text-[11px] text-amber-200/75">
                  Every message submitted by visitors on the Contact page is emailed directly to this President email address.
                </p>
              </div>

              <div>
                <label className="font-semibold text-slate-300 block mb-1">Campus Office Address</label>
                <textarea
                  rows={2}
                  value={branding.officeAddress || ""}
                  onChange={(e) => setBranding({ ...branding, officeAddress: e.target.value })}
                  className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-300 block mb-1">Working Hours</label>
                <input
                  type="text"
                  value={branding.workingHours || ""}
                  onChange={(e) => setBranding({ ...branding, workingHours: e.target.value })}
                  className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingBranding}
            className="px-6 py-2.5 rounded-xl bg-electric-blue hover:bg-blue-600 text-white font-bold shadow-lg shadow-blue-500/20"
          >
            {savingBranding ? "Saving Changes..." : "Save Website Contents & Contact Details"}
          </button>
        </div>
      </form>

      {/* SECTION 4: ADMIN ROLE ACCOUNTS (SUPERADMIN & EVENT ADMIN ONLY) */}
      <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-5 text-xs">
        <div className="flex items-center gap-2 text-sm font-bold text-white border-b border-white/10 pb-3">
          <Shield size={16} className="text-amber-400" />
          <span>Admin Accounts (Superadmin & Event Admin)</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Existing Admin List */}
          <div className="lg:col-span-7 space-y-2">
            {usersList.map((u) => (
              <div
                key={u._id}
                className="p-3 rounded-2xl bg-navy-950 border border-white/10 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <strong className="text-white truncate">{u.fullName || u.name}</strong>
                    <span
                      className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                        u.role === "SUPER_ADMIN"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-electric-blue/20 text-electric-cyan"
                      }`}
                    >
                      {u.role === "SUPER_ADMIN" ? "Superadmin" : "Event Admin"}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">{u.email}</div>
                </div>

                {u._id !== currentUserId && (
                  <button
                    type="button"
                    onClick={() => handleDeleteAdmin(u._id, u.fullName || u.name)}
                    className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400"
                    title="Delete Admin"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Add Event Admin Form */}
          <form
            onSubmit={handleCreateAdmin}
            className="lg:col-span-5 p-4 rounded-2xl bg-navy-950 border border-white/10 space-y-3"
          >
            <h4 className="font-bold text-white flex items-center gap-1.5">
              <Plus size={14} className="text-electric-cyan" />
              <span>Create New Admin Login</span>
            </h4>
            <input
              type="text"
              required
              placeholder="Admin Full Name"
              value={newAdminForm.name}
              onChange={(e) => setNewAdminForm({ ...newAdminForm, name: e.target.value })}
              className="w-full px-3 py-2 bg-navy-900 border border-white/10 rounded-xl text-white"
            />
            <input
              type="email"
              required
              placeholder="admin@kbtcoe.org"
              value={newAdminForm.email}
              onChange={(e) => setNewAdminForm({ ...newAdminForm, email: e.target.value })}
              className="w-full px-3 py-2 bg-navy-900 border border-white/10 rounded-xl text-white"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Initial Password (min 6 chars)"
              value={newAdminForm.password}
              onChange={(e) => setNewAdminForm({ ...newAdminForm, password: e.target.value })}
              className="w-full px-3 py-2 bg-navy-900 border border-white/10 rounded-xl text-white"
            />
            <select
              value={newAdminForm.role}
              onChange={(e) => setNewAdminForm({ ...newAdminForm, role: e.target.value })}
              className="w-full px-3 py-2 bg-navy-900 border border-white/10 rounded-xl text-white"
            >
              <option value="ADMIN">ADMIN (Events Operations Desk Only)</option>
              <option value="SUPER_ADMIN">SUPER_ADMIN (Complete Website Access)</option>
            </select>
            <button
              type="submit"
              disabled={creatingAdmin}
              className="w-full py-2 rounded-xl bg-electric-blue hover:bg-blue-600 text-white font-bold"
            >
              {creatingAdmin ? "Creating..." : "Add Admin Account"}
            </button>
          </form>
        </div>
      </div>

      {/* COMPACT COLLAPSIBLE SMTP MAIL & GMAIL DRIVE AUDIT CONFIG */}
      <div className="glass-card rounded-3xl border border-white/10 overflow-hidden text-xs">
        <button
          type="button"
          onClick={() => setShowSmtp(!showSmtp)}
          className="w-full p-4 flex items-center justify-between text-left hover:bg-white/5 transition-colors"
        >
          <span className="font-bold text-slate-300 flex items-center gap-2">
            <Mail size={14} className="text-electric-cyan" />
            <span>Email Sender (SMTP) &amp; Gmail Google Drive Payment Audit Storage</span>
          </span>
          <ChevronDown
            size={15}
            className={`text-slate-400 transition-transform ${showSmtp ? "rotate-180" : ""}`}
          />
        </button>

        {showSmtp && (
          <form onSubmit={handleSaveEmailSettings} className="p-5 pt-2 border-t border-white/10 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-slate-400 block mb-1">Sender Email (Gmail)</label>
                <input
                  type="email"
                  placeholder="aces.kbtcoe@gmail.com"
                  value={emailSettings.smtpUser || ""}
                  onChange={(e) => setEmailSettings({ ...emailSettings, smtpUser: e.target.value })}
                  className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Gmail App Password</label>
                <input
                  type="password"
                  value={emailSettings.smtpPass || ""}
                  onChange={(e) => setEmailSettings({ ...emailSettings, smtpPass: e.target.value })}
                  className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-3">
              <div className="flex items-center gap-2 text-emerald-300 font-bold">
                <HardDrive size={14} />
                <span>Gmail Drive Audit Backup (Stores Payment Screenshots &amp; Audit CSVs)</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Paste your Gmail Google Apps Script Web App URL (deployed inside{" "}
                <strong className="text-white">{emailSettings.smtpUser || "your sender Gmail"}</strong>)
                to archive every payment receipt image &amp; closed-event CSV report directly in that Gmail Drive.
                See <code className="text-electric-cyan">PRODUCTION_GUIDE.md</code> for the 2-minute setup script.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-slate-300 block mb-1">Google Apps Script Web App URL (Optional)</label>
                  <input
                    type="url"
                    placeholder="https://script.google.com/macros/s/.../exec"
                    value={emailSettings.googleDriveScriptUrl || ""}
                    onChange={(e) =>
                      setEmailSettings({ ...emailSettings, googleDriveScriptUrl: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-300 block mb-1">Webhook Secret Token</label>
                  <input
                    type="password"
                    placeholder="Optional secret"
                    value={emailSettings.googleDriveWebhookSecret || ""}
                    onChange={(e) =>
                      setEmailSettings({ ...emailSettings, googleDriveWebhookSecret: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-300 block mb-1">Target Google Drive Root Folder ID (Optional)</label>
                <input
                  type="text"
                  placeholder="Defaults to auto-created 'ACES_Event_Audit_Records' folder in Gmail Drive"
                  value={emailSettings.googleDriveFolderId || ""}
                  onChange={(e) =>
                    setEmailSettings({ ...emailSettings, googleDriveFolderId: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white font-mono"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingEmail}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold"
            >
              {savingEmail ? "Saving..." : "Update Email & Drive Audit Settings"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default WebsiteContentsTab;
