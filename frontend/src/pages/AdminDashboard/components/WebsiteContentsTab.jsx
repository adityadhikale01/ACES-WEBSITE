import { useEffect, useState } from "react";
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
  Send,
  Edit2,
  Save,
  Cloud,
} from "lucide-react";
import { api } from "../../../services/api.js";
import {
  ALLOWED_IMAGE_ACCEPT,
  ALLOWED_LOGO_ACCEPT,
  validateUploadFile,
} from "../../../utils/fileValidation.js";
import { isValidEmail, isValidHttpUrl } from "../../../utils/formValidation.js";

function ReadOnlyField({ label, value, mono = false, highlight = false, className = "" }) {
  return (
    <div className={`p-2.5 rounded-xl bg-navy-950/70 border border-white/5 ${className}`}>
      <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block mb-0.5">
        {label}
      </span>
      <span
        className={`text-xs block break-words ${mono ? "font-mono" : ""} ${
          highlight ? "text-amber-200 font-semibold" : value ? "text-slate-100" : "text-slate-500 italic"
        }`}
      >
        {value || "Not set"}
      </span>
    </div>
  );
}

export function WebsiteContentsTab({
  branding,
  setBranding,
  usersList,
  currentUserId,
  emailSettings,
  setEmailSettings,
  onReload,
}) {
  const [saveMessage, setSaveMessage] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);

  // Section 1: Explicit Edit -> Stage File -> Save/Cancel for Logo & Hero Image
  const [isEditingLogo, setIsEditingLogo] = useState(false);
  const [stagedLogoFile, setStagedLogoFile] = useState(null);
  const [stagedLogoPreview, setStagedLogoPreview] = useState("");
  const [savingLogo, setSavingLogo] = useState(false);

  const [isEditingHero, setIsEditingHero] = useState(false);
  const [stagedHeroFile, setStagedHeroFile] = useState(null);
  const [stagedHeroPreview, setStagedHeroPreview] = useState("");
  const [savingHero, setSavingHero] = useState(false);

  // Section 2 & 3: Explicit Edit -> Draft -> Save/Cancel for Website & Contact Details
  const [isEditingBranding, setIsEditingBranding] = useState(false);
  const [draftBranding, setDraftBranding] = useState(branding);
  const [savingBranding, setSavingBranding] = useState(false);

  // Section 4: Admin Accounts (Explicit Add / Edit -> Save/Cancel)
  const [showAddAdminForm, setShowAddAdminForm] = useState(false);
  const [newAdminForm, setNewAdminForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "ADMIN",
  });
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [editingAdminId, setEditingAdminId] = useState(null);
  const [draftAdmin, setDraftAdmin] = useState({ name: "", role: "ADMIN" });
  const [savingAdminEdit, setSavingAdminEdit] = useState(false);

  // Section 5 & 6: Collapsible SMTP & Drive Settings with Explicit Edit -> Save/Cancel
  const [showEmailPanel, setShowEmailPanel] = useState(false);
  const [isEditingSmtp, setIsEditingSmtp] = useState(false);
  const [draftSmtp, setDraftSmtp] = useState(emailSettings);
  const [savingSmtp, setSavingSmtp] = useState(false);

  const [showDrivePanel, setShowDrivePanel] = useState(false);
  const [isEditingDrive, setIsEditingDrive] = useState(false);
  const [draftDrive, setDraftDrive] = useState(emailSettings);
  const [savingDrive, setSavingDrive] = useState(false);

  const [showCloudinaryPanel, setShowCloudinaryPanel] = useState(true);
  const [cloudinaryUsage, setCloudinaryUsage] = useState(null);
  const [loadingCloudinary, setLoadingCloudinary] = useState(false);

  // Diagnostics (read-only live status checks)
  const [emailHealth, setEmailHealth] = useState(null);
  const [checkingEmail, setCheckingEmail] = useState(false);
  const [checkingPort, setCheckingPort] = useState(false);
  const [portProbeResult, setPortProbeResult] = useState(null);
  const [testEmailTo, setTestEmailTo] = useState(
    branding.contactEmail || emailSettings.replyTo || ""
  );
  const [testingEmail, setTestingEmail] = useState(false);
  const [testEmailResult, setTestEmailResult] = useState(null);

  const fetchCloudinaryUsage = async () => {
    try {
      setLoadingCloudinary(true);
      const res = await api.content.getCloudinaryUsage();
      setCloudinaryUsage(res);
    } catch (err) {
      setCloudinaryUsage({
        configured: false,
        connected: false,
        mode: "error",
        error: err.message || "Unable to fetch Cloudinary storage usage.",
      });
    } finally {
      setLoadingCloudinary(false);
    }
  };

  const checkEmailHealth = async (fresh = false) => {
    try {
      setCheckingEmail(true);
      const res = await api.content.getEmailStatus(fresh);
      setEmailHealth(res);
    } catch (err) {
      setEmailHealth({
        smtpEnabled: true,
        available: false,
        connected: false,
        configured: true,
        mode: "smtp_error",
        userMessage: err.message || "Unable to verify SMTP Email service status.",
        hint: err.hint || "",
      });
    } finally {
      setCheckingEmail(false);
    }
  };

  useEffect(() => {
    checkEmailHealth();
    fetchCloudinaryUsage();
  }, []);

  useEffect(() => {
    if (!isEditingBranding) setDraftBranding(branding);
  }, [branding, isEditingBranding]);

  useEffect(() => {
    if (!isEditingSmtp) setDraftSmtp(emailSettings);
    if (!isEditingDrive) setDraftDrive(emailSettings);
  }, [emailSettings, isEditingSmtp, isEditingDrive]);

  useEffect(() => {
    return () => {
      if (stagedLogoPreview) URL.revokeObjectURL(stagedLogoPreview);
    };
  }, [stagedLogoPreview]);

  useEffect(() => {
    return () => {
      if (stagedHeroPreview) URL.revokeObjectURL(stagedHeroPreview);
    };
  }, [stagedHeroPreview]);

  // Revoke staged preview URLs safely
  const cancelStagedImage = (type) => {
    if (type === "logo") {
      if (stagedLogoPreview) URL.revokeObjectURL(stagedLogoPreview);
      setStagedLogoFile(null);
      setStagedLogoPreview("");
      setIsEditingLogo(false);
    } else {
      if (stagedHeroPreview) URL.revokeObjectURL(stagedHeroPreview);
      setStagedHeroFile(null);
      setStagedHeroPreview("");
      setIsEditingHero(false);
    }
  };

  const handleStageImage = (file, type) => {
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

    const previewUrl = URL.createObjectURL(file);
    if (type === "logo") {
      if (stagedLogoPreview) URL.revokeObjectURL(stagedLogoPreview);
      setStagedLogoFile(file);
      setStagedLogoPreview(previewUrl);
    } else {
      if (stagedHeroPreview) URL.revokeObjectURL(stagedHeroPreview);
      setStagedHeroFile(file);
      setStagedHeroPreview(previewUrl);
    }
  };

  const handleSaveStagedImage = async (type) => {
    const file = type === "logo" ? stagedLogoFile : stagedHeroFile;
    if (!file) {
      setErrorMessage(`Please select a ${type === "logo" ? "logo" : "main image"} file before saving.`);
      return;
    }

    setErrorMessage(null);
    setSaveMessage(null);
    const setBusy = type === "logo" ? setSavingLogo : setSavingHero;

    try {
      setBusy(true);
      const fd = new FormData();
      fd.append("image", file);
      const res = await api.content.uploadImage(fd, type);
      if (res.success && (res.imageUrl || res.url)) {
        const url = res.imageUrl || res.url;
        setBranding((prev) => ({
          ...prev,
          [type === "logo" ? "logoUrl" : "groupPhotoUrl"]: url,
        }));
        cancelStagedImage(type);
        setSaveMessage(
          `${type === "logo" ? "Club Logo" : "Main Hero / Group Image"} saved and updated live!`
        );
      }
    } catch (err) {
      setErrorMessage(err.message || "Failed to save image");
    } finally {
      setBusy(false);
    }
  };

  // Section 2 & 3 Handlers
  const handleStartEditBranding = () => {
    setErrorMessage(null);
    setSaveMessage(null);
    setDraftBranding({ ...branding });
    setIsEditingBranding(true);
  };

  const handleCancelEditBranding = () => {
    setDraftBranding({ ...branding });
    setIsEditingBranding(false);
  };

  const handleSaveWebsiteContents = async (e) => {
    e.preventDefault();
    setErrorMessage(null);
    setSaveMessage(null);
    if (draftBranding.contactEmail && !isValidEmail(draftBranding.contactEmail)) {
      setErrorMessage("Please enter a valid Contact Email address.");
      return;
    }
    if (draftBranding.presidentEmail && !isValidEmail(draftBranding.presidentEmail)) {
      setErrorMessage("Please enter a valid President Email ID.");
      return;
    }
    try {
      setSavingBranding(true);
      await api.content.update("branding", draftBranding);
      setBranding(draftBranding);
      setIsEditingBranding(false);
      setSaveMessage("Website contents, hero info, and contact details saved successfully!");
    } catch (err) {
      setErrorMessage(err.message || "Failed to save website contents");
    } finally {
      setSavingBranding(false);
    }
  };

  // Section 4 Handlers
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
      setShowAddAdminForm(false);
      setSaveMessage("New admin login created successfully!");
      onReload();
    } catch (err) {
      setErrorMessage(err.message || "Failed to create admin user");
    } finally {
      setCreatingAdmin(false);
    }
  };

  const handleSaveAdminEdit = async (e, id) => {
    e.preventDefault();
    setErrorMessage(null);
    setSaveMessage(null);
    if (!draftAdmin.name?.trim() || draftAdmin.name.trim().length < 2) {
      setErrorMessage("Admin name must be at least 2 characters.");
      return;
    }
    try {
      setSavingAdminEdit(true);
      await api.admin.updateUser(id, {
        name: draftAdmin.name.trim(),
        role: draftAdmin.role,
      });
      setEditingAdminId(null);
      setSaveMessage(`Updated admin account details cleanly.`);
      onReload();
    } catch (err) {
      setErrorMessage(err.message || "Failed to update admin account");
    } finally {
      setSavingAdminEdit(false);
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

  // Section 5 Handlers (SMTP)
  const handleCheckSmtpPort = async (hostVal, portVal) => {
    setPortProbeResult(null);
    try {
      setCheckingPort(true);
      const res = await api.content.checkSmtpPort({
        smtpHost: hostVal || "smtp.gmail.com",
        smtpPort: portVal || 587,
      });
      setPortProbeResult(res);
      checkEmailHealth(true);
    } catch (err) {
      setPortProbeResult({
        available: false,
        message: err.message || "Port check failed.",
      });
    } finally {
      setCheckingPort(false);
    }
  };

  const handleSaveSmtpSettings = async (e) => {
    e.preventDefault();
    setErrorMessage(null);
    setSaveMessage(null);
    setTestEmailResult(null);
    setPortProbeResult(null);

    const smtpEnabled = draftSmtp.smtpEnabled !== false;
    const smtpUser = String(draftSmtp.smtpUser || "").trim();
    const smtpPass = String(draftSmtp.smtpPass || "").replace(/\s+/g, "");
    const smtpHost = String(draftSmtp.smtpHost || "smtp.gmail.com").trim();
    const smtpPort = Number(draftSmtp.smtpPort || 587);
    const emailFrom = String(draftSmtp.emailFrom || "").trim();
    const replyTo = String(draftSmtp.replyTo || "").trim();

    if (smtpUser && !isValidEmail(smtpUser)) {
      setErrorMessage("Sender Email (SMTP User) must be a valid email address.");
      return;
    }
    if (smtpEnabled && smtpUser && !smtpPass && !emailSettings.hasSmtpPass) {
      setErrorMessage("Please enter your 16-character Google App Password (or SMTP password), or toggle SMTP OFF.");
      return;
    }
    if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
      setErrorMessage("SMTP Port must be between 1 and 65535 (e.g. 587 or 465).");
      return;
    }
    if (replyTo && !isValidEmail(replyTo)) {
      setErrorMessage("Reply-To email address is invalid.");
      return;
    }

    try {
      setSavingSmtp(true);
      const res = await api.content.update("email_settings", {
        ...emailSettings,
        smtpEnabled,
        smtpHost,
        smtpPort,
        smtpUser,
        smtpPass,
        emailFrom,
        replyTo,
      });
      if (res.data) {
        setEmailSettings((prev) => ({
          ...prev,
          ...res.data,
          smtpPass: "",
          googleDriveWebhookSecret: "",
        }));
      }
      setIsEditingSmtp(false);
      if (res.emailStatus) {
        setEmailHealth(res.emailStatus);
        if (res.emailStatus.mode === "port_blocked") {
          setErrorMessage(
            `${res.emailStatus.userMessage} — ${res.emailStatus.hint || "You can turn SMTP OFF cleanly."}`
          );
          onReload();
          return;
        }
        if (res.emailStatus.configured && res.emailStatus.smtpEnabled && !res.emailStatus.connected) {
          setErrorMessage(
            `${res.emailStatus.userMessage}${res.emailStatus.hint ? ` — ${res.emailStatus.hint}` : ""}`
          );
          onReload();
          return;
        }
      }
      setSaveMessage(res.message || "SMTP settings saved cleanly.");
      onReload();
    } catch (err) {
      setErrorMessage(err.hint ? `${err.message} — ${err.hint}` : err.message || "Failed to save SMTP settings");
    } finally {
      setSavingSmtp(false);
    }
  };

  // Section 6 Handlers (Google Drive)
  const handleSaveDriveSettings = async (e) => {
    e.preventDefault();
    setErrorMessage(null);
    setSaveMessage(null);

    const driveOwnerEmail = String(draftDrive.driveOwnerEmail || "").trim();
    const googleDriveScriptUrl = String(draftDrive.googleDriveScriptUrl || "").trim();
    const googleDriveFolderId = String(draftDrive.googleDriveFolderId || "").trim();
    const googleDriveWebhookSecret = String(draftDrive.googleDriveWebhookSecret || "").trim();

    if (driveOwnerEmail && !isValidEmail(driveOwnerEmail)) {
      setErrorMessage("Google Drive Owner Gmail address must be a valid email address.");
      return;
    }
    if (googleDriveScriptUrl && !isValidHttpUrl(googleDriveScriptUrl)) {
      setErrorMessage("Google Apps Script Web App URL must start with https:// or http://.");
      return;
    }

    try {
      setSavingDrive(true);
      const res = await api.content.update("email_settings", {
        ...emailSettings,
        driveOwnerEmail,
        googleDriveScriptUrl,
        googleDriveFolderId,
        googleDriveWebhookSecret,
      });
      if (res.data) {
        setEmailSettings((prev) => ({
          ...prev,
          ...res.data,
          smtpPass: "",
          googleDriveWebhookSecret: "",
        }));
      }
      setIsEditingDrive(false);
      setSaveMessage("Google Drive audit storage settings saved cleanly.");
      onReload();
    } catch (err) {
      setErrorMessage(err.message || "Failed to save Drive settings");
    } finally {
      setSavingDrive(false);
    }
  };

  const canSendEmail = Boolean(emailSettings.smtpEnabled !== false && emailHealth?.available && !isEditingSmtp);

  const handleSendDiagnosticTestEmail = async () => {
    if (!canSendEmail) return;
    setTestEmailResult(null);
    const recipient = String(testEmailTo || emailSettings.replyTo || branding.contactEmail || "").trim();
    if (!isValidEmail(recipient)) {
      setTestEmailResult({
        success: false,
        message: "Enter a valid recipient email address to send a test email.",
        hint: "Example: aces.kbtcoe@gmail.com or your own inbox.",
      });
      return;
    }

    try {
      setTestingEmail(true);
      const res = await api.content.sendTestEmail({ to: recipient });
      setTestEmailResult({
        success: true,
        message: res.message || `Test email sent to ${recipient}`,
        mode: res.mode,
      });
      checkEmailHealth(true);
    } catch (err) {
      setTestEmailResult({
        success: false,
        message: err.message || "Failed to send test email.",
        hint:
          err.hint ||
          "Verify SMTP Host, Port, Email & App Password, or turn SMTP OFF if outbound ports are blocked.",
      });
      checkEmailHealth(true);
    } finally {
      setTestingEmail(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-8">
      <div className="border-b border-white/10 pb-3 sm:pb-4">
        <h2 className="text-base sm:text-lg font-bold text-white">Website Contents &amp; Admin Access</h2>
        <p className="text-[11px] sm:text-xs text-slate-400">
          Click <strong className="text-slate-200">Edit</strong> on any section below to update details, preview changes, and click <strong className="text-slate-200">Save</strong> to publish live.
        </p>
      </div>

      {saveMessage && (
        <div className="p-3 sm:p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
            <span className="break-words">{saveMessage}</span>
          </div>
          <button type="button" onClick={() => setSaveMessage(null)} className="text-emerald-300 hover:text-white shrink-0">
            <X size={14} />
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="p-3 sm:p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle size={15} className="shrink-0 mt-0.5 text-rose-400" />
            <span className="break-words">{errorMessage}</span>
          </div>
          <button type="button" onClick={() => setErrorMessage(null)} className="text-rose-300 hover:text-white shrink-0">
            <X size={14} />
          </button>
        </div>
      )}

      {/* SECTION 1: MAIN IMAGE & LOGO (Explicit Edit -> Stage Preview -> Save / Cancel) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        {/* Official Club Logo */}
        <div className="glass-card p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-white/10 space-y-3 sm:space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <ImageIcon size={16} className="text-electric-cyan" />
              <span>Official Club Logo</span>
            </div>
            {!isEditingLogo && (
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setSaveMessage(null);
                  setIsEditingLogo(true);
                }}
                className="px-3 py-1 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-electric-cyan text-[11px] font-bold inline-flex items-center gap-1"
              >
                <Edit2 size={12} />
                <span>Edit</span>
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-navy-950 border border-white/15 p-2 flex items-center justify-center overflow-hidden shrink-0">
              <img
                src={stagedLogoPreview || branding.logoUrl || "/assets/aces-logo.jpeg"}
                alt="Club Logo"
                className="w-full h-full object-contain"
              />
            </div>

            <div className="flex-1 space-y-2 text-xs min-w-0">
              <p className="text-slate-400">
                Displayed in Navbar, Footer, Intro animation, and Emails.
              </p>

              {isEditingLogo ? (
                <div className="space-y-2.5">
                  <p className="text-[11px] text-slate-400">
                    Formats: <span className="text-slate-200 font-semibold">JPG, PNG, WEBP, SVG</span> &bull; Max: <span className="text-slate-200 font-semibold">10 MB</span>
                  </p>
                  <label className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-electric-blue/15 hover:bg-electric-blue/25 border border-electric-blue/40 text-electric-cyan font-bold cursor-pointer">
                    <UploadCloud size={14} />
                    <span>{stagedLogoFile ? "Choose Different Logo" : "Select New Logo"}</span>
                    <input
                      type="file"
                      accept={ALLOWED_LOGO_ACCEPT}
                      className="hidden"
                      disabled={savingLogo}
                      onChange={(e) => {
                        const selected = e.target.files?.[0];
                        e.target.value = "";
                        if (selected) handleStageImage(selected, "logo");
                      }}
                    />
                  </label>
                  {stagedLogoFile && (
                    <div className="text-[11px] text-emerald-300 truncate">
                      Selected: <strong>{stagedLogoFile.name}</strong> (click Save to apply)
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={savingLogo || !stagedLogoFile}
                      onClick={() => handleSaveStagedImage("logo")}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-bold inline-flex items-center gap-1"
                    >
                      {savingLogo ? <RefreshCw size={12} className="animate-spin" /> : <Save size={12} />}
                      <span>{savingLogo ? "Saving..." : "Save Logo"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingLogo}
                      onClick={() => cancelStagedImage("logo")}
                      className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-semibold border border-white/10"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">Click Edit to replace the club logo.</p>
              )}
            </div>
          </div>
        </div>

        {/* Main Hero / Group Photo */}
        <div className="glass-card p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-white/10 space-y-3 sm:space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <ImageIcon size={16} className="text-amber-400" />
              <span>Main Hero &amp; Group Photograph</span>
            </div>
            {!isEditingHero && (
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setSaveMessage(null);
                  setIsEditingHero(true);
                }}
                className="px-3 py-1 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1"
              >
                <Edit2 size={12} />
                <span>Edit</span>
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="w-full sm:w-36 h-32 sm:h-24 rounded-2xl bg-navy-950 border border-white/15 overflow-hidden shrink-0">
              <img
                src={stagedHeroPreview || branding.groupPhotoUrl || "/assets/aces-team.jpg"}
                alt="Main Club Photo"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex-1 space-y-2 text-xs min-w-0">
              <p className="text-slate-400">
                Featured as the Hero image on Home page and Committee Photo on Team page.
              </p>

              {isEditingHero ? (
                <div className="space-y-2.5">
                  <p className="text-[11px] text-slate-400">
                    Formats: <span className="text-slate-200 font-semibold">JPG, JPEG, PNG, WEBP</span> &bull; Max: <span className="text-slate-200 font-semibold">50 MB</span>
                  </p>
                  <label className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 font-bold cursor-pointer">
                    <UploadCloud size={14} />
                    <span>{stagedHeroFile ? "Choose Different Image" : "Select Main Image"}</span>
                    <input
                      type="file"
                      accept={ALLOWED_IMAGE_ACCEPT}
                      className="hidden"
                      disabled={savingHero}
                      onChange={(e) => {
                        const selected = e.target.files?.[0];
                        e.target.value = "";
                        if (selected) handleStageImage(selected, "groupPhoto");
                      }}
                    />
                  </label>
                  {stagedHeroFile && (
                    <div className="text-[11px] text-emerald-300 truncate">
                      Selected: <strong>{stagedHeroFile.name}</strong> (click Save to apply)
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={savingHero || !stagedHeroFile}
                      onClick={() => handleSaveStagedImage("groupPhoto")}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-bold inline-flex items-center gap-1"
                    >
                      {savingHero ? <RefreshCw size={12} className="animate-spin" /> : <Save size={12} />}
                      <span>{savingHero ? "Saving..." : "Save Image"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingHero}
                      onClick={() => cancelStagedImage("groupPhoto")}
                      className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-semibold border border-white/10"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">Click Edit to replace the main hero photograph.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2 & 3: CLUB INFO & CONTACT DETAILS (Explicit Edit -> Save / Cancel) */}
      <form onSubmit={handleSaveWebsiteContents} className="space-y-4 sm:space-y-5 text-xs">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-white">Club Branding &amp; Official Contact Information</h3>
          {!isEditingBranding && (
            <button
              type="button"
              onClick={handleStartEditBranding}
              className="px-4 py-2 rounded-xl bg-electric-blue/15 hover:bg-electric-blue/25 border border-electric-blue/40 text-electric-cyan text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Edit2 size={13} />
              <span>Edit Details</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          {/* Club Info */}
          <div className="glass-card p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-white/10 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-white border-b border-white/10 pb-2">
              <Globe size={16} className="text-electric-cyan" />
              <span>Basic Website &amp; Hero Details</span>
            </div>

            {isEditingBranding ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Club Name</label>
                  <input
                    type="text"
                    value={draftBranding.clubName || ""}
                    onChange={(e) => setDraftBranding({ ...draftBranding, clubName: e.target.value })}
                    className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Academic Term</label>
                  <input
                    type="text"
                    placeholder="2026 - 27"
                    value={draftBranding.academicYear || ""}
                    onChange={(e) => setDraftBranding({ ...draftBranding, academicYear: e.target.value })}
                    className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-semibold text-slate-300 block mb-1">Full Organization Title</label>
                  <input
                    type="text"
                    value={draftBranding.fullName || ""}
                    onChange={(e) => setDraftBranding({ ...draftBranding, fullName: e.target.value })}
                    className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-semibold text-slate-300 block mb-1">Hero Headline / Tagline</label>
                  <input
                    type="text"
                    value={draftBranding.tagline || ""}
                    onChange={(e) => setDraftBranding({ ...draftBranding, tagline: e.target.value })}
                    className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Department</label>
                  <input
                    type="text"
                    value={draftBranding.department || ""}
                    onChange={(e) => setDraftBranding({ ...draftBranding, department: e.target.value })}
                    className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">College / Institution</label>
                  <input
                    type="text"
                    value={draftBranding.college || ""}
                    onChange={(e) => setDraftBranding({ ...draftBranding, college: e.target.value })}
                    className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-semibold text-slate-300 block mb-1">Hero Subtitle / Description</label>
                  <textarea
                    rows={2}
                    value={draftBranding.heroDescription || ""}
                    onChange={(e) => setDraftBranding({ ...draftBranding, heroDescription: e.target.value })}
                    className="w-full px-3 py-2 bg-navy-950 border border-white/15 rounded-xl text-white"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <ReadOnlyField label="Club Name" value={branding.clubName} />
                <ReadOnlyField label="Academic Term" value={branding.academicYear} />
                <ReadOnlyField label="Full Organization Title" value={branding.fullName} className="sm:col-span-2" />
                <ReadOnlyField label="Hero Headline / Tagline" value={branding.tagline} className="sm:col-span-2" />
                <ReadOnlyField label="Department" value={branding.department} />
                <ReadOnlyField label="College / Institution" value={branding.college} />
                <ReadOnlyField label="Hero Subtitle / Description" value={branding.heroDescription} className="sm:col-span-2" />
              </div>
            )}
          </div>

          {/* Contact Details */}
          <div className="glass-card p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-white/10 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-white border-b border-white/10 pb-2">
              <Phone size={16} className="text-emerald-400" />
              <span>Official Contact Details</span>
            </div>

            {isEditingBranding ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-300 block mb-1">Contact Email</label>
                    <input
                      type="email"
                      value={draftBranding.contactEmail || ""}
                      onChange={(e) => setDraftBranding({ ...draftBranding, contactEmail: e.target.value })}
                      className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-300 block mb-1">Phone / Helpline</label>
                    <input
                      type="text"
                      value={draftBranding.contactPhone || ""}
                      onChange={(e) => setDraftBranding({ ...draftBranding, contactPhone: e.target.value })}
                      className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white"
                    />
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-1.5">
                  <label className="font-semibold text-amber-200 flex items-center gap-1.5">
                    <Mail size={13} className="text-amber-400 shrink-0" />
                    <span>President Email ID (For Contact Email Alerts)</span>
                  </label>
                  <input
                    type="email"
                    placeholder="president.aces@kbtcoe.org"
                    value={draftBranding.presidentEmail || ""}
                    onChange={(e) => setDraftBranding({ ...draftBranding, presidentEmail: e.target.value })}
                    className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-amber-500/30 rounded-xl text-white"
                  />
                  <p className="text-[11px] text-amber-200/75 leading-relaxed">
                    Every visitor message appears in the Dashboard Inbox and forwards here when SMTP is active.
                  </p>
                </div>

                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Campus Office Address</label>
                  <textarea
                    rows={2}
                    value={draftBranding.officeAddress || ""}
                    onChange={(e) => setDraftBranding({ ...draftBranding, officeAddress: e.target.value })}
                    className="w-full px-3 py-2 bg-navy-950 border border-white/15 rounded-xl text-white"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Working Hours</label>
                  <input
                    type="text"
                    value={draftBranding.workingHours || ""}
                    onChange={(e) => setDraftBranding({ ...draftBranding, workingHours: e.target.value })}
                    className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <ReadOnlyField label="Contact Email" value={branding.contactEmail} />
                  <ReadOnlyField label="Phone / Helpline" value={branding.contactPhone} />
                </div>
                <ReadOnlyField
                  label="President Email ID (Alerts Target)"
                  value={branding.presidentEmail}
                  highlight
                />
                <ReadOnlyField label="Campus Office Address" value={branding.officeAddress} />
                <ReadOnlyField label="Working Hours" value={branding.workingHours} />
              </div>
            )}
          </div>
        </div>

        {isEditingBranding && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={savingBranding}
              onClick={handleCancelEditBranding}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-semibold border border-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingBranding}
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold shadow-lg shadow-emerald-500/20 inline-flex items-center justify-center gap-1.5"
            >
              <Save size={14} />
              <span>{savingBranding ? "Saving Changes..." : "Save Website & Contact Details"}</span>
            </button>
          </div>
        )}
      </form>

      {/* SECTION 4: ADMIN ROLE ACCOUNTS (With Edit -> Save/Cancel & Add Account Toggle) */}
      <div className="glass-card p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-white/10 space-y-4 sm:space-y-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Shield size={16} className="text-amber-400" />
            <span>Admin Accounts (Superadmin &amp; Event Admin)</span>
          </div>

          {!showAddAdminForm && (
            <button
              type="button"
              onClick={() => {
                setErrorMessage(null);
                setSaveMessage(null);
                setShowAddAdminForm(true);
              }}
              className="px-3.5 py-1.5 rounded-xl bg-electric-blue/15 hover:bg-electric-blue/25 border border-electric-blue/40 text-electric-cyan font-bold text-[11px] inline-flex items-center gap-1.5"
            >
              <Plus size={13} />
              <span>Add Admin Account</span>
            </button>
          )}
        </div>

        <div className="space-y-3">
          {usersList.map((u) => {
            const isEditingThisUser = editingAdminId === u._id;
            return (
              <div
                key={u._id}
                className="p-3.5 rounded-2xl bg-navy-950 border border-white/10 space-y-3"
              >
                {isEditingThisUser ? (
                  <form
                    onSubmit={(e) => handleSaveAdminEdit(e, u._id)}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                  >
                    <input
                      type="text"
                      required
                      value={draftAdmin.name}
                      onChange={(e) => setDraftAdmin({ ...draftAdmin, name: e.target.value })}
                      className="sm:col-span-5 px-3 py-2 rounded-xl bg-navy-900 border border-white/15 text-white"
                      placeholder="Full Name"
                    />
                    <select
                      value={draftAdmin.role}
                      disabled={u._id === currentUserId}
                      onChange={(e) => setDraftAdmin({ ...draftAdmin, role: e.target.value })}
                      className="sm:col-span-4 px-3 py-2 rounded-xl bg-navy-900 border border-white/15 text-white disabled:opacity-60"
                    >
                      <option value="ADMIN">ADMIN (Operations Desk)</option>
                      <option value="SUPER_ADMIN">SUPER_ADMIN (Full Access)</option>
                    </select>
                    <div className="sm:col-span-3 flex items-center justify-end gap-2">
                      <button
                        type="submit"
                        disabled={savingAdminEdit}
                        className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold inline-flex items-center gap-1"
                      >
                        <Save size={12} />
                        <span>{savingAdminEdit ? "..." : "Save"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingAdminId(null)}
                        className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <strong className="text-white truncate max-w-[180px] sm:max-w-none">
                          {u.fullName || u.name}
                        </strong>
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
                      <div className="text-[11px] text-slate-400 truncate">{u.email}</div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAdminId(u._id);
                          setDraftAdmin({ name: u.fullName || u.name || "", role: u.role || "ADMIN" });
                        }}
                        className="p-2 sm:p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 border border-white/10"
                        title="Edit Admin"
                      >
                        <Edit2 size={13} />
                      </button>
                      {u._id !== currentUserId && (
                        <button
                          type="button"
                          onClick={() => handleDeleteAdmin(u._id, u.fullName || u.name)}
                          className="p-2 sm:p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400"
                          title="Delete Admin"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {showAddAdminForm && (
            <form
              onSubmit={handleCreateAdmin}
              className="p-4 rounded-2xl bg-navy-950 border border-electric-blue/30 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-white flex items-center gap-1.5">
                  <Plus size={14} className="text-electric-cyan" />
                  <span>Create New Admin Login</span>
                </h4>
                <button
                  type="button"
                  onClick={() => setShowAddAdminForm(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X size={15} />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddAdminForm(false)}
                  className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingAdmin}
                  className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold inline-flex items-center gap-1.5"
                >
                  <Save size={13} />
                  <span>{creatingAdmin ? "Saving..." : "Save Admin Account"}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* SECTION 5: NODEMAILER SMTP EMAIL DELIVERY (View Mode -> Edit -> Save/Cancel) */}
      <div className="glass-card rounded-2xl sm:rounded-3xl border border-white/10 overflow-hidden text-xs">
        <button
          type="button"
          onClick={() => setShowEmailPanel(!showEmailPanel)}
          className="w-full p-4 flex items-center justify-between gap-2 text-left hover:bg-white/5 transition-colors"
        >
          <span className="font-bold text-slate-200 flex items-center gap-2 min-w-0">
            <Mail size={15} className="text-electric-cyan flex-shrink-0" />
            <span className="truncate">Email Service &amp; SMTP Control (Nodemailer SMTP)</span>
          </span>
          <div className="flex items-center gap-2 flex-shrink-0">
            {emailHealth && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                  emailHealth.mode === "smtp" && emailHealth.available
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                    : emailHealth.mode === "disabled"
                    ? "bg-slate-600/30 text-slate-300 border-white/15"
                    : emailHealth.mode === "not_configured"
                    ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/30"
                    : "bg-amber-500/20 text-amber-300 border-amber-500/35"
                }`}
              >
                {emailHealth.mode === "smtp" && emailHealth.available
                  ? "SMTP ON & Open"
                  : emailHealth.mode === "disabled"
                  ? "SMTP OFF"
                  : emailHealth.mode === "port_blocked"
                  ? "Port Unavailable"
                  : emailHealth.mode === "not_configured"
                  ? "Not Configured"
                  : "SMTP Issue"}
              </span>
            )}
            <ChevronDown
              size={15}
              className={`text-slate-400 transition-transform ${showEmailPanel ? "rotate-180" : ""}`}
            />
          </div>
        </button>

        {showEmailPanel && (
          <div className="p-4 sm:p-5 pt-3 border-t border-white/10 space-y-4">
            {/* Live Health Banner */}
            {emailHealth && (
              <div
                className={`p-3.5 rounded-2xl border space-y-1.5 ${
                  emailHealth.mode === "smtp" && emailHealth.available
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-200"
                    : emailHealth.mode === "disabled" || emailHealth.mode === "not_configured"
                    ? "bg-cyan-500/10 border-cyan-500/30 text-cyan-100"
                    : "bg-amber-500/15 border-amber-500/35 text-amber-100"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="font-bold flex items-start sm:items-center gap-1.5">
                    {emailHealth.mode === "smtp" && emailHealth.available ? (
                      <>
                        <CheckCircle2 size={14} className="text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
                        <span className="break-all">
                          Nodemailer SMTP Connected ({emailHealth.user} via {emailHealth.host}:{emailHealth.port})
                        </span>
                      </>
                    ) : (
                      <>
                        <AlertCircle size={14} className="text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
                        <span>{emailHealth.userMessage || emailHealth.error}</span>
                      </>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => checkEmailHealth(true)}
                    disabled={checkingEmail}
                    className="self-start sm:self-auto px-2.5 py-1 rounded-lg bg-black/30 hover:bg-black/50 text-[10px] font-bold inline-flex items-center gap-1 shrink-0"
                  >
                    <RefreshCw size={11} className={checkingEmail ? "animate-spin" : ""} />
                    <span>Re-check Live</span>
                  </button>
                </div>
                {emailHealth.hint && (
                  <p className="text-[11px] opacity-90 leading-relaxed">{emailHealth.hint}</p>
                )}
              </div>
            )}

            {isEditingSmtp ? (
              <form onSubmit={handleSaveSmtpSettings} className="space-y-4">
                {/* Master Admin SMTP ON/OFF Toggle inside Edit Mode */}
                <div className="p-3.5 rounded-2xl bg-navy-950 border border-electric-blue/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="font-bold text-white flex items-center gap-2">
                      <span>Outbound SMTP Email Service</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          draftSmtp.smtpEnabled !== false
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-slate-700 text-slate-300"
                        }`}
                      >
                        {draftSmtp.smtpEnabled !== false ? "ON" : "OFF (No-Email Mode)"}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Select ON/OFF, then click <strong className="text-white">Save &amp; Verify SMTP Settings</strong> below to apply.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setDraftSmtp({ ...draftSmtp, smtpEnabled: draftSmtp.smtpEnabled === false })
                    }
                    className={`px-4 py-2 rounded-xl font-bold text-xs shrink-0 transition-all border ${
                      draftSmtp.smtpEnabled !== false
                        ? "bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border-rose-500/30"
                        : "bg-emerald-500 hover:bg-emerald-400 text-black border-emerald-400"
                    }`}
                  >
                    {draftSmtp.smtpEnabled !== false ? "Switch SMTP OFF" : "Switch SMTP ON"}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label className="text-slate-300 font-semibold block mb-1">
                      Sender Email (Gmail / SMTP User)
                    </label>
                    <input
                      type="email"
                      placeholder="aces.kbtcoe@gmail.com"
                      value={draftSmtp.smtpUser || ""}
                      onChange={(e) => setDraftSmtp({ ...draftSmtp, smtpUser: e.target.value })}
                      className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-slate-300 font-semibold block mb-1">
                      Google App Password{" "}
                      {emailSettings.hasSmtpPass && (
                        <span className="text-emerald-300 font-normal">
                          ({emailSettings.smtpPassSource === "env" ? "Loaded from .env" : "Saved cleanly"})
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      placeholder={
                        emailSettings.hasSmtpPass
                          ? "•••••••••••• (saved — leave blank to keep)"
                          : "16-char Google App Password"
                      }
                      value={draftSmtp.smtpPass || ""}
                      onChange={(e) => setDraftSmtp({ ...draftSmtp, smtpPass: e.target.value })}
                      className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white font-mono"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-slate-300 font-semibold block mb-1">SMTP Host</label>
                    <input
                      type="text"
                      placeholder="smtp.gmail.com"
                      value={draftSmtp.smtpHost || ""}
                      onChange={(e) => setDraftSmtp({ ...draftSmtp, smtpHost: e.target.value })}
                      className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white font-mono"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-slate-300 font-semibold">SMTP Port</label>
                      <div className="flex items-center gap-1.5 text-[10px]">
                        {[587, 465].map((presetPort) => (
                          <button
                            key={presetPort}
                            type="button"
                            onClick={() => setDraftSmtp({ ...draftSmtp, smtpPort: presetPort })}
                            className={`px-2 py-0.5 rounded font-mono font-bold ${
                              Number(draftSmtp.smtpPort) === presetPort
                                ? "bg-electric-blue text-white"
                                : "bg-white/10 text-slate-300 hover:bg-white/15"
                            }`}
                          >
                            {presetPort === 587 ? "587 (TLS)" : "465 (SSL)"}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={1}
                        max={65535}
                        placeholder="587"
                        value={draftSmtp.smtpPort || 587}
                        onChange={(e) => setDraftSmtp({ ...draftSmtp, smtpPort: e.target.value })}
                        className="flex-1 px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white font-mono"
                      />
                      <button
                        type="button"
                        disabled={checkingPort}
                        onClick={() => handleCheckSmtpPort(draftSmtp.smtpHost, draftSmtp.smtpPort)}
                        className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-electric-cyan font-bold text-[11px] shrink-0"
                      >
                        {checkingPort ? "Testing..." : "Test Port"}
                      </button>
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-slate-300 font-semibold block mb-1">
                      Sender From Display Header (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder='"ACES KBTCOE" <aces.kbtcoe@gmail.com>'
                      value={draftSmtp.emailFrom || ""}
                      onChange={(e) => setDraftSmtp({ ...draftSmtp, emailFrom: e.target.value })}
                      className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white font-mono"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-slate-300 font-semibold block mb-1">Reply-To Address</label>
                    <input
                      type="email"
                      placeholder="aces.kbtcoe@gmail.com"
                      value={draftSmtp.replyTo || ""}
                      onChange={(e) => setDraftSmtp({ ...draftSmtp, replyTo: e.target.value })}
                      className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white"
                    />
                  </div>
                </div>

                {portProbeResult && (
                  <div
                    className={`p-3 rounded-xl border text-[11px] font-semibold ${
                      portProbeResult.available
                        ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-200"
                        : "bg-amber-500/15 border-amber-500/30 text-amber-200"
                    }`}
                  >
                    {portProbeResult.message}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={savingSmtp}
                    onClick={() => {
                      setDraftSmtp({ ...emailSettings });
                      setPortProbeResult(null);
                      setIsEditingSmtp(false);
                    }}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-semibold border border-white/10"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingSmtp}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold shadow-lg shadow-emerald-500/20 inline-flex items-center justify-center gap-1.5"
                  >
                    <Save size={14} />
                    <span>{savingSmtp ? "Checking Port & Saving..." : "Save & Verify SMTP Settings"}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-400">
                    Current Saved Configuration (Read-only)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setSaveMessage(null);
                      setPortProbeResult(null);
                      setDraftSmtp({ ...emailSettings });
                      setIsEditingSmtp(true);
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-electric-blue/15 hover:bg-electric-blue/25 border border-electric-blue/40 text-electric-cyan font-bold text-[11px] inline-flex items-center gap-1.5"
                  >
                    <Edit2 size={12} />
                    <span>Edit SMTP Settings</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  <ReadOnlyField
                    label="Outbound SMTP Mode"
                    value={emailSettings.smtpEnabled !== false ? "ON (Enabled)" : "OFF (No-Email Mode)"}
                    highlight={emailSettings.smtpEnabled === false}
                  />
                  <ReadOnlyField label="SMTP Host" value={emailSettings.smtpHost || "smtp.gmail.com"} mono />
                  <ReadOnlyField label="SMTP Port" value={String(emailSettings.smtpPort || 587)} mono />
                  <ReadOnlyField label="Sender Email" value={emailSettings.smtpUser} />
                  <ReadOnlyField
                    label="App Password"
                    value={emailSettings.hasSmtpPass ? "•••••••••••• (Configured)" : ""}
                    mono
                  />
                  <ReadOnlyField label="Reply-To Address" value={emailSettings.replyTo} />
                </div>
              </div>
            )}

            {/* Diagnostic Test Email Tool */}
            <div className="p-3.5 rounded-2xl bg-navy-950 border border-white/10 space-y-2.5">
              <span className="font-bold text-white block">Send Live Diagnostic Test Email</span>
              <p className="text-[11px] text-slate-400">
                Test live Nodemailer SMTP dispatch using saved settings.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  placeholder="Recipient inbox (e.g. your.email@gmail.com)"
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  disabled={!canSendEmail}
                  className="flex-1 px-3 py-2.5 sm:py-2 bg-navy-900 border border-white/10 rounded-xl text-white disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={handleSendDiagnosticTestEmail}
                  disabled={!canSendEmail || testingEmail}
                  title={
                    canSendEmail
                      ? "Send diagnostic test email"
                      : "Disabled while editing or when SMTP email service is OFF/unavailable"
                  }
                  className={`w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
                    canSendEmail
                      ? "bg-white/15 hover:bg-white/25 text-white"
                      : "bg-white/5 text-slate-500 border border-white/10 cursor-not-allowed opacity-60"
                  }`}
                >
                  <Send size={13} />
                  <span>{testingEmail ? "Sending..." : "Send Test Email"}</span>
                </button>
              </div>

              {!canSendEmail && (
                <p className="text-[11px] text-amber-300/90">
                  {isEditingSmtp
                    ? "Save or cancel SMTP edits before running a diagnostic test."
                    : "Send Email button is disabled because SMTP is turned OFF, unconfigured, or the SMTP port is unavailable."}
                </p>
              )}

              {testEmailResult && (
                <div
                  className={`p-3 rounded-xl border text-[11px] space-y-1 ${
                    testEmailResult.success
                      ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-200"
                      : "bg-rose-500/15 border-rose-500/30 text-rose-200"
                  }`}
                >
                  <div className="font-bold flex items-start gap-1.5">
                    {testEmailResult.success ? (
                      <CheckCircle2 size={13} className="shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle size={13} className="shrink-0 mt-0.5" />
                    )}
                    <span>{testEmailResult.message}</span>
                  </div>
                  {testEmailResult.hint && <p className="opacity-90 pl-5">{testEmailResult.hint}</p>}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* SECTION 6: GOOGLE DRIVE PAYMENT & AUDIT ARCHIVE (View Mode -> Edit -> Save/Cancel) */}
      <div className="glass-card rounded-2xl sm:rounded-3xl border border-emerald-500/20 overflow-hidden text-xs">
        <button
          type="button"
          onClick={() => setShowDrivePanel(!showDrivePanel)}
          className="w-full p-4 flex items-center justify-between gap-2 text-left hover:bg-white/5 transition-colors"
        >
          <span className="font-bold text-slate-200 flex items-center gap-2 min-w-0">
            <HardDrive size={15} className="text-emerald-400 flex-shrink-0" />
            <span className="truncate">Google Drive Payment Receipt &amp; Audit Archive</span>
          </span>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                emailSettings.googleDriveScriptUrl
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                  : "bg-slate-700/40 text-slate-300 border-white/10"
              }`}
            >
              {emailSettings.googleDriveScriptUrl ? "Apps Script Set" : "MongoDB Only"}
            </span>
            <ChevronDown
              size={15}
              className={`text-slate-400 transition-transform ${showDrivePanel ? "rotate-180" : ""}`}
            />
          </div>
        </button>

        {showDrivePanel && (
          <div className="p-4 sm:p-5 pt-3 border-t border-white/10 space-y-4">
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-1.5">
              <p className="text-[11px] text-slate-200 leading-relaxed">
                Runs independently from SMTP email delivery. Uploads payment receipt screenshots &amp; closed-event CSV audit reports directly into your club Google Drive via Apps Script Web App.
              </p>
            </div>

            {isEditingDrive ? (
              <form onSubmit={handleSaveDriveSettings} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-slate-300 font-semibold block mb-1">Google Drive Account Gmail</label>
                    <input
                      type="email"
                      placeholder="aces.kbtcoe@gmail.com"
                      value={draftDrive.driveOwnerEmail || ""}
                      onChange={(e) => setDraftDrive({ ...draftDrive, driveOwnerEmail: e.target.value })}
                      className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white"
                    />
                  </div>

                  <div>
                    <label className="text-slate-300 font-semibold block mb-1">
                      Webhook Secret Token {emailSettings.hasDriveSecret && "(Saved)"}
                    </label>
                    <input
                      type="password"
                      placeholder={emailSettings.hasDriveSecret ? "Saved (leave blank to keep)" : "Optional secret"}
                      value={draftDrive.googleDriveWebhookSecret || ""}
                      onChange={(e) =>
                        setDraftDrive({ ...draftDrive, googleDriveWebhookSecret: e.target.value })
                      }
                      className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white font-mono"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-slate-300 font-semibold block mb-1">
                      Google Apps Script Web App URL
                    </label>
                    <input
                      type="url"
                      placeholder="https://script.google.com/macros/s/.../exec"
                      value={draftDrive.googleDriveScriptUrl || ""}
                      onChange={(e) =>
                        setDraftDrive({ ...draftDrive, googleDriveScriptUrl: e.target.value })
                      }
                      className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white font-mono"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-slate-300 font-semibold block mb-1">
                      Target Google Drive Root Folder ID (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Defaults to auto-created 'ACES_Event_Audit_Records' folder in Drive"
                      value={draftDrive.googleDriveFolderId || ""}
                      onChange={(e) =>
                        setDraftDrive({ ...draftDrive, googleDriveFolderId: e.target.value })
                      }
                      className="w-full px-3 py-2.5 sm:py-2 bg-navy-950 border border-white/15 rounded-xl text-white font-mono"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={savingDrive}
                    onClick={() => {
                      setDraftDrive({ ...emailSettings });
                      setIsEditingDrive(false);
                    }}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-semibold border border-white/10"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingDrive}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Save size={14} />
                    <span>{savingDrive ? "Saving..." : "Save Drive Settings"}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-400">
                    Current Drive Backup Settings (Read-only)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setSaveMessage(null);
                      setDraftDrive({ ...emailSettings });
                      setIsEditingDrive(true);
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-bold text-[11px] inline-flex items-center gap-1.5"
                  >
                    <Edit2 size={12} />
                    <span>Edit Drive Settings</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <ReadOnlyField label="Drive Account Gmail" value={emailSettings.driveOwnerEmail} />
                  <ReadOnlyField
                    label="Webhook Secret"
                    value={emailSettings.hasDriveSecret ? "•••••••• (Configured)" : ""}
                    mono
                  />
                  <ReadOnlyField
                    label="Google Apps Script Web App URL"
                    value={emailSettings.googleDriveScriptUrl}
                    mono
                    className="sm:col-span-2"
                  />
                  <ReadOnlyField
                    label="Target Drive Folder ID"
                    value={emailSettings.googleDriveFolderId || "Auto: ACES_Event_Audit_Records"}
                    mono
                    className="sm:col-span-2"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* SECTION 7: CLOUDINARY FREE-TIER STORAGE & USAGE MONITOR (Superadmin Only) */}
      <div className="glass-card rounded-2xl sm:rounded-3xl border border-sky-500/25 overflow-hidden text-xs">
        <button
          type="button"
          onClick={() => setShowCloudinaryPanel(!showCloudinaryPanel)}
          className="w-full p-4 flex items-center justify-between gap-2 text-left hover:bg-white/5 transition-colors"
        >
          <span className="font-bold text-slate-200 flex items-center gap-2 min-w-0">
            <Cloud size={15} className="text-sky-400 flex-shrink-0" />
            <span className="truncate">Cloudinary Media Storage &amp; Free-Tier Usage</span>
          </span>
          <div className="flex items-center gap-2 flex-shrink-0">
            {cloudinaryUsage && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                  cloudinaryUsage.connected
                    ? Number(cloudinaryUsage.credits?.usedPercent || 0) >= 85
                      ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                      : "bg-sky-500/15 text-sky-300 border-sky-500/35"
                    : cloudinaryUsage.configured === false
                    ? "bg-slate-700/40 text-slate-300 border-white/10"
                    : "bg-amber-500/20 text-amber-300 border-amber-500/35"
                }`}
              >
                {cloudinaryUsage.connected
                  ? `${cloudinaryUsage.plan || "Free"} • ${cloudinaryUsage.storage?.remainingFormatted || "Active"} Left`
                  : cloudinaryUsage.configured === false
                  ? "Local Fallback"
                  : "Check Config"}
              </span>
            )}
            <ChevronDown
              size={15}
              className={`text-slate-400 transition-transform ${showCloudinaryPanel ? "rotate-180" : ""}`}
            />
          </div>
        </button>

        {showCloudinaryPanel && (
          <div className="p-4 sm:p-5 pt-3 border-t border-white/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-slate-400">
                {cloudinaryUsage?.connected ? (
                  <>
                    Cloud Name:{" "}
                    <strong className="font-mono text-sky-300">{cloudinaryUsage.cloudName}</strong>
                    {cloudinaryUsage.lastUpdated && (
                      <span className="ml-2 text-slate-500">
                        • Synced {new Date(cloudinaryUsage.lastUpdated).toLocaleDateString()}
                      </span>
                    )}
                  </>
                ) : (
                  <span>Monitors Cloudinary Free plan storage capacity, credits &amp; media limits.</span>
                )}
              </div>
              <button
                type="button"
                onClick={fetchCloudinaryUsage}
                disabled={loadingCloudinary}
                className="px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 font-bold text-[11px] inline-flex items-center gap-1.5"
              >
                <RefreshCw size={12} className={loadingCloudinary ? "animate-spin" : ""} />
                <span>{loadingCloudinary ? "Checking..." : "Refresh Usage"}</span>
              </button>
            </div>

            {loadingCloudinary && !cloudinaryUsage ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Loading Cloudinary usage telemetry...
              </div>
            ) : cloudinaryUsage?.connected ? (
              <div className="space-y-4">
                {/* Credits / Storage Remaining Bar */}
                {(() => {
                  const pct = Math.min(100, Math.max(0, Number(cloudinaryUsage.credits?.usedPercent ?? 0)));
                  const barColor =
                    pct >= 90 ? "bg-rose-500" : pct >= 70 ? "bg-amber-400" : "bg-sky-400";
                  return (
                    <div className="p-3.5 rounded-2xl bg-navy-950 border border-white/10 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-white">
                          Monthly Plan Usage ({cloudinaryUsage.credits?.used ?? 0}
                          {cloudinaryUsage.credits?.limit ? ` / ${cloudinaryUsage.credits.limit}` : ""} Credits • {pct}%)
                        </span>
                        <span className="font-bold text-emerald-300">
                          Storage Remaining: {cloudinaryUsage.storage?.remainingFormatted || "N/A"}
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                          style={{ width: `${Math.max(pct, 2)}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-slate-400">
                        Cloudinary Free tier pools {cloudinaryUsage.credits?.limit || 25} monthly credits across Storage (1 GB = 1 credit), Bandwidth (1 GB = 1 credit), and Transformations (1,000 = 1 credit).
                      </p>
                    </div>
                  );
                })()}

                {/* 4-Metric Summary Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <ReadOnlyField
                    label="Storage Used"
                    value={cloudinaryUsage.storage?.usedFormatted || "0 B"}
                    highlight
                  />
                  <ReadOnlyField
                    label="Est. Storage Left"
                    value={cloudinaryUsage.storage?.remainingFormatted || "N/A"}
                    highlight
                  />
                  <ReadOnlyField
                    label="Bandwidth Used"
                    value={cloudinaryUsage.bandwidth?.usedFormatted || "0 B"}
                  />
                  <ReadOnlyField
                    label="Stored Assets"
                    value={`${cloudinaryUsage.resources?.total ?? 0} files (${cloudinaryUsage.transformations?.used ?? 0} tfx)`}
                  />
                </div>

                <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/20 text-[11px] text-sky-200 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Per-upload caps ({cloudinaryUsage.plan} plan):{" "}
                    <strong>Images max {cloudinaryUsage.mediaLimits?.imageMaxFormatted || "10 MB"}</strong> •{" "}
                    <strong>Videos max {cloudinaryUsage.mediaLimits?.videoMaxFormatted || "100 MB"}</strong>
                  </span>
                  <span className="text-slate-300 font-mono">
                    {cloudinaryUsage.credits?.remaining ?? "—"} credits left
                  </span>
                </div>
              </div>
            ) : cloudinaryUsage?.configured === false ? (
              <div className="p-3.5 rounded-2xl bg-navy-950 border border-white/10 space-y-1.5 text-[11px] text-slate-300">
                <div className="font-bold text-amber-300">
                  Cloudinary is not configured yet (Local Fallback Mode Active)
                </div>
                <p className="text-slate-400 leading-relaxed">
                  {cloudinaryUsage.message || "Media uploads currently save locally under /uploads/."} Set{" "}
                  <code className="text-sky-300">CLOUDINARY_CLOUD_NAME</code>,{" "}
                  <code className="text-sky-300">CLOUDINARY_API_KEY</code>, and{" "}
                  <code className="text-sky-300">CLOUDINARY_API_SECRET</code> in your backend environment variables to enable persistent CDN media hosting and live Free-tier storage tracking.
                </p>
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-200 flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 text-rose-400 mt-0.5" />
                <span>
                  {cloudinaryUsage?.error ||
                    "Unable to fetch Cloudinary usage metrics. Check API Key and API Secret permissions."}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default WebsiteContentsTab;
