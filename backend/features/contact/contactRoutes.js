import express from 'express';
import {
  submitContact,
  getAllMessages,
  markResolved,
} from './contactController.js';
import { validateContact } from './validateContact.js';
import { validateObjectIdParam } from '../../utils/validateRequest.js';
import { requireContactAdmin } from '../../middleware/authMiddleware.js';
import { WrapAsync } from '../../utils/WrapAsync.js';

const router = express.Router();

// Public contact endpoint — sends email to ACES President
router.post('/', validateContact, WrapAsync(submitContact));

// Superadmin inquiry records
router.get('/', requireContactAdmin, WrapAsync(getAllMessages));
router.patch('/:id', requireContactAdmin, validateObjectIdParam('id'), WrapAsync(markResolved));
router.patch('/:id/resolve', requireContactAdmin, validateObjectIdParam('id'), WrapAsync(markResolved));

export default router;
