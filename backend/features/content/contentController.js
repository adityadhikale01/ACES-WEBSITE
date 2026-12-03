import SiteContent from './contentModel.js';
import { AppError } from '../../utils/AppError.js';
import { saveUploadedFile } from '../../utils/fileStorage.js';
import { getCloudinaryUsageStats } from '../../config/cloudinary.js';
import {
  clearTransporterCache,
  checkSmtpPortAvailability,
  sendTestEmail,
  validateSmtpConfig,
  verifyEmailService,
} from '../../utils/emailService.js';

const DEFAULT_BRANDING = {
  clubName: 'ACES KBTCOE',
  fullName: "Association of Computer Engineering Students'",
  tagline: 'Where Ideas Meet Innovation.',
  heroDescription:
    'Discover departmental activities, technical workshops, competitive hackathons, and the engineering student community that makes ACES KBTCOE happen.',
  academicYear: '2026 - 27',
  logoUrl: '/assets/aces-logo.jpeg',
  groupPhotoUrl: '/assets/aces-team.jpg',
  department: 'Department of Computer Engineering',
  college: "MVPS's K.B.T. College of Engineering, Nashik",
  contactEmail: 'aces.kbtcoe@gmail.com',
  presidentEmail: 'aces.kbtcoe@gmail.com',
  contactPhone: '+91 253 2571439',
  officeAddress:
    "ACES Cabin, Department of Computer Engineering, MVPS's KBT College of Engineering, Udoji Maratha Boarding Campus, Gangapur Road, Nashik - 422013, Maharashtra.",
  workingHours: 'Mon - Fri: 9:30 AM to 5:00 PM | Sat: 9:30 AM to 1:30 PM',
  instagramUrl: '',
  linkedinUrl: '',
  githubUrl: '',
};

const DEFAULT_CONTACT_DETAILS = {
  email: 'aces.kbtcoe@gmail.com',
  presidentEmail: 'aces.kbtcoe@gmail.com',
  phone: '+91 253 2571439',
  address:
    "ACES Cabin, Department of Computer Engineering, MVPS's KBT College of Engineering, Udoji Maratha Boarding Campus, Gangapur Road, Nashik - 422013, Maharashtra.",
  workingHours: 'Monday to Friday: 9:30 AM to 5:00 PM | Saturday: 9:30 AM to 1:30 PM',
  instagramUrl: '',
  linkedinUrl: '',
  githubUrl: '',
};

function buildSafeEmailSettingsResponse(raw = {}) {
  const smtpEnabled =
    typeof raw.smtpEnabled === 'boolean'
      ? raw.smtpEnabled
      : process.env.SMTP_ENABLED === 'false'
      ? false
      : true;
  const effectiveUser = raw.smtpUser || process.env.SMTP_USER || '';
  const hasPass = Boolean(raw.smtpPass || process.env.SMTP_PASS);
  const envPassOnly = !raw.smtpPass && Boolean(process.env.SMTP_PASS);

  return {
    ...raw,
    smtpEnabled,
    smtpHost: raw.smtpHost || process.env.SMTP_HOST || 'smtp.gmail.com',
    smtpPort: Number(raw.smtpPort || process.env.SMTP_PORT || 587),
    smtpUser: effectiveUser,
    emailFrom: raw.emailFrom || process.env.EMAIL_FROM || '',
    replyTo: raw.replyTo || process.env.REPLY_TO || effectiveUser || 'aces.kbtcoe@gmail.com',
    driveOwnerEmail:
      raw.driveOwnerEmail ||
      effectiveUser ||
      process.env.GOOGLE_DRIVE_OWNER_EMAIL ||
      'aces.kbtcoe@gmail.com',
    hasSmtpPass: hasPass,
    smtpPassSource: envPassOnly ? 'env' : raw.smtpPass ? 'database' : 'none',
    hasDriveSecret: Boolean(raw.googleDriveWebhookSecret),
    smtpPass: '',
    googleDriveWebhookSecret: '',
  };
}

export const getContentByKey = async (req, res) => {
  const { key } = req.params;
  let content = await SiteContent.findOne({ key }).lean();

  if (!content) {
    if (key === 'branding') {
      content = { key: 'branding', data: DEFAULT_BRANDING };
    } else if (key === 'contact_details') {
      content = { key: 'contact_details', data: DEFAULT_CONTACT_DETAILS };
    } else if (key === 'email_settings') {
      content = { key: 'email_settings', data: buildSafeEmailSettingsResponse({}) };
    } else {
      content = { key, data: {} };
    }
  } else if (key === 'branding') {
    content = { key: 'branding', data: { ...DEFAULT_BRANDING, ...content.data } };
  } else if (key === 'contact_details') {
    content = { key: 'contact_details', data: { ...DEFAULT_CONTACT_DETAILS, ...content.data } };
  } else if (key === 'email_settings') {
    content = {
      key: 'email_settings',
      data: buildSafeEmailSettingsResponse(content.data || {}),
    };
  }

  res.status(200).json({
    success: true,
    key: content.key,
    data: content.data,
  });
};

export const getPublicEmailAvailability = async (req, res) => {
  const status = await verifyEmailService();
  res.status(200).json({
    success: true,
    emailAvailable: Boolean(status.available),
    smtpEnabled: Boolean(status.smtpEnabled),
    mode: status.mode,
  });
};

export const getEmailServiceStatus = async (req, res) => {
  const fresh = req.query.fresh === '1' || req.query.fresh === 'true';
  const status = await verifyEmailService(null, { freshPortCheck: fresh });
  res.status(200).json({
    success: true,
    ...status,
  });
};

export const checkSmtpPortHandler = async (req, res, next) => {
  const host = String(req.body?.smtpHost || req.body?.host || 'smtp.gmail.com').trim();
  const port = Number(req.body?.smtpPort || req.body?.port || 587);
  if (!host || /\s/.test(host)) {
    return next(new AppError('Please enter a valid SMTP host (e.g. smtp.gmail.com).', 400));
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return next(new AppError('SMTP Port must be a valid port number between 1 and 65535.', 400));
  }

  const probe = await checkSmtpPortAvailability(host, port, { useCache: false, timeoutMs: 4000 });
  res.status(200).json({
    success: true,
    ...probe,
    message: probe.available
      ? `Port ${port} on ${host} is OPEN and reachable (${probe.latencyMs}ms).`
      : `Port ${port} on ${host} is NOT reachable (${probe.reason}). You can switch ports or turn SMTP OFF.`,
  });
};

export const updateContentByKey = async (req, res, next) => {
  const { key } = req.params;
  let data = { ...(req.validatedBody?.data || req.body?.data || req.body) };
  let emailStatus = null;

  if (key === 'email_settings') {
    const existingDoc = await SiteContent.findOne({ key: 'email_settings' });
    const existingData = existingDoc?.data || {};
    const incomingData = { ...data };

    // Merge with existing saved settings so partial updates (e.g. toggling smtpEnabled or Drive settings)
    // never accidentally erase saved SMTP or Google Drive fields.
    data = { ...existingData, ...incomingData };

    // Preserve stored App Password when UI submits blank masked input (unless explicitly cleared)
    if (incomingData.clearSmtpPass) {
      data.smtpPass = '';
    } else if (!incomingData.smtpPass && existingData.smtpPass) {
      data.smtpPass = existingData.smtpPass;
    } else if (incomingData.smtpPass) {
      data.smtpPass = String(incomingData.smtpPass).replace(/\s+/g, '');
    }
    delete data.hasSmtpPass;
    delete data.smtpPassSource;
    delete data.clearSmtpPass;

    // Clear orphaned password if no SMTP user is present anywhere unless user just typed a password
    const resolvedUserPreview = (data.smtpUser || process.env.SMTP_USER || '').trim();
    if (!resolvedUserPreview && !incomingData.smtpPass) {
      data.smtpPass = '';
    }

    if (!incomingData.googleDriveWebhookSecret && existingData.googleDriveWebhookSecret) {
      data.googleDriveWebhookSecret = existingData.googleDriveWebhookSecret;
    }
    delete data.hasDriveSecret;

    if (!data.smtpHost && (data.smtpUser || data.smtpEnabled !== false)) {
      data.smtpHost = 'smtp.gmail.com';
    }
    if (data.smtpPort !== undefined && data.smtpPort !== '') {
      data.smtpPort = parseInt(data.smtpPort, 10) || 587;
    } else {
      data.smtpPort = Number(existingData.smtpPort || process.env.SMTP_PORT || 587);
    }

    const effectiveUser = (data.smtpUser || process.env.SMTP_USER || '').trim();
    const effectivePass = (data.smtpPass || process.env.SMTP_PASS || '').replace(/\s+/g, '');
    const smtpCheck = validateSmtpConfig({
      ...data,
      smtpUser: effectiveUser,
      smtpPass: effectivePass,
    });
    if (!smtpCheck.valid) {
      return next(new AppError(`${smtpCheck.message} ${smtpCheck.hint || ''}`.trim(), 400));
    }
  }

  const content = await SiteContent.findOneAndUpdate(
    { key },
    { data, updatedBy: req.userId },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  // Sync branding <-> contact_details if updated in unified branding form
  if (key === 'branding' && data) {
    const contactPayload = {
      email: data.contactEmail || DEFAULT_CONTACT_DETAILS.email,
      presidentEmail: data.presidentEmail || data.contactEmail || DEFAULT_CONTACT_DETAILS.presidentEmail,
      phone: data.contactPhone || DEFAULT_CONTACT_DETAILS.phone,
      address: data.officeAddress || DEFAULT_CONTACT_DETAILS.address,
      workingHours: data.workingHours || DEFAULT_CONTACT_DETAILS.workingHours,
      instagramUrl: data.instagramUrl || '',
      linkedinUrl: data.linkedinUrl || '',
      githubUrl: data.githubUrl || '',
    };
    await SiteContent.findOneAndUpdate(
      { key: 'contact_details' },
      { data: contactPayload, updatedBy: req.userId },
      { upsert: true, new: true }
    );
  }

  if (key === 'email_settings') {
    clearTransporterCache();
    emailStatus = await verifyEmailService(null, { freshPortCheck: true });
  }

  const safeResponseData =
    key === 'email_settings' ? buildSafeEmailSettingsResponse(content.data || {}) : content.data;

  let responseMessage = `Content for ${key} updated successfully`;
  if (key === 'email_settings' && emailStatus) {
    if (!emailStatus.smtpEnabled) {
      responseMessage = 'SMTP Email turned OFF cleanly. Registrations, payments & contact messages operate without email.';
    } else if (emailStatus.mode === 'smtp' && emailStatus.connected) {
      responseMessage = `Nodemailer SMTP settings saved & port ${emailStatus.port} verified live!`;
    } else if (emailStatus.mode === 'port_blocked') {
      responseMessage = `Settings saved, but SMTP port ${emailStatus.port} on ${emailStatus.host} is unreachable/blocked. Website continues operating cleanly without email.`;
    } else if (emailStatus.configured && !emailStatus.connected) {
      responseMessage = `Settings saved, but SMTP verification failed: ${emailStatus.userMessage}`;
    } else {
      responseMessage = 'Drive & Email settings saved cleanly (SMTP credentials not configured yet).';
    }
  }

  res.status(200).json({
    success: true,
    message: responseMessage,
    data: safeResponseData,
    ...(emailStatus ? { emailStatus } : {}),
  });
};

export const sendTestEmailHandler = async (req, res, next) => {
  const {
    to,
    recipient,
    customSubject,
    customMessage,
    message,
    smtpEnabled,
    smtpHost,
    smtpPort,
    smtpUser,
    smtpPass,
    emailFrom,
    replyTo,
  } = req.validatedBody || req.body;

  const targetEmail = (to || recipient || '').trim();
  if (!targetEmail) {
    return next(new AppError('Recipient email address (to) is required', 400));
  }

  const overrideProvided =
    smtpEnabled !== undefined || smtpHost || smtpPort || smtpUser || smtpPass || emailFrom || replyTo;
  const configOverride = overrideProvided
    ? { smtpEnabled, smtpHost, smtpPort, smtpUser, smtpPass, emailFrom, replyTo }
    : null;

  try {
    const result = await sendTestEmail({
      to: targetEmail,
      customSubject,
      customMessage: customMessage || message,
      ...(configOverride ? { configOverride } : {}),
    });

    if (!result.success) {
      return res.status(400).json({
        success: false,
        code: result.code || 'EMAIL_DELIVERY_FAILED',
        message: result.userMessage || result.error || 'Failed to send test email.',
        hint: result.hint || 'Verify SMTP host, port, Sender Gmail and App Password in Website Contents.',
        technicalError: result.rawError || result.error,
      });
    }

    res.status(200).json({
      success: true,
      mode: result.mode,
      message: `Live Nodemailer test email sent successfully to ${targetEmail}!`,
      info: result.info,
    });
  } catch (err) {
    next(err);
  }
};

export const uploadContentImage = async (req, res, next) => {
  const file = req.file || (req.files && req.files[0]);
  if (!file) {
    return next(new AppError('No image uploaded. Please attach an image file.', 400));
  }

  try {
    const imageUrl = await saveUploadedFile(file, 'branding');

    const type = req.query.type || req.body?.type;
    if (type === 'groupPhoto' || type === 'logo') {
      const field = type === 'groupPhoto' ? 'groupPhotoUrl' : 'logoUrl';
      const existing = await SiteContent.findOne({ key: 'branding' });
      const currentData = { ...DEFAULT_BRANDING, ...(existing?.data || {}) };
      currentData[field] = imageUrl;
      await SiteContent.findOneAndUpdate(
        { key: 'branding' },
        { data: currentData, updatedBy: req.userId },
        { upsert: true, new: true }
      );
    }

    res.status(200).json({
      success: true,
      message: 'Image uploaded successfully',
      imageUrl,
      url: imageUrl,
    });
  } catch (err) {
    next(err);
  }
};

export const getCloudinaryUsageHandler = async (req, res) => {
  const usage = await getCloudinaryUsageStats();
  res.status(200).json({
    success: true,
    ...usage,
  });
};
