import { useEffect, useState } from "react";
import { X, CheckCircle, XCircle, ExternalLink, Lock, AlertCircle, HardDrive, Mail } from "lucide-react";
import { api, resolveMediaUrl } from "../../../services/api.js";

export function PaymentInspectModal({
  payment,
  readOnly = false,
  emailStatus = null,
  onClose,
  onDecisionSuccess,
}) {
  const [rejectionReason, setRejectionReason] = useState("");
  const [adminNote, setAdminNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [resolvedSrc, setResolvedSrc] = useState("");
  const [blobSrc, setBlobSrc] = useState("");
  const [imageLoadFailed, setImageLoadFailed] = useState(false);

  const initialCandidate =
    resolveMediaUrl(payment?.receiptUrl || payment?.registrationId?.paymentScreenshotUrl) || "";

  useEffect(() => {
    let cancelled = false;
    let createdObjectUrl = "";

    setImageLoadFailed(false);
    setBlobSrc("");
    setResolvedSrc(initialCandidate);

    if (!initialCandidate && payment?._id) {
      api.payments
        .fetchProtectedScreenshotBlob(payment._id)
        .then((objUrl) => {
          if (cancelled) {
            URL.revokeObjectURL(objUrl);
            return;
          }
          createdObjectUrl = objUrl;
          setBlobSrc(objUrl);
          setResolvedSrc(objUrl);
        })
        .catch(() => {
          if (!cancelled) setImageLoadFailed(true);
        });
    }

    return () => {
      cancelled = true;
      if (createdObjectUrl) URL.revokeObjectURL(createdObjectUrl);
    };
  }, [payment?._id, initialCandidate]);

  if (!payment) return null;

  const studentName =
    payment.registrationId?.fullName ||
    payment.registrationId?.name ||
    payment.userId?.fullName ||
    payment.userId?.name ||
    "Guest Registrant";
  const studentEmail = payment.registrationId?.email || payment.userId?.email || "—";
  const ticketId = payment.registrationId?.ticketId || "—";
  const receiptSrc = blobSrc || resolvedSrc || api.payments.getScreenshotUrl(payment._id);
  const amountRupees = ((payment.amountInPaise || payment.expectedAmount || 0) / 100).toFixed(2);
  const pStatus = payment.verificationStatus || payment.status || "PENDING";
  const verifierName =
    payment.adminDecisionBy || payment.verifiedBy?.fullName || payment.verifiedBy?.name || "";
  const emailAvailable = Boolean(emailStatus?.available);

  const handleImageFallbackError = async () => {
    if (blobSrc || !payment?._id) {
      setImageLoadFailed(true);
      return;
    }
    try {
      const objUrl = await api.payments.fetchProtectedScreenshotBlob(payment._id);
      setBlobSrc(objUrl);
      setResolvedSrc(objUrl);
    } catch {
      setImageLoadFailed(true);
    }
  };

  const handleDecision = async (status, sendEmailFlag = false) => {
    setErrorMsg("");
    if (status === "REJECTED" && !rejectionReason.trim()) {
      setErrorMsg("Please enter a reason for rejecting this payment proof.");
      return;
    }
    try {
      setLoading(true);
      const res = await api.payments.verifyProof(payment._id, {
        status,
        sendEmail: Boolean(sendEmailFlag && emailAvailable),
        rejectionReason: rejectionReason.trim(),
        adminNotes: adminNote.trim(),
      });
      onDecisionSuccess(res);
      onClose();
    } catch (err) {
      setErrorMsg(err.message || "Failed to update payment verification");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/85 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-navy-900 border border-white/20 rounded-2xl sm:rounded-3xl p-4 sm:p-8 space-y-4 sm:space-y-5 my-4 sm:my-8 max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <span>Payment Proof Record</span>
              {readOnly && (
                <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-white/15 text-slate-300 text-[10px] inline-flex items-center gap-1">
                  <Lock size={10} /> Locked (Closed Event)
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-400">
              {readOnly
                ? "Permanent audit payment record for concluded event."
                : "Verify transaction UTR & receipt before approving student entry ticket."}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-xl text-slate-400 hover:text-white">
            <X size={18} />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle size={14} className="shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-navy-950 border border-white/10 space-y-2.5">
            <div>
              <span className="text-slate-400 block text-[10px] uppercase">Participant</span>
              <strong className="text-white text-sm">{studentName}</strong>
              <span className="text-slate-400 block">{studentEmail}</span>
              {payment.registrationId?.phone && (
                <span className="text-slate-400 block">Phone: {payment.registrationId.phone}</span>
              )}
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase">Ticket / Reg ID</span>
              <span className="font-mono text-cyan-300 font-bold">{ticketId}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase">UTR / Transaction ID</span>
              <span className="font-mono text-amber-300 font-bold text-sm">
                {payment.utrNumber || payment.utrReference || "N/A"}
              </span>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-white/10">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">Amount</span>
                <strong className="text-emerald-400 text-base">₹{amountRupees}</strong>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                  pStatus === "VERIFIED"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : pStatus === "REJECTED"
                    ? "bg-rose-500/20 text-rose-300"
                    : "bg-amber-500/20 text-amber-300"
                }`}
              >
                {pStatus}
              </span>
            </div>
            {verifierName && (
              <div className="text-[11px] text-slate-400 pt-1 border-t border-white/10">
                Reviewed by: <strong className="text-slate-200">{verifierName}</strong>
                {payment.verifiedAt && (
                  <span className="block text-[10px]">
                    on {new Date(payment.verifiedAt).toLocaleString()}
                  </span>
                )}
              </div>
            )}
            {payment.driveUrl && (
              <div className="pt-1 border-t border-white/10">
                <a
                  href={payment.driveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-300 hover:underline"
                >
                  <HardDrive size={12} />
                  <span>Permanent Gmail Drive Audit Copy</span>
                  <ExternalLink size={10} />
                </a>
                {payment.driveAccountEmail && (
                  <span className="block text-[10px] text-slate-500 truncate">
                    Stored in: {payment.driveAccountEmail}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="p-3 rounded-2xl bg-navy-950 border border-white/10 flex flex-col items-center justify-center space-y-2">
            <span className="text-[10px] uppercase font-bold text-slate-400 self-start">
              Uploaded Receipt Screenshot
            </span>
            <div className="w-full h-56 rounded-xl overflow-hidden bg-black/50 flex items-center justify-center">
              {imageLoadFailed ? (
                <div className="text-center p-4 space-y-2">
                  <p className="text-xs text-slate-400">Preview unavailable inline.</p>
                  {payment.driveUrl && (
                    <a
                      href={payment.driveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-electric-cyan hover:underline font-bold text-xs"
                    >
                      <span>Open Backup on Google Drive</span>
                      <ExternalLink size={11} />
                    </a>
                  )}
                </div>
              ) : (
                <img
                  src={receiptSrc}
                  alt="Payment Receipt Proof"
                  onError={handleImageFallbackError}
                  className="max-h-full max-w-full object-contain"
                />
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {!imageLoadFailed && (
                <a
                  href={receiptSrc}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] text-electric-cyan hover:underline inline-flex items-center gap-1"
                >
                  <span>Open Receipt</span>
                  <ExternalLink size={11} />
                </a>
              )}
              {payment.driveUrl && (
                <a
                  href={payment.driveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] text-emerald-300 hover:underline inline-flex items-center gap-1 font-semibold"
                >
                  <HardDrive size={11} />
                  <span>Open in Drive</span>
                </a>
              )}
            </div>
          </div>
        </div>

        {!readOnly ? (
          <>
            <div className="space-y-3 text-xs pt-2 border-t border-white/10">
              <div>
                <label className="text-slate-300 font-semibold block mb-1">Admin Note (Optional)</label>
                <input
                  type="text"
                  placeholder="Optional internal note..."
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                />
              </div>

              <div>
                <label className="text-slate-300 font-semibold block mb-1">
                  Rejection Reason (Required only if rejecting)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Invalid UTR number or unclear payment screenshot"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
                />
              </div>
            </div>

            {/* Email Delivery Mode Info Banner */}
            <div
              className={`p-3 rounded-2xl border text-[11px] flex items-start gap-2 ${
                emailAvailable
                  ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-200"
                  : "bg-amber-500/10 border-amber-500/25 text-amber-200"
              }`}
            >
              <Mail size={14} className="shrink-0 mt-0.5" />
              <div>
                {emailAvailable ? (
                  <span>
                    <strong>SMTP Email Ready:</strong> Choose <strong>Verify &amp; Email Pass</strong> or{" "}
                    <strong>Verify Without Email</strong>. Both immediately unlock the participant&apos;s QR Entry Pass.
                  </span>
                ) : (
                  <span>
                    <strong>No-Email Mode Active:</strong> {emailStatus?.userMessage || "SMTP is OFF or port unavailable."}{" "}
                    Email buttons are disabled — click <strong>Verify Without Email</strong> and the participant&apos;s QR pass will unlock right on the event page.
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-white/10">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleDecision("VERIFIED", false)}
                  className="w-full px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/20"
                >
                  <CheckCircle size={14} />
                  <span>{loading ? "Processing..." : "Verify Without Email"}</span>
                </button>

                <button
                  type="button"
                  disabled={loading || !emailAvailable}
                  onClick={() => handleDecision("VERIFIED", true)}
                  title={
                    emailAvailable
                      ? "Verify payment and email QR Entry Pass to participant"
                      : "Disabled: SMTP email is turned OFF or port unavailable"
                  }
                  className={`w-full px-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 border transition-colors ${
                    emailAvailable
                      ? "bg-electric-blue hover:bg-blue-600 text-white border-electric-blue/40 shadow-lg shadow-blue-500/20"
                      : "bg-white/5 text-slate-500 border-white/10 cursor-not-allowed opacity-60"
                  }`}
                >
                  <Mail size={14} />
                  <span>{loading ? "Processing..." : "Verify & Send Email"}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleDecision("REJECTED", false)}
                  className="w-full px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <XCircle size={14} />
                  <span>Reject (No Email)</span>
                </button>

                <button
                  type="button"
                  disabled={loading || !emailAvailable}
                  onClick={() => handleDecision("REJECTED", true)}
                  title={
                    emailAvailable
                      ? "Reject proof and notify participant by email"
                      : "Disabled: SMTP email is turned OFF or port unavailable"
                  }
                  className={`w-full px-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 border transition-colors ${
                    emailAvailable
                      ? "bg-rose-600/25 hover:bg-rose-600/35 text-rose-200 border-rose-500/40"
                      : "bg-white/5 text-slate-500 border-white/10 cursor-not-allowed opacity-60"
                  }`}
                >
                  <Mail size={14} />
                  <span>Reject &amp; Send Email</span>
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex justify-end pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold"
            >
              Close Record
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default PaymentInspectModal;
