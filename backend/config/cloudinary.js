import { Readable } from 'stream';
import { v2 as cloudinary } from 'cloudinary';

const GB_BYTES = 1024 * 1024 * 1024;
const MB_BYTES = 1024 * 1024;

export function getCloudinaryEnv() {
  return {
    cloudName: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
    apiKey: (process.env.CLOUDINARY_API_KEY || '').trim(),
    apiSecret: (process.env.CLOUDINARY_API_SECRET || '').trim(),
  };
}

export function isCloudinaryConfigured() {
  const { cloudName, apiKey, apiSecret } = getCloudinaryEnv();
  return Boolean(cloudName && apiKey && apiSecret);
}

export function ensureCloudinaryConfigured() {
  const { cloudName, apiKey, apiSecret } = getCloudinaryEnv();
  if (!cloudName || !apiKey || !apiSecret) {
    return false;
  }
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
  });
  return true;
}

export function formatBytes(bytes = 0) {
  const val = Number(bytes) || 0;
  if (val >= GB_BYTES) return `${(val / GB_BYTES).toFixed(2)} GB`;
  if (val >= MB_BYTES) return `${(val / MB_BYTES).toFixed(2)} MB`;
  if (val >= 1024) return `${(val / 1024).toFixed(1)} KB`;
  return `${val} B`;
}

/**
 * Uploads a file buffer directly to Cloudinary.
 * Supports both images and videos (uses chunked streaming cleanly for larger video uploads).
 */
export const uploadBufferToCloudinary = (buffer, folder = 'aces_kbtcoe', options = {}) => {
  return new Promise((resolve, reject) => {
    if (!ensureCloudinaryConfigured()) {
      return reject(new Error('Cloudinary is not configured'));
    }

    const { isVideo = false, ...restOptions } = options || {};
    const resourceType = restOptions.resource_type || (isVideo ? 'video' : 'auto');
    const uploadOptions = {
      folder,
      resource_type: resourceType,
      timeout: 180000,
      ...restOptions,
    };

    const callback = (error, result) => {
      if (error) reject(error);
      else resolve(result);
    };

    // Use chunked streaming for video or larger buffers (>12MB) to avoid single-request socket timeouts
    if ((isVideo || buffer.length > 12 * MB_BYTES) && typeof cloudinary.uploader.upload_chunked_stream === 'function') {
      const chunkStream = cloudinary.uploader.upload_chunked_stream(
        {
          chunk_size: 6_000_000,
          ...uploadOptions,
        },
        callback
      );
      Readable.from(buffer).pipe(chunkStream);
      return;
    }

    const uploadStream = cloudinary.uploader.upload_stream(uploadOptions, callback);
    Readable.from(buffer).pipe(uploadStream);
  });
};

/**
 * Fetches live Cloudinary account plan, credit consumption, and storage remaining for Superadmin CMS.
 */
export async function getCloudinaryUsageStats() {
  const { cloudName } = getCloudinaryEnv();
  if (!ensureCloudinaryConfigured()) {
    return {
      configured: false,
      connected: false,
      mode: 'local_fallback',
      cloudName: '',
      plan: 'Not Configured',
      message:
        'Cloudinary environment variables are not set. Media uploads currently fall back to local /uploads/ storage.',
    };
  }

  try {
    const raw = await cloudinary.api.usage();
    const plan = raw?.plan || 'Free';
    const isFreePlan = /free/i.test(plan);

    const creditsUsed = Number(raw?.credits?.usage ?? 0);
    const creditsLimit = Number(raw?.credits?.limit ?? (isFreePlan ? 25 : 0));
    const creditsRemaining = creditsLimit > 0 ? Math.max(0, Number((creditsLimit - creditsUsed).toFixed(2))) : null;
    const creditsUsedPercent =
      raw?.credits?.used_percent !== undefined
        ? Number(raw.credits.used_percent)
        : creditsLimit > 0
        ? Math.min(100, Number(((creditsUsed / creditsLimit) * 100).toFixed(1)))
        : 0;

    const storageUsedBytes = Number(raw?.storage?.usage ?? 0);
    // Cloudinary Free tier shares 25 credits across storage/bandwidth/transformations (1 credit = 1 GB storage)
    const explicitStorageLimit = raw?.storage?.limit ? Number(raw.storage.limit) : null;
    const effectiveStorageLimitBytes = explicitStorageLimit || (isFreePlan && creditsLimit > 0 ? creditsLimit * GB_BYTES : null);

    let storageRemainingBytes = null;
    if (explicitStorageLimit !== null) {
      storageRemainingBytes = Math.max(0, explicitStorageLimit - storageUsedBytes);
    } else if (creditsRemaining !== null) {
      // On unified-credit Free plan, remaining storage capacity equals remaining credits (1 credit = 1 GB)
      storageRemainingBytes = Math.max(0, Math.round(creditsRemaining * GB_BYTES));
    }

    const storageUsedPercent =
      raw?.storage?.used_percent !== undefined
        ? Number(raw.storage.used_percent)
        : effectiveStorageLimitBytes
        ? Math.min(100, Number(((storageUsedBytes / effectiveStorageLimitBytes) * 100).toFixed(2)))
        : 0;

    const bandwidthUsedBytes = Number(raw?.bandwidth?.usage ?? 0);
    const bandwidthLimitBytes = raw?.bandwidth?.limit ? Number(raw.bandwidth.limit) : null;
    const bandwidthUsedPercent =
      raw?.bandwidth?.used_percent !== undefined
        ? Number(raw.bandwidth.used_percent)
        : bandwidthLimitBytes
        ? Math.min(100, Number(((bandwidthUsedBytes / bandwidthLimitBytes) * 100).toFixed(2)))
        : 0;

    const imageMaxBytes = Number(raw?.media_limits?.image_max_size_bytes || (isFreePlan ? 10 * MB_BYTES : 20 * MB_BYTES));
    const videoMaxBytes = Number(raw?.media_limits?.video_max_size_bytes || 100 * MB_BYTES);

    return {
      configured: true,
      connected: true,
      mode: 'cloudinary',
      cloudName,
      plan,
      lastUpdated: raw?.last_updated || new Date().toISOString(),
      credits: {
        used: Number(creditsUsed.toFixed(2)),
        limit: creditsLimit || null,
        remaining: creditsRemaining,
        usedPercent: creditsUsedPercent,
        creditsUsedBreakdown: {
          storage: Number(raw?.storage?.credits_usage ?? 0),
          bandwidth: Number(raw?.bandwidth?.credits_usage ?? 0),
          transformations: Number(raw?.transformations?.credits_usage ?? 0),
        },
      },
      storage: {
        usedBytes: storageUsedBytes,
        limitBytes: effectiveStorageLimitBytes,
        remainingBytes: storageRemainingBytes,
        usedFormatted: formatBytes(storageUsedBytes),
        limitFormatted: effectiveStorageLimitBytes ? formatBytes(effectiveStorageLimitBytes) : 'Credit-based',
        remainingFormatted: storageRemainingBytes !== null ? formatBytes(storageRemainingBytes) : 'N/A',
        usedPercent: storageUsedPercent,
      },
      bandwidth: {
        usedBytes: bandwidthUsedBytes,
        limitBytes: bandwidthLimitBytes,
        usedFormatted: formatBytes(bandwidthUsedBytes),
        limitFormatted: bandwidthLimitBytes ? formatBytes(bandwidthLimitBytes) : 'Shared Credits',
        usedPercent: bandwidthUsedPercent,
      },
      transformations: {
        used: Number(raw?.transformations?.usage ?? 0),
        limit: raw?.transformations?.limit ?? null,
        usedPercent: Number(raw?.transformations?.used_percent ?? 0),
      },
      resources: {
        total: Number(raw?.resources ?? 0),
        derived: Number(raw?.derived_resources ?? 0),
        objectsUsed: Number(raw?.objects?.usage ?? raw?.resources ?? 0),
        objectsLimit: raw?.objects?.limit ?? null,
      },
      mediaLimits: {
        imageMaxBytes,
        videoMaxBytes,
        imageMaxFormatted: formatBytes(imageMaxBytes),
        videoMaxFormatted: formatBytes(videoMaxBytes),
      },
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      mode: 'error',
      cloudName,
      plan: 'Unknown',
      error: err?.message || err?.error?.message || 'Unable to fetch Cloudinary usage metrics.',
    };
  }
}

/**
 * Extracts Cloudinary `{ publicId, resourceType }` cleanly from any res.cloudinary.com URL.
 */
export function extractCloudinaryPublicId(mediaUrl) {
  if (!mediaUrl || typeof mediaUrl !== 'string') return null;
  if (!mediaUrl.includes('res.cloudinary.com')) return null;

  try {
    const parsed = new URL(mediaUrl);
    const parts = parsed.pathname.split('/').filter(Boolean);
    const uploadIdx = parts.indexOf('upload');
    if (uploadIdx === -1) return null;

    const resourceType = ['image', 'video', 'raw'].includes(parts[uploadIdx - 1])
      ? parts[uploadIdx - 1]
      : 'image';

    let afterUpload = parts.slice(uploadIdx + 1);
    // Strip optional transformation/version segments before folder/public_id
    const versionIdx = afterUpload.findIndex((seg) => /^v\d+$/.test(seg));
    if (versionIdx !== -1) {
      afterUpload = afterUpload.slice(versionIdx + 1);
    }
    if (afterUpload.length === 0) return null;

    const joined = afterUpload.join('/');
    const publicId = resourceType === 'raw' ? joined : joined.replace(/\.[^/.]+$/, '');
    return publicId ? { publicId, resourceType } : null;
  } catch {
    return null;
  }
}

/**
 * Deletes an uploaded Cloudinary asset by its stored HTTPS URL to reclaim Free-tier storage.
 */
export async function deleteFromCloudinaryByUrl(mediaUrl) {
  const target = extractCloudinaryPublicId(mediaUrl);
  if (!target) {
    return { deleted: false, skipped: true, reason: 'NOT_CLOUDINARY_URL' };
  }
  if (!ensureCloudinaryConfigured()) {
    return { deleted: false, skipped: true, reason: 'CLOUDINARY_NOT_CONFIGURED' };
  }

  try {
    const res = await cloudinary.uploader.destroy(target.publicId, {
      resource_type: target.resourceType,
      invalidate: true,
    });
    const ok = res?.result === 'ok' || res?.result === 'not found';
    return {
      deleted: ok,
      result: res?.result || 'unknown',
      publicId: target.publicId,
    };
  } catch (err) {
    return {
      deleted: false,
      error: err?.message || 'Cloudinary delete failed',
      publicId: target.publicId,
    };
  }
}

export { cloudinary };
