import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Calendar,
  Clock,
  MapPin,
  Users,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Share2,
  Sparkles,
  X,
  CreditCard,
  QrCode,
  Info,
  Copy,
  Check,
  ExternalLink,
  Plus,
  Trash2,
  UploadCloud,
  FileCheck,
  RefreshCw,
  Download,
  KeyRound,
} from 'lucide-react';
import { FaWhatsapp } from 'react-icons/fa';
import { api, resolveMediaUrl } from '../../services/api.js';
import { useAuth } from '../../auth/authContext.jsx';
import { validateUploadFile, ALLOWED_IMAGE_ACCEPT } from '../../utils/fileValidation.js';
import { isValidEmail, isValidPhone } from '../../utils/formValidation.js';
import {
  getDeviceRegistration,
  saveDeviceRegistration,
  clearDeviceRegistration,
  formatCacheExpiryDate,
} from '../../utils/registrationCache.js';

export const EventDetailPage = () => {
  const { slug } = useParams();
  const [event, setEvent] = useState(null);
  const [isRegistered, setIsRegistered] = useState(false);
  const [registrationData, setRegistrationData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // 3-Step Registration Wizard state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [regStep, setRegStep] = useState(1); // 1: Info, 2: Payment, 3: Confirmation/WhatsApp

  // Step 1: Info fields (Pre-filled if logged in, editable for guests)
  const { user, isAuthenticated } = useAuth();
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [collegeInput, setCollegeInput] = useState("MVPS's K.B.T. College of Engineering, Nashik");
  const [deptInput, setDeptInput] = useState('Computer Engineering');
  const [yearInput, setYearInput] = useState('SE');
  const [prnInput, setPrnInput] = useState('');
  const [notesInput, setNotesInput] = useState('');

  // Group Event fields
  const [isGroupReg, setIsGroupReg] = useState(false);
  const [groupNameInput, setGroupNameInput] = useState('');
  const [groupMembers, setGroupMembers] = useState([]);

  // Step 2: Payment fields
  const [utrInput, setUtrInput] = useState('');
  const [screenshotFile, setScreenshotFile] = useState(null);
  const [screenshotPreview, setScreenshotPreview] = useState(null);
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Step 3: Confirmation & Ticket
  const [assignedTicketId, setAssignedTicketId] = useState('');
  const [assignedWhatsappUrl, setAssignedWhatsappUrl] = useState('');
  const [copiedTicket, setCopiedTicket] = useState(false);

  // Submission statuses
  const [submitting, setSubmitting] = useState(false);
  const [stepError, setStepError] = useState(null);
  const [emailWarning, setEmailWarning] = useState(null);
  const [emailAvailable, setEmailAvailable] = useState(true);
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [showRecoverBox, setShowRecoverBox] = useState(false);
  const [recoverEmail, setRecoverEmail] = useState('');
  const [recoverPhone, setRecoverPhone] = useState('');
  const [recovering, setRecovering] = useState(false);
  const [recoverError, setRecoverError] = useState('');

  const navigate = useNavigate();

  const syncDeviceRegistrationFromServer = async (evObj, ticketIdToCheck) => {
    if (!evObj?._id || !ticketIdToCheck) return;
    try {
      const statusRes = await api.registrations.getDeviceStatus(evObj._id, ticketIdToCheck);
      if (statusRes.success && statusRes.registered && statusRes.registration) {
        const syncedReg = statusRes.registration;
        const waUrl =
          statusRes.whatsappGroupUrl ||
          evObj.whatsappGroupUrl ||
          evObj.whatsappLink ||
          'https://chat.whatsapp.com/ACES-KBTCOE-Events';
        setIsRegistered(true);
        const savedRecord = saveDeviceRegistration(evObj._id, syncedReg, {
          ...evObj,
          whatsappGroupUrl: waUrl,
        });
        setRegistrationData(savedRecord || syncedReg);
        setAssignedTicketId(syncedReg.ticketId);
        setAssignedWhatsappUrl(waUrl);
        if (syncedReg.fullName) setNameInput(syncedReg.fullName);
        if (syncedReg.email) setEmailInput(syncedReg.email);
      } else if (statusRes.success && statusRes.registered === false) {
        clearDeviceRegistration(evObj._id);
        setIsRegistered(false);
        setRegistrationData(null);
        setAssignedTicketId('');
      }
    } catch {
      // Keep local device record if server is temporarily unreachable
    }
  };

  useEffect(() => {
    if (user && !isRegistered) {
      setNameInput(user.fullName || user.name || '');
      setEmailInput(user.email || '');
      if (user.phone) setPhoneInput(user.phone);
      if (user.department) setDeptInput(user.department);
      if (user.academicYear) setYearInput(user.academicYear);
      if (user.prn) setPrnInput(user.prn);
    }
  }, [user, isRegistered]);

  useEffect(() => {
    const fetchEvent = async () => {
      if (!slug) return;
      try {
        setLoading(true);
        setError(null);
        setEvent(null);
        setIsRegistered(false);
        setRegistrationData(null);
        setAssignedTicketId('');
        setEmailWarning(null);
        const [res, emailStatusRes] = await Promise.all([
          api.events.getBySlug(slug),
          api.content.getPublicEmailStatus().catch(() => ({ success: false })),
        ]);
        if (emailStatusRes?.success) {
          setEmailAvailable(Boolean(emailStatusRes.emailAvailable));
        }
        if (res.success && res.event) {
          setEvent(res.event);
          if (res.event.isGroupEvent) {
            setIsGroupReg(true);
          }

          // Check client-cached registration record (valid until day after event date)
          const cached = getDeviceRegistration(res.event._id, res.event);
          if (cached?.ticketId) {
            const waUrl =
              res.event.whatsappGroupUrl ||
              res.event.whatsappLink ||
              cached.whatsappGroupUrl ||
              'https://chat.whatsapp.com/ACES-KBTCOE-Events';
            setIsRegistered(true);
            setRegistrationData(cached);
            setAssignedTicketId(cached.ticketId);
            setAssignedWhatsappUrl(waUrl);
            if (cached.fullName) setNameInput(cached.fullName);
            if (cached.email) setEmailInput(cached.email);
            await syncDeviceRegistrationFromServer(res.event, cached.ticketId);
          } else if (res.userRegistrationStatus?.isRegistered) {
            setIsRegistered(true);
            setRegistrationData(res.userRegistrationStatus.registration);
          }
        } else {
          setError('Event not found');
        }
      } catch (err) {
        setError(err.message || 'Failed to load event details');
      } finally {
        setLoading(false);
      }
    };
    fetchEvent();
  }, [slug]);

  const handleAddGroupMember = () => {
    const max = event?.maxGroupSize || 4;
    if (groupMembers.length + 1 >= max) {
      setStepError(`Maximum group size for this event is ${max} members.`);
      return;
    }
    setStepError(null);
    setGroupMembers([...groupMembers, { name: '', email: '', phone: '', prn: '' }]);
  };

  const handleRemoveGroupMember = (index) => {
    setGroupMembers(groupMembers.filter((_, i) => i !== index));
  };

  const handleGroupMemberChange = (index, field, value) => {
    const updated = [...groupMembers];
    updated[index][field] = value;
    setGroupMembers(updated);
  };

  const handleScreenshotChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const check = validateUploadFile(file, {
      maxSizeMB: 25,
      allowedExtensions: ['jpg', 'jpeg', 'png', 'webp'],
      label: 'Payment screenshot',
    });

    if (!check.valid) {
      setStepError(check.error);
      setScreenshotFile(null);
      setScreenshotPreview(null);
      e.target.value = '';
      return;
    }

    setStepError(null);
    setScreenshotFile(file);
    const url = URL.createObjectURL(file);
    setScreenshotPreview(url);
  };

  // Step 1 validation -> proceed to Step 2
  const handleProceedToStep2 = (e) => {
    e.preventDefault();
    setStepError(null);
    if (!nameInput.trim() || nameInput.trim().length < 2) {
      setStepError('Please enter participant full name (at least 2 characters).');
      return;
    }
    if (!isValidEmail(emailInput)) {
      setStepError('Please enter a valid email address to receive your QR entry pass.');
      return;
    }
    if (!isValidPhone(phoneInput)) {
      setStepError('Please enter a valid 10-digit WhatsApp contact phone number.');
      return;
    }
    if (isGroupReg && !groupNameInput.trim()) {
      setStepError('Group / Team name is required for group events.');
      return;
    }
    for (let i = 0; i < groupMembers.length; i++) {
      const m = groupMembers[i];
      if (!m.name?.trim() || m.name.trim().length < 2) {
        setStepError(`Co-participant #${i + 2} full name (at least 2 characters) is required, or remove the empty row.`);
        return;
      }
      if (m.email && !isValidEmail(m.email)) {
        setStepError(`Co-participant #${i + 2} has an invalid email address.`);
        return;
      }
      if (m.phone && !isValidPhone(m.phone)) {
        setStepError(`Co-participant #${i + 2} phone number must have 10 digits.`);
        return;
      }
    }
    setRegStep(2);
  };

  // Step 2 submission -> proceed to Step 3
  const handleConfirmRegistration = async (e) => {
    e.preventDefault();
    if (!event) return;
    setStepError(null);
    setEmailWarning(null);

    if (event.isPaid && (!utrInput.trim() || utrInput.trim().length < 4)) {
      setStepError('Please enter your UPI Transaction Reference (UTR, minimum 4 characters).');
      return;
    }
    if (event.isPaid && !screenshotFile) {
      setStepError('Please upload your payment receipt screenshot image (JPG, JPEG, PNG, or WEBP).');
      return;
    }

    try {
      setSubmitting(true);
      const cleanedMembers = groupMembers.filter(
        (m) => m.name?.trim() || m.email?.trim() || m.phone?.trim() || m.prn?.trim()
      );
      const formData = new FormData();
      formData.append('eventId', event._id);
      formData.append('fullName', nameInput.trim());
      formData.append('name', nameInput.trim());
      formData.append('email', emailInput.trim());
      formData.append('phone', phoneInput.trim());
      formData.append('college', collegeInput.trim());
      formData.append('department', deptInput);
      formData.append('academicYear', yearInput);
      formData.append('prn', prnInput.trim());
      formData.append('notes', notesInput.trim());

      if (isGroupReg) {
        formData.append('isGroupRegistration', 'true');
        formData.append('groupName', groupNameInput.trim());
        formData.append('groupMembers', JSON.stringify(cleanedMembers));
      }

      if (event.isPaid) {
        if (utrInput.trim()) formData.append('utrReference', utrInput.trim());
        if (utrInput.trim()) formData.append('utrNumber', utrInput.trim());
        if (screenshotFile) formData.append('screenshot', screenshotFile);
      }

      const res = await api.registrations.register(formData);

      if (res.success) {
        const regObj = res.registration || {};
        const generatedTicket =
          res.ticketId || regObj.ticketId || `ACES-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
        const whatsapp =
          res.whatsappGroupUrl || event.whatsappGroupUrl || event.whatsappLink || 'https://chat.whatsapp.com/ACES-KBTCOE-Events';

        const savedPayload = {
          ...regObj,
          ticketId: generatedTicket,
          fullName: regObj.fullName || regObj.name || nameInput.trim(),
          email: regObj.email || emailInput.trim(),
          phone: regObj.phone || phoneInput.trim(),
          isPaidEvent: Boolean(event.isPaid),
          paymentStatus: regObj.paymentStatus || (event.isPaid ? 'PROOF_SUBMITTED' : 'FREE'),
          utrReference: regObj.utrReference || utrInput.trim(),
        };

        const cachedRecord = saveDeviceRegistration(event._id, savedPayload, {
          ...event,
          whatsappGroupUrl: whatsapp,
        });

        setAssignedTicketId(generatedTicket);
        setAssignedWhatsappUrl(whatsapp);
        setIsRegistered(true);
        setRegistrationData(cachedRecord || savedPayload);

        if (res.emailError && !res.emailSkipped) {
          setEmailWarning({
            message: res.emailError,
            hint: res.emailHint || 'Save or screenshot your QR Event Pass directly from this screen.',
          });
        }

        // Update live confirmed count accurately (free only increments immediately; paid awaits verification)
        if (typeof res.confirmedCount === 'number') {
          setEvent((prev) =>
            prev
              ? { ...prev, registeredCount: res.confirmedCount, registrationCount: res.confirmedCount }
              : prev
          );
        } else if (!event.isPaid && !res.alreadyRegistered) {
          setEvent((prev) =>
            prev
              ? {
                  ...prev,
                  registeredCount: (prev.registeredCount || 0) + 1,
                  registrationCount: (prev.registrationCount || 0) + 1,
                }
              : prev
          );
        }

        setRegStep(3);
      }
    } catch (err) {
      setStepError(err.message || 'Failed to complete registration.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyToClipboard = (text, type) => {
    navigator.clipboard.writeText(text);
    if (type === 'upi') {
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } else if (type === 'ticket') {
      setCopiedTicket(true);
      setTimeout(() => setCopiedTicket(false), 2000);
    }
  };

  const currentPaymentStatus =
    registrationData?.paymentStatus || (event?.isPaid ? 'PROOF_SUBMITTED' : 'FREE');
  const isPassVerified =
    !event?.isPaid || ['VERIFIED', 'PAYMENT_VERIFIED'].includes(currentPaymentStatus);
  const isPassRejected = Boolean(event?.isPaid && currentPaymentStatus === 'REJECTED');
  const isPassPending = Boolean(isRegistered && event?.isPaid && !isPassVerified && !isPassRejected);
  const activeTicketId = assignedTicketId || registrationData?.ticketId || '';

  // Silently re-check pending payment status when the student returns to this browser tab.
  // Keep all hooks unconditionally above any early return to satisfy React's Rules of Hooks.
  useEffect(() => {
    if (!isRegistered || !isPassPending || !event?._id || !activeTicketId) return;
    const onFocus = () => {
      syncDeviceRegistrationFromServer(event, activeTicketId);
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [isRegistered, isPassPending, event, activeTicketId]);

  if (loading) {
    return (
      <div className="pt-32 pb-20 min-h-screen flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-4 border-electric-blue border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-slate-400">Loading event briefing...</p>
        </div>
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="pt-32 pb-20 min-h-screen max-w-xl mx-auto px-4 text-center space-y-4">
        <AlertCircle size={40} className="text-rose-400 mx-auto" />
        <h2 className="text-2xl font-bold text-white">Event Not Found</h2>
        <p className="text-xs text-slate-400">{error || 'This event does not exist.'}</p>
        <Link
          to="/events"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 text-white text-xs font-semibold hover:bg-white/15 transition-colors"
        >
          <ArrowLeft size={14} />
          <span>Browse All Events</span>
        </Link>
      </div>
    );
  }

  const startDateObj = new Date(event.startDate || event.eventDate);
  const formattedDate = isNaN(startDateObj.getTime())
    ? 'TBA'
    : startDateObj.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });

  const feePaise = event.fee || event.feeAmountInPaise || 0;
  const feeDisplay = event.isPaid ? `₹${(feePaise / 100).toFixed(2)}` : 'FREE';
  const confirmedCount = Number(event.registeredCount ?? event.registrationCount ?? 0);
  const isClosed = ['CLOSED', 'COMPLETED', 'CANCELLED', 'REGISTRATION_CLOSED'].includes(event.status);
  const isDeadlinePassed = Boolean(
    event.registrationDeadline && new Date(event.registrationDeadline) < new Date()
  );
  const isSeatsFull = Boolean(event.capacity && event.capacity > 0 && confirmedCount >= event.capacity);
  const canRegister = event.status === 'PUBLISHED' && !isDeadlinePassed && !isSeatsFull;
  const upiId = event.paymentUpiId || event.upiId || 'aces.kbtcoe@upi';
  const cacheExpiryText = formatCacheExpiryDate(registrationData?.expiresAt);
  const posterSrc = resolveMediaUrl(event.posterUrl, { variant: 'poster' }) || '/assets/aces-team.jpg';
  const fullPosterHref = resolveMediaUrl(event.posterUrl);
  const paymentQrSrc =
    resolveMediaUrl(event.paymentQrUrl || event.upiQrCodeUrl) || '/assets/aces-logo.jpeg';

  const handleManualStatusRefresh = async () => {
    if (!event?._id || !activeTicketId) return;
    setRefreshingStatus(true);
    await syncDeviceRegistrationFromServer(event, activeTicketId);
    try {
      const evFresh = await api.events.getBySlug(slug);
      if (evFresh.success && evFresh.event) setEvent(evFresh.event);
    } catch {}
    setRefreshingStatus(false);
  };

  const handleDownloadQrPass = async () => {
    if (!isPassVerified || !activeTicketId) return;
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(activeTicketId)}`;
    try {
      const resp = await fetch(qrUrl);
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objUrl;
      link.setAttribute('download', `${activeTicketId}_QR_Pass.png`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(objUrl);
    } catch {
      window.open(qrUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handleRecoverDevicePass = async (e) => {
    e.preventDefault();
    setRecoverError('');
    if (!event?._id) return;
    if (!isValidEmail(recoverEmail)) {
      setRecoverError('Enter the exact email address you used during registration.');
      return;
    }
    if (String(recoverPhone || '').replace(/\D/g, '').length < 6) {
      setRecoverError('Enter the phone number (at least 6 digits) you used during registration.');
      return;
    }
    try {
      setRecovering(true);
      const res = await api.registrations.getDeviceStatus(event._id, '', {
        email: recoverEmail.trim(),
        phone: recoverPhone.trim(),
      });
      if (res.success && res.registered && res.registration) {
        const waUrl =
          res.whatsappGroupUrl ||
          event.whatsappGroupUrl ||
          event.whatsappLink ||
          'https://chat.whatsapp.com/ACES-KBTCOE-Events';
        const savedRecord = saveDeviceRegistration(event._id, res.registration, {
          ...event,
          whatsappGroupUrl: waUrl,
        });
        setIsRegistered(true);
        setRegistrationData(savedRecord || res.registration);
        setAssignedTicketId(res.registration.ticketId);
        setAssignedWhatsappUrl(waUrl);
        if (res.registration.fullName) setNameInput(res.registration.fullName);
        if (res.registration.email) setEmailInput(res.registration.email);
        setShowRecoverBox(false);
        setRecoverError('');
      } else {
        setRecoverError('No active registration found for that Email + Phone on this event.');
      }
    } catch (err) {
      setRecoverError(err.message || 'Could not retrieve pass right now.');
    } finally {
      setRecovering(false);
    }
  };

  return (
    <div className="pt-24 sm:pt-28 pb-12 sm:pb-20 min-h-screen">
      {/* Back Link */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-4 sm:mb-6">
        <Link
          to="/events"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft size={14} />
          <span>Back to Departmental Events</span>
        </Link>
      </div>

      {/* Main Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Event Details */}
          <div className="lg:col-span-8 space-y-8">
            {/* Poster Card (A4 & Landscape Adaptive with Ambient Backdrop) */}
            <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden border border-white/10 bg-navy-950 group min-h-[240px] sm:min-h-[320px] max-h-[540px] sm:max-h-[620px] flex items-center justify-center">
              {/* Ambient Glow / Backdrop */}
              <img
                src={posterSrc}
                alt=""
                aria-hidden="true"
                loading="lazy"
                decoding="async"
                className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-25 scale-110 pointer-events-none"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-navy-950/80 via-transparent to-navy-950/40 pointer-events-none" />

              {/* Main Adaptive Event Poster */}
              <img
                src={posterSrc}
                alt={event.title}
                decoding="async"
                className="relative z-10 max-h-[600px] w-auto max-w-full object-contain rounded-2xl shadow-2xl transition-transform duration-500 group-hover:scale-[1.01]"
              />

              <div className="absolute top-4 left-4 z-20 flex flex-wrap gap-2">
                <span className="px-3 py-1 rounded-lg bg-electric-blue/90 text-white font-extrabold text-[10px] uppercase tracking-wider backdrop-blur-md shadow-md">
                  {event.category}
                </span>
                {event.isPaid ? (
                  <span className="px-3 py-1 rounded-lg bg-amber-500/90 text-navy-950 font-extrabold text-[10px] uppercase tracking-wider backdrop-blur-md shadow-md">
                    PAID • {feeDisplay}
                  </span>
                ) : (
                  <span className="px-3 py-1 rounded-lg bg-emerald-500/90 text-navy-950 font-extrabold text-[10px] uppercase tracking-wider backdrop-blur-md shadow-md">
                    FREE EVENT
                  </span>
                )}
                {event.isGroupEvent && (
                  <span className="px-3 py-1 rounded-lg bg-indigo-500/90 text-white font-extrabold text-[10px] uppercase tracking-wider backdrop-blur-md shadow-md">
                    GROUP EVENT (MAX {event.maxGroupSize || 4})
                  </span>
                )}
              </div>

              {fullPosterHref && (
                <a
                  href={fullPosterHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="absolute bottom-4 right-4 z-20 px-3 py-1.5 rounded-xl bg-navy-900/80 hover:bg-navy-800 text-white text-[11px] font-bold backdrop-blur-md border border-white/15 shadow-lg transition-all inline-flex items-center gap-1.5"
                >
                  <span>🔍 View Full A4 Poster</span>
                </a>
              )}
            </div>

            {/* Title & Description */}
            <div className="space-y-3 sm:space-y-4">
              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight leading-tight">
                {event.title}
              </h1>
              {event.subtitle && <p className="text-sm sm:text-lg text-electric-cyan font-medium">{event.subtitle}</p>}
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line font-normal">
                {event.description}
              </p>
            </div>

            {/* WhatsApp Community Banner */}
            <div className="p-4 sm:p-6 rounded-2xl sm:rounded-3xl bg-gradient-to-r from-emerald-950/40 via-navy-900 to-navy-850 border border-emerald-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 flex-shrink-0">
                  <FaWhatsapp size={24} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">Official Event WhatsApp Group</h4>
                  <p className="text-xs text-slate-400">
                    Join for real-time announcements, schedule releases, problem statements, and Q&A.
                  </p>
                </div>
              </div>
              <a
                href={event.whatsappGroupUrl || event.whatsappLink || 'https://chat.whatsapp.com/ACES-KBTCOE-Events'}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs flex items-center gap-1.5 transition-colors flex-shrink-0 shadow-lg shadow-emerald-500/20"
              >
                <span>Join Group</span>
                <ExternalLink size={13} />
              </a>
            </div>
          </div>

          {/* Right Column: Registration Card */}
          <div className="lg:col-span-4 space-y-6">
            <div className="glass-card p-6 rounded-3xl border border-white/10 space-y-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Registration Fee</span>
                <span className="text-2xl font-black text-white">{feeDisplay}</span>
              </div>

              {/* Event Schedule Info */}
              <div className="space-y-4 text-xs text-slate-300">
                <div className="flex items-start gap-3">
                  <Calendar size={16} className="text-electric-cyan flex-shrink-0 mt-0.5" />
                  <div>
                    <strong className="block text-white">Date</strong>
                    <span>{formattedDate}</span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Clock size={16} className="text-electric-cyan flex-shrink-0 mt-0.5" />
                  <div>
                    <strong className="block text-white">Timing</strong>
                    <span>{event.timeString || '10:00 AM - 4:00 PM'}</span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <MapPin size={16} className="text-electric-cyan flex-shrink-0 mt-0.5" />
                  <div>
                    <strong className="block text-white">Venue</strong>
                    <span>{event.venue}</span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Users size={16} className="text-electric-cyan flex-shrink-0 mt-0.5" />
                  <div>
                    <strong className="block text-white">Confirmed Participants</strong>
                    <span>
                      {confirmedCount}
                      {event.capacity ? ` / ${event.capacity} seats` : ' registered'}
                    </span>
                    {event.isPaid && (
                      <span className="block text-[10px] text-slate-400">
                        Verified payments only
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Action / Device Registration Pass Box (Never shows Register button again once registered on this device) */}
              <div>
                {isRegistered ? (
                  isPassVerified ? (
                    <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-3">
                      <div className="flex items-center justify-center gap-1.5 text-emerald-400 text-xs font-bold uppercase">
                        <CheckCircle2 size={15} />
                        <span>Official Event Entry Pass</span>
                      </div>

                      {activeTicketId && (
                        <>
                          <div className="p-2 bg-white rounded-xl inline-block shadow-md">
                            <img
                              src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(activeTicketId)}`}
                              alt={`QR Pass ${activeTicketId}`}
                              className="w-28 h-28 object-contain"
                            />
                          </div>
                          <div className="text-xs font-mono font-bold text-white bg-black/40 px-2.5 py-1.5 rounded-lg">
                            Pass ID: {activeTicketId}
                          </div>
                        </>
                      )}

                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        Registered on this device as <strong className="text-white">{registrationData?.fullName || nameInput}</strong>.
                        {cacheExpiryText && (
                          <span className="block text-[10px] text-emerald-300/80 mt-0.5">
                            Saved offline on browser cache until {cacheExpiryText}.
                          </span>
                        )}
                      </p>

                      <div className="flex flex-col gap-2">
                        <button
                          type="button"
                          onClick={handleDownloadQrPass}
                          className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Download size={13} />
                          <span>Save / Download QR Pass</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRegStep(3);
                            setIsModalOpen(true);
                          }}
                          className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold transition-colors"
                        >
                          Open Full Pass &amp; WhatsApp Group
                        </button>
                      </div>
                    </div>
                  ) : isPassRejected ? (
                    <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-center space-y-2.5">
                      <div className="flex items-center justify-center gap-1.5 text-rose-400 text-xs font-bold uppercase">
                        <AlertCircle size={15} />
                        <span>Payment Not Verified</span>
                      </div>
                      {activeTicketId && (
                        <div className="text-[11px] font-mono font-bold text-slate-200 bg-black/40 px-2 py-1 rounded-lg">
                          Ref ID: {activeTicketId}
                        </div>
                      )}
                      <p className="text-[11px] text-rose-200 leading-relaxed">
                        {registrationData?.rejectionReason || 'Your submitted payment proof could not be verified by the admin.'}
                      </p>
                      {canRegister && (
                        <button
                          type="button"
                          onClick={() => {
                            setStepError(null);
                            setRegStep(2);
                            setIsModalOpen(true);
                          }}
                          className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold transition-colors"
                        >
                          Re-submit Payment Proof
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-center space-y-2.5">
                      <div className="flex items-center justify-center gap-1.5 text-amber-300 text-xs font-bold uppercase">
                        <Clock size={15} />
                        <span>Payment Verification Pending</span>
                      </div>
                      {activeTicketId && (
                        <div className="text-xs font-mono font-bold text-amber-200 bg-black/40 px-2 py-1 rounded-lg">
                          Ref ID: {activeTicketId}
                        </div>
                      )}
                      <p className="text-[11px] text-slate-200 leading-relaxed">
                        Your registration and payment proof have been received.{' '}
                        <strong className="text-amber-300">
                          {emailAvailable
                            ? 'Your official QR Entry Pass unlocks right here (and via email) after Admin verification.'
                            : 'Your official QR Entry Pass will unlock automatically right here on this page once Admin verifies your payment.'}
                        </strong>
                        {cacheExpiryText && (
                          <span className="block text-[10px] text-slate-400 mt-1">
                            Saved in browser cache until {cacheExpiryText}.
                          </span>
                        )}
                      </p>
                      <div className="flex flex-col gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleManualStatusRefresh}
                          disabled={refreshingStatus}
                          className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <RefreshCw size={12} className={refreshingStatus ? 'animate-spin' : ''} />
                          <span>{refreshingStatus ? 'Checking...' : 'Check Confirmation Status'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRegStep(3);
                            setIsModalOpen(true);
                          }}
                          className="w-full py-2 rounded-xl bg-black/30 hover:bg-black/40 text-slate-300 text-[11px] font-semibold transition-colors"
                        >
                          View Submission Summary
                        </button>
                      </div>
                    </div>
                  )
                ) : (
                  <div className="space-y-3">
                    <button
                      disabled={!canRegister}
                      onClick={() => {
                        setStepError(null);
                        setRegStep(1);
                        setIsModalOpen(true);
                      }}
                      className={`w-full py-3.5 rounded-xl font-bold text-xs transition-all shadow-lg ${
                        canRegister
                          ? 'bg-gradient-to-r from-electric-blue to-electric-indigo text-white hover:shadow-electric-blue/40 hover:-translate-y-0.5'
                          : 'bg-white/5 text-slate-400 cursor-not-allowed border border-white/10'
                      }`}
                    >
                      {canRegister
                        ? event.isPaid
                          ? `Register for Event (${feeDisplay})`
                          : 'Register for Free'
                        : isClosed
                        ? 'Event Closed • Registration Locked'
                        : isDeadlinePassed
                        ? 'Registration Deadline Passed'
                        : isSeatsFull
                        ? 'Seats Full (Capacity Reached)'
                        : 'Registration Unavailable'}
                    </button>

                    <div className="text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setShowRecoverBox(!showRecoverBox);
                          setRecoverError('');
                        }}
                        className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-electric-cyan transition-colors"
                      >
                        <KeyRound size={12} />
                        <span>Already registered on another device? Retrieve Pass</span>
                      </button>
                    </div>

                    {showRecoverBox && (
                      <form
                        onSubmit={handleRecoverDevicePass}
                        className="p-3.5 rounded-2xl bg-navy-950 border border-white/10 space-y-2.5 text-left text-xs"
                      >
                        <span className="block text-[11px] font-bold text-white">
                          Load My Registration onto This Device
                        </span>
                        {recoverError && (
                          <div className="p-2 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px]">
                            {recoverError}
                          </div>
                        )}
                        <input
                          type="email"
                          required
                          placeholder="Registered Email Address"
                          value={recoverEmail}
                          onChange={(e) => setRecoverEmail(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-navy-900 border border-white/10 text-white text-xs"
                        />
                        <input
                          type="tel"
                          required
                          placeholder="Registered Phone Number"
                          value={recoverPhone}
                          onChange={(e) => setRecoverPhone(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-navy-900 border border-white/10 text-white text-xs"
                        />
                        <button
                          type="submit"
                          disabled={recovering}
                          className="w-full py-2 rounded-xl bg-electric-blue hover:bg-blue-600 text-white font-bold text-xs"
                        >
                          {recovering ? 'Finding Registration...' : 'Retrieve My Event Pass'}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3-STEP EVENT REGISTRATION MODAL                                           */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="relative w-full max-w-xl bg-navy-900 border border-white/15 rounded-3xl p-6 sm:p-8 space-y-6 my-8 shadow-2xl text-slate-200"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-white">Event Registration</h3>
                  <p className="text-xs text-electric-cyan font-medium truncate max-w-xs">{event.title}</p>
                </div>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Step Progress Indicators */}
              <div className="grid grid-cols-3 gap-2 text-center text-xs border-b border-white/10 pb-4">
                <div
                  className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl transition-all ${
                    regStep === 1
                      ? 'bg-electric-blue text-white font-bold'
                      : regStep > 1
                      ? 'bg-emerald-500/20 text-emerald-400 font-semibold'
                      : 'text-slate-500 bg-white/5'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full flex items-center justify-center bg-black/20 text-[10px]">
                    {regStep > 1 ? '✓' : '1'}
                  </span>
                  <span className="hidden sm:inline">Information</span>
                </div>

                <div
                  className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl transition-all ${
                    regStep === 2
                      ? 'bg-electric-blue text-white font-bold'
                      : regStep > 2
                      ? 'bg-emerald-500/20 text-emerald-400 font-semibold'
                      : 'text-slate-500 bg-white/5'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full flex items-center justify-center bg-black/20 text-[10px]">
                    {regStep > 2 ? '✓' : '2'}
                  </span>
                  <span className="hidden sm:inline">{event.isPaid ? 'Payment' : 'Confirmation'}</span>
                </div>

                <div
                  className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl transition-all ${
                    regStep === 3
                      ? 'bg-emerald-500 text-white font-bold'
                      : 'text-slate-500 bg-white/5'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full flex items-center justify-center bg-black/20 text-[10px]">
                    3
                  </span>
                  <span className="hidden sm:inline">Pass & Group</span>
                </div>
              </div>

              {/* Error Alert */}
              {stepError && (
                <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle size={16} className="flex-shrink-0" />
                  <span>{stepError}</span>
                </div>
              )}

              {/* ========================================================================= */}
              {/* STEP 1: INFORMATION COLLECTION                                            */}
              {/* ========================================================================= */}
              {regStep === 1 && (
                <form onSubmit={handleProceedToStep2} className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-slate-300 mb-1 font-semibold">
                        Full Name <span className="text-rose-400">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Rahul Sharma"
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-navy-950 border border-white/10 text-white focus:outline-none focus:border-electric-cyan"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 mb-1 font-semibold">
                        Email Address <span className="text-rose-400">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="rahul@kbtcoe.org"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-navy-950 border border-white/10 text-white focus:outline-none focus:border-electric-cyan"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-slate-300 mb-1 font-semibold">
                        WhatsApp Contact Phone <span className="text-rose-400">*</span>
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="+91 98765 43210"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-navy-950 border border-white/10 text-white focus:outline-none focus:border-electric-cyan"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 mb-1 font-semibold">College Name</label>
                      <input
                        type="text"
                        value={collegeInput}
                        onChange={(e) => setCollegeInput(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-navy-950 border border-white/10 text-white focus:outline-none focus:border-electric-cyan"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-slate-300 mb-1 font-semibold">Department</label>
                      <select
                        value={deptInput}
                        onChange={(e) => setDeptInput(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-navy-950 border border-white/10 text-white focus:outline-none focus:border-electric-cyan"
                      >
                        <option value="Computer Engineering">Computer Engineering</option>
                        <option value="Information Technology">Information Technology</option>
                        <option value="AI & Data Science">AI & Data Science</option>
                        <option value="Mechanical Engineering">Mechanical Engineering</option>
                        <option value="Civil Engineering">Civil Engineering</option>
                        <option value="E&TC Engineering">E&TC Engineering</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-300 mb-1 font-semibold">Academic Year</label>
                      <select
                        value={yearInput}
                        onChange={(e) => setYearInput(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-navy-950 border border-white/10 text-white focus:outline-none focus:border-electric-cyan"
                      >
                        <option value="FE">First Year (FE)</option>
                        <option value="SE">Second Year (SE)</option>
                        <option value="TE">Third Year (TE)</option>
                        <option value="BE">Final Year (BE)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-300 mb-1 font-semibold">PRN / Roll No.</label>
                      <input
                        type="text"
                        placeholder="722XXXXX"
                        value={prnInput}
                        onChange={(e) => setPrnInput(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-navy-950 border border-white/10 text-white focus:outline-none focus:border-electric-cyan"
                      />
                    </div>
                  </div>

                  {/* Group Event Configuration */}
                  {event.isGroupEvent && (
                    <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-indigo-300 font-bold">
                          <Users size={16} />
                          <span>Group Event Registration (Team)</span>
                        </div>
                        <span className="text-[10px] text-slate-400">Max {event.maxGroupSize || 4} members</span>
                      </div>

                      <div>
                        <label className="block text-slate-300 mb-1 font-semibold">
                          Team / Group Name <span className="text-rose-400">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Byte Busters"
                          value={groupNameInput}
                          onChange={(e) => setGroupNameInput(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-navy-950 border border-white/10 text-white focus:outline-none focus:border-indigo-400"
                        />
                      </div>

                      {/* Dynamic Group Members */}
                      <div className="space-y-3 pt-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-300">Co-Participants / Members</span>
                          <button
                            type="button"
                            onClick={handleAddGroupMember}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-electric-cyan hover:text-white transition-colors"
                          >
                            <Plus size={13} />
                            <span>Add Team Member</span>
                          </button>
                        </div>

                        {groupMembers.map((member, idx) => (
                          <div key={idx} className="p-3 rounded-xl bg-navy-950/70 border border-white/10 space-y-2">
                            <div className="flex items-center justify-between text-[11px] text-slate-400 font-medium">
                              <span>Member #{idx + 2}</span>
                              <button
                                type="button"
                                onClick={() => handleRemoveGroupMember(idx)}
                                className="text-rose-400 hover:text-rose-300"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="text"
                                placeholder="Member Full Name"
                                value={member.name}
                                onChange={(e) => handleGroupMemberChange(idx, 'name', e.target.value)}
                                className="px-2.5 py-1.5 rounded-lg bg-navy-900 border border-white/10 text-white text-xs"
                              />
                              <input
                                type="email"
                                placeholder="Member Email"
                                value={member.email}
                                onChange={(e) => handleGroupMemberChange(idx, 'email', e.target.value)}
                                className="px-2.5 py-1.5 rounded-lg bg-navy-900 border border-white/10 text-white text-xs"
                              />
                              <input
                                type="tel"
                                placeholder="Member Phone"
                                value={member.phone}
                                onChange={(e) => handleGroupMemberChange(idx, 'phone', e.target.value)}
                                className="px-2.5 py-1.5 rounded-lg bg-navy-900 border border-white/10 text-white text-xs"
                              />
                              <input
                                type="text"
                                placeholder="PRN / Roll No"
                                value={member.prn}
                                onChange={(e) => handleGroupMemberChange(idx, 'prn', e.target.value)}
                                className="px-2.5 py-1.5 rounded-lg bg-navy-900 border border-white/10 text-white text-xs"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-2 flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 font-semibold hover:bg-white/10"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-electric-blue to-electric-indigo text-white font-bold shadow-lg shadow-electric-blue/30 hover:shadow-electric-blue/50"
                    >
                      <span>Proceed to Step 2 ➔</span>
                    </button>
                  </div>
                </form>
              )}

              {/* ========================================================================= */}
              {/* STEP 2: PAYMENT SCREENSHOT UPLOAD (IF PAID) OR FREE CONFIRMATION          */}
              {/* ========================================================================= */}
              {regStep === 2 && (
                <form onSubmit={handleConfirmRegistration} className="space-y-5 text-xs">
                  {event.isPaid ? (
                    <div className="space-y-5">
                      <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center justify-between">
                        <div>
                          <strong className="block text-white text-sm font-bold">Event Registration Fee</strong>
                          <span>Scan QR Code or transfer via UPI to confirm seat</span>
                        </div>
                        <span className="text-2xl font-black text-amber-400">{feeDisplay}</span>
                      </div>

                      {/* UPI QR & Payment Info */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center p-4 rounded-2xl bg-navy-950 border border-white/10">
                        <div className="flex flex-col items-center justify-center p-3 bg-white rounded-xl text-center">
                          <img
                            src={paymentQrSrc}
                            alt="UPI QR Code"
                            className="w-36 h-36 object-contain"
                          />
                          <span className="text-[10px] text-slate-700 font-bold mt-1">Scan & Pay {feeDisplay}</span>
                        </div>

                        <div className="space-y-3">
                          <div>
                            <span className="text-[10px] text-slate-400 uppercase font-semibold">Official ACES UPI ID</span>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="font-mono text-sm font-bold text-white bg-white/5 px-2.5 py-1.5 rounded-lg border border-white/10 select-all">
                                {upiId}
                              </span>
                              <button
                                type="button"
                                onClick={() => copyToClipboard(upiId, 'upi')}
                                className="p-2 rounded-lg bg-white/10 hover:bg-white/15 text-electric-cyan transition-colors"
                                title="Copy UPI ID"
                              >
                                {copiedUpi ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                              </button>
                            </div>
                          </div>

                          <div className="text-[11px] text-slate-400 space-y-1">
                            <p>• Accepted apps: Google Pay, PhonePe, Paytm, BHIM</p>
                            <p>• Save payment screenshot & note 12-digit UTR reference</p>
                          </div>
                        </div>
                      </div>

                      {/* Transaction UTR Reference */}
                      <div>
                        <label className="block text-slate-300 mb-1 font-semibold">
                          UPI Transaction Reference (UTR No.) <span className="text-rose-400">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. 12-digit UPI Reference Number"
                          value={utrInput}
                          onChange={(e) => setUtrInput(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-navy-950 border border-white/10 text-white font-mono focus:outline-none focus:border-amber-400"
                        />
                      </div>

                      {/* Screenshot Upload */}
                      <div>
                        <label className="block text-slate-300 mb-1 font-semibold">
                          Upload Payment Screenshot Receipt <span className="text-rose-400">*</span>
                        </label>
                        <div className="p-4 rounded-2xl bg-navy-950 border-2 border-dashed border-white/15 hover:border-amber-400/50 transition-colors text-center">
                          {screenshotPreview ? (
                            <div className="space-y-2">
                              <img
                                src={screenshotPreview}
                                alt="Payment Preview"
                                className="max-h-36 mx-auto rounded-xl object-contain border border-white/10"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setScreenshotFile(null);
                                  setScreenshotPreview(null);
                                }}
                                className="text-[11px] text-rose-400 hover:text-rose-300 font-semibold"
                              >
                                Remove Screenshot
                              </button>
                            </div>
                          ) : (
                            <label className="cursor-pointer space-y-2 block">
                              <UploadCloud size={24} className="text-slate-400 mx-auto" />
                              <div className="text-xs text-slate-300 font-medium">Click to upload payment screenshot</div>
                              <span className="text-[10px] text-amber-300 font-semibold block">
                                Allowed formats: JPG, JPEG, PNG, WEBP • Max size: 25 MB
                              </span>
                              <input
                                type="file"
                                accept={ALLOWED_IMAGE_ACCEPT}
                                onChange={handleScreenshotChange}
                                className="hidden"
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Free Event Step 2 */
                    <div className="p-6 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
                        <CheckCircle2 size={24} />
                      </div>
                      <h4 className="text-base font-bold text-white">Free Departmental Workshop</h4>
                      <p className="text-xs text-slate-300 max-w-sm mx-auto leading-relaxed">
                        This session is fully supported by the Department of Computer Engineering. No fee or payment receipt is required.
                      </p>
                    </div>
                  )}

                  <div className="pt-3 flex justify-between gap-3 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => setRegStep(1)}
                      className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 font-semibold hover:bg-white/10"
                    >
                      ← Back
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-electric-blue to-electric-indigo text-white font-bold shadow-lg shadow-electric-blue/30 hover:shadow-electric-blue/50 flex items-center gap-2"
                    >
                      <span>{submitting ? 'Confirming...' : 'Confirm & Complete Registration ➔'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* ========================================================================= */}
              {/* STEP 3: FREE/VERIFIED PASS QR OR PAID PENDING VERIFICATION SUMMARY        */}
              {/* ========================================================================= */}
              {regStep === 3 && (
                isPassPending ? (
                  <div className="space-y-5 text-center">
                    <div className="w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto shadow-lg shadow-amber-500/15">
                      <Clock size={30} />
                    </div>

                    <div className="space-y-1.5">
                      <h3 className="text-xl sm:text-2xl font-black text-white">
                        Payment Proof Submitted!
                      </h3>
                      <p className="text-xs text-slate-300 leading-relaxed max-w-md mx-auto">
                        Thank you for registering for <strong className="text-white">{event.title}</strong>.
                        An ACES coordinator will verify your UPI transaction shortly.
                      </p>
                    </div>

                    <div className="p-4 sm:p-5 rounded-2xl bg-navy-950 border border-amber-500/35 text-left space-y-3">
                      <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                          REGISTRATION REFERENCE ID
                        </span>
                        <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-amber-500/20 text-amber-300 uppercase">
                          Pending Admin Verification
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-lg sm:text-xl font-black text-white tracking-wider truncate">
                          {activeTicketId || 'PENDING'}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(activeTicketId, 'ticket')}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white transition-colors flex-shrink-0"
                        >
                          {copiedTicket ? (
                            <>
                              <Check size={13} className="text-emerald-400" />
                              <span className="text-emerald-400 font-bold">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy size={13} />
                              <span>Copy Ref</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="text-[11px] text-slate-400 pt-2 border-t border-white/5 space-y-1">
                        <div>
                          Participant: <strong className="text-white">{registrationData?.fullName || nameInput}</strong>
                        </div>
                        {(registrationData?.utrReference || utrInput) && (
                          <div>
                            Submitted UTR: <strong className="font-mono text-amber-300">{registrationData?.utrReference || utrInput}</strong>
                          </div>
                        )}
                      </div>

                      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200 leading-relaxed">
                        <strong>When do I get my QR Event Pass?</strong>{' '}
                        {emailAvailable ? (
                          <>
                            Your official Event Entry Pass with scannable QR code will unlock right here and be emailed to{' '}
                            <strong className="text-white">{registrationData?.email || emailInput}</strong> once Admin verifies your payment.
                          </>
                        ) : (
                          <>
                            Your official Event Entry Pass with scannable QR code will unlock directly on this event page as soon as an Admin verifies your payment.
                          </>
                        )}
                        {cacheExpiryText && (
                          <span className="block text-[10px] text-amber-100/80 mt-1">
                            Cached safely in this browser until {cacheExpiryText}.
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-1 flex flex-col sm:flex-row gap-2.5">
                      <button
                        type="button"
                        onClick={handleManualStatusRefresh}
                        disabled={refreshingStatus}
                        className="flex-1 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <RefreshCw size={13} className={refreshingStatus ? 'animate-spin' : ''} />
                        <span>{refreshingStatus ? 'Checking Status...' : 'Check Confirmation Status'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsModalOpen(false)}
                        className="flex-1 py-3 rounded-xl bg-gradient-to-r from-electric-blue to-electric-indigo text-white font-bold text-xs transition-colors"
                      >
                        Return to Event Page
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6 text-center">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/20">
                      <CheckCircle2 size={32} />
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-2xl font-black text-white">Registration Confirmed!</h3>
                      <p className="text-xs text-slate-300">
                        You are officially registered for <strong className="text-white">{event.title}</strong>.
                      </p>
                    </div>

                    {emailWarning && (
                      <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-left text-xs space-y-1">
                        <div className="font-bold text-amber-300 flex items-center gap-1.5">
                          <AlertCircle size={14} />
                          <span>Email Pass Delivery Warning</span>
                        </div>
                        <p className="text-[11px] text-amber-100">{emailWarning.message}</p>
                        {emailWarning.hint && (
                          <p className="text-[10px] text-amber-200/80">{emailWarning.hint}</p>
                        )}
                      </div>
                    )}

                    {/* Assigned Event Ticket ID Badge */}
                    <div className="p-5 rounded-2xl bg-navy-950 border border-electric-cyan/40 text-left space-y-3 relative overflow-hidden">
                      <div className="absolute top-0 right-0 w-32 h-32 bg-electric-cyan/10 rounded-full blur-2xl pointer-events-none" />

                      <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-electric-cyan">
                          ASSIGNED EVENT PASS ID
                        </span>
                        <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-500/20 text-emerald-400">
                          SEAT CONFIRMED
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xl sm:text-2xl font-black text-white tracking-wider">
                          {activeTicketId || 'ACES-CONFIRMED'}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(activeTicketId, 'ticket')}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white transition-colors"
                        >
                          {copiedTicket ? (
                            <>
                              <Check size={13} className="text-emerald-400" />
                              <span className="text-emerald-400 font-bold">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy size={13} />
                              <span>Copy ID</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="text-[11px] text-slate-400 pt-1 border-t border-white/5 flex flex-wrap justify-between gap-2">
                        <span>Participant: <strong className="text-white">{registrationData?.fullName || nameInput}</strong></span>
                        <span>Venue: <strong className="text-white">{event.venue}</strong></span>
                      </div>

                      {/* Embedded QR Code for Instant Entry Scan */}
                      <div className="pt-3 text-center border-t border-white/10">
                        <div className="p-2.5 bg-white rounded-2xl inline-block shadow-xl shadow-cyan-500/10">
                          <img
                            src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(activeTicketId || 'ACES-PASS')}`}
                            alt="Ticket Pass QR"
                            className="w-28 h-28 object-contain"
                          />
                        </div>
                        <p className="text-[10px] text-electric-cyan font-bold mt-1.5">
                          📷 Show this QR Code at the event entrance for instant check-in
                        </p>
                        {!emailWarning && (
                          <p className="text-[10px] text-slate-400">
                            {emailAvailable
                              ? 'Your verified entry pass with QR code is saved on this device and sent to your email.'
                              : `Your verified entry pass is saved on this device${cacheExpiryText ? ` until ${cacheExpiryText}` : ''}.`}
                          </p>
                        )}
                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={handleDownloadQrPass}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-[11px] font-bold transition-colors"
                          >
                            <Download size={13} />
                            <span>Download QR Image</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* WhatsApp Community Join Section */}
                    <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-950/60 to-navy-950 border border-emerald-500/40 text-left space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center flex-shrink-0 shadow-lg shadow-emerald-500/30">
                          <FaWhatsapp size={20} />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-white">Join Event WhatsApp Group</h4>
                          <p className="text-[11px] text-slate-300">
                            Receive live announcements, schedule notices, setup links, and Q&A.
                          </p>
                        </div>
                      </div>

                      <a
                        href={assignedWhatsappUrl || event.whatsappGroupUrl || event.whatsappLink || 'https://chat.whatsapp.com/ACES-KBTCOE-Events'}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full py-3.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 transition-all hover:scale-[1.01]"
                      >
                        <FaWhatsapp size={16} />
                        <span>Join WhatsApp Group Now</span>
                        <ExternalLink size={13} />
                      </a>
                    </div>

                    {/* Done / Close Button */}
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => setIsModalOpen(false)}
                        className="w-full py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs transition-colors"
                      >
                        Done &amp; Return to Event
                      </button>
                    </div>
                  </div>
                )
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default EventDetailPage;
