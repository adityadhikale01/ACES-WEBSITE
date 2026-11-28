import express from 'express';
import {
  registerForEvent,
  getRegistrationStatusByDevice,
  cancelRegistration,
  getMyRegistrations,
  getEventAttendees,
  updateAttendance,
  scanAttendanceCheckIn,
  exportAttendeesCSV,
} from './registrationController.js';
import {
  validateCreateRegistration,
  validateUpdateAttendance,
  validateScanCheckIn,
} from './validateRegistration.js';
import { validateObjectIdParam } from '../../utils/validateRequest.js';
import { authMiddleware, optionalAuth, requireEventAdmin } from '../../middleware/authMiddleware.js';
import { imageUpload } from '../../middleware/uploadMiddleware.js';
import { WrapAsync } from '../../utils/WrapAsync.js';

const router = express.Router();

const flexibleRegistrationUpload = (req, res, next) => {
  const contentType = req.headers['content-type'] || '';
  if (contentType.includes('multipart/form-data')) {
    imageUpload.any()(req, res, (err) => {
      if (err) return next(err);
      if (req.files && req.files.length > 0) {
        req.file =
          req.files.find((f) =>
            ['screenshot', 'paymentScreenshot', 'receipt', 'image', 'proof'].includes(f.fieldname)
          ) || req.files[0];
      }
      next();
    });
  } else {
    next();
  }
};

// Event registration endpoint (Works BOTH with and without login!)
router.post(
  '/',
  optionalAuth,
  flexibleRegistrationUpload,
  validateCreateRegistration,
  WrapAsync(registerForEvent)
);
router.get('/status', WrapAsync(getRegistrationStatusByDevice));
router.delete('/:id', authMiddleware, validateObjectIdParam('id'), WrapAsync(cancelRegistration));
router.get('/my', authMiddleware, WrapAsync(getMyRegistrations));

// Admin routes
router.post('/scan-checkin', requireEventAdmin, validateScanCheckIn, WrapAsync(scanAttendanceCheckIn));
router.get('/event/:eventId', requireEventAdmin, validateObjectIdParam('eventId'), WrapAsync(getEventAttendees));
router.get('/event/:eventId/export', requireEventAdmin, validateObjectIdParam('eventId'), WrapAsync(exportAttendeesCSV));
router.patch(
  '/:id/attendance',
  requireEventAdmin,
  validateObjectIdParam('id'),
  validateUpdateAttendance,
  WrapAsync(updateAttendance)
);

export default router;
