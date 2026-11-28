import SiteContent from './contentModel.js';
import { AppError } from '../../utils/AppError.js';
import { saveUploadedFile } from '../../utils/fileStorage.js';
import {
  clearTransporterCache,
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

export const getContentByKey = async (req, res) => {
  const { key } = req.params;
  let content = await SiteContent.findOne({ key });

  if (!content) {
    if (key === 'branding') {
      content = { key: 'branding', data: DEFAULT_BRANDING };
    } else if (key === 'contact_details') {
      content = { key: 'contact_details', data: DEFAULT_CONTACT_DETAILS };
    } else {
      content = { key, data: {} };
    }
  } else if (key === 'branding') {
    content = { key: 'branding', data: { ...DEFAULT_BRANDING, ...content.data } };
  } else if (key === 'contact_details') {
    content = { key: 'contact_details', data: { ...DEFAULT_CONTACT_DETAILS, ...content.data } };
  } else if (key === 'email_settings') {
    const raw = content.data || {};
    content = {
      key: 'email_settings',
      data: {
        ...raw,
        smtpHost: raw.smtpHost || (raw.smtpUser ? 'smtp.gmail.com' : ''),
        smtpPort: raw.smtpPort || 587,
        hasSmtpPass: Boolean(raw.smtpPass),
        hasDriveSecret: Boolean(raw.googleDriveWebhookSecret),
        smtpPass: '',
        googleDriveWebhookSecret: '',
      },
    };
  }

  res.status(200).json({
    success: true,
    key: content.key,
    data: content.data,
  });
};

export const getEmailServiceStatus = async (req, res) => {
  const status = await verifyEmailService();
  res.status(200).json({
    success: true,
    ...status,
  });
};

export const updateContentByKey = async (req, res, next) => {
  const { key } = req.params;
  let data = { ...(req.validatedBody?.data || req.body?.data || req.body) };
  let emailStatus = null;

  if (key === 'email_settings') {
    const existingDoc = await SiteContent.findOne({ key: 'email_settings' });
    const existingData = existingDoc?.data || {};

    // Preserve stored secrets if UI submitted blank masked password fields
    if (!data.smtpPass && existingData.smtpPass && !data.clearSmtpPass) {
      data.smtpPass = existingData.smtpPass;
    } else if (data.smtpPass) {
      data.smtpPass = String(data.smtpPass).replace(/\s+/g, '');
    }
    delete data.hasSmtpPass;
    delete data.clearSmtpPass;

    if (!data.googleDriveWebhookSecret && existingData.googleDriveWebhookSecret) {
      data.googleDriveWebhookSecret = existingData.googleDriveWebhookSecret;
    }
    delete data.hasDriveSecret;

    if (!data.smtpHost && data.smtpUser) {
      data.smtpHost = 'smtp.gmail.com';
    }

    const smtpCheck = validateSmtpConfig(data);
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
    emailStatus = await verifyEmailService();
  }

  const safeResponseData =
    key === 'email_settings'
      ? {
          ...content.data,
          hasSmtpPass: Boolean(content.data?.smtpPass),
          hasDriveSecret: Boolean(content.data?.googleDriveWebhookSecret),
          smtpPass: '',
          googleDriveWebhookSecret: '',
        }
      : content.data;

  res.status(200).json({
    success: true,
    message:
      key === 'email_settings'
        ? emailStatus?.configured && !emailStatus?.connected
          ? `Settings saved, but SMTP verification failed: ${emailStatus.userMessage}`
          : emailStatus?.mode === 'smtp'
          ? 'Email settings saved & live SMTP connection verified!'
          : 'Settings saved cleanly (currently running in development logger mode).'
        : `Content for ${key} updated successfully`,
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
    smtpHost,
    smtpPort,
    smtpUser,
    smtpPass,
    emailFrom,
  } = req.validatedBody || req.body;
  const targetEmail = (to || recipient || '').trim();
  if (!targetEmail) {
    return next(new AppError('Recipient email address (to) is required', 400));
  }

  const overrideProvided = smtpUser || smtpPass || smtpHost;
  const configOverride = overrideProvided
    ? { smtpHost, smtpPort, smtpUser, smtpPass, emailFrom }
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
        hint: result.hint || 'Verify Sender Email and Google App Password in Email Sender (SMTP) settings.',
        technicalError: result.rawError || result.error,
      });
    }

    res.status(200).json({
      success: true,
      mode: result.mode,
      message:
        result.mode === 'smtp'
          ? `Live test email delivered successfully to ${targetEmail}!`
          : `Test email logged in development logger mode (SMTP credentials are not yet configured).`,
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
