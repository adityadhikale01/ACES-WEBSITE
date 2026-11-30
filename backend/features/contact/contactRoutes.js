import express from 'express';
import {
  submitContact,
  getAllMessages,
  markResolved,
  deleteMessage,
} from './contactController.js';
import { validateContact } from './validateContact.js';
import { validateObjectIdParam } from '../../utils/validateRequest.js';
import { requireContactAdmin } from '../../middleware/authMiddleware.js';
import { WrapAsync } from '../../utils/WrapAsync.js';

const router = express.Router();

// Public contact endpoint — saves to Admin/Superadmin Dashboard Inbox + optionally emails President if SMTP is active
router.post('/', validateContact, WrapAsync(submitContact));

// Shared Inbox routes accessible to BOTH Superadmin and Event Admin
router.get('/', requireContactAdmin, WrapAsync(getAllMessages));
router.patch('/:id', requireContactAdmin, validateObjectIdParam('id'), WrapAsync(markResolved));
router.patch('/:id/resolve', requireContactAdmin, validateObjectIdParam('id'), WrapAsync(markResolved));
router.delete('/:id', requireContactAdmin, validateObjectIdParam('id'), WrapAsync(deleteMessage));

export default router;
