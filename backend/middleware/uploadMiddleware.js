import multer from 'multer';
import { AppError } from '../utils/AppError.js';

// Multi-media uploader for Gallery (processed by saveUploadedFile via buffer -> Cloudinary or local storage)
export const uploadMedia = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 }, // Up to 100MB (matches Cloudinary video cap; images capped cleanly in UI/Cloudinary)
  fileFilter: (req, file, cb) => {
    const isMediaMime = file.mimetype?.startsWith('image/') || file.mimetype?.startsWith('video/');
    const isMediaExt = /\.(jpg|jpeg|png|webp|gif|svg|avif|mp4|webm|mov|m4v|ogg|mkv)$/i.test(
      file.originalname || ''
    );
    if (isMediaMime || isMediaExt) {
      cb(null, true);
    } else {
      cb(
        new AppError(
          'Only valid image (JPG, PNG, WEBP, GIF, AVIF) and video (MP4, WEBM, MOV, M4V) files are supported',
          400
        ),
        false
      );
    }
  },
});

// Dedicated high-capacity image uploader (Team Photos, Group Photos, Logos, CMS branding)
export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit for high-res DSLR and smartphone photos
  fileFilter: (req, file, cb) => {
    const isImageMime = file.mimetype.startsWith('image/');
    const isImageExt = /\.(jpg|jpeg|png|webp|gif|svg|avif|heic|bmp)$/i.test(file.originalname || '');
    if (isImageMime || isImageExt) {
      cb(null, true);
    } else {
      cb(new AppError('Only valid image files (JPG, PNG, WEBP, GIF, SVG, AVIF) are accepted', 400), false);
    }
  },
});

// Memory storage for payment proof screenshot processing & encryption
export const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const isImageMime = file.mimetype.startsWith('image/');
    const isImageExt = /\.(jpg|jpeg|png|webp|pdf)$/i.test(file.originalname || '');
    if (isImageMime || isImageExt) {
      cb(null, true);
    } else {
      cb(new AppError('Only image receipts (PNG, JPG, WEBP) are accepted', 400), false);
    }
  },
});
