import express from 'express';
import {
  submitPaymentProof,
  getMyPayments,
  getPaymentScreenshot,
  getAllPaymentsAdmin,
  reviewPaymentProof,
  syncEventAuditToDrive,
  cleanupStorageForEventHandler,
  runExpiredAuditCleanupHandler,
} from './paymentController.js';
import { validateSubmitProof, validateVerifyPayment } from './validatePayment.js';
import { validateObjectIdParam } from '../../utils/validateRequest.js';
import { authMiddleware, requireEventAdmin } from '../../middleware/authMiddleware.js';
import { memoryUpload } from '../../middleware/uploadMiddleware.js';
import { WrapAsync } from '../../utils/WrapAsync.js';

const router = express.Router();

router.post(
  '/submit-proof',
  authMiddleware,
  memoryUpload.single('receipt'),
  validateSubmitProof,
  WrapAsync(submitPaymentProof)
);

router.get('/my', authMiddleware, WrapAsync(getMyPayments));
router.get('/screenshot/:id', authMiddleware, validateObjectIdParam('id'), WrapAsync(getPaymentScreenshot));

// Admin routes (Superadmin & Event Admin)
router.get('/admin/all', requireEventAdmin, WrapAsync(getAllPaymentsAdmin));
router.post(
  '/admin/sync-drive/:eventId',
  requireEventAdmin,
  validateObjectIdParam('eventId'),
  WrapAsync(syncEventAuditToDrive)
);
router.post(
  '/admin/cleanup-storage/:eventId',
  requireEventAdmin,
  validateObjectIdParam('eventId'),
  WrapAsync(cleanupStorageForEventHandler)
);
router.post(
  '/admin/cleanup-expired',
  requireEventAdmin,
  WrapAsync(runExpiredAuditCleanupHandler)
);
router.patch(
  '/admin/:id/verify',
  requireEventAdmin,
  validateObjectIdParam('id'),
  validateVerifyPayment,
  WrapAsync(reviewPaymentProof)
);

export default router;
