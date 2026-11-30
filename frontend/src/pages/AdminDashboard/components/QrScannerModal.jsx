import { useEffect, useRef, useState } from "react";
import {
  QrCode,
  Camera,
  FolderUp,
  X,
  RefreshCw,
  Check,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  CreditCard,
  ShieldAlert,
  ShieldCheck,
  Eye,
} from "lucide-react";
import { Html5Qrcode } from "html5-qrcode";
import { api } from "../../../services/api.js";
import { validateUploadFile, ALLOWED_IMAGE_ACCEPT } from "../../../utils/fileValidation.js";

export function QrScannerModal({
  isOpen,
  onClose,
  events,
  payments = [],
  initialEventId = "ALL",
  onCheckInSuccess,
  onInspectPayment,
}) {
  const [scannerMode, setScannerMode] = useState("camera"); // "camera" | "file" | "manual"
  const [scanningEventId, setScanningEventId] = useState(initialEventId);
  const [scanFeedback, setScanFeedback] = useState(null);
  const [manualTicketCode, setManualTicketCode] = useState("");
  const [scanLoading, setScanLoading] = useState(false);
  const [scanningFile, setScanningFile] = useState(false);
  const [sessionCheckIns, setSessionCheckIns] = useState([]);
  const [cameraFacing, setCameraFacing] = useState("environment");

  const qrScannerRef = useRef(null);
  const isScanningRef = useRef(false);

  useEffect(() => {
    setScanningEventId(initialEventId || "ALL");
  }, [initialEventId, isOpen]);

  const playBeep = (type = "success") => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      if (type === "success") {
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.25, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
        osc.start();
        osc.stop(ctx.currentTime + 0.25);
      } else if (type === "warning") {
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        osc.frequency.setValueAtTime(330, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.25, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
      } else if (type === "alert") {
        // Double unmistakable alert chime for unverified / rejected payment scans
        osc.frequency.setValueAtTime(620, ctx.currentTime);
        osc.frequency.setValueAtTime(300, ctx.currentTime + 0.14);
        osc.frequency.setValueAtTime(620, ctx.currentTime + 0.28);
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.45);
        osc.start();
        osc.stop(ctx.currentTime + 0.45);
      } else {
        osc.frequency.setValueAtTime(220, ctx.currentTime);
        gain.gain.setValueAtTime(0.25, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
      }
    } catch {}
  };

  const handleScanTicket = async (ticketCode) => {
    const raw = (ticketCode || "").trim();
    if (!raw) return;

    try {
      setScanLoading(true);
      const res = await api.registrations.scanCheckIn({
        qrData: raw,
        eventId: scanningEventId !== "ALL" ? scanningEventId : undefined,
      });

      if (res.success) {
        if (res.newlyCheckedIn) {
          playBeep("success");
          setScanFeedback({
            type: "success",
            message: res.message || "Check-in confirmed!",
            attendee: res.registration,
            eventTitle: res.eventTitle,
            paymentCheck: res.paymentCheck || null,
            paymentAlert: Boolean(res.paymentAlert),
          });
          setSessionCheckIns((prev) => [
            {
              id: res.registration._id,
              ticketId: res.registration.ticketId,
              name: res.registration.fullName || res.registration.name,
              prn: res.registration.prn || res.registration.prnOrRoll,
              eventTitle: res.eventTitle,
              paymentStatusLabel: res.paymentCheck?.paymentStatusLabel || res.registration.paymentStatus || "OK",
              isPaidEvent: Boolean(res.paymentCheck?.isPaidEvent),
              paymentVerified: res.paymentCheck?.paymentVerified !== false,
              time: new Date().toLocaleTimeString(),
            },
            ...prev,
          ]);
          setManualTicketCode("");
          if (onCheckInSuccess) onCheckInSuccess();
        } else if (res.alreadyCheckedIn) {
          playBeep("warning");
          setScanFeedback({
            type: "warning",
            message: res.message || "Already checked in!",
            attendee: res.registration,
            eventTitle: res.eventTitle,
            checkedInAt: res.checkedInAt,
            paymentCheck: res.paymentCheck || null,
            paymentAlert: Boolean(res.paymentAlert),
          });
          setManualTicketCode("");
        }
      }
    } catch (err) {
      playBeep(err.paymentAlert ? "alert" : "error");
      setScanFeedback({
        type: "error",
        message: err.message || "Registration not found for scanned ticket code.",
        code: raw,
        attendee: err.registration || null,
        eventTitle: err.eventTitle || "",
        paymentCheck: err.paymentCheck || null,
        paymentAlert: Boolean(err.paymentAlert),
      });
    } finally {
      setScanLoading(false);
    }
  };

  const handleQrFileUpload = async (file) => {
    const check = validateUploadFile(file, {
      maxSizeMB: 20,
      allowedExtensions: ["jpg", "jpeg", "png", "webp"],
      label: "QR image",
    });
    if (!check.valid) {
      playBeep("error");
      setScanFeedback({ type: "error", message: check.error });
      return;
    }

    try {
      setScanningFile(true);
      setScanFeedback(null);
      const scanner = new Html5Qrcode("qr-file-detector-hidden");
      const decodedText = await scanner.scanFile(file, true);
      try {
        await scanner.clear();
      } catch {}
      if (decodedText) {
        handleScanTicket(decodedText);
      }
    } catch {
      playBeep("error");
      setScanFeedback({
        type: "error",
        message:
          "No readable QR code found in this image. Ensure the QR is sharp or enter Ticket ID manually.",
      });
    } finally {
      setScanningFile(false);
    }
  };

  useEffect(() => {
    let activeScanner = null;
    let isCancelled = false;

    if (isOpen && scannerMode === "camera") {
      const timer = setTimeout(async () => {
        try {
          const scannerElement = document.getElementById("qr-scanner-viewport");
          if (!scannerElement || isCancelled) return;

          activeScanner = new Html5Qrcode("qr-scanner-viewport");
          qrScannerRef.current = activeScanner;

          const config = {
            fps: 10,
            qrbox: { width: 240, height: 240 },
            aspectRatio: 1.0,
          };

          let lastScannedText = "";
          let lastScannedTime = 0;

          const onScanSuccess = (decodedText) => {
            const nowTime = Date.now();
            if (decodedText === lastScannedText && nowTime - lastScannedTime < 2500) {
              return;
            }
            lastScannedText = decodedText;
            lastScannedTime = nowTime;
            handleScanTicket(decodedText);
          };

          const cameras = await Html5Qrcode.getCameras().catch(() => []);
          let cameraConfig = { facingMode: cameraFacing };

          if (cameras && cameras.length > 0) {
            if (cameraFacing === "environment") {
              const backCam = cameras.find((c) => /back|rear|environment/i.test(c.label));
              cameraConfig = backCam ? backCam.id : cameras[cameras.length - 1].id;
            } else {
              const frontCam = cameras.find((c) => /front|user|selfie/i.test(c.label));
              cameraConfig = frontCam ? frontCam.id : cameras[0].id;
            }
          }

          try {
            await activeScanner.start(cameraConfig, config, onScanSuccess, () => {});
            isScanningRef.current = true;
          } catch {
            await activeScanner.start(
              cameras && cameras.length > 0 ? cameras[0].id : { facingMode: "user" },
              config,
              onScanSuccess,
              () => {}
            );
            isScanningRef.current = true;
          }
        } catch {
          if (!isCancelled) {
            setScanFeedback({
              type: "error",
              message:
                "Camera unavailable or permission blocked. Use Upload QR Screenshot or Manual ID mode.",
            });
          }
        }
      }, 300);

      return () => {
        isCancelled = true;
        clearTimeout(timer);
        if (qrScannerRef.current && isScanningRef.current) {
          qrScannerRef.current
            .stop()
            .then(() => {
              try {
                qrScannerRef.current?.clear();
              } catch {}
              isScanningRef.current = false;
            })
            .catch(() => {
              isScanningRef.current = false;
            });
        }
      };
    }
  }, [isOpen, scannerMode, cameraFacing]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-xl bg-navy-900 border border-white/20 rounded-2xl sm:rounded-3xl p-4 sm:p-7 space-y-4 sm:space-y-5 my-4 sm:my-8 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30 shadow-md">
              <QrCode size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <span>Event Attendance QR Scanner</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300">
                  Live Desk
                </span>
              </h3>
              <p className="text-[11px] text-slate-400">
                Scan participant email QR pass via camera, screenshot upload, or manual ID.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setScanFeedback(null);
              onClose();
            }}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Event Filter & Mode Switcher */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-navy-950 p-3 rounded-2xl border border-white/10">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-400">Target Event:</span>
            <select
              value={scanningEventId}
              onChange={(e) => setScanningEventId(e.target.value)}
              className="px-2.5 py-1.5 bg-navy-900 border border-white/15 rounded-xl text-xs text-white font-medium focus:outline-none focus:border-electric-blue max-w-[200px]"
            >
              <option value="ALL">Any / All Events</option>
              {events.map((ev) => (
                <option key={ev._id} value={ev._id}>
                  {ev.title} ({ev.eventCode || "EVT"})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 bg-navy-900 p-1 rounded-xl border border-white/10">
            <button
              type="button"
              onClick={() => {
                setScannerMode("camera");
                setScanFeedback(null);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                scannerMode === "camera"
                  ? "bg-emerald-500 text-black shadow-md shadow-emerald-500/20"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Camera size={13} />
              <span>Camera</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setScannerMode("file");
                setScanFeedback(null);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                scannerMode === "file"
                  ? "bg-amber-400 text-black shadow-md shadow-amber-400/20"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <FolderUp size={13} />
              <span>Upload QR</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setScannerMode("manual");
                setScanFeedback(null);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                scannerMode === "manual"
                  ? "bg-electric-blue text-white shadow-md shadow-blue-500/20"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <span>Manual ID</span>
            </button>
          </div>
        </div>

        <div id="qr-file-detector-hidden" className="hidden" />

        {/* File Mode */}
        {scannerMode === "file" && (
          <div className="space-y-3 p-4 rounded-2xl bg-navy-950 border border-white/10">
            <label className="cursor-pointer block border-2 border-dashed border-white/20 hover:border-amber-400/50 bg-navy-900/40 hover:bg-navy-900 rounded-2xl p-6 text-center transition-all">
              <input
                type="file"
                accept={ALLOWED_IMAGE_ACCEPT}
                className="hidden"
                disabled={scanningFile}
                onChange={(e) => {
                  if (e.target.files?.[0]) handleQrFileUpload(e.target.files[0]);
                  e.target.value = "";
                }}
              />
              {scanningFile ? (
                <div className="flex flex-col items-center gap-2 text-amber-300">
                  <RefreshCw size={24} className="animate-spin" />
                  <span className="text-xs font-bold">Decoding QR pass from screenshot...</span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <div className="w-12 h-12 rounded-2xl bg-amber-400/10 text-amber-400 flex items-center justify-center border border-amber-400/20">
                    <FolderUp size={24} />
                  </div>
                  <div className="space-y-1">
                    <strong className="text-white text-xs block">
                      Choose QR Image / Ticket Screenshot
                    </strong>
                    <span className="text-[11px] text-slate-400 block">
                      Upload a photo or email ticket pass screenshot to decode immediately
                    </span>
                    <span className="text-[10px] text-amber-300 font-semibold block">
                      Allowed formats: JPG, JPEG, PNG, WEBP • Max size: 20 MB
                    </span>
                  </div>
                </div>
              )}
            </label>
          </div>
        )}

        {/* Camera Mode */}
        {scannerMode === "camera" && (
          <div className="space-y-3">
            <div className="relative mx-auto w-full max-w-sm aspect-square rounded-2xl overflow-hidden bg-black border-2 border-emerald-500/40 shadow-inner flex flex-col items-center justify-center">
              <div id="qr-scanner-viewport" className="w-full h-full" />
              <div className="absolute inset-x-8 top-1/2 h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_12px_#34d399] animate-pulse pointer-events-none" />
              <button
                type="button"
                onClick={() =>
                  setCameraFacing((prev) => (prev === "environment" ? "user" : "environment"))
                }
                className="absolute bottom-3 right-3 p-2 rounded-xl bg-black/60 hover:bg-black text-white text-xs border border-white/20 backdrop-blur-md shadow-md flex items-center gap-1"
              >
                <RefreshCw size={12} />
                <span className="text-[10px] font-bold">Flip Camera</span>
              </button>
            </div>
            <p className="text-center text-[11px] text-slate-400">
              Hold participant's ticket QR code in front of the camera lens.
            </p>
          </div>
        )}

        {/* Manual Mode */}
        {scannerMode === "manual" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (manualTicketCode.trim()) handleScanTicket(manualTicketCode);
            }}
            className="space-y-3 p-4 rounded-2xl bg-navy-950 border border-white/10"
          >
            <label className="text-xs font-semibold text-slate-300 block">
              Enter Ticket Pass ID, PRN, or Student Email:
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="e.g. ACES-FLAGSHIP-XXXX or student email"
                value={manualTicketCode}
                onChange={(e) => setManualTicketCode(e.target.value)}
                className="flex-1 px-3 py-2 bg-navy-900 border border-white/15 rounded-xl text-white font-mono text-xs focus:outline-none focus:border-electric-blue"
              />
              <button
                type="submit"
                disabled={scanLoading || !manualTicketCode.trim()}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs shadow-md disabled:opacity-50 transition-all flex items-center gap-1.5"
              >
                {scanLoading ? <RefreshCw size={13} className="animate-spin" /> : <Check size={14} />}
                <span>Check In</span>
              </button>
            </div>
          </form>
        )}

        {/* Scan Feedback Banner with Live Payment Verification Status & Alert */}
        {scanFeedback && (
          <div
            className={`p-4 rounded-2xl border transition-all space-y-3 ${
              scanFeedback.paymentAlert
                ? "bg-rose-950/85 border-2 border-rose-500 text-rose-100 shadow-lg shadow-rose-500/20"
                : scanFeedback.type === "success"
                ? "bg-emerald-950/60 border-emerald-500/50 text-emerald-200"
                : scanFeedback.type === "warning"
                ? "bg-amber-950/60 border-amber-500/50 text-amber-200"
                : "bg-rose-950/60 border-rose-500/50 text-rose-200"
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex-shrink-0">
                {scanFeedback.paymentAlert ? (
                  <ShieldAlert size={22} className="text-rose-400 animate-pulse" />
                ) : scanFeedback.type === "success" ? (
                  <CheckCircle2 size={20} className="text-emerald-400" />
                ) : scanFeedback.type === "warning" ? (
                  <AlertTriangle size={20} className="text-amber-400" />
                ) : (
                  <XCircle size={20} className="text-rose-400" />
                )}
              </div>
              <div className="flex-1 space-y-2 text-xs min-w-0">
                <div className="font-bold text-sm text-white break-words">{scanFeedback.message}</div>

                {/* Live Payment Verification Status Pill */}
                {scanFeedback.paymentCheck && (
                  <div
                    className={`p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                      scanFeedback.paymentCheck.paymentVerified
                        ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-200"
                        : "bg-rose-500/20 border-rose-500/50 text-rose-100"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-extrabold text-[11px] uppercase">
                      {scanFeedback.paymentCheck.paymentVerified ? (
                        <ShieldCheck size={14} className="text-emerald-400 shrink-0" />
                      ) : (
                        <CreditCard size={14} className="text-rose-300 shrink-0" />
                      )}
                      <span>
                        {scanFeedback.paymentCheck.paymentVerified
                          ? `OK: ${scanFeedback.paymentCheck.paymentStatusLabel}`
                          : `PAYMENT ALERT: ${scanFeedback.paymentCheck.paymentStatusLabel}`}
                      </span>
                    </div>

                    {scanFeedback.paymentCheck.isPaidEvent && (
                      <div className="text-[11px] font-mono text-white flex flex-wrap items-center gap-2">
                        <span>₹{scanFeedback.paymentCheck.amountRupees}</span>
                        {scanFeedback.paymentCheck.utrReference && (
                          <span className="text-cyan-300">
                            UTR: {scanFeedback.paymentCheck.utrReference}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {scanFeedback.attendee && (
                  <div className="space-y-1 pt-1.5 border-t border-white/10">
                    <div>
                      Participant:{" "}
                      <strong className="text-white">
                        {scanFeedback.attendee.fullName || scanFeedback.attendee.name}
                      </strong>{" "}
                      {scanFeedback.attendee.prn && (
                        <span className="font-mono text-slate-300">({scanFeedback.attendee.prn})</span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-300 flex flex-wrap gap-x-2">
                      <span>
                        Ticket:{" "}
                        <span className="font-mono text-cyan-300 font-bold">
                          {scanFeedback.attendee.ticketId}
                        </span>
                      </span>
                      {scanFeedback.eventTitle && <span>• {scanFeedback.eventTitle}</span>}
                    </div>
                    {scanFeedback.attendee.email && (
                      <div className="text-[11px] text-slate-400 truncate">
                        {scanFeedback.attendee.email}
                        {scanFeedback.attendee.phone ? ` • ${scanFeedback.attendee.phone}` : ""}
                      </div>
                    )}
                  </div>
                )}

                {/* Quick Admin Action if Payment Needs Verification */}
                {scanFeedback.paymentAlert &&
                  onInspectPayment &&
                  (() => {
                    const matchedPay = payments.find(
                      (p) =>
                        (scanFeedback.paymentCheck?.paymentSubmissionId &&
                          p._id === scanFeedback.paymentCheck.paymentSubmissionId) ||
                        p.registrationId?._id === scanFeedback.attendee?._id ||
                        p.registrationId === scanFeedback.attendee?._id
                    );
                    if (!matchedPay) return null;
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onInspectPayment(matchedPay);
                        }}
                        className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-bold text-[11px] transition-colors"
                      >
                        <Eye size={13} />
                        <span>Inspect &amp; Verify Payment Now</span>
                      </button>
                    );
                  })()}
              </div>
            </div>
          </div>
        )}

        {/* Session Log */}
        {sessionCheckIns.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
              <span>Session Check-ins ({sessionCheckIns.length})</span>
              <button
                type="button"
                onClick={() => setSessionCheckIns([])}
                className="text-[10px] text-slate-400 hover:text-rose-300 font-normal"
              >
                Clear Log
              </button>
            </div>
            <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1 text-xs">
              {sessionCheckIns.map((item, idx) => (
                <div
                  key={idx}
                  className="p-2 rounded-xl bg-navy-950 border border-white/5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-white truncate">{item.name}</span>
                    <span className="font-mono text-slate-400 text-[10px] ml-2">{item.ticketId}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[9px] font-bold uppercase">
                      {item.isPaidEvent ? "PAID OK" : "FREE OK"}
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400 font-semibold">{item.time}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={() => {
              setScanFeedback(null);
              onClose();
            }}
            className="px-5 py-2 rounded-xl bg-white/10 text-white font-bold hover:bg-white/15 text-xs"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

export default QrScannerModal;
