import { useState, useEffect } from "react";
import {
  Calendar,
  MapPin,
  Search,
  Plus,
  QrCode,
  ArrowLeft,
  Check,
  Edit2,
  Trash2,
  FileSpreadsheet,
  ExternalLink,
  Users,
  CreditCard,
  Eye,
  X,
  Image as ImageIcon,
  Info,
  Lock,
  AlertCircle,
  CheckCircle2,
  HardDrive,
  RefreshCw,
  Copy,
  Save,
} from "lucide-react";
import { api, resolveMediaUrl } from "../../../services/api.js";
import { isValidHttpUrl } from "../../../utils/formValidation.js";

export function EventsDeskView({
  mode = "live", // "live" | "past"
  events,
  payments,
  driveStatus,
  onReloadAll,
  onCreateEvent,
  onEditEvent,
  onDeleteEvent,
  onToggleStatus,
  onOpenScanner,
  onInspectPayment,
  onCreateGalleryForEvent,
  selectedEventForDesk,
  setSelectedEventForDesk,
  attendeesRefreshKey = 0,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [deskSubTab, setDeskSubTab] = useState(mode === "past" ? "details" : "attendees");
  const [attendees, setAttendees] = useState([]);
  const [loadingAttendees, setLoadingAttendees] = useState(false);
  const [attendeeSearch, setAttendeeSearch] = useState("");
  const [attendeeFilter, setAttendeeFilter] = useState("ALL");
  const [viewingTeamModal, setViewingTeamModal] = useState(null);
  const [actionError, setActionError] = useState("");
  const [auditNotice, setAuditNotice] = useState("");
  const [syncingDrive, setSyncingDrive] = useState(false);
  const [cleaningStorage, setCleaningStorage] = useState(false);
  const [isEditingDriveLink, setIsEditingDriveLink] = useState(false);
  const [draftDriveLink, setDraftDriveLink] = useState("");
  const [savingDriveLink, setSavingDriveLink] = useState(false);
  const [copiedDriveLink, setCopiedDriveLink] = useState(false);

  const now = new Date();
  const isPastEventFn = (ev) =>
    new Date(ev.startDate || ev.eventDate) < now ||
    ev.status === "COMPLETED" ||
    ev.status === "CLOSED";

  const filteredEvents = events
    .filter((ev) => (mode === "past" ? isPastEventFn(ev) : !isPastEventFn(ev)))
    .filter((ev) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        ev.title?.toLowerCase().includes(q) ||
        ev.eventCode?.toLowerCase().includes(q) ||
        ev.category?.toLowerCase().includes(q) ||
        ev.venue?.toLowerCase().includes(q)
      );
    });

  const loadAttendees = async (eventId) => {
    if (!eventId) return;
    try {
      setLoadingAttendees(true);
      setActionError("");
      const res = await api.registrations.getAttendees(eventId);
      if (res.success && res.attendees) {
        setAttendees(res.attendees);
      }
    } catch (err) {
      setAttendees([]);
      setActionError(err.message || "Failed to load registrations.");
    } finally {
      setLoadingAttendees(false);
    }
  };

  useEffect(() => {
    if (selectedEventForDesk?._id) {
      loadAttendees(selectedEventForDesk._id);
      setActionError("");
    } else {
      setAttendees([]);
    }
  }, [selectedEventForDesk?._id, mode, attendeesRefreshKey]);

  useEffect(() => {
    if (selectedEventForDesk?._id) {
      setDeskSubTab(mode === "past" ? "details" : "attendees");
      setIsEditingDriveLink(false);
      setDraftDriveLink(selectedEventForDesk.auditDriveFolderUrl || "");
      setCopiedDriveLink(false);
    }
  }, [selectedEventForDesk?._id, mode]);

  const handleToggleAttendance = async (regId, currentAttended, isLocked) => {
    if (isLocked) return;
    try {
      setActionError("");
      await api.registrations.markAttendance(regId, !currentAttended);
      setAttendees((prev) =>
        prev.map((a) =>
          a._id === regId
            ? { ...a, attended: !currentAttended, status: !currentAttended ? "ATTENDED" : "REGISTERED" }
            : a
        )
      );
    } catch (err) {
      setActionError(err.message || "Failed to update attendance");
    }
  };

  // Export Successful Payments CSV (ordered by Serial No / Serial Code)
  const handleExportSuccessfulPaymentsCSV = (evTitle, successfulRows) => {
    const header =
      "Serial No,Serial Code (Ticket ID),Participant Name,Email,Phone,PRN,UTR Reference,Amount (INR),Verified By,Verified At\n";
    const rows = successfulRows
      .map((r, idx) => {
        const clean = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
        const serialNo =
          r.serialNumber && Number(r.serialNumber) > 0
            ? String(r.serialNumber).padStart(2, "0")
            : String(idx + 1).padStart(2, "0");
        return [
          clean(serialNo),
          clean(r.ticketId),
          clean(r.name),
          clean(r.email),
          clean(r.phone),
          clean(r.prn),
          clean(r.utr),
          clean(r.amountRupees),
          clean(r.verifiedBy),
          clean(r.verifiedAt ? new Date(r.verifiedAt).toLocaleString() : ""),
        ].join(",");
      })
      .join("\n");

    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `${evTitle.replace(/[^a-z0-9]/gi, "_")}_Successful_Payments.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Detailed Desk when an Event is clicked
  if (selectedEventForDesk) {
    const ev = selectedEventForDesk;
    const isClosedLocked = ["CLOSED", "COMPLETED"].includes(ev.status);

    const eventPayments = payments.filter(
      (p) => p.eventId === ev._id || (typeof p.eventId === "object" && p.eventId?._id === ev._id)
    );
    const verifiedPayments = eventPayments.filter(
      (p) => p.verificationStatus === "VERIFIED" || p.status === "VERIFIED"
    );
    const pendingPayments = eventPayments.filter(
      (p) =>
        ["PENDING", "PROOF_SUBMITTED", "UNDER_REVIEW"].includes(p.verificationStatus) ||
        ["PENDING", "PROOF_SUBMITTED", "UNDER_REVIEW"].includes(p.status)
    );
    const rejectedPayments = eventPayments.filter(
      (p) => p.verificationStatus === "REJECTED" || p.status === "REJECTED"
    );

    // Build unified Successful Payments Record (PaymentProof verified + any verified Registrations)
    const successfulByRegId = new Map();
    for (const p of verifiedPayments) {
      const regObj = typeof p.registrationId === "object" ? p.registrationId : null;
      const regKey = regObj?._id || p.registrationId || p._id;
      const amountPaise = p.amountInPaise || p.expectedAmount || ev.fee || 0;
      successfulByRegId.set(String(regKey), {
        id: p._id,
        rawPayment: p,
        serialNumber: regObj?.serialNumber || null,
        ticketId: regObj?.ticketId || "—",
        name: regObj?.fullName || regObj?.name || p.userId?.fullName || p.userId?.name || "Participant",
        email: regObj?.email || p.userId?.email || "—",
        phone: regObj?.phone || p.userId?.phone || "—",
        prn: regObj?.prn || regObj?.prnOrRoll || p.userId?.prn || "—",
        utr: p.utrNumber || p.utrReference || regObj?.utrReference || "—",
        amountPaise,
        amountRupees: (amountPaise / 100).toFixed(2),
        verifiedBy: p.adminDecisionBy || p.verifiedBy?.fullName || p.verifiedBy?.name || "ACES Admin",
        verifiedAt: p.verifiedAt || p.updatedAt,
      });
    }
    for (const reg of attendees) {
      if (["VERIFIED", "PAYMENT_VERIFIED", "COMPLETED"].includes(reg.paymentStatus)) {
        const regKey = String(reg._id);
        if (!successfulByRegId.has(regKey)) {
          const amountPaise = reg.amountDue || ev.fee || 0;
          successfulByRegId.set(regKey, {
            id: reg._id,
            rawPayment: {
              _id: reg.paymentSubmissionId || reg._id,
              registrationId: reg,
              eventId: ev,
              amountInPaise: amountPaise,
              utrNumber: reg.utrReference || "VERIFIED",
              receiptUrl: reg.paymentScreenshotUrl || "",
              verificationStatus: "VERIFIED",
              verifiedAt: reg.updatedAt,
            },
            serialNumber: reg.serialNumber || null,
            ticketId: reg.ticketId || "—",
            name: reg.fullName || reg.name || "Participant",
            email: reg.email || "—",
            phone: reg.phone || "—",
            prn: reg.prn || reg.prnOrRoll || "—",
            utr: reg.utrReference || "—",
            amountPaise,
            amountRupees: (amountPaise / 100).toFixed(2),
            verifiedBy: "ACES Admin",
            verifiedAt: reg.updatedAt,
          });
        }
      }
    }
    const successfulPaymentRecords = Array.from(successfulByRegId.values()).sort((a, b) => {
      if (a.serialNumber && b.serialNumber) return Number(a.serialNumber) - Number(b.serialNumber);
      return String(a.ticketId || "").localeCompare(String(b.ticketId || ""), undefined, { numeric: true });
    });
    const totalCollected = successfulPaymentRecords.reduce((sum, r) => sum + r.amountPaise / 100, 0);
    const hasPaymentData = Boolean(
      ev.isPaid || eventPayments.length > 0 || successfulPaymentRecords.length > 0
    );
    const syncedToDriveCount = eventPayments.filter((p) => Boolean(p.driveFileId || p.driveUrl)).length;

    const handleSyncDriveAudit = async () => {
      try {
        setSyncingDrive(true);
        setActionError("");
        setAuditNotice("");
        const res = await api.payments.syncEventAuditToDrive(ev._id);
        if (res.audit?.driveFolderUrl) {
          setSelectedEventForDesk((prev) =>
            prev && prev._id === ev._id
              ? {
                  ...prev,
                  auditDriveFolderUrl: res.audit.driveFolderUrl,
                  auditSummaryDriveUrl: res.audit.summaryDriveUrl || prev.auditSummaryDriveUrl,
                  lastAuditSyncedAt: new Date().toISOString(),
                }
              : prev
          );
          setDraftDriveLink(res.audit.driveFolderUrl);
        }
        setAuditNotice(
          res.message ||
            "Event attendance CSV, full event summary JSON, total revenue & payment receipts synced for audit."
        );
        if (onReloadAll) await onReloadAll();
      } catch (err) {
        setActionError(err.message || "Failed to sync audit records to Google Drive.");
      } finally {
        setSyncingDrive(false);
      }
    };

    const handleSaveManualDriveLink = async (e) => {
      e.preventDefault();
      const trimmed = draftDriveLink.trim();
      if (trimmed && !isValidHttpUrl(trimmed)) {
        setActionError("Gmail Drive Audit URL must be a valid link starting with https:// or http://.");
        return;
      }
      try {
        setSavingDriveLink(true);
        setActionError("");
        setAuditNotice("");
        const res = await api.events.update(ev._id, { auditDriveFolderUrl: trimmed });
        const savedUrl = res?.event?.auditDriveFolderUrl ?? trimmed;
        setSelectedEventForDesk((prev) =>
          prev && prev._id === ev._id ? { ...prev, auditDriveFolderUrl: savedUrl } : prev
        );
        setIsEditingDriveLink(false);
        setAuditNotice(
          savedUrl
            ? "Gmail Drive Audit folder link saved permanently under this event."
            : "Manual Drive Audit link cleared."
        );
        if (onReloadAll) await onReloadAll();
      } catch (err) {
        setActionError(err.message || "Failed to save Gmail Drive Audit link.");
      } finally {
        setSavingDriveLink(false);
      }
    };

    const endBoundary = new Date(ev.endDate || ev.startDate || ev.eventDate);
    const retentionEndDate = !isNaN(endBoundary.getTime())
      ? new Date(endBoundary.getTime() + 7 * 24 * 60 * 60 * 1000)
      : null;
    const isPastSevenDays = Boolean(retentionEndDate && new Date() >= retentionEndDate);

    const handleCleanupStorage = async () => {
      const earlyNote = isPastSevenDays
        ? "Archive complete event dossier & receipts to Gmail Drive and delete payment receipt images from Cloudinary & MongoDB Atlas?"
        : "This event ended less than 7 days ago. Force archive to Gmail Drive and delete payment receipt images from Cloudinary & MongoDB Atlas right now?";
      if (!window.confirm(earlyNote)) return;

      try {
        setCleaningStorage(true);
        setActionError("");
        setAuditNotice("");
        const res = await api.payments.cleanupEventStorage(ev._id, !isPastSevenDays);
        if (res.cleanup?.driveFolderUrl) {
          setSelectedEventForDesk((prev) =>
            prev && prev._id === ev._id
              ? {
                  ...prev,
                  auditDriveFolderUrl: res.cleanup.driveFolderUrl || prev.auditDriveFolderUrl,
                  mediaCleanupCompletedAt: res.cleanup.purged
                    ? new Date().toISOString()
                    : prev.mediaCleanupCompletedAt,
                }
              : prev
          );
        }
        setAuditNotice(res.message || "Drive archive & storage cleanup finished.");
        await loadAttendees(ev._id);
        if (onReloadAll) await onReloadAll();
      } catch (err) {
        setActionError(err.message || "Failed to run Drive archive & storage cleanup.");
      } finally {
        setCleaningStorage(false);
      }
    };

    const renderDriveAuditPanel = () => (
      <div className="p-5 rounded-3xl bg-gradient-to-br from-navy-900 to-navy-950 border border-electric-blue/30 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <HardDrive size={16} className="text-electric-cyan" />
              <span>Permanent Event Audit Vault &amp; Gmail Drive Backup</span>
            </div>
            <p className="text-xs text-slate-400">
              Saves complete event details, attendance CSV, revenue totals, and verified receipts to Gmail Drive:{" "}
              <strong className="text-electric-cyan">
                {driveStatus?.gmailAccount || "aces.kbtcoe@gmail.com"}
              </strong>{" "}
              ({syncedToDriveCount}/{eventPayments.length} receipts archived
              {driveStatus?.configured ? "" : " • Configure Script/OAuth in Website Contents"}).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncingDrive}
              onClick={handleSyncDriveAudit}
              className="px-4 py-2 rounded-xl bg-electric-blue hover:bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md shadow-blue-500/20"
            >
              <RefreshCw size={13} className={syncingDrive ? "animate-spin" : ""} />
              <span>{syncingDrive ? "Syncing to Drive..." : "Sync Audit & Receipts to Gmail Drive"}</span>
            </button>

            {eventPayments.length > 0 && (
              <button
                type="button"
                disabled={cleaningStorage}
                onClick={handleCleanupStorage}
                className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 text-xs font-bold inline-flex items-center gap-1.5"
                title="Archives to Gmail Drive and deletes payment screenshots from Cloudinary & MongoDB Atlas"
              >
                <Trash2 size={13} />
                <span>{cleaningStorage ? "Archiving..." : "Archive & Free Storage"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Saved Gmail Drive Audit Link Box (Explicitly positioned directly below Sync Audit button) */}
        <div className="p-3.5 rounded-2xl bg-black/35 border border-emerald-500/25 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <ExternalLink size={12} />
              <span>Saved Gmail Drive Audit Folder Link</span>
            </span>

            {!isEditingDriveLink && (
              <button
                type="button"
                onClick={() => {
                  setDraftDriveLink(ev.auditDriveFolderUrl || "");
                  setIsEditingDriveLink(true);
                }}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <Edit2 size={11} />
                <span>{ev.auditDriveFolderUrl ? "Edit Saved Link" : "Save Drive Link"}</span>
              </button>
            )}
          </div>

          {isEditingDriveLink ? (
            <form onSubmit={handleSaveManualDriveLink} className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                placeholder="https://drive.google.com/drive/folders/..."
                value={draftDriveLink}
                onChange={(e) => setDraftDriveLink(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl bg-navy-950 border border-white/15 text-white font-mono text-xs"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="submit"
                  disabled={savingDriveLink}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs inline-flex items-center gap-1"
                >
                  <Save size={12} />
                  <span>{savingDriveLink ? "Saving..." : "Save"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingDriveLink(false)}
                  className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs border border-white/10"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : ev.auditDriveFolderUrl ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-navy-950/80 p-2.5 rounded-xl border border-white/10">
              <a
                href={ev.auditDriveFolderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-[11px] text-emerald-300 hover:underline truncate"
              >
                {ev.auditDriveFolderUrl}
              </a>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(ev.auditDriveFolderUrl);
                    setCopiedDriveLink(true);
                    setTimeout(() => setCopiedDriveLink(false), 2000);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  {copiedDriveLink ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                  <span>{copiedDriveLink ? "Copied" : "Copy"}</span>
                </button>
                <a
                  href={ev.auditDriveFolderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-[11px] inline-flex items-center gap-1"
                >
                  <span>Open Audit Drive</span>
                  <ExternalLink size={11} />
                </a>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-slate-400 italic">
              No Gmail Drive Audit folder link saved yet. Click "Sync Audit &amp; Receipts to Gmail Drive" above or save a link manually.
            </p>
          )}

          {/* 7-Day Cloudinary & MongoDB Atlas Cleanup Telemetry */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-400 border-t border-white/5">
            {ev.mediaCleanupCompletedAt ? (
              <span className="text-emerald-300 font-semibold flex items-center gap-1.5">
                <CheckCircle2 size={12} />
                <span>
                  7-Day Storage Cleanup Completed ({new Date(ev.mediaCleanupCompletedAt).toLocaleDateString()}) —{" "}
                  {ev.cleanedReceiptsCount || 0} receipt image(s) cleared from Cloudinary &amp; MongoDB Atlas; audit archived in Drive.
                </span>
              </span>
            ) : retentionEndDate ? (
              <span>
                Production Auto-Cleanup Policy:{" "}
                <strong className="text-slate-200">
                  {isPastSevenDays
                    ? "Eligible now (7+ days since event end)"
                    : `Auto-archives to Drive & clears payment images after ${retentionEndDate.toLocaleDateString()}`}
                </strong>
              </span>
            ) : null}

            {ev.lastAuditSyncedAt && (
              <span className="text-[10px] text-slate-500">
                Last Synced: {new Date(ev.lastAuditSyncedAt).toLocaleString()}
              </span>
            )}
          </div>
        </div>
      </div>
    );

    const filteredAttendees = attendees
      .filter((a) => {
        if (attendeeFilter === "ATTENDED") return a.attended;
        if (attendeeFilter === "NOT_ATTENDED") return !a.attended;
        if (attendeeFilter === "VERIFIED")
          return ["VERIFIED", "PAYMENT_VERIFIED", "COMPLETED"].includes(a.paymentStatus);
        return true;
      })
      .filter((a) => {
        if (!attendeeSearch.trim()) return true;
        const q = attendeeSearch.toLowerCase();
        return (
          (a.fullName || a.name || "").toLowerCase().includes(q) ||
          (a.email || "").toLowerCase().includes(q) ||
          (a.ticketId || "").toLowerCase().includes(q) ||
          (a.prn || a.prnOrRoll || "").toLowerCase().includes(q)
        );
      });

    return (
      <div className="space-y-6">
        {/* Top Back Bar & Lock Status */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setSelectedEventForDesk(null)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-300 border border-white/10 transition-colors"
          >
            <ArrowLeft size={14} />
            <span>Back to {mode === "past" ? "Past Events Archive" : "Live Events"}</span>
          </button>

          <div className="flex items-center gap-3">
            {isClosedLocked && (
              <span className="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1.5">
                <Lock size={12} />
                <span>Event Closed • Registrations & Attendance Locked</span>
              </span>
            )}
            <span className="text-[11px] font-mono text-slate-400">
              CODE: <strong className="text-electric-cyan">{ev.eventCode || "ACES-EVT"}</strong>
            </span>
          </div>
        </div>

        {actionError && (
          <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <AlertCircle size={15} /> {actionError}
            </span>
            <button type="button" onClick={() => setActionError("")} className="text-rose-200 hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}

        {auditNotice && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <CheckCircle2 size={15} className="shrink-0" /> {auditNotice}
            </span>
            <button type="button" onClick={() => setAuditNotice("")} className="text-emerald-200 hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Desk Header Banner */}
        <div className="glass-card p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-white/15 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
          <div className="flex items-start gap-3 sm:gap-4 min-w-0">
            <img
              src={resolveMediaUrl(ev.posterUrl) || "/assets/aces-team.jpg"}
              alt={ev.title}
              onError={(e) => {
                e.currentTarget.src = "/assets/aces-team.jpg";
              }}
              className="w-16 h-20 sm:w-20 sm:h-24 rounded-xl sm:rounded-2xl object-cover border border-white/15 shrink-0 bg-navy-950"
            />
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    ev.status === "PUBLISHED"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-slate-700 text-slate-200"
                  }`}
                >
                  {ev.status}
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/10 text-slate-300">
                  {ev.category}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    ev.isPaid ? "bg-amber-500/20 text-amber-300" : "bg-emerald-500/15 text-emerald-300"
                  }`}
                >
                  {ev.isPaid ? `PAID (₹${((ev.fee || 0) / 100).toFixed(0)})` : "FREE EVENT"}
                </span>
              </div>

              <h2 className="text-lg sm:text-2xl font-extrabold text-white leading-tight">{ev.title}</h2>
              <p className="text-[11px] sm:text-xs text-slate-400 flex flex-wrap items-center gap-2 sm:gap-3">
                <span className="inline-flex items-center gap-1">
                  <Calendar size={12} className="text-electric-cyan" />
                  {new Date(ev.startDate || ev.eventDate).toLocaleString()}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin size={12} className="text-electric-cyan" />
                  {ev.venue}
                </span>
              </p>
            </div>
          </div>

          {/* Organizer Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {!isClosedLocked ? (
              <button
                type="button"
                onClick={() => onOpenScanner(ev._id)}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-black text-xs font-bold hover:brightness-110 shadow-lg shadow-emerald-500/20 flex items-center gap-1.5"
              >
                <QrCode size={14} />
                <span>Scan QR Attendance</span>
              </button>
            ) : (
              <span className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-slate-400 text-xs font-semibold inline-flex items-center gap-1.5 cursor-not-allowed">
                <Lock size={13} />
                <span>Attendance Locked</span>
              </span>
            )}

            {ev.status === "PUBLISHED" && (
              <button
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      "Close this event? Once closed, registrations and attendance actions will be permanently locked."
                    )
                  ) {
                    onToggleStatus(ev, mode === "past" ? "COMPLETED" : "CLOSED");
                  }
                }}
                className="px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-bold hover:bg-amber-500/30 flex items-center gap-1.5"
              >
                <Check size={13} />
                <span>Close Event & Lock</span>
              </button>
            )}

            {mode === "past" && onCreateGalleryForEvent && (
              <button
                type="button"
                onClick={() => onCreateGalleryForEvent(ev)}
                className="px-3 py-2 rounded-xl bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 text-xs font-bold hover:bg-indigo-500/30 flex items-center gap-1.5"
              >
                <ImageIcon size={13} />
                <span>Add to Gallery</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleSyncDriveAudit}
              disabled={syncingDrive}
              className="px-3 py-2 rounded-xl bg-electric-blue/15 border border-electric-blue/30 text-electric-cyan text-xs font-semibold hover:bg-electric-blue/25 inline-flex items-center gap-1.5"
              title="Sync serial-coded Attendance & Payment audit CSVs to Gmail Google Drive"
            >
              <HardDrive size={13} />
              <span>{syncingDrive ? "Syncing..." : "Sync Drive Audit"}</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                try {
                  setActionError("");
                  await api.registrations.downloadAttendeesCSV(
                    ev._id,
                    `${ev.slug || ev._id}-attendees.csv`
                  );
                } catch (err) {
                  setActionError(err.message || "Failed to export attendees CSV.");
                }
              }}
              className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-semibold hover:bg-white/10 inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet size={13} className="text-emerald-400" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => onEditEvent(ev)}
              className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-slate-300 text-xs font-semibold hover:bg-white/10 inline-flex items-center gap-1"
            >
              <Edit2 size={13} />
              <span>Edit</span>
            </button>

            <button
              type="button"
              onClick={() => onDeleteEvent(ev._id)}
              className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-semibold hover:bg-rose-500/20 inline-flex items-center gap-1"
              title="Delete Event Anytime"
            >
              <Trash2 size={13} />
              <span>Delete</span>
            </button>
          </div>
        </div>

        {/* Desk Sub-Tabs (Scrollable on Mobile) */}
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto flex-nowrap sm:flex-wrap scrollbar-none border-b border-white/10 pb-3">
          {mode === "past" && (
            <button
              type="button"
              onClick={() => setDeskSubTab("details")}
              className={`px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap flex-shrink-0 ${
                deskSubTab === "details"
                  ? "bg-electric-blue text-white shadow"
                  : "bg-white/5 text-slate-400 hover:text-white"
              }`}
            >
              <Info size={14} />
              <span>1. Event Details</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setDeskSubTab("attendees")}
            className={`px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap flex-shrink-0 ${
              deskSubTab === "attendees"
                ? "bg-electric-blue text-white shadow"
                : "bg-white/5 text-slate-400 hover:text-white"
            }`}
          >
            <Users size={14} />
            <span>
              {mode === "past" ? "2. Registrations" : "Registrations & Attendance"} ({attendees.length})
            </span>
          </button>

          {hasPaymentData && (
            <button
              type="button"
              onClick={() => setDeskSubTab("payments")}
              className={`px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap flex-shrink-0 ${
                deskSubTab === "payments"
                  ? "bg-amber-500 text-black shadow"
                  : "bg-white/5 text-slate-400 hover:text-white"
              }`}
            >
              <CreditCard size={14} />
              <span>
                {mode === "past" ? "3. Payment Details" : "Payment Proofs"} ({eventPayments.length})
              </span>
              {pendingPayments.length > 0 && !isClosedLocked && (
                <span className="px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-black">
                  {pendingPayments.length}
                </span>
              )}
            </button>
          )}

          {mode === "live" && (
            <button
              type="button"
              onClick={() => setDeskSubTab("details")}
              className={`px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap flex-shrink-0 ${
                deskSubTab === "details"
                  ? "bg-electric-blue text-white shadow"
                  : "bg-white/5 text-slate-400 hover:text-white"
              }`}
            >
              <Info size={14} />
              <span>Event Details</span>
            </button>
          )}
        </div>

        {/* SUB-TAB A: EVENT DETAILS */}
        {deskSubTab === "details" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4">
              <div className="glass-card p-4 rounded-3xl border border-white/10 space-y-3">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                  Official Event Poster (A4)
                </span>
                <div className="aspect-[1/1.414] rounded-2xl overflow-hidden bg-navy-950 border border-white/10">
                  <img
                    src={resolveMediaUrl(ev.posterUrl) || "/assets/aces-team.jpg"}
                    alt={ev.title}
                    onError={(e) => {
                      e.currentTarget.src = "/assets/aces-team.jpg";
                    }}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-8 space-y-4">
              <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-4 text-xs">
                <h3 className="text-sm font-bold text-white border-b border-white/10 pb-2">
                  Complete Event Metadata
                </h3>
                <p className="text-slate-300 leading-relaxed">{ev.description}</p>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-2 border-t border-white/10">
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase">Start Date</span>
                    <strong className="text-white">
                      {new Date(ev.startDate || ev.eventDate).toLocaleDateString()}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase">Time Slot</span>
                    <strong className="text-white">{ev.timeString || "TBA"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase">Venue</span>
                    <strong className="text-white">{ev.venue}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase">Confirmed Seats / Capacity</span>
                    <strong className="text-electric-cyan">
                      {ev.registeredCount ?? attendees.filter((a) => !ev.isPaid || ["VERIFIED", "PAYMENT_VERIFIED"].includes(a.paymentStatus)).length} / {ev.capacity || "Unlimited"}
                    </strong>
                    {ev.isPaid && (
                      <span className="block text-[10px] text-slate-400">
                        ({attendees.length} total submission{attendees.length === 1 ? "" : "s"}, verified count only)
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase">Checked-In Present</span>
                    <strong className="text-emerald-400">
                      {attendees.filter((a) => a.attended).length} Attended
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase">Type / Fee</span>
                    <strong className="text-amber-300">
                      {ev.isPaid ? `Paid (₹${((ev.fee || 0) / 100).toFixed(2)})` : "Free Event"}
                    </strong>
                  </div>
                </div>

                {ev.whatsappGroupUrl && (
                  <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-4">
                    <span className="text-slate-400 shrink-0">WhatsApp Group Link:</span>
                    <a
                      href={ev.whatsappGroupUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-400 hover:underline inline-flex items-center gap-1 font-mono truncate"
                    >
                      <span className="truncate">{ev.whatsappGroupUrl}</span>
                      <ExternalLink size={11} className="shrink-0" />
                    </a>
                  </div>
                )}

                {ev.isPaid && (
                  <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      {ev.paymentQrUrl && (
                        <img
                          src={resolveMediaUrl(ev.paymentQrUrl)}
                          alt="Event UPI QR"
                          className="w-16 h-16 rounded-lg bg-white p-1 object-contain"
                        />
                      )}
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase">Configured UPI ID</span>
                        <strong className="text-cyan-300 font-mono">
                          {ev.paymentUpiId || ev.upiId || "aces.kbtcoe@upi"}
                        </strong>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-400 block text-[10px] uppercase">Total Verified Revenue</span>
                      <strong className="text-emerald-400 text-base">
                        ₹{totalCollected.toFixed(2)} ({successfulPaymentRecords.length} Paid)
                      </strong>
                    </div>
                  </div>
                )}

                {isClosedLocked && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-center gap-2">
                    <Lock size={14} className="shrink-0" />
                    <span>
                      This event status is <strong>{ev.status}</strong>. All registrations and attendance actions are permanently locked.
                    </span>
                  </div>
                )}
              </div>

              {mode === "past" && renderDriveAuditPanel()}
            </div>
          </div>
        )}

        {/* SUB-TAB B: REGISTRATIONS & ATTENDANCE */}
        {deskSubTab === "attendees" && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {["ALL", "ATTENDED", "NOT_ATTENDED", ...(ev.isPaid ? ["VERIFIED"] : [])].map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setAttendeeFilter(f)}
                    className={`px-3 py-1.5 rounded-lg font-semibold ${
                      attendeeFilter === f
                        ? "bg-electric-blue text-white"
                        : "bg-white/5 text-slate-400 hover:text-white"
                    }`}
                  >
                    {f === "ALL"
                      ? `All (${attendees.length})`
                      : f === "ATTENDED"
                      ? `Attended (${attendees.filter((a) => a.attended).length})`
                      : f === "NOT_ATTENDED"
                      ? `Absent / Pending (${attendees.filter((a) => !a.attended).length})`
                      : "Payment Verified"}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search ticket, name, PRN, email..."
                  value={attendeeSearch}
                  onChange={(e) => setAttendeeSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-navy-950 border border-white/10 text-xs text-white"
                />
              </div>
            </div>

            {isClosedLocked && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs flex items-center gap-2">
                <Lock size={14} />
                <span>Event is {ev.status}. Attendance changes and QR check-in are locked.</span>
              </div>
            )}

            {loadingAttendees ? (
              <div className="p-8 text-center text-xs text-slate-400 glass-card rounded-2xl">
                Loading participant registrations...
              </div>
            ) : filteredAttendees.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400 glass-card rounded-2xl">
                No participants match your current filter.
              </div>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="md:hidden space-y-2.5">
                  {filteredAttendees.map((reg) => (
                    <div key={reg._id} className="p-3.5 rounded-2xl border border-white/10 bg-navy-950/70 space-y-2.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-cyan-300 text-[11px] block">{reg.ticketId}</span>
                          <div className="font-bold text-white truncate">{reg.fullName || reg.name}</div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {reg.email} {reg.phone ? `• ${reg.phone}` : ""}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase flex-shrink-0 ${
                            ["VERIFIED", "PAYMENT_VERIFIED", "FREE"].includes(reg.paymentStatus)
                              ? "bg-emerald-500/20 text-emerald-300"
                              : reg.paymentStatus === "REJECTED"
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {reg.paymentStatus || "FREE"}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5">
                        <div className="text-[11px] text-slate-400">
                          <span>{reg.academicYear || "—"} • {reg.department || "Comp"}</span>
                          {reg.prn && <span className="ml-1.5 font-mono text-slate-500">({reg.prn})</span>}
                        </div>

                        {reg.isGroupRegistration && reg.groupMembers?.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setViewingTeamModal(reg)}
                            className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-semibold"
                          >
                            Team: {reg.groupName || "Group"} ({reg.groupMembers.length + 1})
                          </button>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        {reg.attended ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold text-[10px]">
                            ✓ PRESENT
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-slate-400 font-semibold text-[10px]">
                            Absent / Pending
                          </span>
                        )}

                        {isClosedLocked ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 text-slate-500 text-[10px] font-semibold">
                            <Lock size={10} /> Locked
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleAttendance(reg._id, reg.attended, isClosedLocked)}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                              reg.attended
                                ? "bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
                                : "bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                            }`}
                          >
                            {reg.attended ? "Mark Absent" : "Check In"}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto rounded-2xl border border-white/10 bg-navy-950/60">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-white/5 text-[10px] uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="p-3.5">Ticket ID</th>
                        <th className="p-3.5">Participant</th>
                        <th className="p-3.5">Academic Info</th>
                        <th className="p-3.5">Payment</th>
                        <th className="p-3.5">Attendance</th>
                        <th className="p-3.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {filteredAttendees.map((reg) => (
                        <tr key={reg._id} className="hover:bg-white/5 transition-colors">
                          <td className="p-3.5 font-mono font-bold text-cyan-300">{reg.ticketId}</td>
                          <td className="p-3.5">
                            <div className="font-bold text-white">{reg.fullName || reg.name}</div>
                            <div className="text-[11px] text-slate-400">
                              {reg.email} {reg.phone ? `• ${reg.phone}` : ""}
                            </div>
                            {reg.isGroupRegistration && reg.groupMembers?.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setViewingTeamModal(reg)}
                                className="mt-1 px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-semibold"
                              >
                                Team: {reg.groupName || "Group"} ({reg.groupMembers.length + 1})
                              </button>
                            )}
                          </td>
                          <td className="p-3.5 text-slate-300">
                            <div>{reg.academicYear || "—"} • {reg.department || "Comp"}</div>
                            {reg.prn && <div className="text-[10px] font-mono text-slate-400">PRN: {reg.prn}</div>}
                          </td>
                          <td className="p-3.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                ["VERIFIED", "PAYMENT_VERIFIED", "FREE"].includes(reg.paymentStatus)
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : reg.paymentStatus === "REJECTED"
                                  ? "bg-rose-500/20 text-rose-300"
                                  : "bg-amber-500/20 text-amber-300"
                              }`}
                            >
                              {reg.paymentStatus || "FREE"}
                            </span>
                          </td>
                          <td className="p-3.5">
                            {reg.attended ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold text-[10px]">
                                ✓ PRESENT
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-slate-400 font-semibold text-[10px]">
                                Absent / Pending
                              </span>
                            )}
                          </td>
                          <td className="p-3.5 text-right">
                            {isClosedLocked ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 text-slate-500 text-[10px] font-semibold">
                                <Lock size={10} /> Locked
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleToggleAttendance(reg._id, reg.attended, isClosedLocked)}
                                className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                                  reg.attended
                                    ? "bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
                                    : "bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                                }`}
                              >
                                {reg.attended ? "Mark Absent" : "Check In"}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* SUB-TAB C: PAYMENT DETAILS & PERMANENT AUDIT RECORD */}
        {deskSubTab === "payments" && hasPaymentData && (
          <div className="space-y-6">
            {/* Permanent Audit & Gmail Drive Backup Panel */}
            {renderDriveAuditPanel()}

            {/* Revenue Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
                <span className="text-[10px] uppercase font-bold text-emerald-300 block">
                  Total Collected (Verified)
                </span>
                <strong className="text-2xl font-black text-white">₹{totalCollected.toFixed(2)}</strong>
              </div>
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                  Successful Payments
                </span>
                <strong className="text-2xl font-black text-emerald-400">
                  {successfulPaymentRecords.length}
                </strong>
              </div>
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20">
                <span className="text-[10px] uppercase font-bold text-amber-300 block">
                  Pending Verification
                </span>
                <strong className="text-2xl font-black text-amber-400">{pendingPayments.length}</strong>
              </div>
              <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20">
                <span className="text-[10px] uppercase font-bold text-rose-300 block">
                  Rejected Proofs
                </span>
                <strong className="text-2xl font-black text-rose-400">{rejectedPayments.length}</strong>
              </div>
            </div>

            {/* Dedicated Successful Payments Record Table */}
            <div className="glass-card p-5 rounded-3xl border border-emerald-500/25 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-400" />
                  <div>
                    <h4 className="text-sm font-bold text-white">
                      Verified / Successful Payments Record ({successfulPaymentRecords.length})
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Complete audited record of every confirmed fee payment for this event.
                    </p>
                  </div>
                </div>

                {successfulPaymentRecords.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleExportSuccessfulPaymentsCSV(ev.title, successfulPaymentRecords)}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <FileSpreadsheet size={13} />
                    <span>Export Payments CSV</span>
                  </button>
                )}
              </div>

              {successfulPaymentRecords.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  No verified successful payments recorded for this event.
                </p>
              ) : (
                <>
                  {/* Mobile Verified Payments Cards */}
                  <div className="md:hidden space-y-2.5">
                    {successfulPaymentRecords.map((rec) => (
                      <div key={rec.id} className="p-3.5 rounded-2xl border border-emerald-500/20 bg-navy-950/70 space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-mono font-bold text-cyan-300 text-[11px] block">{rec.ticketId}</span>
                            <div className="font-bold text-white truncate">{rec.name}</div>
                            <div className="text-[11px] text-slate-400 truncate">{rec.email}</div>
                          </div>
                          <span className="font-bold text-emerald-400 text-sm flex-shrink-0">₹{rec.amountRupees}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] pt-1.5 border-t border-white/5">
                          <span className="font-mono text-emerald-300 truncate">UTR: {rec.utr}</span>
                          <button
                            type="button"
                            onClick={() => onInspectPayment(rec.rawPayment, true)}
                            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-white text-[11px] font-semibold inline-flex items-center gap-1 flex-shrink-0"
                          >
                            <Eye size={12} />
                            <span>Receipt</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto rounded-2xl border border-white/10 bg-navy-950/60">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-white/5 text-[10px] uppercase tracking-wider text-slate-400">
                        <tr>
                          <th className="p-3">Ticket ID</th>
                          <th className="p-3">Participant Details</th>
                          <th className="p-3">UTR Reference</th>
                          <th className="p-3">Amount Paid</th>
                          <th className="p-3">Verified By & Timestamp</th>
                          <th className="p-3 text-right">Receipt</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {successfulPaymentRecords.map((rec) => (
                          <tr key={rec.id} className="hover:bg-white/5">
                            <td className="p-3 font-mono font-bold text-cyan-300">{rec.ticketId}</td>
                            <td className="p-3">
                              <div className="font-bold text-white">{rec.name}</div>
                              <div className="text-[11px] text-slate-400">{rec.email}</div>
                              <div className="text-[10px] text-slate-500">
                                {rec.phone} {rec.prn && rec.prn !== "—" ? `• PRN: ${rec.prn}` : ""}
                              </div>
                            </td>
                            <td className="p-3 font-mono text-emerald-300 font-bold">{rec.utr}</td>
                            <td className="p-3 font-bold text-white">₹{rec.amountRupees}</td>
                            <td className="p-3 text-[11px] text-slate-300">
                              <div>{rec.verifiedBy}</div>
                              <div className="text-[10px] text-slate-500">
                                {rec.verifiedAt ? new Date(rec.verifiedAt).toLocaleString() : "—"}
                              </div>
                            </td>
                            <td className="p-3 text-right">
                              <button
                                type="button"
                                onClick={() => onInspectPayment(rec.rawPayment, true)}
                                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <Eye size={12} />
                                <span>View Proof</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            {/* All Submitted Proofs Queue */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                All Payment Submissions ({eventPayments.length})
              </h4>
              {eventPayments.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 glass-card rounded-2xl">
                  No payment submissions recorded for this event.
                </div>
              ) : (
                <>
                  {/* Mobile Payment Submissions Cards */}
                  <div className="md:hidden space-y-2.5">
                    {eventPayments.map((pay) => {
                      const pStatus = pay.verificationStatus || pay.status;
                      const pName =
                        pay.registrationId?.fullName ||
                        pay.registrationId?.name ||
                        pay.userId?.fullName ||
                        pay.userId?.name ||
                        "Registrant";
                      const pEmail = pay.registrationId?.email || pay.userId?.email || "";
                      return (
                        <div key={pay._id} className="p-3.5 rounded-2xl border border-white/10 bg-navy-950/70 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">{pName}</div>
                              <div className="text-[11px] text-slate-400 truncate">{pEmail}</div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase flex-shrink-0 ${
                                pStatus === "VERIFIED" || pStatus === "APPROVED"
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : pStatus === "REJECTED"
                                  ? "bg-rose-500/20 text-rose-300"
                                  : "bg-amber-500/20 text-amber-300"
                              }`}
                            >
                              {pStatus}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px] pt-1.5 border-t border-white/5">
                            <div>
                              <span className="font-mono text-amber-300 font-bold">
                                UTR: {pay.utrNumber || pay.utrReference || "—"}
                              </span>
                              <span className="ml-2 font-bold text-white">
                                ₹{((pay.amountInPaise || pay.expectedAmount || 0) / 100).toFixed(2)}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => onInspectPayment(pay, isClosedLocked)}
                              className="px-2.5 py-1.5 rounded-lg bg-electric-blue/20 border border-electric-blue/30 text-electric-cyan font-bold text-[11px] inline-flex items-center gap-1 flex-shrink-0"
                            >
                              <Eye size={12} />
                              <span>{isClosedLocked ? "View" : "Verify"}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto rounded-2xl border border-white/10 bg-navy-950/60">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-white/5 text-[10px] uppercase tracking-wider text-slate-400">
                        <tr>
                          <th className="p-3.5">Participant</th>
                          <th className="p-3.5">UTR / Reference</th>
                          <th className="p-3.5">Amount</th>
                          <th className="p-3.5">Status</th>
                          <th className="p-3.5">Submitted</th>
                          <th className="p-3.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {eventPayments.map((pay) => {
                          const pStatus = pay.verificationStatus || pay.status;
                          const pName =
                            pay.registrationId?.fullName ||
                            pay.registrationId?.name ||
                            pay.userId?.fullName ||
                            pay.userId?.name ||
                            "Registrant";
                          const pEmail = pay.registrationId?.email || pay.userId?.email || "";
                          return (
                            <tr key={pay._id} className="hover:bg-white/5 transition-colors">
                              <td className="p-3.5">
                                <div className="font-bold text-white">{pName}</div>
                                <div className="text-[11px] text-slate-400">{pEmail}</div>
                              </td>
                              <td className="p-3.5 font-mono text-amber-300 font-bold">
                                {pay.utrNumber || pay.utrReference || "—"}
                              </td>
                              <td className="p-3.5 font-bold text-white">
                                ₹{((pay.amountInPaise || pay.expectedAmount || 0) / 100).toFixed(2)}
                              </td>
                              <td className="p-3.5">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                    pStatus === "VERIFIED" || pStatus === "APPROVED"
                                      ? "bg-emerald-500/20 text-emerald-300"
                                      : pStatus === "REJECTED"
                                      ? "bg-rose-500/20 text-rose-300"
                                      : "bg-amber-500/20 text-amber-300"
                                  }`}
                                >
                                  {pStatus}
                                </span>
                              </td>
                              <td className="p-3.5 text-slate-400">
                                {new Date(pay.createdAt).toLocaleString()}
                              </td>
                              <td className="p-3.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => onInspectPayment(pay, isClosedLocked)}
                                  className="px-3 py-1.5 rounded-lg bg-electric-blue/20 border border-electric-blue/30 text-electric-cyan hover:bg-electric-blue hover:text-white font-bold text-[11px] inline-flex items-center gap-1 transition-colors"
                                >
                                  <Eye size={12} />
                                  <span>{isClosedLocked ? "View Proof" : "Inspect / Verify"}</span>
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Group Team Modal */}
        {viewingTeamModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="w-full max-w-md bg-navy-900 border border-white/15 rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h4 className="font-bold text-white text-sm">
                  Group Roster: {viewingTeamModal.groupName || "Team"}
                </h4>
                <button
                  type="button"
                  onClick={() => setViewingTeamModal(null)}
                  className="text-slate-400 hover:text-white"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="space-y-2 text-xs">
                <div className="p-3 rounded-xl bg-electric-blue/10 border border-electric-blue/30">
                  <span className="text-[10px] font-bold text-electric-cyan uppercase block">Team Leader</span>
                  <strong className="text-white">{viewingTeamModal.fullName || viewingTeamModal.name}</strong>
                  <div className="text-slate-400">{viewingTeamModal.email}</div>
                </div>
                {(viewingTeamModal.groupMembers || []).map((gm, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-navy-950 border border-white/10">
                    <span className="text-[10px] text-slate-400 uppercase block">Member {idx + 2}</span>
                    <strong className="text-white">{gm.name}</strong>
                    {gm.email && <div className="text-slate-400">{gm.email}</div>}
                    {gm.prn && <div className="text-[10px] font-mono text-slate-500">PRN: {gm.prn}</div>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Grid List View (Live Events OR Past Events)
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="text-lg font-bold text-white">
            {mode === "past" ? "Past Events Archive & Records" : "Live Events Operations Desk"}
          </h2>
          <p className="text-xs text-slate-400">
            {mode === "past"
              ? "Separate archive with event details, registration lists, and verified payment records. You can delete any past event anytime."
              : "Manage active events, verify payment proofs, scan QR tickets, or close concluded events."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === "live" && (
            <>
              <button
                type="button"
                onClick={() => onOpenScanner("ALL")}
                className="px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-bold hover:bg-emerald-500/30 flex items-center gap-1.5"
              >
                <QrCode size={14} />
                <span>QR Attendance Scanner</span>
              </button>

              <button
                type="button"
                onClick={onCreateEvent}
                className="px-4 py-2 rounded-xl bg-electric-blue text-white text-xs font-bold hover:bg-blue-600 shadow-lg shadow-blue-500/20 flex items-center gap-1.5"
              >
                <Plus size={14} />
                <span>Create Event</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            placeholder={`Search ${mode === "past" ? "past" : "live"} events by title or code...`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-navy-950 border border-white/10 text-xs text-white"
          />
        </div>
        <span className="text-xs text-slate-400 font-semibold">
          Showing {filteredEvents.length} {mode === "past" ? "concluded" : "live"} event(s)
        </span>
      </div>

      {filteredEvents.length === 0 ? (
        <div className="p-12 text-center glass-card rounded-3xl border border-white/10 space-y-3">
          <Calendar size={36} className="mx-auto text-slate-600" />
          <h3 className="text-base font-bold text-white">
            No {mode === "past" ? "Past" : "Live"} Events Found
          </h3>
          <p className="text-xs text-slate-400">
            {mode === "past"
              ? "Concluded or closed events will appear automatically in this archive."
              : "Create a new upcoming event to open registrations and operations."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredEvents.map((ev) => {
            const evPayments = payments.filter(
              (p) => p.eventId === ev._id || (typeof p.eventId === "object" && p.eventId?._id === ev._id)
            );
            const verifiedEvPayments = evPayments.filter(
              (p) => p.verificationStatus === "VERIFIED" || p.status === "VERIFIED"
            );
            const pendingCount = evPayments.filter(
              (p) =>
                ["PENDING", "PROOF_SUBMITTED", "UNDER_REVIEW"].includes(p.verificationStatus) ||
                ["PENDING", "PROOF_SUBMITTED", "UNDER_REVIEW"].includes(p.status)
            ).length;
            const collectedTotal = verifiedEvPayments.reduce(
              (s, p) => s + (p.amountInPaise || p.expectedAmount || 0) / 100,
              0
            );
            const isClosed = ["CLOSED", "COMPLETED"].includes(ev.status);

            return (
              <div
                key={ev._id}
                className="glass-card p-5 rounded-3xl border border-white/10 flex flex-col justify-between gap-4 hover:border-electric-blue/40 transition-all"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <img
                      src={resolveMediaUrl(ev.posterUrl) || "/assets/aces-team.jpg"}
                      alt={ev.title}
                      onError={(e) => {
                        e.currentTarget.src = "/assets/aces-team.jpg";
                      }}
                      className="w-16 h-20 rounded-xl object-cover border border-white/10 shrink-0 bg-navy-950"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                            isClosed
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-emerald-500/20 text-emerald-300"
                          }`}
                        >
                          {ev.status}
                        </span>
                        {isClosed && (
                          <span className="px-1.5 py-0.5 rounded bg-white/10 text-slate-300 text-[9px] inline-flex items-center gap-0.5">
                            <Lock size={9} /> Locked
                          </span>
                        )}
                        {pendingCount > 0 && !isClosed && (
                          <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-rose-500 text-white">
                            {pendingCount} Pending
                          </span>
                        )}
                      </div>
                      <h4 className="font-bold text-white text-sm line-clamp-2">{ev.title}</h4>
                      <span className="text-[11px] font-mono text-electric-cyan block">
                        {ev.eventCode || "EVT"}
                      </span>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-400 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <Calendar size={12} className="text-slate-500 shrink-0" />
                      <span>{new Date(ev.startDate || ev.eventDate).toLocaleDateString()}</span>
                      <span>•</span>
                      <span className="font-semibold text-white">
                        {ev.registeredCount || 0} / {ev.capacity || "∞"} {ev.isPaid ? "Verified" : "Regs"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <MapPin size={12} className="text-slate-500 shrink-0" />
                      <span className="truncate">{ev.venue}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                    {ev.isPaid || collectedTotal > 0 ? (
                      <span className="px-2 py-0.5 rounded font-bold bg-amber-500/20 text-amber-300">
                        Paid • ₹{((ev.fee || 0) / 100).toFixed(0)}
                        {mode === "past" || isClosed ? ` (₹${collectedTotal.toFixed(0)} Verified)` : ""}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded font-bold bg-emerald-500/20 text-emerald-300">
                        Free Event
                      </span>
                    )}
                    {ev.auditDriveFolderUrl && (
                      <a
                        href={ev.auditDriveFolderUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="px-2 py-0.5 rounded font-bold bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:underline inline-flex items-center gap-1"
                      >
                        <ExternalLink size={9} />
                        <span>Drive Audit</span>
                      </a>
                    )}
                    <span className="text-slate-400 uppercase font-semibold">{ev.category}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-white/10 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedEventForDesk(ev)}
                    className="flex-1 py-2 px-3 rounded-xl bg-electric-blue text-white text-xs font-bold hover:bg-blue-600 transition-colors"
                  >
                    {mode === "past" ? "Inspect Past Record" : "Open Operations Desk"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditEvent(ev)}
                    className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10"
                    title="Edit Event"
                  >
                    <Edit2 size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteEvent(ev._id)}
                    className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30"
                    title="Delete Event Anytime"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default EventsDeskView;
