/**
 * Shared client-side upload validation helper.
 * Gives clear immediate format and size feedback before network requests.
 */
export const ALLOWED_IMAGE_ACCEPT = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';
export const ALLOWED_LOGO_ACCEPT = '.jpg,.jpeg,.png,.webp,.svg,image/jpeg,image/png,image/webp,image/svg+xml';
export const ALLOWED_GALLERY_MEDIA_ACCEPT =
  '.jpg,.jpeg,.png,.webp,.gif,.avif,.mp4,.webm,.mov,.m4v,image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime,video/x-m4v';

export function validateUploadFile(
  file,
  {
    maxSizeMB = 25,
    allowedExtensions = ['jpg', 'jpeg', 'png', 'webp'],
    allowVideos = false,
    allowSvg = false,
    label = 'File',
  } = {}
) {
  if (!file) {
    return { valid: false, error: `Please select a ${label.toLowerCase()} file.` };
  }

  const ext = (file.name?.split('.').pop() || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();

  const validExts = [...allowedExtensions];
  if (allowSvg && !validExts.includes('svg')) validExts.push('svg');
  if (allowVideos) {
    ['mp4', 'webm', 'mov', 'm4v'].forEach((v) => {
      if (!validExts.includes(v)) validExts.push(v);
    });
  }

  const isAllowedImageMime =
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    mime === 'image/png' ||
    mime === 'image/webp' ||
    mime === 'image/gif' ||
    mime === 'image/avif' ||
    (allowSvg && mime === 'image/svg+xml');
  const isAllowedVideoMime =
    allowVideos &&
    (mime === 'video/mp4' ||
      mime === 'video/webm' ||
      mime === 'video/quicktime' ||
      mime === 'video/x-m4v' ||
      mime === 'video/ogg');
  const isAllowedExt = validExts.includes(ext);

  if (!isAllowedImageMime && !isAllowedVideoMime && !isAllowedExt) {
    const formattedList = validExts.map((e) => e.toUpperCase()).join(', ');
    return {
      valid: false,
      error: `Invalid file format (${ext ? `.${ext}` : mime || 'unknown'}). ${label} supports only: ${formattedList}.`,
    };
  }

  const maxBytes = maxSizeMB * 1024 * 1024;
  if (file.size > maxBytes) {
    const fileMB = (file.size / (1024 * 1024)).toFixed(1);
    return {
      valid: false,
      error: `${label} is too large (${fileMB} MB). Maximum allowed size is ${maxSizeMB} MB.`,
    };
  }

  return { valid: true };
}
