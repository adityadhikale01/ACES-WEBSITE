import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from './userModel.js';
import { AppError } from '../../utils/AppError.js';

const generateToken = (user) => {
  return jwt.sign(
    { id: user._id.toString(), email: user.email, role: user.role },
    process.env.ACCESS_TOKEN_SECRET || 'aces_super_secret_access_jwt_key_2026_kbtcoe',
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

export const login = async (req, res, next) => {
  const { email, password } = req.validatedBody || req.body;

  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user || !(await user.comparePassword(password))) {
    return next(new AppError('Invalid email or password', 401));
  }

  if (!['SUPER_ADMIN', 'ADMIN'].includes(user.role)) {
    return next(new AppError('Access denied: Only Superadmin and Event Admin accounts are authorized.', 403));
  }

  if (!user.isActive) {
    return next(new AppError('This admin account has been deactivated. Contact Superadmin.', 403));
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = generateToken(user);

  const isProd = process.env.NODE_ENV === 'production';
  res.cookie('accessToken', token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.status(200).json({
    success: true,
    message: 'Login successful',
    token,
    user: user.toSafeObject(),
  });
};

export const getMe = async (req, res) => {
  res.status(200).json({
    success: true,
    user: req.user.toSafeObject(),
  });
};

export const logout = async (req, res) => {
  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie('accessToken', {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
  });
  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
};

export const refresh = async (req, res, next) => {
  const token = req.cookies?.accessToken || req.headers.authorization?.split(' ')[1];
  if (!token) {
    return next(new AppError('No refresh session', 401));
  }

  try {
    const decoded = jwt.verify(
      token,
      process.env.ACCESS_TOKEN_SECRET || 'aces_super_secret_access_jwt_key_2026_kbtcoe'
    );
    const user = await User.findById(decoded.id);
    if (!user || !user.isActive || !['SUPER_ADMIN', 'ADMIN'].includes(user.role)) {
      return next(new AppError('Session invalid', 401));
    }
    const newToken = generateToken(user);
    res.status(200).json({
      success: true,
      token: newToken,
      user: user.toSafeObject(),
    });
  } catch {
    return next(new AppError('Invalid token', 401));
  }
};

export const changePassword = async (req, res, next) => {
  const { currentPassword, newPassword } = req.validatedBody || req.body;
  if (!currentPassword || !newPassword) {
    return next(new AppError('Both current password and new password are required', 400));
  }
  if (newPassword.length < 6) {
    return next(new AppError('New password must be at least 6 characters long', 400));
  }

  const user = await User.findById(req.userId);
  if (!user) {
    return next(new AppError('User not found', 404));
  }

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    return next(new AppError('Current password is incorrect', 400));
  }

  const salt = await bcrypt.genSalt(10);
  user.passwordHash = await bcrypt.hash(newPassword, salt);
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Password changed successfully',
  });
};
