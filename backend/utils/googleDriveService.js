import SiteContent from '../features/content/contentModel.js';

/**
 * Resolves Google Drive backup configuration using Superadmin SiteContent (`email_settings`)
 * and backend environment variables. Targets the Gmail account configured for transactional mail.
 */
export async function getGoogleDriveConfig() {
  let scriptUrl = process.env.GOOGLE_DRIVE_APPS_SCRIPT_URL || '';
  let webhookSecret = process.env.GOOGLE_DRIVE_WEBHOOK_SECRET || '';
  let folderId = process.env.GOOGLE_DRIVE_FOLDER_ID || '';
  let gmailAccount =
    process.env.GOOGLE_DRIVE_OWNER_EMAIL ||
    process.env.SMTP_USER ||
    'aces.kbtcoe@gmail.com';

  const oauthClientId = process.env.GOOGLE_DRIVE_CLIENT_ID || '';
  const oauthClientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET || '';
  const oauthRefreshToken = process.env.GOOGLE_DRIVE_REFRESH_TOKEN || '';

  try {
    const emailDoc = await SiteContent.findOne({ key: 'email_settings' });
    if (emailDoc?.data) {
      if (emailDoc.data.driveOwnerEmail) gmailAccount = emailDoc.data.driveOwnerEmail;
      else if (emailDoc.data.smtpUser) gmailAccount = emailDoc.data.smtpUser;
      if (emailDoc.data.googleDriveScriptUrl) scriptUrl = emailDoc.data.googleDriveScriptUrl;
      if (emailDoc.data.googleDriveWebhookSecret) webhookSecret = emailDoc.data.googleDriveWebhookSecret;
      if (emailDoc.data.googleDriveFolderId) folderId = emailDoc.data.googleDriveFolderId;
    }
  } catch {
    // Fallback strictly to environment variables if DB query is unavailable
  }

  const mode = scriptUrl
    ? 'apps_script'
    : oauthClientId && oauthClientSecret && oauthRefreshToken
    ? 'oauth2'
    : 'none';

  return {
    mode,
    configured: mode !== 'none',
    gmailAccount: gmailAccount.trim(),
    scriptUrl: scriptUrl.trim(),
    webhookSecret: webhookSecret.trim(),
    folderId: folderId.trim(),
    oauthClientId: oauthClientId.trim(),
    oauthClientSecret: oauthClientSecret.trim(),
    oauthRefreshToken: oauthRefreshToken.trim(),
  };
}

async function getOAuthAccessToken(cfg) {
  const params = new URLSearchParams({
    client_id: cfg.oauthClientId,
    client_secret: cfg.oauthClientSecret,
    refresh_token: cfg.oauthRefreshToken,
    grant_type: 'refresh_token',
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'Failed to refresh Gmail Google Drive OAuth2 token.');
  }
  return data.access_token;
}

async function findOrCreateDriveFolder(accessToken, folderName, parentFolderId = '') {
  const escapedName = folderName.replace(/'/g, "\\'");
  const parentClause = parentFolderId ? ` and '${parentFolderId}' in parents` : '';
  const q = encodeURIComponent(
    `name='${escapedName}' and mimeType='application/vnd.google-apps.folder' and trashed=false${parentClause}`
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const searchData = await searchRes.json();
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0];
  }

  const metadata = {
    name: folderName,
    mimeType: 'application/vnd.google-apps.folder',
    ...(parentFolderId ? { parents: [parentFolderId] } : {}),
  };

  const createRes = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(metadata),
    }
  );
  const created = await createRes.json();
  if (!createRes.ok || !created.id) {
    throw new Error(created.error?.message || `Failed to create Drive folder ${folderName}`);
  }
  return created;
}

async function uploadBufferViaOAuthDrive(cfg, { buffer, fileName, mimeType, eventFolderName }) {
  const accessToken = await getOAuthAccessToken(cfg);
  let targetParentId = cfg.folderId;

  if (!targetParentId) {
    const rootFolder = await findOrCreateDriveFolder(accessToken, 'ACES_Event_Audit_Records');
    targetParentId = rootFolder.id;
  }

  const eventFolder = await findOrCreateDriveFolder(
    accessToken,
    eventFolderName || 'ACES_Event_Audit',
    targetParentId
  );

  const boundary = `----ACESDriveBoundary${Date.now()}`;
  const metadataPart = JSON.stringify({
    name: fileName,
    parents: [eventFolder.id],
  });

  const multipartBody = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadataPart}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`
    ),
    buffer,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,webContentLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );
  const uploadData = await uploadRes.json();
  if (!uploadRes.ok || !uploadData.id) {
    throw new Error(uploadData.error?.message || 'Google Drive upload failed');
  }

  return {
    uploaded: true,
    mode: 'oauth2',
    gmailAccount: cfg.gmailAccount,
    fileId: uploadData.id,
    viewUrl: uploadData.webViewLink || `https://drive.google.com/file/d/${uploadData.id}/view`,
    folderUrl:
      eventFolder.webViewLink || `https://drive.google.com/drive/folders/${eventFolder.id}`,
  };
}

async function uploadBufferViaAppsScript(cfg, { buffer, fileName, mimeType, eventFolderName }) {
  const res = await fetch(cfg.scriptUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      secret: cfg.webhookSecret || '',
      rootFolderName: 'ACES_Event_Audit_Records',
      rootFolderId: cfg.folderId || '',
      eventFolderName: eventFolderName || 'ACES_Event_Audit',
      fileName,
      mimeType,
      base64Data: buffer.toString('base64'),
    }),
  });

  const text = await res.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Google Apps Script returned a non-JSON response. Verify Web App permissions (Anyone).');
  }

  if (!res.ok || data.success === false || !data.fileId) {
    throw new Error(data.message || data.error || 'Apps Script Google Drive upload failed.');
  }

  return {
    uploaded: true,
    mode: 'apps_script',
    gmailAccount: data.driveOwner || cfg.gmailAccount,
    fileId: data.fileId,
    viewUrl: data.viewUrl || `https://drive.google.com/file/d/${data.fileId}/view`,
    folderUrl: data.folderUrl || '',
  };
}

/**
 * Permanently uploads a payment receipt screenshot or audit CSV directly to the Gmail account's Google Drive.
 * Gracefully returns `{ uploaded: false, configured: false }` when Drive credentials are not yet set up.
 */
export async function uploadAuditFileToGmailDrive({
  buffer,
  fileName,
  mimeType = 'image/png',
  eventFolderName = 'ACES_Event_Audit',
}) {
  if (!buffer || buffer.length === 0) {
    return { uploaded: false, configured: false, reason: 'Empty file buffer' };
  }

  const cfg = await getGoogleDriveConfig();
  if (!cfg.configured) {
    return {
      uploaded: false,
      configured: false,
      gmailAccount: cfg.gmailAccount,
      reason: 'Gmail Google Drive backup is not configured yet.',
    };
  }

  try {
    if (cfg.mode === 'apps_script') {
      return await uploadBufferViaAppsScript(cfg, { buffer, fileName, mimeType, eventFolderName });
    }
    return await uploadBufferViaOAuthDrive(cfg, { buffer, fileName, mimeType, eventFolderName });
  } catch (err) {
    console.warn('[GmailDriveAudit] Upload warning:', err.message);
    return {
      uploaded: false,
      configured: true,
      gmailAccount: cfg.gmailAccount,
      error: err.message,
    };
  }
}
