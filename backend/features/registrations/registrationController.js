import Registration from './registrationModel.js';
import Event from '../events/eventModel.js';
import PaymentProof from '../payments/paymentModel.js';
import { saveUploadedFile } from '../../utils/fileStorage.js';
import { AppError } from '../../utils/AppError.js';
import { sendFreeEventRegistrationEmail } from '../../utils/emailService.js';
import { uploadAuditFileToGmailDrive } from '../../utils/googleDriveService.js';
import { recalculateEventConfirmedCount } from '../../utils/eventCount.js';
import {
  normalizeEventSerialPrefix,
  formatSerialTicketCode,
  formatSerialBadge,
} from '../../utils/ticketCode.js';

async function assignNextSerialTicket(event) {
  const prefix = normalizeEventSerialPrefix(event);
  if (!event.ticketSequence) {
    const existingCount = await Registration.countDocuments({ eventId: event._id });
    if (existingCount > 0) {
      await Event.findOneAndUpdate(
        {
          _id: event._id,
          $or: [{ ticketSequence: { $exists: false } }, { ticketSequence: 0 }],
        },
        { $max: { ticketSequence: existingCount } }
      );
    }
  }

  for (let attempt = 0; attempt < 25; attempt++) {
    const incremented = await Event.findByIdAndUpdate(
      event._id,
      { $inc: { ticketSequence: 1 } },
      { new: true }
    );
    const seq = Math.max(1, Number(incremented?.ticketSequence) || 1);
    const candidateTicketId = formatSerialTicketCode(prefix, seq);
    const collision = await Registration.exists({ ticketId: candidateTicketId });
    if (!collision) {
      return { serialNumber: seq, ticketId: candidateTicketId, prefix };
    }
  }

  const fallbackSeq = Date.now();
  return {
    serialNumber: fallbackSeq,
    ticketId: formatSerialTicketCode(prefix, fallbackSeq),
    prefix,
  };
}

export const registerForEvent = async (req, res, next) => {
  const body = req.validatedBody || req.body || {};
  const {
    eventId,
    fullName,
    name,
    email,
    department,
    academicYear,
    prn,
    prnOrRoll,
    phone,
    college,
    notes,
    isGroupRegistration,
    groupName,
    utrNumber,
    utrReference,
    payerUpiId,
  } = body;

  const userId = req.userId || null;

  if (!eventId) {
    return next(new AppError('eventId is required', 400));
  }

  const event = await Event.findById(eventId);
  if (!event) {
    return next(new AppError('Event not found', 404));
  }

  if (event.status !== 'PUBLISHED') {
    return next(new AppError('Registrations are currently closed for this event', 400));
  }
  if (event.registrationDeadline && new Date(event.registrationDeadline) < new Date()) {
    return next(new AppError('The registration deadline for this event has passed.', 400));
  }

  // Determine user information
  const regName = fullName || name || req.user?.fullName || req.user?.name;
  const regEmail = (email || req.user?.email || '').trim().toLowerCase();
  const regDept = department || req.user?.department || 'Computer Engineering';
  const regYear = academicYear || req.user?.academicYear || 'SE';
  const regPrn = prnOrRoll || prn || req.user?.prn || '';
  const regPhone = phone || req.user?.phone || '';
  const regCollege = college || "MVPS's K.B.T. College of Engineering, Nashik";

  if (!regName) {
    return next(new AppError('Participant name is required', 400));
  }
  if (!regEmail) {
    return next(new AppError('Email address is required', 400));
  }

  // Parse and clean group members if provided
  let parsedGroupMembers = [];
  if (body.groupMembers) {
    if (typeof body.groupMembers === 'string') {
      try {
        parsedGroupMembers = JSON.parse(body.groupMembers);
      } catch {
        parsedGroupMembers = [];
      }
    } else if (Array.isArray(body.groupMembers)) {
      parsedGroupMembers = body.groupMembers;
    }
  }
  parsedGroupMembers = (Array.isArray(parsedGroupMembers) ? parsedGroupMembers : [])
    .filter((m) => m && (m.name?.trim() || m.email?.trim() || m.phone?.trim() || m.prn?.trim()))
    .map((m) => ({
      name: (m.name || '').trim(),
      email: (m.email || '').trim().toLowerCase(),
      phone: (m.phone || '').trim(),
      prn: (m.prn || '').trim(),
      role: m.role || 'Member',
    }));

  const isGroup = Boolean(isGroupRegistration === true || isGroupRegistration === 'true' || parsedGroupMembers.length > 0);
  if (isGroup && event.isGroupEvent && !(groupName && groupName.trim())) {
    return next(new AppError('Team / Group name is required for group events.', 400));
  }
  for (let i = 0; i < parsedGroupMembers.length; i++) {
    if (!parsedGroupMembers[i].name || parsedGroupMembers[i].name.length < 2) {
      return next(new AppError(`Co-participant #${i + 2} full name (at least 2 characters) is required.`, 400));
    }
  }

  const isPaid = Boolean(event.isPaid);
  const fee = event.fee || event.feeAmountInPaise || 0;
  const utr = (utrReference || utrNumber || '').trim();
  const whatsappGroupUrl =
    event.whatsappGroupUrl || event.whatsappLink || 'https://chat.whatsapp.com/ACES-KBTCOE-Events';

  // Check existing registration first so already-registered users don't fail on capacity check
  const duplicateQuery = {
    eventId,
    status: { $in: ['REGISTERED', 'CONFIRMED', 'WAITLISTED', 'ATTENDED'] },
    $or: [{ email: regEmail }, ...(userId ? [{ userId }] : [])],
  };

  const existing = await Registration.findOne(duplicateQuery);
  if (existing) {
    // If existing registration had its payment REJECTED and user is submitting fresh proof, allow re-submission
    if (isPaid && existing.paymentStatus === 'REJECTED' && (utr || req.file)) {
      const serialPrefix = normalizeEventSerialPrefix(event);
      const retryReceiptBuffer = req.file?.buffer && req.file.buffer.length <= 12 * 1024 * 1024 ? req.file.buffer : null;
      const retryReceiptMime = req.file?.mimetype || 'image/png';
      let retryScreenshotUrl = existing.paymentScreenshotUrl || '';

      if (req.file) {
        try {
          retryScreenshotUrl = await saveUploadedFile(req.file, 'payments', `${existing.ticketId}_retry`);
        } catch (err) {
          console.warn('Retry screenshot upload warning:', err.message);
        }
      }

      let retryDriveMeta = {};
      if (req.file?.buffer) {
        const ext = retryReceiptMime.includes('webp')
          ? 'webp'
          : retryReceiptMime.includes('jpeg') || retryReceiptMime.includes('jpg')
          ? 'jpg'
          : 'png';
        const safeStudent = regName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24);
        const driveRes = await uploadAuditFileToGmailDrive({
          buffer: req.file.buffer,
          fileName: `${existing.ticketId}_${safeStudent}_${utr || 'RETRY'}.${ext}`,
          mimeType: retryReceiptMime,
          eventFolderName: `${serialPrefix}_Audit`,
        }).catch(() => null);
        if (driveRes?.uploaded) {
          retryDriveMeta = {
            driveFileId: driveRes.fileId,
            driveUrl: driveRes.viewUrl,
            driveFolderUrl: driveRes.folderUrl || '',
            driveAccountEmail: driveRes.gmailAccount || '',
            driveSyncedAt: new Date(),
          };
        }
      }

      const proofDoc = await PaymentProof.create({
        registrationId: existing._id,
        eventId,
        userId: userId || undefined,
        amountInPaise: fee,
        expectedAmount: fee,
        utrNumber: utr || `UTR-RETRY-${existing.ticketId}`,
        utrReference: utr || `UTR-RETRY-${existing.ticketId}`,
        payerUpiId: payerUpiId || '',
        receiptData: retryReceiptBuffer,
        receiptMimeType: retryReceiptMime,
        receiptUrl: retryScreenshotUrl,
        verificationStatus: 'PENDING',
        status: 'PENDING',
        ...retryDriveMeta,
      });

      existing.paymentStatus = 'PROOF_SUBMITTED';
      existing.status = 'WAITLISTED';
      if (utr) existing.utrReference = utr;
      if (retryScreenshotUrl) existing.paymentScreenshotUrl = retryScreenshotUrl;
      if (retryDriveMeta.driveUrl) existing.paymentDriveUrl = retryDriveMeta.driveUrl;
      existing.paymentSubmissionId = proofDoc._id;
      await existing.save();

      return res.status(200).json({
        success: true,
        resubmitted: true,
        message: 'Updated payment proof submitted! Your official QR pass will unlock after admin confirmation.',
        registration: existing,
        ticketId: existing.ticketId,
        whatsappGroupUrl,
      });
    }

    return res.status(200).json({
      success: true,
      alreadyRegistered: true,
      message: isPaid && !['VERIFIED', 'PAYMENT_VERIFIED'].includes(existing.paymentStatus)
        ? 'You have already registered with this email. Your payment verification is underway.'
        : 'You are already registered for this event.',
      registration: existing,
      ticketId: existing.ticketId,
      whatsappGroupUrl,
    });
  }

  // Enforce real-time seat capacity based strictly on confirmed (free / payment-verified) registrations
  const liveConfirmedCount = await recalculateEventConfirmedCount(eventId);
  if (event.capacity && event.capacity > 0 && liveConfirmedCount >= event.capacity) {
    return next(new AppError('Registration seats are full for this event.', 400));
  }

  // For paid events, require UTR reference or payment receipt screenshot upfront
  if (isPaid && !utr && !req.file) {
    return next(
      new AppError(
        'For paid events, please provide your UPI Transaction Reference (UTR) or payment screenshot.',
        400
      )
    );
  }

  // Assign sequential event serial Ticket ID (e.g. ACES-CODEQUEST01, 02, 03...)
  const { serialNumber, ticketId, prefix: serialPrefix } = await assignNextSerialTicket(event);

  // Process payment screenshot upload if present with sequential serial ticket ID
  let screenshotUrl = '';
  const hasBuffer = Boolean(req.file?.buffer && req.file.buffer.length <= 12 * 1024 * 1024);
  const storedReceiptBuffer = hasBuffer ? req.file.buffer : null;
  const storedReceiptMime = req.file?.mimetype || 'image/png';

  if (req.file) {
    try {
      const customFilename = `${ticketId}_receipt`;
      screenshotUrl = await saveUploadedFile(req.file, 'payments', customFilename);
    } catch (err) {
      console.warn('Screenshot upload warning:', err.message);
    }
  }

  let driveMeta = {};
  if (isPaid && req.file?.buffer) {
    const ext = storedReceiptMime.includes('webp')
      ? 'webp'
      : storedReceiptMime.includes('jpeg') || storedReceiptMime.includes('jpg')
      ? 'jpg'
      : 'png';
    const safeStudent = regName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24);
    const driveRes = await uploadAuditFileToGmailDrive({
      buffer: req.file.buffer,
      fileName: `${ticketId}_${safeStudent}_${utr || 'RECEIPT'}.${ext}`,
      mimeType: storedReceiptMime,
      eventFolderName: `${serialPrefix}_Audit`,
    }).catch(() => null);

    if (driveRes?.uploaded) {
      driveMeta = {
        driveFileId: driveRes.fileId,
        driveUrl: driveRes.viewUrl,
        driveFolderUrl: driveRes.folderUrl || '',
        driveAccountEmail: driveRes.gmailAccount || '',
        driveSyncedAt: new Date(),
      };
    }
  }

  // Initial registration status (paid stays WAITLISTED / uncounted until admin verifies)
  let initialStatus = 'REGISTERED';
  let initialPaymentStatus = 'FREE';

  if (isPaid) {
    initialStatus = 'WAITLISTED';
    initialPaymentStatus = 'PROOF_SUBMITTED';
  }

  const registration = await Registration.create({
    ticketId,
    serialNumber,
    eventId,
    userId,
    fullName: regName,
    name: regName,
    email: regEmail,
    department: regDept,
    academicYear: regYear,
    prn: regPrn,
    prnOrRoll: regPrn,
    phone: regPhone,
    college: regCollege,
    isGroupRegistration: isGroup,
    groupName: groupName?.trim() || (isGroup ? `${regName}'s Team` : ''),
    groupMembers: parsedGroupMembers,
    paymentScreenshotUrl: screenshotUrl,
    paymentDriveUrl: driveMeta.driveUrl || '',
    utrReference: utr,
    status: initialStatus,
    paymentStatus: initialPaymentStatus,
    isPaidEvent: isPaid,
    amountDue: fee,
    notes,
  });

  // If paid proof submitted, also create a PaymentProof entry retaining receipt binary + Google Drive audit copy
  if (isPaid && (screenshotUrl || storedReceiptBuffer || utr)) {
    try {
      const proofDoc = await PaymentProof.create({
        registrationId: registration._id,
        eventId,
        userId: userId || undefined,
        amountInPaise: fee,
        expectedAmount: fee,
        utrNumber: utr || `UTR-REF-${ticketId}`,
        utrReference: utr || `UTR-REF-${ticketId}`,
        payerUpiId: payerUpiId || '',
        receiptData: storedReceiptBuffer,
        receiptMimeType: storedReceiptMime,
        receiptUrl: screenshotUrl || '',
        verificationStatus: 'PENDING',
        status: 'PENDING',
        ...driveMeta,
      });
      if (driveMeta.driveFolderUrl && !event.auditDriveFolderUrl) {
        await Event.findByIdAndUpdate(eventId, { auditDriveFolderUrl: driveMeta.driveFolderUrl });
      }
      if (proofDoc) {
        await Registration.findByIdAndUpdate(registration._id, {
          paymentSubmissionId: proofDoc._id,
        });
      }
    } catch (err) {
      console.warn('PaymentProof log creation warning:', err.message);
    }
  }

  let confirmedCount = liveConfirmedCount;
  let emailResult = null;

  if (!isPaid) {
    confirmedCount = await recalculateEventConfirmedCount(eventId);

    const formattedDate = (event.startDate || event.eventDate)
      ? new Date(event.startDate || event.eventDate).toLocaleDateString('en-IN', {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        })
      : 'Date to be announced';

    // Send confirmation pass email immediately for free event registration with rich event dossier
    emailResult = await sendFreeEventRegistrationEmail({
      to: regEmail,
      studentName: regName,
      eventTitle: event.title,
      eventCode: event.eventCode || '',
      category: event.category || 'WORKSHOP',
      description: event.shortDescription || event.subtitle || event.description || '',
      ticketId,
      eventDate: formattedDate,
      timeString: event.timeString || '10:00 AM - 1:00 PM',
      venue: event.venue || 'Dept. of Computer Engineering, MVPS KBTCOE Nashik',
      whatsappGroupUrl,
      posterUrl: event.posterUrl || '',
      isGroupRegistration: isGroup,
      groupName: groupName?.trim() || (isGroup ? `${regName}'s Team` : ''),
      groupMembers: parsedGroupMembers,
    }).catch((err) => ({
      success: false,
      userMessage: err.message,
      hint: 'Check email SMTP settings in Admin Panel -> Website Contents.',
    }));
  }

  const emailSkipped = !isPaid ? Boolean(emailResult?.skipped) : false;
  const emailDelivered = !isPaid ? Boolean(emailResult?.success && !emailSkipped) : false;
  const emailError =
    !isPaid && emailResult && !emailResult.success && !emailSkipped
      ? emailResult.userMessage || emailResult.error
      : null;
  const emailHint = !isPaid && emailError ? emailResult.hint || null : null;

  res.status(201).json({
    success: true,
    message: isPaid
      ? 'Registration and payment proof received! Your pass status is saved on this device and your QR Entry Pass unlocks here once verified by an Admin.'
      : emailError
      ? `Registration confirmed! Save your QR pass below (confirmation email failed: ${emailError}).`
      : emailDelivered
      ? 'Successfully registered for event! Your Event Pass QR is ready below and has been sent to your email.'
      : 'Successfully registered for event! Your Event Entry Pass & QR Code are ready below.',
    registration,
    serialNumber: registration.serialNumber,
    ticketId,
    qrPassUnlocked: !isPaid,
    whatsappGroupUrl,
    confirmedCount,
    emailDelivered: !isPaid ? emailDelivered : null,
    emailSkipped: !isPaid ? emailSkipped : null,
    emailError,
    emailHint,
  });
};

/**
 * Public device pass/status lookup by (eventId + ticketId) or verified recovery (eventId + email + phone).
 * Keeps private student lists protected while letting registered devices display current Pass or Verification status.
 */
export const getRegistrationStatusByDevice = async (req, res, next) => {
  const { eventId, ticketId, email, phone } = req.query;
  if (!eventId || !String(eventId).match(/^[0-9a-fA-F]{24}$/)) {
    return next(new AppError('Valid eventId is required.', 400));
  }

  let registration = null;

  if (ticketId && String(ticketId).trim()) {
    const normalizedTicket = String(ticketId).trim().toUpperCase();
    registration = await Registration.findOne({
      eventId,
      ticketId: normalizedTicket,
      status: { $ne: 'CANCELLED' },
    }).populate('eventId', 'title slug venue isPaid startDate endDate timeString whatsappGroupUrl whatsappLink');
  } else if (email && phone && String(phone).replace(/\D/g, '').length >= 6) {
    const cleanEmail = String(email).trim().toLowerCase();
    const digits = String(phone).replace(/\D/g, '');
    const lastDigits = digits.slice(-8);
    const candidates = await Registration.find({
      eventId,
      email: cleanEmail,
      status: { $ne: 'CANCELLED' },
    }).populate('eventId', 'title slug venue isPaid startDate endDate timeString whatsappGroupUrl whatsappLink');
    registration = candidates.find((c) => String(c.phone || '').replace(/\D/g, '').endsWith(lastDigits)) || null;
  } else {
    return next(new AppError('Provide either ticketId or registered email + phone number.', 400));
  }

  if (!registration) {
    return res.status(200).json({
      success: true,
      registered: false,
      registration: null,
    });
  }

  let rejectionReason = '';
  if (registration.paymentStatus === 'REJECTED') {
    const latestProof = await PaymentProof.findOne({ registrationId: registration._id })
      .sort({ createdAt: -1 })
      .select('rejectionReason');
    rejectionReason = latestProof?.rejectionReason || 'Payment proof was rejected by coordinator.';
  }

  const ev = registration.eventId;
  const isPaidEv = Boolean(ev?.isPaid ?? registration.isPaidEvent);
  const qrPassUnlocked =
    !isPaidEv || ['VERIFIED', 'PAYMENT_VERIFIED'].includes(registration.paymentStatus);
  const whatsappGroupUrl =
    ev?.whatsappGroupUrl || ev?.whatsappLink || 'https://chat.whatsapp.com/ACES-KBTCOE-Events';

  return res.status(200).json({
    success: true,
    registered: true,
    qrPassUnlocked,
    registration: {
      _id: registration._id,
      serialNumber: registration.serialNumber,
      ticketId: registration.ticketId,
      fullName: registration.fullName || registration.name,
      email: registration.email,
      phone: registration.phone || '',
      status: registration.status,
      paymentStatus: registration.paymentStatus,
      isPaidEvent: isPaidEv,
      qrPassUnlocked,
      amountDue: registration.amountDue || 0,
      groupName: registration.groupName || '',
      attended: Boolean(registration.attended),
      utrReference: registration.utrReference || '',
      rejectionReason,
    },
    whatsappGroupUrl,
  });
};

export const cancelRegistration = async (req, res, next) => {
  const { id } = req.params;
  const registration = await Registration.findById(id);
  if (!registration) {
    return next(new AppError('Registration not found', 404));
  }

  if (registration.userId?.toString() !== req.userId && !['SUPER_ADMIN', 'ADMIN'].includes(req.user?.role)) {
    return next(new AppError('Unauthorized', 403));
  }

  const event = await Event.findById(registration.eventId);
  if (event && ['CLOSED', 'COMPLETED'].includes(event.status)) {
    return next(
      new AppError(
        `Registration actions are locked because this event status is ${event.status}.`,
        400
      )
    );
  }

  registration.status = 'CANCELLED';
  await registration.save();

  await recalculateEventConfirmedCount(registration.eventId);

  res.status(200).json({
    success: true,
    message: 'Registration cancelled',
  });
};

export const getMyRegistrations = async (req, res) => {
  const registrations = await Registration.find({
    userId: req.userId,
    status: { $ne: 'CANCELLED' },
  })
    .populate('eventId')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: registrations.length,
    registrations,
  });
};

export const getEventAttendees = async (req, res) => {
  const { eventId } = req.params;
  const attendees = await Registration.find({ eventId })
    .populate('userId', 'fullName name email prn department phone')
    .sort({ serialNumber: 1, createdAt: 1 });

  res.status(200).json({
    success: true,
    count: attendees.length,
    attendees,
    registrations: attendees,
  });
};

export const updateAttendance = async (req, res, next) => {
  const { id } = req.params;
  const { status, attended } = req.validatedBody || req.body;

  const existingReg = await Registration.findById(id).populate('eventId');
  if (!existingReg) {
    return next(new AppError('Registration not found', 404));
  }

  const linkedEvent = existingReg.eventId;
  if (linkedEvent && ['CLOSED', 'COMPLETED'].includes(linkedEvent.status)) {
    return next(
      new AppError(
        `Attendance actions are locked because this event status is ${linkedEvent.status}.`,
        400
      )
    );
  }
  if (existingReg.status === 'CANCELLED') {
    return next(new AppError('Cannot update attendance for a cancelled registration.', 400));
  }
  const requiresPayment = Boolean(existingReg.isPaidEvent || linkedEvent?.isPaid);
  if (requiresPayment && !['VERIFIED', 'PAYMENT_VERIFIED'].includes(existingReg.paymentStatus)) {
    return next(
      new AppError(
        `Cannot mark attendance for ${existingReg.fullName || existingReg.name}: payment status is ${existingReg.paymentStatus}. Verify payment first.`,
        400
      )
    );
  }

  const newStatus = status || (attended ? 'ATTENDED' : 'REGISTERED');
  const isAttended = newStatus === 'ATTENDED';

  const registration = await Registration.findByIdAndUpdate(
    id,
    {
      status: newStatus,
      attended: isAttended,
      attendanceMarkedAt: isAttended ? new Date() : null,
      attendanceMarkedBy: isAttended ? (req.user?.fullName || req.user?.name || 'Admin') : '',
    },
    { new: true }
  );

  res.status(200).json({
    success: true,
    message: 'Attendance updated successfully',
    registration,
  });
};

export const scanAttendanceCheckIn = async (req, res, next) => {
  const { ticketId, qrData, eventId, prn, email } = req.validatedBody || req.body;
  let rawCode = (qrData || ticketId || prn || email || '').trim();

  if (!rawCode) {
    return next(new AppError('No ticket code or QR data provided for check-in', 400));
  }

  // Smart parser: handles JSON string, check-in URLs with query param, or raw ticket ID
  let parsedTicket = rawCode;
  if (rawCode.startsWith('{') && rawCode.endsWith('}')) {
    try {
      const obj = JSON.parse(rawCode);
      parsedTicket = obj.ticketId || obj.ticket || obj.id || rawCode;
    } catch {}
  } else if (rawCode.includes('http') || rawCode.includes('?')) {
    try {
      const url = new URL(rawCode);
      parsedTicket = url.searchParams.get('ticketId') || url.searchParams.get('ticket') || parsedTicket;
    } catch {}
  }

  // Extract ACES ticket ID if embedded in string
  const ticketMatch = parsedTicket.match(/ACES-[A-Z0-9-]+/i);
  const targetTicketId = ticketMatch ? ticketMatch[0].toUpperCase() : parsedTicket;

  // Search query
  const query = {
    $or: [
      { ticketId: targetTicketId },
      { ticketId: new RegExp(`^${targetTicketId}$`, 'i') },
      { prn: rawCode },
      { prnOrRoll: rawCode },
      { email: rawCode.toLowerCase() },
    ],
  };

  if (eventId) {
    query.eventId = eventId;
  }

  let registration = await Registration.findOne(query).populate('eventId');
  let eventMismatchNotice = null;

  // Fallback: If not found under eventId, search across all events
  if (!registration && eventId) {
    const fallbackQuery = {
      $or: [
        { ticketId: targetTicketId },
        { ticketId: new RegExp(`^${targetTicketId}$`, 'i') },
        { prn: rawCode },
        { prnOrRoll: rawCode },
        { email: rawCode.toLowerCase() },
      ],
    };
    const otherEventReg = await Registration.findOne(fallbackQuery).populate('eventId');
    if (otherEventReg) {
      registration = otherEventReg;
      eventMismatchNotice = `Scanned ticket is for "${otherEventReg.eventId?.title || 'Another Event'}"`;
    }
  }

  if (!registration) {
    return res.status(404).json({
      success: false,
      message: `No registration found matching ticket code or PRN: "${targetTicketId}"`,
      scannedCode: targetTicketId,
    });
  }

  const eventTitle = registration.eventId?.title || 'ACES Event';
  const eventStatus = registration.eventId?.status;
  const attendeeName = registration.fullName || registration.name || 'Participant';

  const isPaidEvent = Boolean(registration.isPaidEvent || registration.eventId?.isPaid);
  const rawPaymentStatus = String(
    registration.paymentStatus || (isPaidEvent ? 'PROOF_SUBMITTED' : 'FREE')
  ).toUpperCase();
  const paymentVerified = !isPaidEvent
    ? true
    : ['VERIFIED', 'PAYMENT_VERIFIED'].includes(rawPaymentStatus);
  const paymentLabelMap = {
    FREE: 'Free Event Pass (OK)',
    NOT_APPLICABLE: 'Free Event Pass (OK)',
    VERIFIED: 'Payment Verified (OK)',
    PAYMENT_VERIFIED: 'Payment Verified (OK)',
    PROOF_SUBMITTED: 'Payment Pending Verification',
    PAYMENT_SUBMITTED: 'Payment Pending Verification',
    AWAITING_PAYMENT: 'Awaiting Payment Proof',
    REJECTED: 'Payment Rejected',
    PAYMENT_FAILED: 'Payment Failed',
  };
  const amountPaise =
    registration.amountDue || registration.eventId?.fee || registration.eventId?.feeAmountInPaise || 0;
  const paymentCheck = {
    isPaidEvent,
    paymentStatus: rawPaymentStatus,
    paymentStatusLabel: paymentLabelMap[rawPaymentStatus] || rawPaymentStatus,
    paymentVerified,
    paymentAlert: !paymentVerified,
    amountInPaise: amountPaise,
    amountRupees: (amountPaise / 100).toFixed(2),
    utrReference: registration.utrReference || '',
    paymentSubmissionId: registration.paymentSubmissionId || null,
  };

  if (['CLOSED', 'COMPLETED'].includes(eventStatus)) {
    return res.status(400).json({
      success: false,
      message: `Attendance scanning is locked because "${eventTitle}" is ${eventStatus}.`,
      registration,
      eventTitle,
      paymentCheck,
      paymentAlert: paymentCheck.paymentAlert,
    });
  }

  if (registration.status === 'CANCELLED') {
    return res.status(400).json({
      success: false,
      message: `Registration for ${attendeeName} was cancelled and cannot check in.`,
      registration,
      eventTitle,
      paymentCheck,
      paymentAlert: paymentCheck.paymentAlert,
    });
  }

  if (!paymentVerified) {
    return res.status(400).json({
      success: false,
      paymentAlert: true,
      paymentCheck,
      message: `ALERT: Payment NOT Verified (${paymentCheck.paymentStatusLabel}) for ${attendeeName}. Entry blocked until payment is verified by an Admin!`,
      registration,
      eventTitle,
    });
  }

  // Check if attendee was already checked in
  if (registration.attended) {
    return res.status(200).json({
      success: true,
      alreadyCheckedIn: true,
      newlyCheckedIn: false,
      paymentAlert: false,
      paymentCheck,
      message: `⚠️ ${attendeeName} was ALREADY checked in!`,
      checkedInAt: registration.attendanceMarkedAt,
      checkedInBy: registration.attendanceMarkedBy || 'Desk Admin',
      registration,
      eventTitle,
    });
  }

  // Mark attendance
  registration.attended = true;
  registration.status = 'ATTENDED';
  registration.attendanceMarkedAt = new Date();
  registration.attendanceMarkedBy = req.user?.fullName || req.user?.name || 'ACES Admin';
  await registration.save();

  return res.status(200).json({
    success: true,
    alreadyCheckedIn: false,
    newlyCheckedIn: true,
    paymentAlert: false,
    paymentCheck,
    message: eventMismatchNotice
      ? `✓ Attendance ticked (PRESENT) for ${attendeeName}! (${eventMismatchNotice})`
      : `✓ Attendance ticked (PRESENT) for ${attendeeName}!`,
    registration,
    eventTitle,
    mismatchNotice: eventMismatchNotice,
  });
};

export const exportAttendeesCSV = async (req, res, next) => {
  const { eventId } = req.params;
  const event = await Event.findById(eventId);
  if (!event) {
    return next(new AppError('Event not found', 404));
  }

  const serialPrefix = normalizeEventSerialPrefix(event);
  const attendees = await Registration.find({ eventId }).sort({ serialNumber: 1, createdAt: 1 });

  const clean = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers =
    'Serial No,Serial Code (Ticket ID),Name,Email,Department,Academic Year,PRN,Phone,Status,Payment Status,Attended,Registered At\n';
  const rows = attendees
    .map((a, idx) =>
      [
        clean(formatSerialBadge(a.serialNumber || idx + 1, a.ticketId)),
        clean(a.ticketId || ''),
        clean(a.fullName || a.name),
        clean(a.email),
        clean(a.department || ''),
        clean(a.academicYear || ''),
        clean(a.prn || a.prnOrRoll || ''),
        clean(a.phone || ''),
        clean(a.status),
        clean(a.paymentStatus),
        clean(a.attended ? 'Yes' : 'No'),
        clean(a.createdAt ? new Date(a.createdAt).toISOString() : ''),
      ].join(',')
    )
    .join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${serialPrefix}-attendees.csv"`);
  res.status(200).send(headers + rows);
};
