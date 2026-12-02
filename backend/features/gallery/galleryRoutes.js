import express from 'express';
import {
  getAllAlbums,
  getAllAlbumsAdmin,
  getAlbumById,
  createAlbum,
  updateAlbum,
  deleteAlbum,
  uploadAlbumCover,
  uploadMediaToAlbum,
  deleteMediaFromAlbum,
  getLegacyGallery,
} from './galleryController.js';
import { validateCreateAlbum, validateUpdateAlbum } from './validateGallery.js';
import { validateObjectIdParam } from '../../utils/validateRequest.js';
import { requireEventAdmin } from '../../middleware/authMiddleware.js';
import { imageUpload, uploadMedia } from '../../middleware/uploadMiddleware.js';
import { WrapAsync } from '../../utils/WrapAsync.js';

const router = express.Router();

router.get('/albums', WrapAsync(getAllAlbums));
router.get('/admin/all', requireEventAdmin, WrapAsync(getAllAlbumsAdmin));
router.get('/albums/:id', WrapAsync(getAlbumById));
router.get('/legacy', WrapAsync(getLegacyGallery));

const flexibleMediaUpload = (req, res, next) => {
  uploadMedia.any()(req, res, (err) => {
    if (err) return next(err);
    if (req.files && req.files.length > 0) {
      req.file =
        req.files.find((f) => ['media', 'file', 'image', 'photo'].includes(f.fieldname)) ||
        req.files[0];
    }
    next();
  });
};

const flexibleCoverUpload = (req, res, next) => {
  imageUpload.any()(req, res, (err) => {
    if (err) return next(err);
    if (req.files && req.files.length > 0) {
      req.file =
        req.files.find((f) => ['cover', 'image', 'photo', 'file'].includes(f.fieldname)) ||
        req.files[0];
    }
    next();
  });
};

// Event Admin & Superadmin routes for Past Event Gallery + Drive Link
router.post('/upload-cover', requireEventAdmin, flexibleCoverUpload, WrapAsync(uploadAlbumCover));
router.post('/albums', requireEventAdmin, validateCreateAlbum, WrapAsync(createAlbum));
router.put(
  '/albums/:id',
  requireEventAdmin,
  validateObjectIdParam('id'),
  validateUpdateAlbum,
  WrapAsync(updateAlbum)
);
router.delete('/albums/:id', requireEventAdmin, validateObjectIdParam('id'), WrapAsync(deleteAlbum));
router.post(
  '/albums/:albumId/media',
  requireEventAdmin,
  validateObjectIdParam('albumId'),
  flexibleMediaUpload,
  WrapAsync(uploadMediaToAlbum)
);
router.delete(
  '/albums/:albumId/media/:mediaId',
  requireEventAdmin,
  validateObjectIdParam('albumId', 'mediaId'),
  WrapAsync(deleteMediaFromAlbum)
);

export default router;
