import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { isCloudinaryConfigured, uploadBufferToCloudinary } from '../config/cloudinary.js';
import { AppError } from './AppError.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Project root is 2 levels up from backend/utils/
const projectRoot = path.resolve(__dirname, '../..');

export async function saveUploadedFile(file, subfolder = 'branding', customFilename = null) {
  if (!file) {
    throw new AppError('No file provided for upload', 400);
  }

  // 1. If already uploaded via Cloudinary storage
  if (file.path && file.path.startsWith('http')) {
    return file.path;
  }

  const ext = path.extname(file.originalname || '.jpg') || '.jpg';
  const cleanCustom = customFilename ? customFilename.replace(/[^a-zA-Z0-9_-]/g, '_') : null;
  const isVideo =
    Boolean(file.mimetype?.startsWith('video/')) ||
    /\.(mp4|webm|mov|m4v|ogg|mkv)$/i.test(file.originalname || '');

  // 2. Upload directly to Cloudinary when configured in environment
  if (isCloudinaryConfigured() && file.buffer) {
    try {
      const publicId = cleanCustom ? `${cleanCustom}_${Date.now()}` : undefined;
      const result = await uploadBufferToCloudinary(file.buffer, `aces_kbtcoe/${subfolder}`, {
        public_id: publicId,
        isVideo,
        resource_type: isVideo ? 'video' : 'image',
      });
      if (result && result.secure_url) {
        return result.secure_url;
      }
    } catch (err) {
      const errMsg = err?.message || err?.error?.message || 'Cloudinary upload error';
      const httpCode = Number(err?.http_code || err?.error?.http_code || 0);
      console.warn('[Cloudinary] Upload warning:', errMsg);

      // Surface explicit plan/size/auth errors directly instead of silently losing media on ephemeral servers
      if (
        httpCode === 400 ||
        httpCode === 401 ||
        httpCode === 403 ||
        /file size|maximum|limit|invalid|unsupported|credit|quota/i.test(errMsg)
      ) {
        throw new AppError(
          `Cloudinary rejected upload: ${errMsg}. (Free tier caps images at 10 MB and videos at 100 MB.)`,
          httpCode === 400 || /file size|maximum|invalid|unsupported/i.test(errMsg) ? 400 : 502
        );
      }
    }
  }

  // 3. Local disk fallback (for local development or unconfigured environments)
  const filename = cleanCustom
    ? `${cleanCustom}${ext}`
    : `${subfolder}-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;

  // Save to both root uploads and backend uploads for maximum compatibility
  const rootTargetDir = path.resolve(projectRoot, `uploads/public/${subfolder}`);
  const backendTargetDir = path.resolve(projectRoot, `backend/uploads/public/${subfolder}`);

  [rootTargetDir, backendTargetDir].forEach((dir) => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  });

  if (file.buffer) {
    fs.writeFileSync(path.join(rootTargetDir, filename), file.buffer);
    try {
      fs.writeFileSync(path.join(backendTargetDir, filename), file.buffer);
    } catch {}
  } else if (file.path && fs.existsSync(file.path)) {
    fs.copyFileSync(file.path, path.join(rootTargetDir, filename));
    try {
      fs.copyFileSync(file.path, path.join(backendTargetDir, filename));
    } catch {}
  }

  return `/uploads/public/${subfolder}/${filename}`;
}
