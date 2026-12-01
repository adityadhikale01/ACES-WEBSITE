import { useEffect, useState } from "react";
import { Image as ImageIcon, Eye, UploadCloud, RefreshCw, QrCode, X, Trash2, AlertCircle } from "lucide-react";
import { api } from "../../../services/api.js";
import { validateUploadFile, ALLOWED_IMAGE_ACCEPT } from "../../../utils/fileValidation.js";
import { validateEventForm } from "../../../utils/formValidation.js";

export function EventFormModal({
  isOpen,
  editingEventId,
  eventForm,
  setEventForm,
  onClose,
  onSave,
  onDelete,
}) {
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [posterError, setPosterError] = useState("");
  const [uploadingPaymentQr, setUploadingPaymentQr] = useState(false);
  const [paymentQrError, setPaymentQrError] = useState("");
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setFormError("");
      setFieldErrors({});
      setPosterError("");
      setPaymentQrError("");
    }
  }, [isOpen, editingEventId]);

  if (!isOpen) return null;

  const handlePosterUpload = async (file) => {
    const check = validateUploadFile(file, {
      maxSizeMB: 50,
      allowedExtensions: ["jpg", "jpeg", "png", "webp"],
      label: "Event poster",
    });
    if (!check.valid) {
      setPosterError(check.error);
      return;
    }

    try {
      setUploadingPoster(true);
      setPosterError("");
      const formData = new FormData();
      formData.append("poster", file);
      const res = await api.events.uploadPoster(formData);
      if (res.success && (res.posterUrl || res.url)) {
        const url = res.posterUrl || res.url;
        setEventForm((prev) => ({ ...prev, posterUrl: url }));
      }
    } catch (err) {
      setPosterError(err.message || "Failed to upload poster");
    } finally {
      setUploadingPoster(false);
    }
  };

  const handlePaymentQrUpload = async (file) => {
    const check = validateUploadFile(file, {
      maxSizeMB: 20,
      allowedExtensions: ["jpg", "jpeg", "png", "webp"],
      label: "Payment QR code",
    });
    if (!check.valid) {
      setPaymentQrError(check.error);
      return;
    }

    try {
      setUploadingPaymentQr(true);
      setPaymentQrError("");
      const formData = new FormData();
      formData.append("qr", file);
      const res = await api.events.uploadPaymentQr(formData);
      if (res.success && (res.paymentQrUrl || res.url)) {
        const url = res.paymentQrUrl || res.url;
        setEventForm((prev) => ({ ...prev, paymentQrUrl: url, upiQrCodeUrl: url }));
      }
    } catch (err) {
      setPaymentQrError(err.message || "Failed to upload payment QR");
    } finally {
      setUploadingPaymentQr(false);
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    setFieldErrors({});

    const check = validateEventForm(eventForm);
    if (!check.valid) {
      setFieldErrors(check.errors);
      setFormError(check.message);
      return;
    }

    try {
      setSaving(true);
      await onSave(e);
    } catch (err) {
      setFormError(err.message || "Failed to save event. Please verify all inputs.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-3xl bg-navy-900 border border-white/15 rounded-2xl sm:rounded-3xl p-4 sm:p-8 space-y-4 sm:space-y-6 my-4 sm:my-8 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h3 className="text-base font-bold text-white">
              {editingEventId ? "Edit Event Details" : "Create New Departmental Event"}
            </h3>
            <p className="text-xs text-slate-400">
              Configure schedule, A4 poster flyer, WhatsApp group, and optional paid UPI QR.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-white">
            <X size={18} />
          </button>
        </div>

        {formError && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleFormSubmit} noValidate className="space-y-4 text-xs">
          {/* A4 Poster Upload */}
          <div className="p-4 rounded-2xl bg-navy-950 border border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ImageIcon size={16} className="text-electric-cyan" />
                <span className="font-bold text-white text-xs">Official Event Poster (A4 Portrait)</span>
              </div>
              {eventForm.posterUrl && (
                <a
                  href={eventForm.posterUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] text-electric-cyan hover:underline inline-flex items-center gap-1 font-semibold"
                >
                  <Eye size={12} />
                  <span>Full Size</span>
                </a>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div className="relative w-28 aspect-[1/1.414] rounded-xl overflow-hidden bg-navy-900 border-2 border-dashed border-white/20 flex-shrink-0 flex items-center justify-center group shadow-lg">
                {eventForm.posterUrl ? (
                  <>
                    <img src={eventForm.posterUrl} alt="Event Poster" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setEventForm({ ...eventForm, posterUrl: "" })}
                      className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-rose-600/90 text-white text-[9px] font-bold opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      Clear
                    </button>
                  </>
                ) : (
                  <UploadCloud size={22} className="text-slate-500" />
                )}
              </div>

              <div className="flex-1 w-full space-y-2">
                <label className="cursor-pointer block border-2 border-dashed border-white/15 hover:border-electric-cyan/50 bg-navy-900/50 hover:bg-navy-900 rounded-xl p-4 text-center transition-all space-y-1">
                  <input
                    type="file"
                    accept={ALLOWED_IMAGE_ACCEPT}
                    className="hidden"
                    disabled={uploadingPoster}
                    onChange={(e) => {
                      if (e.target.files?.[0]) handlePosterUpload(e.target.files[0]);
                      e.target.value = "";
                    }}
                  />
                  {uploadingPoster ? (
                    <span className="inline-flex items-center gap-2 text-electric-cyan font-bold">
                      <RefreshCw size={14} className="animate-spin" /> Uploading A4 poster...
                    </span>
                  ) : (
                    <>
                      <span className="font-semibold text-white block">
                        {eventForm.posterUrl ? "Click to Replace Poster Image" : "Click to Upload A4 Poster Image"}
                      </span>
                      <span className="text-[10px] text-electric-cyan/90 font-semibold block">
                        Allowed formats: JPG, JPEG, PNG, WEBP • Max size: 50 MB • Ratio 1:1.41
                      </span>
                    </>
                  )}
                </label>
                {posterError && (
                  <p className="text-rose-400 text-[11px] flex items-center gap-1 font-semibold">
                    <AlertCircle size={12} /> {posterError}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="font-semibold text-slate-300 block mb-1">Event Title *</label>
              <input
                type="text"
                required
                placeholder="e.g. CodeRush 2027 National Hackathon"
                value={eventForm.title}
                onChange={(e) => {
                  setEventForm({ ...eventForm, title: e.target.value });
                  if (fieldErrors.title) setFieldErrors({ ...fieldErrors, title: "" });
                }}
                className={`w-full px-3 py-2 bg-navy-950 border rounded-xl text-white ${
                  fieldErrors.title ? "border-rose-500" : "border-white/10"
                }`}
              />
              {fieldErrors.title && <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.title}</p>}
            </div>

            <div>
              <label className="font-semibold text-slate-300 block mb-1">Custom Event Code</label>
              <input
                type="text"
                placeholder="e.g. CODEQUEST"
                value={eventForm.eventCode}
                onChange={(e) => setEventForm({ ...eventForm, eventCode: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white font-mono uppercase"
              />
              {(() => {
                const raw = (eventForm.eventCode || eventForm.slug || eventForm.title || "EVT")
                  .toUpperCase()
                  .replace(/^ACES[-_]+/i, "")
                  .replace(/[^A-Z0-9]/g, "")
                  .slice(0, 16) || "EVT";
                return (
                  <span className="text-[10px] text-electric-cyan font-mono block mt-1">
                    Serial Pass Format: ACES-{raw}01, {raw}02, {raw}03...
                  </span>
                );
              })()}
            </div>

            <div>
              <label className="font-semibold text-slate-300 block mb-1">Category</label>
              <select
                value={eventForm.category}
                onChange={(e) => setEventForm({ ...eventForm, category: e.target.value })}
                className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
              >
                <option value="FLAGSHIP">Flagship</option>
                <option value="WORKSHOP">Workshop</option>
                <option value="CODING">Coding / DSA</option>
                <option value="DEVELOPMENT">Development</option>
                <option value="CHALLENGE">Challenge</option>
                <option value="COMMUNITY">Community</option>
              </select>
            </div>

            <div>
              <label className="font-semibold text-slate-300 block mb-1">Event Status</label>
              <select
                value={eventForm.status}
                onChange={(e) => setEventForm({ ...eventForm, status: e.target.value })}
                className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
              >
                <option value="PUBLISHED">PUBLISHED (Live Open)</option>
                <option value="DRAFT">DRAFT (Hidden)</option>
                <option value="CLOSED">CLOSED (Registration & Attendance Locked)</option>
                <option value="COMPLETED">COMPLETED (Past Event Locked)</option>
              </select>
            </div>

            <div>
              <label className="font-semibold text-slate-300 block mb-1">Event Start Date & Time *</label>
              <input
                type="datetime-local"
                required
                value={eventForm.startDate}
                onChange={(e) => {
                  setEventForm({ ...eventForm, startDate: e.target.value });
                  if (fieldErrors.startDate) setFieldErrors({ ...fieldErrors, startDate: "" });
                }}
                className={`w-full px-3 py-2 bg-navy-950 border rounded-xl text-white ${
                  fieldErrors.startDate ? "border-rose-500" : "border-white/10"
                }`}
              />
              {fieldErrors.startDate && <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.startDate}</p>}
            </div>

            <div>
              <label className="font-semibold text-slate-300 block mb-1">Registration Deadline (Optional)</label>
              <input
                type="datetime-local"
                value={eventForm.registrationDeadline}
                onChange={(e) => {
                  setEventForm({ ...eventForm, registrationDeadline: e.target.value });
                  if (fieldErrors.registrationDeadline) {
                    setFieldErrors({ ...fieldErrors, registrationDeadline: "" });
                  }
                }}
                className={`w-full px-3 py-2 bg-navy-950 border rounded-xl text-white ${
                  fieldErrors.registrationDeadline ? "border-rose-500" : "border-white/10"
                }`}
              />
              {fieldErrors.registrationDeadline && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.registrationDeadline}</p>
              )}
            </div>

            <div>
              <label className="font-semibold text-slate-300 block mb-1">Time Display String</label>
              <input
                type="text"
                placeholder="e.g. 10:00 AM - 4:00 PM"
                value={eventForm.timeString}
                onChange={(e) => setEventForm({ ...eventForm, timeString: e.target.value })}
                className="w-full px-3 py-2 bg-navy-950 border border-white/10 rounded-xl text-white"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-300 block mb-1">Capacity (Max Seats)</label>
              <input
                type="number"
                min="1"
                placeholder="Blank = Unlimited"
                value={eventForm.capacity ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  setEventForm({ ...eventForm, capacity: val === "" ? "" : Number(val) });
                  if (fieldErrors.capacity) setFieldErrors({ ...fieldErrors, capacity: "" });
                }}
                className={`w-full px-3 py-2 bg-navy-950 border rounded-xl text-white ${
                  fieldErrors.capacity ? "border-rose-500" : "border-white/10"
                }`}
              />
              {fieldErrors.capacity && <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.capacity}</p>}
            </div>

            <div>
              <label className="font-semibold text-slate-300 block mb-1">Venue / Hall *</label>
              <input
                type="text"
                required
                value={eventForm.venue}
                onChange={(e) => {
                  setEventForm({ ...eventForm, venue: e.target.value });
                  if (fieldErrors.venue) setFieldErrors({ ...fieldErrors, venue: "" });
                }}
                className={`w-full px-3 py-2 bg-navy-950 border rounded-xl text-white ${
                  fieldErrors.venue ? "border-rose-500" : "border-white/10"
                }`}
              />
              {fieldErrors.venue && <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.venue}</p>}
            </div>

            <div className="sm:col-span-2">
              <label className="font-semibold text-slate-300 block mb-1">Official WhatsApp Group Invite Link</label>
              <input
                type="url"
                placeholder="https://chat.whatsapp.com/..."
                value={eventForm.whatsappGroupUrl}
                onChange={(e) => {
                  setEventForm({ ...eventForm, whatsappGroupUrl: e.target.value });
                  if (fieldErrors.whatsappGroupUrl) setFieldErrors({ ...fieldErrors, whatsappGroupUrl: "" });
                }}
                className={`w-full px-3 py-2 bg-navy-950 border rounded-xl text-emerald-300 font-mono ${
                  fieldErrors.whatsappGroupUrl ? "border-rose-500" : "border-white/10"
                }`}
              />
              {fieldErrors.whatsappGroupUrl && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.whatsappGroupUrl}</p>
              )}
            </div>

            {/* Group Event Toggle */}
            <div className="sm:col-span-2 flex flex-wrap items-center gap-4 p-3 rounded-xl bg-navy-950 border border-white/10">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={eventForm.isGroupEvent}
                  onChange={(e) => setEventForm({ ...eventForm, isGroupEvent: e.target.checked })}
                  className="rounded bg-navy-900 border-white/10"
                />
                <span className="font-semibold text-white">Team / Group Registration Event</span>
              </label>
              {eventForm.isGroupEvent && (
                <div className="flex items-center gap-2">
                  <span className="text-slate-400">Max Team Size:</span>
                  <input
                    type="number"
                    min="2"
                    max="15"
                    value={eventForm.maxGroupSize}
                    onChange={(e) => setEventForm({ ...eventForm, maxGroupSize: Number(e.target.value) })}
                    className="w-20 px-2 py-1 bg-navy-900 border border-white/10 rounded text-white font-bold"
                  />
                </div>
              )}
            </div>

            {/* Paid Event & QR Code Config */}
            <div className="sm:col-span-2 space-y-3 py-3 border-y border-white/10">
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={eventForm.isPaid}
                    onChange={(e) => setEventForm({ ...eventForm, isPaid: e.target.checked })}
                    className="rounded bg-navy-950 border-white/10 text-electric-blue"
                  />
                  <span className="font-semibold text-white">Paid Event (Requires UPI Payment Proof)</span>
                </label>

                {eventForm.isPaid && (
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">Fee (₹):</span>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      value={eventForm.feeInRupees}
                      onChange={(e) => setEventForm({ ...eventForm, feeInRupees: Number(e.target.value) })}
                      className="w-24 px-2 py-1 bg-navy-950 border border-white/10 rounded text-white font-bold"
                    />
                  </div>
                )}
              </div>

              {eventForm.isPaid && (
                <div className="p-4 rounded-2xl bg-navy-950/80 border border-white/10 space-y-3">
                  <div className="flex items-center gap-2">
                    <QrCode size={15} className="text-amber-400" />
                    <span className="font-bold text-white text-xs">Official Payment UPI QR Code</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                    <div className="relative w-28 h-28 mx-auto sm:mx-0 rounded-xl overflow-hidden bg-white p-2 border border-white/20 flex items-center justify-center group shadow-md">
                      {eventForm.paymentQrUrl ? (
                        <>
                          <img src={eventForm.paymentQrUrl} alt="Payment QR" className="w-full h-full object-contain" />
                          <button
                            type="button"
                            onClick={() => setEventForm({ ...eventForm, paymentQrUrl: "", upiQrCodeUrl: "" })}
                            className="absolute bottom-1 px-2 py-0.5 rounded bg-rose-600 text-white text-[9px] font-bold opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            Remove
                          </button>
                        </>
                      ) : (
                        <div className="text-center text-slate-400">
                          <QrCode size={24} className="mx-auto mb-1" />
                          <span className="text-[9px] block font-medium">No QR set</span>
                        </div>
                      )}
                    </div>

                    <div className="sm:col-span-2 space-y-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          Official ACES UPI ID (VPA):
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. aces.kbtcoe@upi"
                          value={eventForm.paymentUpiId}
                          onChange={(e) => setEventForm({ ...eventForm, paymentUpiId: e.target.value })}
                          className="w-full px-3 py-1.5 bg-navy-900 border border-white/15 rounded-xl text-white text-xs font-mono"
                        />
                      </div>

                      <label className="cursor-pointer block border border-dashed border-white/20 hover:border-amber-400/50 bg-navy-900/50 rounded-xl p-2.5 text-center space-y-0.5">
                        <input
                          type="file"
                          accept={ALLOWED_IMAGE_ACCEPT}
                          className="hidden"
                          disabled={uploadingPaymentQr}
                          onChange={(e) => {
                            if (e.target.files?.[0]) handlePaymentQrUpload(e.target.files[0]);
                            e.target.value = "";
                          }}
                        />
                        {uploadingPaymentQr ? (
                          <span className="text-amber-300 font-bold text-[11px] inline-flex items-center gap-1.5">
                            <RefreshCw size={12} className="animate-spin" /> Uploading QR...
                          </span>
                        ) : (
                          <>
                            <span className="text-white font-semibold text-[11px] inline-flex items-center gap-1.5">
                              <UploadCloud size={13} className="text-amber-400" />{" "}
                              {eventForm.paymentQrUrl ? "Replace UPI Payment QR Image" : "Upload UPI Payment QR Image"}
                            </span>
                            <span className="block text-[10px] text-amber-300/90 font-semibold">
                              Allowed formats: JPG, JPEG, PNG, WEBP • Max size: 20 MB
                            </span>
                          </>
                        )}
                      </label>
                      {paymentQrError && (
                        <p className="text-[11px] text-rose-400 font-semibold flex items-center gap-1">
                          <AlertCircle size={12} /> {paymentQrError}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="font-semibold text-slate-300 block mb-1">
                Description * <span className="text-slate-500 font-normal">(min 5 characters)</span>
              </label>
              <textarea
                rows={3}
                required
                placeholder="Describe event agenda, eligibility, rules, and outcomes..."
                value={eventForm.description}
                onChange={(e) => {
                  setEventForm({ ...eventForm, description: e.target.value });
                  if (fieldErrors.description) setFieldErrors({ ...fieldErrors, description: "" });
                }}
                className={`w-full px-3 py-2 bg-navy-950 border rounded-xl text-white ${
                  fieldErrors.description ? "border-rose-500" : "border-white/10"
                }`}
              />
              {fieldErrors.description && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.description}</p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-white/10">
            {editingEventId ? (
              <button
                type="button"
                onClick={() => onDelete(editingEventId)}
                className="px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-bold hover:bg-rose-500/20 flex items-center gap-1.5"
              >
                <Trash2 size={13} />
                <span>Delete Event</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-white/5 text-slate-300 hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-electric-blue text-white font-bold hover:bg-blue-600 shadow-md shadow-blue-500/20"
              >
                {saving ? "Saving..." : editingEventId ? "Save Changes" : "Create Event"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export default EventFormModal;
