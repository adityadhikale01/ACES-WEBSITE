import express from 'express';
import {
  getAllMembers,
  getAllMembersAdmin,
  createMember,
  updateMember,
  deleteMember,
  reorderMembers,
  uploadTeamPhoto,
} from './teamController.js';
import {
  validateCreateMember,
  validateUpdateMember,
  validateReorderMembers,
} from './validateTeam.js';
import { validateObjectIdParam } from '../../utils/validateRequest.js';
import { requireTeamAdmin } from '../../middleware/authMiddleware.js';
import { imageUpload } from '../../middleware/uploadMiddleware.js';
import { WrapAsync } from '../../utils/WrapAsync.js';

const router = express.Router();

// Public hierarchical team list
router.get('/', WrapAsync(getAllMembers));

// Flexible photo upload for team members ('photo', 'image', 'file')
const flexiblePhotoUpload = (req, res, next) => {
  imageUpload.any()(req, res, (err) => {
    if (err) return next(err);
    if (req.files && req.files.length > 0) {
      req.file =
        req.files.find((f) => ['photo', 'image', 'file', 'avatar'].includes(f.fieldname)) ||
        req.files[0];
    }
    next();
  });
};

// Purely Administered Team Hierarchy (Superadmin only)
router.get('/admin/all', requireTeamAdmin, WrapAsync(getAllMembersAdmin));
router.post('/upload-photo', requireTeamAdmin, flexiblePhotoUpload, WrapAsync(uploadTeamPhoto));
router.post('/', requireTeamAdmin, validateCreateMember, WrapAsync(createMember));
router.put('/:id', requireTeamAdmin, validateObjectIdParam('id'), validateUpdateMember, WrapAsync(updateMember));
router.delete('/:id', requireTeamAdmin, validateObjectIdParam('id'), WrapAsync(deleteMember));
router.patch('/reorder', requireTeamAdmin, validateReorderMembers, WrapAsync(reorderMembers));
router.post('/reorder', requireTeamAdmin, validateReorderMembers, WrapAsync(reorderMembers));

export default router;
