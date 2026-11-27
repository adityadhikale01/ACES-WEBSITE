import express from 'express';
import {
  login,
  getMe,
  logout,
  refresh,
  changePassword,
} from './authController.js';
import { validateLogin, validateChangePassword } from './validateAuth.js';
import { authMiddleware } from '../../middleware/authMiddleware.js';
import { WrapAsync } from '../../utils/WrapAsync.js';

const router = express.Router();

// Strictly Admin & Superadmin authentication endpoints
router.post('/login', validateLogin, WrapAsync(login));
router.get('/me', authMiddleware, WrapAsync(getMe));
router.put('/change-password', authMiddleware, validateChangePassword, WrapAsync(changePassword));
router.post('/logout', WrapAsync(logout));
router.get('/refresh', WrapAsync(refresh));

export default router;
