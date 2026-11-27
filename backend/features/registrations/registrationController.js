import Registration from './registrationModel.js';
import Event from '../events/eventModel.js';
import PaymentProof from '../payments/paymentModel.js';
import { saveUploadedFile } from '../../utils/fileStorage.js';
import { AppError } from '../../utils/AppError.js';
import { sendFreeEventRegistrationEmail } from '../../utils/emailService.js';
import { uploadAuditFileToGmailDrive } from '../../utils/googleDriveService.js';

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
  if (event.capacity && event.capacity > 0 && (event.registeredCount || 0) >= event.capacity) {
    return next(new AppError('Registration seats are full for this event.', 400));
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

  // Parse group members if provided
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

  // Check existing registration
  const duplicateQuery = {
    eventId,
    status: { $in: ['REGISTERED', 'WAITLISTED', 'ATTENDED'] },
    $or: [{ email: regEmail }, ...(userId ? [{ userId }] : [])],
  };

  const existing = await Registration.findOne(duplicateQuery);
  if (existing) {
    const whatsappLink = event.whatsappGroupUrl || event.whatsappLink || 'https://chat.whatsapp.com/ACES-KBTCOE-Events';
    return res.status(200).json({
      success: true,
      alreadyRegistered: true,
      message: 'You are already registered for this event.',
      registration: existing,
      ticketId: existing.ticketId,
      whatsappGroupUrl: whatsappLink,
    });
  }

  const isPaid = Boolean(event.isPaid);
  const fee = event.fee || event.feeAmountInPaise || 0;
  const utr = utrReference || utrNumber || '';

  // Generate unique Ticket ID first so screenshot filename embeds event code & registration ticket
  const randomHex = Math.random().toString(36).substring(2, 7).toUpperCase();
  const timeSlice = Date.now().toString().slice(-4);
  const ticketId = `ACES-${event.category || 'EVT'}-${randomHex}${timeSlice}`;
  const eventCode = (event.eventCode || event.slug || 'EVT').toUpperCase().replace(/[^A-Z0-9_-]/g, '');

  // Process payment screenshot upload if present with Event custom code and registration ticket ID
  let screenshotUrl = '';
  const hasBuffer = Boolean(req.file?.buffer && req.file.buffer.length <= 12 * 1024 * 1024);
  const storedReceiptBuffer = hasBuffer ? req.file.buffer : null;
  const storedReceiptMime = req.file?.mimetype || 'image/png';

  if (req.file) {
    try {
      const customFilename = `${eventCode}_${ticketId}_receipt`;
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
      eventFolderName: `ACES_${eventCode}_Audit`,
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

  // Initial registration status
  let initialStatus = 'REGISTERED';
  let initialPaymentStatus = 'FREE';

  if (isPaid) {
    if (screenshotUrl || storedReceiptBuffer || utr) {
      initialStatus = 'WAITLISTED';
      initialPaymentStatus = 'PROOF_SUBMITTED';
    } else {
      initialStatus = 'WAITLISTED';
      initialPaymentStatus = 'AWAITING_PAYMENT';
    }
  }

  const registration = await Registration.create({
    ticketId,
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
    isGroupRegistration: Boolean(isGroupRegistration || parsedGroupMembers.length > 0),
    groupName: groupName || (isGroupRegistration ? `${regName}'s Team` : ''),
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

  const whatsappGroupUrl = event.whatsappGroupUrl || event.whatsappLink || 'https://chat.whatsapp.com/ACES-KBTCOE-Events';

  if (!isPaid) {
    await Event.findByIdAndUpdate(eventId, {
      $inc: { registrationCount: 1, registeredCount: 1 },
    });

    const formattedDate = (event.startDate || event.eventDate)
      ? new Date(event.startDate || event.eventDate).toLocaleDateString('en-IN', {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        })
      : 'Date to be announced';

    // Send confirmation pass email immediately for free event registration with rich event dossier
    sendFreeEventRegistrationEmail({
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
      isGroupRegistration: Boolean(isGroupRegistration || parsedGroupMembers.length > 0),
      groupName: groupName || (isGroupRegistration ? `${regName}'s Team` : ''),
      groupMembers: parsedGroupMembers,
    }).catch((err) => console.error('[FreeEventEmail Error]', err.message));
  }

  res.status(201).json({
    success: true,
    message: isPaid
      ? (screenshotUrl || utr
          ? 'Registration received with payment screenshot! Verification is underway.'
          : 'Registration recorded. Please upload payment proof to confirm your slot.')
      : 'Successfully registered for event!',
    registration,
    ticketId,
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

  await Event.findByIdAndUpdate(registration.eventId, {
    $inc: { registrationCount: -1, registeredCount: -1 },
  });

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
    .sort({ createdAt: -1 });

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

  if (['CLOSED', 'COMPLETED'].includes(eventStatus)) {
    return res.status(400).json({
      success: false,
      message: `Attendance scanning is locked because "${eventTitle}" is ${eventStatus}.`,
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
    message: eventMismatchNotice
      ? `✓ Attendance confirmed for ${attendeeName}! (${eventMismatchNotice})`
      : `✓ Attendance confirmed for ${attendeeName}!`,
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

  const attendees = await Registration.find({ eventId }).sort({ createdAt: 1 });

  const headers = 'Name,Email,Department,Academic Year,PRN,Phone,Status,Payment Status,Attended,Registered At\n';
  const rows = attendees
    .map(
      (a) =>
        `"${a.fullName || a.name}","${a.email}","${a.department || ''}","${a.academicYear || ''}","${a.prn || a.prnOrRoll || ''}","${a.phone || ''}","${a.status}","${a.paymentStatus}","${a.attended ? 'Yes' : 'No'}","${a.createdAt.toISOString()}"`
    )
    .join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${event.slug}-attendees.csv"`);
  res.status(200).send(headers + rows);
};
