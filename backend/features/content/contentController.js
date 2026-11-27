import SiteContent from './contentModel.js';
import { AppError } from '../../utils/AppError.js';
import { saveUploadedFile } from '../../utils/fileStorage.js';
import { clearTransporterCache, sendTestEmail } from '../../utils/emailService.js';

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
  }

  res.status(200).json({
    success: true,
    key: content.key,
    data: content.data,
  });
};

export const updateContentByKey = async (req, res) => {
  const { key } = req.params;
  const data = req.validatedBody?.data || req.body?.data || req.body;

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
  }

  res.status(200).json({
    success: true,
    message: `Content for ${key} updated successfully`,
    data: content.data,
  });
};

export const sendTestEmailHandler = async (req, res, next) => {
  const { to, recipient, customSubject, customMessage, message } = req.validatedBody || req.body;
  const targetEmail = to || recipient;
  if (!targetEmail) {
    return next(new AppError('Recipient email address (to) is required', 400));
  }

  try {
    const result = await sendTestEmail({
      to: targetEmail,
      customSubject,
      customMessage: customMessage || message,
    });
    if (!result.success) {
      return next(new AppError(result.error || 'Failed to send test email. Check your SMTP settings.', 500));
    }

    res.status(200).json({
      success: true,
      message: `Test email sent successfully to ${targetEmail}`,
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
