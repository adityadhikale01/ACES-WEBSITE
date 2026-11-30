import ContactMessage from './contactModel.js';
import SiteContent from '../content/contentModel.js';
import TeamMember from '../team/teamModel.js';
import { AppError } from '../../utils/AppError.js';
import { sendContactInquiryToPresidentEmail } from '../../utils/emailService.js';

async function resolvePresidentEmail() {
  try {
    const [brandDoc, contactDoc, presidentDoc] = await Promise.all([
      SiteContent.findOne({ key: 'branding' }),
      SiteContent.findOne({ key: 'contact_details' }),
      TeamMember.findOne({
        tier: 'PRESIDENT',
        isActive: { $ne: false },
        email: { $exists: true, $ne: '' },
      }).sort({ displayOrder: 1 }),
    ]);

    const candidate =
      brandDoc?.data?.presidentEmail ||
      contactDoc?.data?.presidentEmail ||
      presidentDoc?.email ||
      process.env.PRESIDENT_EMAIL ||
      contactDoc?.data?.email ||
      brandDoc?.data?.contactEmail ||
      'aces.kbtcoe@gmail.com';

    return candidate.trim();
  } catch {
    return process.env.PRESIDENT_EMAIL || 'aces.kbtcoe@gmail.com';
  }
}

export const submitContact = async (req, res, next) => {
  const data = req.validatedBody || req.body || {};
  const name = (data.name || '').trim();
  const email = (data.email || '').trim().toLowerCase();
  const subject = (data.subject || 'Club Contact Inquiry').trim() || 'Club Contact Inquiry';
  const message = (data.message || '').trim();

  if (!name || name.length < 2) {
    return next(new AppError('Please provide your full name (min 2 characters).', 400));
  }
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    return next(new AppError('Please provide a valid email address so we can reply.', 400));
  }
  if (!message || message.length < 2) {
    return next(new AppError('Please enter your message before sending.', 400));
  }

  const savedMessage = await ContactMessage.create({
    name,
    email,
    subject,
    message,
  });

  const presidentEmail = await resolvePresidentEmail();

  // Send email to President ONLY when SMTP is enabled & port available; never block Dashboard Inbox
  const emailResult = await sendContactInquiryToPresidentEmail({
    to: presidentEmail,
    senderName: name,
    senderEmail: email,
    subject,
    message,
  }).catch((err) => ({ success: false, error: err.message }));

  const emailSkipped = Boolean(emailResult?.skipped);
  const emailDelivered = Boolean(emailResult?.success && !emailSkipped);
  const emailError =
    !emailResult?.success && !emailSkipped
      ? emailResult?.userMessage || emailResult?.error || 'Email service failed'
      : null;
  const emailHint = emailError ? emailResult?.hint || null : null;

  let responseMessage = `Thank you! Your message has been delivered to the ACES Admin & Superadmin Dashboard Inbox.`;
  if (emailDelivered) {
    responseMessage = `Thank you! Your message has been delivered to the ACES Dashboard Inbox and emailed to the President (${presidentEmail}).`;
  } else if (emailError) {
    responseMessage = `Your message has been saved in the ACES Dashboard Inbox, however email alert to ${presidentEmail} failed: ${emailError}`;
  }

  res.status(201).json({
    success: true,
    message: responseMessage,
    savedToDashboard: true,
    emailDelivered,
    emailSkipped,
    emailMode: emailResult?.mode || null,
    emailError,
    emailHint,
    notifiedEmail: presidentEmail,
    data: { id: savedMessage._id },
  });
};

export const getAllMessages = async (req, res) => {
  const { resolved } = req.query;
  const filter = {};
  if (resolved !== undefined) {
    filter.isResolved = resolved === 'true';
  }

  const messages = await ContactMessage.find(filter).sort({ createdAt: -1 });
  const unreadCount = messages.filter((m) => !m.isRead).length;

  res.status(200).json({
    success: true,
    count: messages.length,
    unreadCount,
    messages,
  });
};

export const markResolved = async (req, res, next) => {
  const { id } = req.params;
  const { isResolved, isRead, notes } = req.body;
  const actorName = req.user?.fullName || req.user?.name || req.user?.email || 'Admin';

  const update = {};
  if (isResolved !== undefined) {
    update.isResolved = Boolean(isResolved);
    update.resolvedAt = isResolved ? new Date() : null;
    update.resolvedBy = isResolved ? actorName : '';
  }
  if (isRead !== undefined) {
    update.isRead = Boolean(isRead);
    if (isRead) {
      update.readAt = new Date();
      update.readBy = actorName;
    }
  } else {
    update.isRead = true;
    update.readAt = new Date();
    update.readBy = actorName;
  }
  if (notes !== undefined) {
    update.notes = String(notes || '').trim();
  }

  const msg = await ContactMessage.findByIdAndUpdate(id, update, { new: true });

  if (!msg) {
    return next(new AppError('Message not found', 404));
  }

  res.status(200).json({
    success: true,
    message: 'Message status updated',
    data: msg,
    messageItem: msg,
  });
};

export const deleteMessage = async (req, res, next) => {
  const { id } = req.params;
  const deleted = await ContactMessage.findByIdAndDelete(id);
  if (!deleted) {
    return next(new AppError('Message not found', 404));
  }

  res.status(200).json({
    success: true,
    message: 'Message deleted from inbox',
  });
};
