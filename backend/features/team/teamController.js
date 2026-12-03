import TeamMember from './teamModel.js';
import { AppError } from '../../utils/AppError.js';
import { saveUploadedFile } from '../../utils/fileStorage.js';

const TIER_PRIORITY = {
  FACULTY: 0,
  PRESIDENT: 1,
  VICE_PRESIDENT: 2,
  EXECUTIVE: 3,
  COMMITTEE: 4,
};

function normalizeMemberDoc(doc) {
  const m = doc.toObject ? doc.toObject() : doc;
  return {
    ...m,
    linkedinUrl: m.linkedinUrl || m.linkedin || '',
    githubUrl: m.githubUrl || m.github || '',
    role: m.designation || m.role || 'Committee Member',
    designation: m.designation || m.role || 'Committee Member',
  };
}

function groupMembersByHierarchy(members) {
  const sorted = [...members].sort((a, b) => {
    const pA = TIER_PRIORITY[a.tier] ?? 9;
    const pB = TIER_PRIORITY[b.tier] ?? 9;
    if (pA !== pB) return pA - pB;
    const orderDiff = (a.displayOrder ?? 100) - (b.displayOrder ?? 100);
    if (orderDiff !== 0) return orderDiff;
    return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
  });

  const faculty = sorted.filter((m) => m.tier === 'FACULTY');
  const presidents = sorted.filter((m) => m.tier === 'PRESIDENT');
  const vicePresidents = sorted.filter((m) => m.tier === 'VICE_PRESIDENT');
  const executives = sorted.filter((m) => m.tier === 'EXECUTIVE');
  const committee = sorted.filter(
    (m) => !['FACULTY', 'PRESIDENT', 'VICE_PRESIDENT', 'EXECUTIVE'].includes(m.tier)
  );

  return {
    faculty,
    president: presidents[0] || null,
    presidents,
    vicePresident: vicePresidents[0] || null,
    vicePresidents,
    executives,
    committee,
    all: sorted,
  };
}

// Public endpoint: strictly returns published committee members grouped in hierarchy
export const getAllMembers = async (req, res) => {
  const raw = await TeamMember.find({
    isActive: { $ne: false },
    isPublished: { $ne: false },
    isCurrent: { $ne: false },
  })
    .sort({ displayOrder: 1, createdAt: 1 })
    .lean();

  const allMembers = raw.map(normalizeMemberDoc);
  const grouped = groupMembersByHierarchy(allMembers);

  res.status(200).json({
    success: true,
    count: grouped.all.length,
    team: grouped,
    members: grouped.all,
  });
};

// Superadmin endpoint: returns ALL team members including hidden/archived
export const getAllMembersAdmin = async (req, res) => {
  const raw = await TeamMember.find().sort({ displayOrder: 1, createdAt: 1 }).lean();
  const allMembers = raw.map(normalizeMemberDoc);
  const grouped = groupMembersByHierarchy(allMembers);

  res.status(200).json({
    success: true,
    count: grouped.all.length,
    team: grouped,
    members: grouped.all,
  });
};

export const createMember = async (req, res) => {
  const data = req.validatedBody || req.body;
  const normalized = {
    ...data,
    designation: data.designation || data.role || 'Committee Member',
    role: data.role || data.designation || 'Committee Member',
    tier: data.tier || 'COMMITTEE',
    category:
      data.tier === 'PRESIDENT' || data.tier === 'VICE_PRESIDENT'
        ? 'LEADERSHIP'
        : data.tier === 'FACULTY'
        ? 'FACULTY'
        : data.tier === 'EXECUTIVE'
        ? data.category || 'OPERATIONS'
        : 'COMMITTEE',
    linkedinUrl: data.linkedinUrl || data.linkedin || '',
    linkedin: data.linkedinUrl || data.linkedin || '',
    githubUrl: data.githubUrl || data.github || '',
    github: data.githubUrl || data.github || '',
    isActive: true,
    isCurrent: true,
    isPublished: data.isPublished !== undefined ? Boolean(data.isPublished) : true,
  };

  const member = await TeamMember.create(normalized);

  res.status(201).json({
    success: true,
    message: 'Team member added to hierarchy successfully',
    member: normalizeMemberDoc(member),
  });
};

export const updateMember = async (req, res, next) => {
  const { id } = req.params;
  const data = req.validatedBody || req.body;

  const update = { ...data };
  if (data.designation !== undefined || data.role !== undefined) {
    update.designation = data.designation || data.role;
    update.role = data.role || data.designation;
  }
  if (data.linkedinUrl !== undefined || data.linkedin !== undefined) {
    const link = data.linkedinUrl !== undefined ? data.linkedinUrl : data.linkedin;
    update.linkedinUrl = link;
    update.linkedin = link;
  }
  if (data.githubUrl !== undefined || data.github !== undefined) {
    const link = data.githubUrl !== undefined ? data.githubUrl : data.github;
    update.githubUrl = link;
    update.github = link;
  }

  const member = await TeamMember.findByIdAndUpdate(id, update, {
    new: true,
    runValidators: true,
  });
  if (!member) {
    return next(new AppError('Team member not found', 404));
  }

  res.status(200).json({
    success: true,
    message: 'Team member updated successfully',
    member: normalizeMemberDoc(member),
  });
};

export const deleteMember = async (req, res, next) => {
  const { id } = req.params;
  const member = await TeamMember.findByIdAndDelete(id);
  if (!member) {
    return next(new AppError('Team member not found', 404));
  }

  res.status(200).json({
    success: true,
    message: 'Team member removed from hierarchy',
  });
};

export const reorderMembers = async (req, res) => {
  const { orders, orderedIds } = req.validatedBody || req.body;
  if (Array.isArray(orderedIds)) {
    const promises = orderedIds.map((id, index) =>
      TeamMember.findByIdAndUpdate(id, { displayOrder: index + 1 })
    );
    await Promise.all(promises);
  } else if (Array.isArray(orders)) {
    const promises = orders.map(({ id, displayOrder }) =>
      TeamMember.findByIdAndUpdate(id, { displayOrder: Number(displayOrder) })
    );
    await Promise.all(promises);
  }

  res.status(200).json({
    success: true,
    message: 'Team hierarchy order updated successfully',
  });
};

export const uploadTeamPhoto = async (req, res, next) => {
  const file = req.file || (req.files && req.files[0]);
  if (!file) {
    return next(new AppError('No photo uploaded. Please select a photo file to upload.', 400));
  }

  try {
    const photoUrl = await saveUploadedFile(file, 'team', `member_${Date.now()}`);
    res.status(200).json({
      success: true,
      message: 'Team member photo uploaded successfully',
      photoUrl,
      url: photoUrl,
    });
  } catch (err) {
    next(err);
  }
};
