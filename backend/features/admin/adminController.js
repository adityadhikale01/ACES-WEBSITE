import bcrypt from 'bcryptjs';
import User from '../auth/userModel.js';
import Event from '../events/eventModel.js';
import Registration from '../registrations/registrationModel.js';
import PaymentProof from '../payments/paymentModel.js';
import TeamMember from '../team/teamModel.js';
import { Album } from '../gallery/galleryModel.js';
import { AppError } from '../../utils/AppError.js';

export const getSystemStats = async (req, res) => {
  const now = new Date();

  const [
    totalAdmins,
    totalTeamMembers,
    totalEvents,
    liveEvents,
    pastEvents,
    totalRegistrations,
    pendingPayments,
    confirmedPayments,
    totalAlbums,
  ] = await Promise.all([
    User.countDocuments({ role: { $in: ['SUPER_ADMIN', 'ADMIN'] } }),
    TeamMember.countDocuments({ isActive: { $ne: false } }),
    Event.countDocuments(),
    Event.countDocuments({ status: 'PUBLISHED', startDate: { $gte: now } }),
    Event.countDocuments({
      $or: [{ startDate: { $lt: now } }, { status: { $in: ['COMPLETED', 'CLOSED'] } }],
    }),
    Registration.countDocuments({ status: { $in: ['REGISTERED', 'ATTENDED'] } }),
    PaymentProof.countDocuments({ verificationStatus: { $in: ['PENDING', 'PROOF_SUBMITTED', 'UNDER_REVIEW'] } }),
    PaymentProof.countDocuments({ verificationStatus: { $in: ['VERIFIED', 'APPROVED'] } }),
    Album.countDocuments(),
  ]);

  res.status(200).json({
    success: true,
    stats: {
      totalAdmins,
      totalTeamMembers,
      totalEvents,
      liveEvents,
      pastEvents,
      totalRegistrations,
      pendingPayments,
      confirmedPayments,
      totalAlbums,
    },
  });
};

export const getAllUsers = async (req, res) => {
  const { role, search } = req.query;
  const filter = { role: { $in: ['SUPER_ADMIN', 'ADMIN'] } };

  if (role && ['SUPER_ADMIN', 'ADMIN'].includes(role)) {
    filter.role = role;
  }

  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { fullName: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
    ];
  }

  const users = await User.find(filter).select('-passwordHash').sort({ role: -1, createdAt: -1 });
  res.status(200).json({
    success: true,
    count: users.length,
    users: users.map((u) => u.toSafeObject()),
  });
};

export const createAdminUser = async (req, res, next) => {
  const { name, fullName, email, password, role, phone, department } = req.validatedBody || req.body;
  const userName = (fullName || name || '').trim();
  const userEmail = (email || '').trim().toLowerCase();
  const targetRole = role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'ADMIN';

  if (!userName || !userEmail || !password) {
    return next(new AppError('Name, email, and password are required', 400));
  }
  if (password.length < 6) {
    return next(new AppError('Password must be at least 6 characters', 400));
  }

  const existing = await User.findOne({ email: userEmail });
  if (existing) {
    return next(new AppError('An admin account with this email already exists', 409));
  }

  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(password, salt);

  const user = await User.create({
    name: userName,
    fullName: userName,
    email: userEmail,
    passwordHash,
    role: targetRole,
    phone: phone || '',
    department: department || 'Computer Engineering',
    isActive: true,
  });

  res.status(201).json({
    success: true,
    message: `${targetRole} account created for ${userName}`,
    user: user.toSafeObject(),
  });
};

export const updateUserRole = async (req, res, next) => {
  const { id } = req.params;
  const { role, isActive, name } = req.validatedBody || req.body;

  if (id === req.userId && (role === 'ADMIN' || isActive === false)) {
    return next(new AppError('You cannot demote or deactivate your own Superadmin session', 400));
  }

  const update = {};
  if (role) {
    const validRoles = ['SUPER_ADMIN', 'ADMIN'];
    if (!validRoles.includes(role)) {
      return next(new AppError(`Invalid role. Valid roles: ${validRoles.join(', ')}`, 400));
    }
    update.role = role;
  }
  if (isActive !== undefined) {
    update.isActive = Boolean(isActive);
  }
  if (name) {
    update.name = name.trim();
    update.fullName = name.trim();
  }

  const user = await User.findByIdAndUpdate(id, update, { new: true }).select('-passwordHash');
  if (!user) {
    return next(new AppError('Admin account not found', 404));
  }

  res.status(200).json({
    success: true,
    message: 'Admin account updated successfully',
    user: user.toSafeObject(),
  });
};

export const deleteUser = async (req, res, next) => {
  const { id } = req.params;
  if (id === req.userId) {
    return next(new AppError('You cannot delete your own active Superadmin account', 400));
  }

  const user = await User.findByIdAndDelete(id);
  if (!user) {
    return next(new AppError('Admin account not found', 404));
  }

  res.status(200).json({
    success: true,
    message: 'Admin account deleted successfully',
  });
};
