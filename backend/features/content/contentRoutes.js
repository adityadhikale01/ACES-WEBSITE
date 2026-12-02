import express from 'express';
import {
  getContentByKey,
  getEmailServiceStatus,
  getPublicEmailAvailability,
  checkSmtpPortHandler,
  updateContentByKey,
  uploadContentImage,
  sendTestEmailHandler,
  getCloudinaryUsageHandler,
} from './contentController.js';
import { validateUpdateContent, validateSendTestEmail } from './validateContent.js';
import { requireAdmin, requireSuperAdmin } from '../../middleware/authMiddleware.js';
import { imageUpload } from '../../middleware/uploadMiddleware.js';
import { WrapAsync } from '../../utils/WrapAsync.js';

const router = express.Router();

// Non-sensitive public boolean check so visitor UI adapts when SMTP is OFF / unavailable
router.get('/public-email-status', WrapAsync(getPublicEmailAvailability));

// Live SMTP health & port availability status (Superadmin & Event Admin)
router.get('/email-status', requireAdmin, WrapAsync(getEmailServiceStatus));

// Live SMTP TCP port probe (Superadmin only)
router.post('/check-smtp-port', requireSuperAdmin, WrapAsync(checkSmtpPortHandler));

// Cloudinary Free Tier Usage & Storage Monitor (Superadmin only)
router.get('/cloudinary-usage', requireSuperAdmin, WrapAsync(getCloudinaryUsageHandler));

router.get('/:key', WrapAsync(getContentByKey));

// Flexible middleware that accepts any image field ('image', 'photo', 'file', 'groupPhoto', 'logo')
const flexibleImageUpload = (req, res, next) => {
  imageUpload.any()(req, res, (err) => {
    if (err) return next(err);
    if (req.files && req.files.length > 0) {
      req.file =
        req.files.find((f) => ['image', 'photo', 'file', 'groupPhoto', 'logo'].includes(f.fieldname)) ||
        req.files[0];
    }
    next();
  });
};

// Website Branding & Group Photo Uploader (Restricted strictly to Superadmin)
router.post('/upload-image', requireSuperAdmin, flexibleImageUpload, WrapAsync(uploadContentImage));

// Send test email (Superadmin only)
router.post('/send-test-email', requireSuperAdmin, validateSendTestEmail, WrapAsync(sendTestEmailHandler));

router.put('/:key', requireSuperAdmin, validateUpdateContent, WrapAsync(updateContentByKey));

export default router;
