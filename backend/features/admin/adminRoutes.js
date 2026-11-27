import express from 'express';
import {
  getSystemStats,
  getAllUsers,
  createAdminUser,
  updateUserRole,
  deleteUser,
} from './adminController.js';
import { validateCreateAdmin, validateUpdateAdmin } from './validateAdmin.js';
import { validateObjectIdParam } from '../../utils/validateRequest.js';
import { requireAdmin, requireSuperAdmin } from '../../middleware/authMiddleware.js';
import { WrapAsync } from '../../utils/WrapAsync.js';

const router = express.Router();

// Stats accessible to Superadmin & Event Admin
router.get('/stats', requireAdmin, WrapAsync(getSystemStats));

// Admin account management strictly reserved to Superadmin
router.get('/users', requireSuperAdmin, WrapAsync(getAllUsers));
router.post('/users', requireSuperAdmin, validateCreateAdmin, WrapAsync(createAdminUser));
router.patch('/users/:id', requireSuperAdmin, validateObjectIdParam('id'), validateUpdateAdmin, WrapAsync(updateUserRole));
router.patch('/users/:id/role', requireSuperAdmin, validateObjectIdParam('id'), validateUpdateAdmin, WrapAsync(updateUserRole));
router.delete('/users/:id', requireSuperAdmin, validateObjectIdParam('id'), WrapAsync(deleteUser));

export default router;
