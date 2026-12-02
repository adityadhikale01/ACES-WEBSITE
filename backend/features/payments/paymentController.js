import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import PaymentProof from './paymentModel.js';
import Registration from '../registrations/registrationModel.js';
import Event from '../events/eventModel.js';
import { saveUploadedFile } from '../../utils/fileStorage.js';
import {
  sendPaymentVerifiedEmail,
  sendPaymentRejectedEmail,
} from '../../utils/emailService.js';
import {
  getGoogleDriveConfig,
  uploadAuditFileToGmailDrive,
} from '../../utils/googleDriveService.js';
import { deleteFromCloudinaryByUrl } from '../../config/cloudinary.js';
import { recalculateEventConfirmedCount } from '../../utils/eventCount.js';
import { normalizeEventSerialPrefix, formatSerialBadge } from '../../utils/ticketCode.js';
import { AppError } from '../../utils/AppError.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../..');

function cleanCsvCell(v) {
  return `"${String(v ?? '').replace(/"/g, '""')}"`;
}

async function resolvePaymentBuffer(payment) {
  if (payment.receiptData && payment.receiptData.length > 0) {
    return {
      buffer: payment.receiptData,
      mimeType: payment.receiptMimeType || 'image/png',
    };
  }
  const url = payment.receiptUrl || payment.registrationId?.paymentScreenshotUrl || '';
  if (url.startsWith('/uploads/')) {
    const candidates = [
      path.join(projectRoot, url),
      path.join(projectRoot, 'backend', url),
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        const lower = filePath.toLowerCase();
        const mimeType = lower.endsWith('.webp')
          ? 'image/webp'
          : lower.endsWith('.jpg') || lower.endsWith('.jpeg')
          ? 'image/jpeg'
          : 'image/png';
        return { buffer: fs.readFileSync(filePath), mimeType };
      }
    }
  } else if (/^https?:\/\//i.test(url)) {
    try {
      const resp = await fetch(url);
      if (resp.ok) {
        const arrBuf = await resp.arrayBuffer();
        const mimeType = resp.headers.get('content-type') || payment.receiptMimeType || 'image/png';
        return { buffer: Buffer.from(arrBuf), mimeType };
      }
    } catch {
      // Ignore unreachable URL
    }
  }
  return null;
}

export const submitPaymentProof = async (req, res, next) => {
  const { registrationId, utrNumber, utrReference, payerUpiId } = req.validatedBody || req.body;
  const utr = utrNumber || utrReference;
  const file = req.file;

  if (!registrationId) {
    return next(new AppError('registrationId is required', 400));
  }
  if (!utr) {
    return next(new AppError('Transaction Reference / UTR number is required', 400));
  }

  const registration = await Registration.findById(registrationId).populate('eventId');
  if (!registration) {
    return next(new AppError('Registration not found', 404));
  }

  if (
    registration.userId &&
    req.userId &&
    registration.userId.toString() !== req.userId &&
    !['SUPER_ADMIN', 'ADMIN'].includes(req.user?.role)
  ) {
    return next(new AppError('Unauthorized access to registration', 403));
  }

  const event = registration.eventId;
  if (!event || !event.isPaid) {
    return next(new AppError('This event does not require payment', 400));
  }
  if (['CLOSED', 'COMPLETED'].includes(event.status)) {
    return next(
      new AppError(`Payment submission is locked because this event is ${event.status}.`, 400)
    );
  }

  const receiptData = file?.buffer && file.buffer.length <= 12 * 1024 * 1024 ? file.buffer : null;
  const receiptMimeType = file?.mimetype || 'image/png';
  let receiptUrl = '';

  const serialPrefix = normalizeEventSerialPrefix(event);
  const ticketId = registration.ticketId || `REG-${registration._id}`;

  if (file) {
    try {
      const customFilename = `${ticketId}_receipt`;
      receiptUrl = await saveUploadedFile(file, 'payments', customFilename);
    } catch {
      if (file.path) receiptUrl = file.path;
    }
  }

  let driveMeta = {};
  if (file?.buffer) {
    const ext = receiptMimeType.includes('webp')
      ? 'webp'
      : receiptMimeType.includes('jpeg') || receiptMimeType.includes('jpg')
      ? 'jpg'
      : 'png';
    const studentSafe = (registration.fullName || registration.name || 'Student')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 24);
    const driveRes = await uploadAuditFileToGmailDrive({
      buffer: file.buffer,
      fileName: `${ticketId}_${studentSafe}_${utr}.${ext}`,
      mimeType: receiptMimeType,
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

  const amount = event.fee || event.feeAmountInPaise || 0;

  const paymentProof = await PaymentProof.create({
    registrationId,
    eventId: event._id,
    userId: req.userId,
    amountInPaise: amount,
    expectedAmount: amount,
    utrNumber: utr,
    utrReference: utr,
    payerUpiId,
    receiptData,
    receiptMimeType,
    receiptUrl,
    verificationStatus: 'PENDING',
    status: 'PENDING',
    ...driveMeta,
  });

  await Registration.findByIdAndUpdate(registrationId, {
    paymentStatus: 'PROOF_SUBMITTED',
    paymentSubmissionId: paymentProof._id,
    ...(receiptUrl ? { paymentScreenshotUrl: receiptUrl } : {}),
    ...(driveMeta.driveUrl ? { paymentDriveUrl: driveMeta.driveUrl } : {}),
  });

  if (driveMeta.driveFolderUrl && !event.auditDriveFolderUrl) {
    await Event.findByIdAndUpdate(event._id, { auditDriveFolderUrl: driveMeta.driveFolderUrl });
  }

  const safeProof = paymentProof.toObject();
  delete safeProof.receiptData;

  res.status(201).json({
    success: true,
    message: 'Payment proof submitted successfully! Verification pending by ACES coordinators.',
    paymentProof: safeProof,
    submission: safeProof,
  });
};

export const getMyPayments = async (req, res) => {
  const payments = await PaymentProof.find({ userId: req.userId })
    .select('-receiptData')
    .populate('eventId')
    .populate('registrationId')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: payments.length,
    payments,
    submissions: payments,
  });
};

export const getPaymentScreenshot = async (req, res, next) => {
  const { id } = req.params;
  const payment = await PaymentProof.findById(id).populate('registrationId', 'paymentScreenshotUrl');
  if (!payment) {
    return next(new AppError('Payment proof not found', 404));
  }

  const isOwner = payment.userId ? payment.userId.toString() === req.userId : false;
  const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user?.role);
  if (!isOwner && !isAdmin) {
    return next(new AppError('Access forbidden: You cannot view this payment receipt', 403));
  }

  if (payment.receiptData && payment.receiptData.length > 0) {
    res.setHeader('Content-Type', payment.receiptMimeType || 'image/png');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    return res.status(200).send(payment.receiptData);
  }

  const resolved = await resolvePaymentBuffer(payment);
  if (resolved?.buffer) {
    res.setHeader('Content-Type', resolved.mimeType || 'image/png');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    return res.status(200).send(resolved.buffer);
  }

  const fallbackUrl =
    payment.receiptUrl || payment.registrationId?.paymentScreenshotUrl || payment.driveUrl;
  if (fallbackUrl && /^https?:\/\//i.test(fallbackUrl)) {
    return res.redirect(fallbackUrl);
  }

  return res.status(404).json({ success: false, message: 'Screenshot data unavailable' });
};

export const getAllPaymentsAdmin = async (req, res) => {
  const { status, search, eventId } = req.query;
  const filter = {};
  if (eventId && eventId !== 'ALL') {
    filter.eventId = eventId;
  }
  if (status && status !== 'ALL') {
    filter.$or = [{ verificationStatus: status }, { status }];
  }

  let [payments, driveCfg] = await Promise.all([
    PaymentProof.find(filter)
      .select('-receiptData')
      .populate('userId', 'fullName name email prn department phone')
      .populate('verifiedBy', 'fullName name email')
      .populate('eventId', 'title slug eventCode fee feeAmountInPaise isPaid startDate status auditDriveFolderUrl')
      .populate('registrationId')
      .sort({ createdAt: -1 }),
    getGoogleDriveConfig(),
  ]);

  if (search) {
    const s = search.toLowerCase();
    payments = payments.filter(
      (p) =>
        p.utrNumber?.toLowerCase().includes(s) ||
        p.utrReference?.toLowerCase().includes(s) ||
        p.registrationId?.fullName?.toLowerCase().includes(s) ||
        p.registrationId?.name?.toLowerCase().includes(s) ||
        p.registrationId?.email?.toLowerCase().includes(s) ||
        p.registrationId?.ticketId?.toLowerCase().includes(s) ||
        p.userId?.fullName?.toLowerCase().includes(s) ||
        p.userId?.name?.toLowerCase().includes(s) ||
        p.userId?.email?.toLowerCase().includes(s) ||
        p.eventId?.title?.toLowerCase().includes(s)
    );
  }

  res.status(200).json({
    success: true,
    count: payments.length,
    driveConfigured: driveCfg.configured,
    driveMode: driveCfg.mode,
    driveAccountEmail: driveCfg.gmailAccount,
    payments,
    submissions: payments,
  });
};

export const reviewPaymentProof = async (req, res, next) => {
  const { id } = req.params;
  const body = req.validatedBody || req.body || {};
  const { status, decision, rejectionReason, adminNotes } = body;
  const rawDecision = status || decision;
  const shouldSendEmail = body.sendEmail !== false;

  const payment = await PaymentProof.findById(id).select('-receiptData');
  if (!payment) {
    return next(new AppError('Payment record not found', 404));
  }

  const linkedEvent = await Event.findById(payment.eventId);
  if (linkedEvent && ['CLOSED', 'COMPLETED'].includes(linkedEvent.status)) {
    return next(
      new AppError(
        `Registration & payment actions are locked because this event is ${linkedEvent.status}.`,
        400
      )
    );
  }

  const isApproved = rawDecision === 'VERIFIED' || rawDecision === 'APPROVED';
  const newStatus = isApproved ? 'VERIFIED' : 'REJECTED';

  payment.verificationStatus = newStatus;
  payment.status = newStatus;
  payment.verifiedBy = req.userId;
  payment.adminDecisionBy = req.user.fullName || req.user.name;
  payment.verifiedAt = new Date();
  payment.adminNotes = adminNotes || '';

  if (!isApproved) {
    payment.rejectionReason = rejectionReason || 'Payment proof was unclear or mismatched.';
  }

  await payment.save();

  const reg = await Registration.findById(payment.registrationId);
  const ev = await Event.findById(payment.eventId);

  if (isApproved && reg?.status === 'CANCELLED') {
    return next(
      new AppError('Cannot verify payment for a cancelled registration.', 400)
    );
  }

  let emailResult = null;

  if (isApproved) {
    if (reg) {
      reg.status = 'REGISTERED';
      reg.paymentStatus = 'VERIFIED';
      await reg.save();
    }
    await recalculateEventConfirmedCount(payment.eventId);

    if (!shouldSendEmail) {
      emailResult = {
        success: true,
        skipped: true,
        mode: 'no_email',
        reason: 'ADMIN_SELECTED_NO_EMAIL',
      };
    } else if (reg && reg.email) {
      const formattedDate = ev?.startDate
        ? new Date(ev.startDate).toLocaleString('en-IN', {
            dateStyle: 'medium',
            timeStyle: 'short',
          })
        : '';
      emailResult = await sendPaymentVerifiedEmail({
        to: reg.email,
        studentName: reg.fullName || reg.name || 'Participant',
        eventTitle: ev?.title || 'ACES Departmental Event',
        ticketId: reg.ticketId || `ACES-EVT-${reg._id.toString().slice(-6).toUpperCase()}`,
        amountPaid: payment.amountInPaise || payment.expectedAmount || 0,
        utrNumber: payment.utrNumber || payment.utrReference || '',
        whatsappGroupUrl:
          ev?.whatsappGroupUrl || ev?.whatsappLink || 'https://chat.whatsapp.com/ACES-KBTCOE-Events',
        eventDate: formattedDate,
        venue: ev?.venue || 'Dept. of Computer Engineering, MVPS KBTCOE',
      }).catch((err) => ({
        success: false,
        userMessage: err.message,
        hint: 'Check SMTP configuration in Admin Panel -> Website Contents.',
      }));
    }
  } else {
    if (reg) {
      reg.status = 'WAITLISTED';
      reg.paymentStatus = 'REJECTED';
      await reg.save();
      await recalculateEventConfirmedCount(payment.eventId);

      if (!shouldSendEmail) {
        emailResult = {
          success: true,
          skipped: true,
          mode: 'no_email',
          reason: 'ADMIN_SELECTED_NO_EMAIL',
        };
      } else if (reg.email) {
        emailResult = await sendPaymentRejectedEmail({
          to: reg.email,
          studentName: reg.fullName || reg.name || 'Participant',
          eventTitle: ev?.title || 'ACES Departmental Event',
          ticketId: reg.ticketId || `ACES-EVT-${reg._id.toString().slice(-6).toUpperCase()}`,
          rejectionReason: payment.rejectionReason,
          utrNumber: payment.utrNumber || payment.utrReference || '',
        }).catch((err) => ({
          success: false,
          userMessage: err.message,
          hint: 'Check SMTP configuration in Admin Panel -> Website Contents.',
        }));
      }
    }
  }

  const emailSkipped = Boolean(emailResult?.skipped || !shouldSendEmail);
  const emailDelivered = Boolean(emailResult?.success && !emailSkipped);
  const emailError =
    emailResult && !emailResult.success && !emailSkipped
      ? emailResult.userMessage || emailResult.error
      : null;
  const emailHint = emailError ? emailResult.hint || null : null;

  let responseMessage = `Payment proof marked as ${newStatus}.`;
  if (emailError) {
    responseMessage = `Payment proof marked as ${newStatus}, but email failed: ${emailError}`;
  } else if (emailDelivered) {
    responseMessage = `Payment proof marked as ${newStatus} and notification email sent.`;
  } else if (isApproved && emailSkipped) {
    responseMessage = !shouldSendEmail
      ? 'Payment verified without email! Participant QR Entry Pass is now active in the event portal.'
      : 'Payment verified cleanly (No-Email mode: SMTP off or unavailable). Participant QR Entry Pass is active on the event page.';
  } else if (!isApproved && emailSkipped) {
    responseMessage = 'Payment proof rejected cleanly without sending email.';
  }

  res.status(200).json({
    success: true,
    message: responseMessage,
    payment,
    submission: payment,
    verifiedWithoutEmail: emailSkipped,
    emailDelivered,
    emailSkipped,
    emailMode: emailResult?.mode || null,
    emailError,
    emailHint,
  });
};

/**
 * Syncs all payment screenshots, verified revenue summary, and attendance CSV for an event
 * directly into the configured Gmail account's Google Drive folder for permanent audit retention.
 */
export async function syncEventAuditToDriveInternal(eventId) {
  const event = await Event.findById(eventId);
  if (!event) {
    throw new AppError('Event not found', 404);
  }

  const serialPrefix = normalizeEventSerialPrefix(event);
  const eventFolderName = `${serialPrefix}_Audit`;
  const driveCfg = await getGoogleDriveConfig();
  const [payments, registrations] = await Promise.all([
    PaymentProof.find({ eventId }).populate('registrationId').populate('verifiedBy', 'fullName name email'),
    Registration.find({ eventId }).sort({ serialNumber: 1, createdAt: 1 }),
  ]);

  const verifiedPayments = payments.filter(
    (p) => p.verificationStatus === 'VERIFIED' || p.status === 'VERIFIED'
  );
  const totalCollectedPaise = verifiedPayments.reduce(
    (sum, p) => sum + (p.amountInPaise || p.expectedAmount || event.fee || 0),
    0
  );
  const totalCollectedRupees = (totalCollectedPaise / 100).toFixed(2);
  const totalAttended = registrations.filter((r) => r.attended).length;

  const attendanceAuditFileName = `${serialPrefix}_Attendance_Audit_${Date.now()}.csv`;
  const paymentsAuditFileName = `${serialPrefix}_Successful_Payments_Audit_${Date.now()}.csv`;
  const summaryAuditFileName = `${serialPrefix}_Complete_Event_Audit_Summary.json`;

  if (!driveCfg.configured) {
    return {
      configured: false,
      gmailAccount: driveCfg.gmailAccount,
      serialPrefix,
      eventFolderName,
      driveFolderUrl: event.auditDriveFolderUrl || '',
      summaryDriveUrl: event.auditSummaryDriveUrl || '',
      syncedScreenshots: 0,
      alreadySynced: payments.filter((p) => Boolean(p.driveFileId)).length,
      totalPayments: payments.length,
      verifiedCount: verifiedPayments.length,
      totalCollectedRupees,
      totalRegistered: registrations.length,
      totalAttended,
      auditReportsUploaded: false,
      attendanceAuditFileName,
      paymentsAuditFileName,
      summaryAuditFileName,
    };
  }

  let folderUrl = event.auditDriveFolderUrl || '';
  let syncedNow = 0;

  for (const p of payments) {
    if (p.driveFileId && p.driveUrl) continue;
    const resolved = await resolvePaymentBuffer(p);
    if (!resolved?.buffer) continue;

    const reg = typeof p.registrationId === 'object' ? p.registrationId : null;
    const serialCode = reg?.ticketId || `${serialPrefix}-${p._id.toString().slice(-6).toUpperCase()}`;
    const studentSafe = (reg?.fullName || reg?.name || 'Student')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 24);
    const utrSafe = (p.utrNumber || p.utrReference || 'UTR').replace(/[^a-zA-Z0-9_-]/g, '');
    const ext = resolved.mimeType.includes('webp')
      ? 'webp'
      : resolved.mimeType.includes('jpeg') || resolved.mimeType.includes('jpg')
      ? 'jpg'
      : 'png';

    const up = await uploadAuditFileToGmailDrive({
      buffer: resolved.buffer,
      fileName: `${serialCode}_${studentSafe}_${utrSafe}.${ext}`,
      mimeType: resolved.mimeType,
      eventFolderName,
    });

    if (up.uploaded) {
      syncedNow += 1;
      if (up.folderUrl) folderUrl = up.folderUrl;
      await PaymentProof.findByIdAndUpdate(p._id, {
        driveFileId: up.fileId,
        driveUrl: up.viewUrl,
        driveFolderUrl: up.folderUrl || folderUrl,
        driveAccountEmail: up.gmailAccount || driveCfg.gmailAccount,
        driveSyncedAt: new Date(),
      });
      if (reg?._id) {
        await Registration.findByIdAndUpdate(reg._id, { paymentDriveUrl: up.viewUrl });
      }
    }
  }

  // Generate Attendance Record CSV ordered strictly by Serial No / Serial Code
  const attHeaders =
    'Serial No,Serial Code (Ticket ID),Full Name,Email,Phone,Department,Academic Year,PRN,Payment Status,Attended,Marked By,Marked At,Registered At\n';
  const attRows = registrations
    .map((r, idx) =>
      [
        cleanCsvCell(formatSerialBadge(r.serialNumber || idx + 1, r.ticketId)),
        cleanCsvCell(r.ticketId),
        cleanCsvCell(r.fullName || r.name),
        cleanCsvCell(r.email),
        cleanCsvCell(r.phone),
        cleanCsvCell(r.department),
        cleanCsvCell(r.academicYear),
        cleanCsvCell(r.prn || r.prnOrRoll),
        cleanCsvCell(r.paymentStatus),
        cleanCsvCell(r.attended ? 'PRESENT' : 'ABSENT'),
        cleanCsvCell(r.attendanceMarkedBy || ''),
        cleanCsvCell(r.attendanceMarkedAt ? new Date(r.attendanceMarkedAt).toISOString() : ''),
        cleanCsvCell(r.createdAt ? new Date(r.createdAt).toISOString() : ''),
      ].join(',')
    )
    .join('\n');
  const attSummaryFooter = `\n\nEvent Serial Prefix,${cleanCsvCell(serialPrefix)}\nTotal Registered,${registrations.length}\nTotal Attended,${totalAttended}\nExported At,${new Date().toISOString()}\n`;

  const attUpload = await uploadAuditFileToGmailDrive({
    buffer: Buffer.from(attHeaders + attRows + attSummaryFooter, 'utf8'),
    fileName: attendanceAuditFileName,
    mimeType: 'text/csv',
    eventFolderName,
  });
  if (attUpload.folderUrl) folderUrl = attUpload.folderUrl;

  // Generate Successful Payments Audit CSV (ordered by registration serial code + Total Collected Money)
  const refreshedPayments = await PaymentProof.find({ eventId })
    .select('-receiptData')
    .populate('registrationId')
    .populate('verifiedBy', 'fullName name');
  const refreshedVerified = refreshedPayments
    .filter((p) => p.verificationStatus === 'VERIFIED' || p.status === 'VERIFIED')
    .sort((a, b) => {
      const regA = typeof a.registrationId === 'object' ? a.registrationId : null;
      const regB = typeof b.registrationId === 'object' ? b.registrationId : null;
      const sA = Number(regA?.serialNumber || 0);
      const sB = Number(regB?.serialNumber || 0);
      if (sA && sB) return sA - sB;
      return String(regA?.ticketId || '').localeCompare(String(regB?.ticketId || ''), undefined, { numeric: true });
    });

  const payHeaders =
    'Serial No,Serial Code (Ticket ID),Participant,Email,Phone,PRN,UTR Reference,Amount (INR),Verified By,Verified At,Drive Receipt Link\n';
  const payRows = refreshedVerified
    .map((p, idx) => {
      const reg = typeof p.registrationId === 'object' ? p.registrationId : null;
      const serialNo = formatSerialBadge(reg?.serialNumber || idx + 1, reg?.ticketId);
      return [
        cleanCsvCell(serialNo),
        cleanCsvCell(reg?.ticketId || ''),
        cleanCsvCell(reg?.fullName || reg?.name || ''),
        cleanCsvCell(reg?.email || ''),
        cleanCsvCell(reg?.phone || ''),
        cleanCsvCell(reg?.prn || reg?.prnOrRoll || ''),
        cleanCsvCell(p.utrNumber || p.utrReference || ''),
        cleanCsvCell(((p.amountInPaise || p.expectedAmount || event.fee || 0) / 100).toFixed(2)),
        cleanCsvCell(p.adminDecisionBy || p.verifiedBy?.fullName || p.verifiedBy?.name || 'ACES Admin'),
        cleanCsvCell(p.verifiedAt ? new Date(p.verifiedAt).toISOString() : ''),
        cleanCsvCell(p.driveUrl || p.receiptUrl || ''),
      ].join(',');
    })
    .join('\n');
  const paySummaryFooter = `\n\nEvent Serial Prefix,${cleanCsvCell(serialPrefix)}\nVerified Payments Count,${refreshedVerified.length}\nTotal Collected Money (INR),${totalCollectedRupees}\nEvent Status,${event.status}\nArchived Gmail Account,${driveCfg.gmailAccount}\n`;

  const payUpload = await uploadAuditFileToGmailDrive({
    buffer: Buffer.from(payHeaders + payRows + paySummaryFooter, 'utf8'),
    fileName: paymentsAuditFileName,
    mimeType: 'text/csv',
    eventFolderName,
  });
  if (payUpload.folderUrl) folderUrl = payUpload.folderUrl;

  // Generate Complete Event Audit JSON Dossier with all event metadata, attendance, & payment ledger
  const completeEventSummary = {
    schemaVersion: '1.0',
    archivedAt: new Date().toISOString(),
    archivedGmailAccount: driveCfg.gmailAccount,
    driveFolderUrl: folderUrl,
    event: {
      id: String(event._id),
      title: event.title,
      slug: event.slug,
      eventCode: event.eventCode,
      serialPrefix,
      category: event.category,
      subtitle: event.subtitle || '',
      description: event.description,
      venue: event.venue,
      isOnline: Boolean(event.isOnline),
      startDate: event.startDate || event.eventDate,
      endDate: event.endDate || null,
      timeString: event.timeString || '',
      status: event.status,
      isPaid: Boolean(event.isPaid),
      feeInPaise: event.fee || event.feeAmountInPaise || 0,
      feeInRupees: ((event.fee || event.feeAmountInPaise || 0) / 100).toFixed(2),
      paymentUpiId: event.paymentUpiId || event.upiId || '',
      capacity: event.capacity,
      organizerInfo: event.organizerInfo || 'ACES KBTCOE Committee',
      facultyCoordinators: event.facultyCoordinators || [],
      studentCoordinators: event.studentCoordinators || [],
      whatsappGroupUrl: event.whatsappGroupUrl || '',
    },
    auditTotals: {
      totalRegistered: registrations.length,
      confirmedParticipants: event.isPaid ? refreshedVerified.length : registrations.filter((r) => r.status !== 'CANCELLED').length,
      totalAttended,
      totalPaymentsSubmitted: refreshedPayments.length,
      verifiedPaymentsCount: refreshedVerified.length,
      totalCollectedMoneyInr: totalCollectedRupees,
    },
    participants: registrations.map((r, idx) => ({
      serialNo: formatSerialBadge(r.serialNumber || idx + 1, r.ticketId),
      serialCode: r.ticketId,
      fullName: r.fullName || r.name,
      email: r.email,
      phone: r.phone || '',
      department: r.department || '',
      academicYear: r.academicYear || '',
      prn: r.prn || r.prnOrRoll || '',
      isGroupRegistration: Boolean(r.isGroupRegistration),
      groupName: r.groupName || '',
      groupMembers: r.groupMembers || [],
      status: r.status,
      paymentStatus: r.paymentStatus,
      utrReference: r.utrReference || '',
      attended: Boolean(r.attended),
      attendanceMarkedBy: r.attendanceMarkedBy || '',
      attendanceMarkedAt: r.attendanceMarkedAt || null,
      paymentDriveUrl: r.paymentDriveUrl || '',
      registeredAt: r.createdAt || null,
    })),
    payments: refreshedPayments.map((p) => {
      const reg = typeof p.registrationId === 'object' ? p.registrationId : null;
      return {
        serialCode: reg?.ticketId || '',
        participant: reg?.fullName || reg?.name || '',
        email: reg?.email || '',
        utrNumber: p.utrNumber || p.utrReference || '',
        amountInr: ((p.amountInPaise || p.expectedAmount || event.fee || 0) / 100).toFixed(2),
        verificationStatus: p.verificationStatus || p.status,
        verifiedBy: p.adminDecisionBy || p.verifiedBy?.fullName || p.verifiedBy?.name || '',
        verifiedAt: p.verifiedAt || null,
        rejectionReason: p.rejectionReason || '',
        driveFileId: p.driveFileId || '',
        driveReceiptUrl: p.driveUrl || '',
      };
    }),
  };

  const summaryUpload = await uploadAuditFileToGmailDrive({
    buffer: Buffer.from(JSON.stringify(completeEventSummary, null, 2), 'utf8'),
    fileName: summaryAuditFileName,
    mimeType: 'application/json',
    eventFolderName,
  });
  if (summaryUpload.folderUrl) folderUrl = summaryUpload.folderUrl;

  await Event.findByIdAndUpdate(eventId, {
    ...(folderUrl ? { auditDriveFolderUrl: folderUrl } : {}),
    ...(summaryUpload.viewUrl ? { auditSummaryDriveUrl: summaryUpload.viewUrl } : {}),
    lastAuditSyncedAt: new Date(),
  });

  return {
    configured: true,
    gmailAccount: driveCfg.gmailAccount,
    serialPrefix,
    eventFolderName,
    driveFolderUrl: folderUrl,
    summaryDriveUrl: summaryUpload.viewUrl || event.auditSummaryDriveUrl || '',
    syncedScreenshots: syncedNow,
    alreadySynced: refreshedPayments.filter((p) => Boolean(p.driveFileId)).length,
    totalPayments: refreshedPayments.length,
    verifiedCount: refreshedVerified.length,
    totalCollectedRupees,
    totalRegistered: registrations.length,
    totalAttended,
    auditReportsUploaded: Boolean(attUpload.uploaded || payUpload.uploaded || summaryUpload.uploaded),
    attendanceAuditFileName,
    paymentsAuditFileName,
    summaryAuditFileName,
  };
}

export const syncEventAuditToDrive = async (req, res, next) => {
  const { eventId } = req.params;
  const result = await syncEventAuditToDriveInternal(eventId);
  res.status(200).json({
    success: true,
    message: result.configured
      ? `Synced ${result.syncedScreenshots} receipt(s), event summary JSON & audit CSVs to ${result.gmailAccount} Google Drive.`
      : 'Payment proofs & audit figures are stored safely in MongoDB. Configure Google Drive settings to enable automatic Gmail Drive archiving.',
    audit: result,
  });
};

/**
 * 7-Day Storage Retention Cleanup:
 * Archives full event info + receipts to Gmail Drive first, then deletes heavy payment receipt images
 * from Cloudinary & MongoDB Atlas `PaymentProof.receiptData` buffers to conserve Free-tier storage.
 */
export async function purgeExpiredEventPaymentMediaInternal(
  eventId,
  { retentionDays = 7, force = false } = {}
) {
  const event = await Event.findById(eventId);
  if (!event) {
    throw new AppError('Event not found', 404);
  }

  const endBoundary = new Date(event.endDate || event.startDate || event.eventDate);
  const now = new Date();
  const minAgeMs = Math.max(0, Number(retentionDays) || 7) * 24 * 60 * 60 * 1000;
  const elapsedMs = !isNaN(endBoundary.getTime()) ? now.getTime() - endBoundary.getTime() : 0;

  if (!force && (isNaN(endBoundary.getTime()) || elapsedMs < minAgeMs)) {
    return {
      eligible: false,
      purged: false,
      eventId: String(event._id),
      eventTitle: event.title,
      retentionDays,
      daysElapsed: Number((elapsedMs / (24 * 60 * 60 * 1000)).toFixed(2)),
      reason: `Event ended less than ${retentionDays} days ago. Payment images are retained until ${retentionDays} days after event end.`,
    };
  }

  // Step 1: Always sync complete event dossier, CSVs & payment screenshots to Gmail Drive BEFORE cleanup
  const auditResult = await syncEventAuditToDriveInternal(eventId);

  const proofs = await PaymentProof.find({ eventId }).populate('registrationId');
  let cloudinaryDeletedCount = 0;
  let mongoClearedCount = 0;
  let skippedUnarchivedCount = 0;

  for (const proof of proofs) {
    const reg = typeof proof.registrationId === 'object' ? proof.registrationId : null;
    const hasHeavyData = Boolean(
      (proof.receiptData && proof.receiptData.length > 0) ||
        (proof.receiptUrl && proof.receiptUrl.includes('res.cloudinary.com')) ||
        (reg?.paymentScreenshotUrl && reg.paymentScreenshotUrl.includes('res.cloudinary.com'))
    );

    if (!hasHeavyData) {
      if (!proof.storageCleanedAt) {
        await PaymentProof.findByIdAndUpdate(proof._id, {
          cleanedFromMongo: true,
          storageCleanedAt: new Date(),
        });
      }
      continue;
    }

    // Safety guard: never purge payment images unless safely backed up in Google Drive first
    const archivedInDrive = Boolean(proof.driveFileId && proof.driveUrl);
    if (!archivedInDrive) {
      skippedUnarchivedCount += 1;
      continue;
    }

    let cloudinaryRemoved = proof.cleanedFromCloudinary;
    const urlsToDelete = new Set(
      [proof.receiptUrl, reg?.paymentScreenshotUrl].filter((u) => u && u.includes('res.cloudinary.com'))
    );

    for (const cldUrl of urlsToDelete) {
      const delRes = await deleteFromCloudinaryByUrl(cldUrl);
      if (delRes.deleted) {
        cloudinaryDeletedCount += 1;
        cloudinaryRemoved = true;
      }
    }

    await PaymentProof.findByIdAndUpdate(proof._id, {
      $unset: { receiptData: '' },
      receiptUrl: proof.driveUrl || proof.receiptUrl,
      cleanedFromCloudinary: Boolean(cloudinaryRemoved),
      cleanedFromMongo: true,
      storageCleanedAt: new Date(),
    });

    if (reg?._id) {
      await Registration.findByIdAndUpdate(reg._id, {
        paymentScreenshotUrl: proof.driveUrl || reg.paymentScreenshotUrl,
        paymentDriveUrl: proof.driveUrl || reg.paymentDriveUrl,
      });
    }

    mongoClearedCount += 1;
  }

  const allSafelyCleaned = skippedUnarchivedCount === 0;
  const eventUpdates = {
    ...(allSafelyCleaned ? { mediaCleanupCompletedAt: new Date() } : {}),
    ...(mongoClearedCount > 0 ? { $inc: { cleanedReceiptsCount: mongoClearedCount } } : {}),
  };

  if (allSafelyCleaned && ['PUBLISHED', 'REGISTRATION_CLOSED'].includes(event.status) && endBoundary < now) {
    eventUpdates.status = 'COMPLETED';
  }

  if (Object.keys(eventUpdates).length > 0) {
    await Event.findByIdAndUpdate(eventId, eventUpdates);
  }

  return {
    eligible: true,
    purged: allSafelyCleaned,
    eventId: String(event._id),
    eventTitle: event.title,
    driveConfigured: Boolean(auditResult.configured),
    driveFolderUrl: auditResult.driveFolderUrl || event.auditDriveFolderUrl || '',
    cloudinaryDeletedCount,
    mongoClearedCount,
    skippedUnarchivedCount,
    message: allSafelyCleaned
      ? `Archived full event data to Gmail Drive and cleared ${mongoClearedCount} payment receipt(s) (${cloudinaryDeletedCount} from Cloudinary) to save Free-tier storage.`
      : `Synced available data to Drive, but skipped purging ${skippedUnarchivedCount} payment receipt(s) because Google Drive archiving is not yet complete.`,
  };
}

export async function cleanupExpiredAuditMediaBatchInternal({ retentionDays = 7 } = {}) {
  const cutoffDate = new Date(Date.now() - Math.max(1, Number(retentionDays) || 7) * 24 * 60 * 60 * 1000);
  const candidates = await Event.find({
    mediaCleanupCompletedAt: { $exists: false },
    $or: [
      { endDate: { $ne: null, $lte: cutoffDate } },
      { endDate: null, startDate: { $lte: cutoffDate } },
      { endDate: { $exists: false }, startDate: { $lte: cutoffDate } },
    ],
  }).select('_id title slug endDate startDate');

  const results = [];
  for (const ev of candidates) {
    try {
      const res = await purgeExpiredEventPaymentMediaInternal(ev._id, { retentionDays, force: false });
      results.push(res);
    } catch (err) {
      results.push({
        eventId: String(ev._id),
        eventTitle: ev.title,
        purged: false,
        error: err.message,
      });
    }
  }

  return {
    checkedCount: candidates.length,
    purgedEventsCount: results.filter((r) => r.purged).length,
    results,
  };
}

export const cleanupStorageForEventHandler = async (req, res) => {
  const { eventId } = req.params;
  const force = req.body?.force === true || req.query?.force === 'true';
  const result = await purgeExpiredEventPaymentMediaInternal(eventId, { retentionDays: 7, force });

  if (!result.eligible) {
    return res.status(400).json({
      success: false,
      message: result.reason,
      cleanup: result,
    });
  }

  res.status(200).json({
    success: true,
    message: result.message,
    cleanup: result,
  });
};

export const runExpiredAuditCleanupHandler = async (req, res) => {
  const summary = await cleanupExpiredAuditMediaBatchInternal({ retentionDays: 7 });
  res.status(200).json({
    success: true,
    message: `Checked ${summary.checkedCount} past event(s); completed 7-day archive & storage cleanup for ${summary.purgedEventsCount}.`,
    summary,
  });
};
