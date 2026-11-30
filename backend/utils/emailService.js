import nodemailer from 'nodemailer';
import net from 'net';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import QRCode from 'qrcode';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../..');
const emailLogFile = path.resolve(projectRoot, 'backend/uploads/emails.log');

try {
  const dir = path.dirname(emailLogFile);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
} catch {
  // Ignore directory creation error
}

let dynamicEmailConfig = null;
// Short-lived runtime cache of unreachable host:port pairs so blocked SMTP ports fail fast (0ms)
const portReachabilityCache = new Map();
const PORT_CACHE_TTL_MS = 3 * 60 * 1000;

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmailAddress(email) {
  return EMAIL_REGEX.test(String(email || '').trim());
}

export function extractEmailAddress(value = '') {
  const str = String(value || '').trim();
  const angleMatch = str.match(/<([^<>]+)>/);
  return (angleMatch ? angleMatch[1] : str).trim();
}

export const clearTransporterCache = () => {
  dynamicEmailConfig = null;
  portReachabilityCache.clear();
};

/**
 * Probes TCP reachability to an SMTP host & port so hosts that restrict outbound SMTP (like Render Free)
 * are detected quickly without hanging registrations or admin actions.
 */
export function checkSmtpPortAvailability(host, port, { timeoutMs = 3500, useCache = true } = {}) {
  const cleanHost = String(host || 'smtp.gmail.com').trim();
  const cleanPort = Number(port) || 587;
  const cacheKey = `${cleanHost.toLowerCase()}:${cleanPort}`;

  if (useCache) {
    const cached = portReachabilityCache.get(cacheKey);
    if (cached && Date.now() - cached.checkedAt < PORT_CACHE_TTL_MS) {
      return Promise.resolve(cached);
    }
  }

  return new Promise((resolve) => {
    const start = Date.now();
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      const entry = {
        ...result,
        host: cleanHost,
        port: cleanPort,
        checkedAt: Date.now(),
      };
      portReachabilityCache.set(cacheKey, entry);
      resolve(entry);
    };

    try {
      const socket = net.createConnection({ host: cleanHost, port: cleanPort });
      socket.setTimeout(timeoutMs);

      socket.once('connect', () => {
        const latencyMs = Date.now() - start;
        socket.destroy();
        finish({ available: true, latencyMs, code: 'PORT_OPEN' });
      });

      socket.once('timeout', () => {
        socket.destroy();
        finish({
          available: false,
          code: 'SMTP_PORT_TIMEOUT',
          reason: `Connection to ${cleanHost}:${cleanPort} timed out after ${timeoutMs}ms (outbound SMTP port may be blocked by hosting provider or firewall).`,
        });
      });

      socket.once('error', (err) => {
        socket.destroy();
        finish({
          available: false,
          code: err.code || 'SMTP_PORT_UNREACHABLE',
          reason: err.message || `Unable to reach ${cleanHost}:${cleanPort}`,
        });
      });
    } catch (err) {
      finish({
        available: false,
        code: 'SMTP_PORT_ERROR',
        reason: err.message || 'Socket probe failed',
      });
    }
  });
}

/**
 * Validates Nodemailer SMTP configuration and returns clear human-readable diagnostics.
 */
export function validateSmtpConfig(cfg = {}) {
  const smtpEnabled = cfg.smtpEnabled !== false;
  const user = String(cfg.smtpUser ?? cfg.user ?? '').trim();
  const pass = String(cfg.smtpPass ?? cfg.pass ?? '').replace(/\s+/g, '');
  const host = String(cfg.smtpHost ?? cfg.host ?? '').trim();
  const rawPort = cfg.smtpPort ?? cfg.port ?? 587;
  const port = Number(rawPort);
  const emailFrom = String(cfg.emailFrom ?? cfg.from ?? '').trim();
  const replyTo = String(cfg.replyTo ?? '').trim();

  // If admin explicitly turned SMTP OFF, allow saving cleanly without forcing credentials
  if (!smtpEnabled && !user && !pass) {
    if (replyTo && !isValidEmailAddress(extractEmailAddress(replyTo))) {
      return {
        valid: false,
        message: `Reply-To address "${replyTo}" is not a valid email address.`,
        hint: 'Enter a valid email address or leave Reply-To blank.',
      };
    }
    return { valid: true };
  }

  if (user && !isValidEmailAddress(user)) {
    return {
      valid: false,
      message: `Sender SMTP email "${user}" is not a valid email address.`,
      hint: 'Enter a valid Gmail or SMTP email address such as aces.kbtcoe@gmail.com.',
    };
  }
  if (smtpEnabled && user && !pass) {
    return {
      valid: false,
      message: 'SMTP password / Google App Password is required when Sender Email is set.',
      hint: 'Generate a 16-character App Password in Google Account -> Security -> 2-Step Verification -> App Passwords, or toggle SMTP OFF.',
    };
  }
  if (smtpEnabled && pass && !user) {
    return {
      valid: false,
      message: 'Sender Email (SMTP User) is required when SMTP Password is entered.',
      hint: 'Enter the Gmail or SMTP account email corresponding to this password.',
    };
  }
  if (rawPort !== undefined && rawPort !== '' && rawPort !== null) {
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return {
        valid: false,
        message: `Invalid SMTP Port "${rawPort}". Use 587 (STARTTLS) or 465 (SSL).`,
        hint: 'Gmail uses port 587 (STARTTLS) or 465 (SSL).',
      };
    }
  }
  if (host && /\s/.test(host)) {
    return {
      valid: false,
      message: 'SMTP Host cannot contain spaces (e.g., use "smtp.gmail.com").',
      hint: 'Set SMTP Host to smtp.gmail.com for Gmail.',
    };
  }
  if (replyTo && !isValidEmailAddress(extractEmailAddress(replyTo))) {
    return {
      valid: false,
      message: `Reply-To address "${replyTo}" is not a valid email address.`,
      hint: 'Enter a valid email address for replies or leave Reply-To blank.',
    };
  }
  if (emailFrom && !isValidEmailAddress(extractEmailAddress(emailFrom))) {
    return {
      valid: false,
      message: `From header "${emailFrom}" must include a valid email address (e.g. "ACES KBTCOE" <aces.kbtcoe@gmail.com>).`,
      hint: 'Use format: "Display Name" <email@domain.com>.',
    };
  }

  return { valid: true };
}

/**
 * Translates Nodemailer / SMTP exceptions into actionable messages for admins & logs.
 */
export function diagnoseEmailError(error, cfg = {}) {
  const rawMessage = String(error?.message || error || 'Unknown email delivery failure');
  const code = String(error?.code || error?.responseCode || '').toUpperCase();
  const hostLabel = cfg?.host || 'smtp.gmail.com';
  const portLabel = cfg?.port || 587;
  const userLabel = cfg?.user || '(unset user)';

  if (
    code.includes('EAUTH') ||
    rawMessage.includes('535') ||
    /username and password not accepted|invalid login|authentication failed|badcredentials/i.test(rawMessage)
  ) {
    return {
      code: 'SMTP_AUTH_FAILED',
      isPortIssue: false,
      userMessage: `SMTP authentication failed for ${userLabel}. Mail server rejected the email or password.`,
      hint: 'For Gmail, enable 2-Step Verification and use a 16-character Google App Password (without spaces).',
    };
  }

  if (code.includes('ENOTFOUND') || code.includes('EAI_AGAIN') || /getaddrinfo/i.test(rawMessage)) {
    return {
      code: 'SMTP_HOST_UNREACHABLE',
      isPortIssue: true,
      userMessage: `Mail server host "${hostLabel}" could not be resolved (DNS/Network error).`,
      hint: 'Check SMTP Host spelling (e.g. smtp.gmail.com) or toggle SMTP OFF if outbound mail is unavailable.',
    };
  }

  if (
    code.includes('ETIMEDOUT') ||
    code.includes('ECONNREFUSED') ||
    code.includes('ESOCKET') ||
    code.includes('ECONNRESET') ||
    /timeout|connection closed|socket|unreachable/i.test(rawMessage)
  ) {
    return {
      code: 'SMTP_PORT_UNAVAILABLE',
      isPortIssue: true,
      userMessage: `SMTP port ${portLabel} on ${hostLabel} is unavailable or blocked.`,
      hint: 'Try switching SMTP Port between 587 and 465, or switch SMTP OFF to run registrations, verification & contact inbox without email.',
    };
  }

  if (/certificate|tls|ssl|self signed|wrong version number/i.test(rawMessage)) {
    return {
      code: 'SMTP_TLS_MISMATCH',
      isPortIssue: true,
      userMessage: `TLS/SSL handshake failed with ${hostLabel}:${portLabel}.`,
      hint: 'Port 587 uses STARTTLS (secure: false) and port 465 uses direct SSL (secure: true). Adjust SMTP Port accordingly.',
    };
  }

  if (
    code.includes('EMESSAGE') ||
    code.includes('EENVELOPE') ||
    rawMessage.includes('550') ||
    rawMessage.includes('553') ||
    rawMessage.includes('554') ||
    /recipient|no recipients|invalid address|relay/i.test(rawMessage)
  ) {
    return {
      code: 'SMTP_RECIPIENT_REJECTED',
      isPortIssue: false,
      userMessage: `Mail server rejected the sender or recipient address (${rawMessage}).`,
      hint: 'Verify that both sender email and recipient email addresses exist.',
    };
  }

  return {
    code: code || 'EMAIL_DELIVERY_ERROR',
    isPortIssue: false,
    userMessage: `Email delivery failed: ${rawMessage}`,
    hint: 'Inspect SMTP Host, Port, Email & App Password in Admin Panel -> Website Contents.',
  };
}

export const getEmailConfig = async (overrides = null) => {
  if (dynamicEmailConfig && !overrides) return dynamicEmailConfig;

  let smtpEnabled = process.env.SMTP_ENABLED === 'false' ? false : true;
  let host = (process.env.SMTP_HOST || '').trim();
  let user = (process.env.SMTP_USER || '').trim();
  let pass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');
  let port = parseInt(process.env.SMTP_PORT, 10) || 587;
  let customFrom = (process.env.EMAIL_FROM || '').trim();
  let replyTo = (process.env.REPLY_TO || '').trim();
  let headerTitle = 'ACES KBTCOE';
  let headerSubtitle = "Association of Computer Engineering Students • MVPS KBTCOE Nashik";
  let footerDisclaimer =
    "ACES KBTCOE • Department of Computer Engineering • MVPS's K.B.T. College of Engineering, Udoji Maratha Boarding Campus, Gangapur Road, Nashik - 422013";
  let eventNotes =
    'Please bring your college ID card and reach the venue 15 minutes before the start time.';

  try {
    const SiteContent = (await import('../features/content/contentModel.js')).default;
    const content = await SiteContent.findOne({ key: 'email_settings' });
    if (content?.data) {
      const d = content.data;
      if (typeof d.smtpEnabled === 'boolean') smtpEnabled = d.smtpEnabled;
      if (d.smtpHost) host = String(d.smtpHost).trim();
      if (d.smtpUser) user = String(d.smtpUser).trim();
      if (d.smtpPass) pass = String(d.smtpPass).replace(/\s+/g, '');
      if (d.smtpPort) port = parseInt(d.smtpPort, 10) || port;
      if (d.emailFrom) customFrom = String(d.emailFrom).trim();
      if (d.replyTo) replyTo = String(d.replyTo).trim();
      if (d.headerTitle) headerTitle = d.headerTitle;
      if (d.headerSubtitle) headerSubtitle = d.headerSubtitle;
      if (d.footerDisclaimer) footerDisclaimer = d.footerDisclaimer;
      if (d.eventNotes) eventNotes = d.eventNotes;
    }
  } catch {
    // Fallback to env if DB is not yet connected
  }

  if (overrides) {
    if (typeof overrides.smtpEnabled === 'boolean') smtpEnabled = overrides.smtpEnabled;
    if (overrides.smtpHost !== undefined) host = String(overrides.smtpHost || '').trim();
    if (overrides.smtpUser !== undefined) user = String(overrides.smtpUser || '').trim();
    if (overrides.smtpPass) pass = String(overrides.smtpPass).replace(/\s+/g, '');
    if (overrides.smtpPort) port = parseInt(overrides.smtpPort, 10) || port;
    if (overrides.emailFrom !== undefined) customFrom = String(overrides.emailFrom || '').trim();
    if (overrides.replyTo !== undefined) replyTo = String(overrides.replyTo || '').trim();
  }

  if (!host && (user || pass || smtpEnabled)) {
    host = 'smtp.gmail.com';
  }

  const from =
    customFrom ||
    (user ? `"${headerTitle || 'ACES KBTCOE'}" <${user}>` : '"ACES KBTCOE" <aces.kbtcoe@gmail.com>');
  const resolvedReplyTo = replyTo || user || 'aces.kbtcoe@gmail.com';

  const resolved = {
    smtpEnabled,
    host,
    user,
    pass,
    port,
    from,
    replyTo: resolvedReplyTo,
    headerTitle,
    headerSubtitle,
    footerDisclaimer,
    eventNotes,
  };

  if (!overrides) {
    dynamicEmailConfig = resolved;
  }

  return resolved;
};

const createSmtpTransporter = (cfg) => {
  const isGmailDefault = cfg.host.toLowerCase().includes('gmail') && cfg.port === 587;
  const transportConfig = isGmailDefault
    ? {
        service: 'gmail',
        auth: { user: cfg.user, pass: cfg.pass },
        connectionTimeout: 10000,
        greetingTimeout: 8000,
        socketTimeout: 12000,
      }
    : {
        host: cfg.host,
        port: cfg.port,
        secure: cfg.port === 465,
        auth: { user: cfg.user, pass: cfg.pass },
        connectionTimeout: 10000,
        greetingTimeout: 8000,
        socketTimeout: 12000,
      };
  return nodemailer.createTransport(transportConfig);
};

function appendLocalEmailLog(mailOptions, reasonLabel = 'No-Email Mode') {
  const logEntry = `
================================================================================
📧 [ACES EMAIL SERVICE - ${reasonLabel}] (${new Date().toISOString()})
To: ${mailOptions.to}
From: ${mailOptions.from}
Subject: ${mailOptions.subject}
--------------------------------------------------------------------------------
${mailOptions.text || '(HTML Email)'}
================================================================================
`;
  if (process.env.NODE_ENV !== 'production') {
    try {
      fs.appendFileSync(emailLogFile, logEntry);
    } catch {
      // Ignore write failures on read-only filesystems
    }
  }
}

/**
 * Evaluates full live SMTP health: Admin toggle + config validation + TCP port reachability + SMTP auth check.
 */
export const verifyEmailService = async (configOverride = null, { freshPortCheck = false } = {}) => {
  const cfg = await getEmailConfig(configOverride);

  if (!cfg.smtpEnabled) {
    return {
      smtpEnabled: false,
      available: false,
      connected: false,
      configured: Boolean(cfg.user && cfg.pass),
      portAvailable: null,
      mode: 'disabled',
      provider: 'nodemailer',
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      from: cfg.from,
      replyTo: cfg.replyTo,
      userMessage: 'SMTP email sending is turned OFF by Admin.',
      hint: 'All registrations, payment verifications, QR passes, and contact messages continue smoothly without email.',
    };
  }

  if (!cfg.user || !cfg.pass) {
    return {
      smtpEnabled: true,
      available: false,
      connected: false,
      configured: false,
      portAvailable: null,
      mode: 'not_configured',
      provider: 'nodemailer',
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      from: cfg.from,
      replyTo: cfg.replyTo,
      userMessage: 'SMTP Sender Email & App Password are not configured.',
      hint: 'Enter your Gmail/SMTP credentials and test SMTP port availability, or switch SMTP OFF to run in No-Email mode.',
    };
  }

  const cfgCheck = validateSmtpConfig(cfg);
  if (!cfgCheck.valid) {
    return {
      smtpEnabled: true,
      available: false,
      connected: false,
      configured: true,
      portAvailable: null,
      mode: 'smtp_invalid',
      provider: 'nodemailer',
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      from: cfg.from,
      replyTo: cfg.replyTo,
      error: cfgCheck.message,
      userMessage: cfgCheck.message,
      hint: cfgCheck.hint,
    };
  }

  // Fast TCP reachability probe on the configured SMTP port
  const portProbe = await checkSmtpPortAvailability(cfg.host, cfg.port, {
    useCache: !freshPortCheck,
    timeoutMs: 3500,
  });

  if (!portProbe.available) {
    return {
      smtpEnabled: true,
      available: false,
      connected: false,
      configured: true,
      portAvailable: false,
      mode: 'port_blocked',
      provider: 'nodemailer',
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      from: cfg.from,
      replyTo: cfg.replyTo,
      code: portProbe.code || 'SMTP_PORT_UNAVAILABLE',
      error: `SMTP port ${cfg.port} on ${cfg.host} is unavailable.`,
      userMessage: `SMTP port ${cfg.port} on ${cfg.host} is unreachable or blocked.`,
      hint: 'Try port 465 (SSL) or 587 (STARTTLS), or turn SMTP OFF so the website operates seamlessly without email.',
    };
  }

  try {
    const transporter = createSmtpTransporter(cfg);
    await transporter.verify();
    return {
      smtpEnabled: true,
      available: true,
      connected: true,
      configured: true,
      portAvailable: true,
      latencyMs: portProbe.latencyMs,
      mode: 'smtp',
      provider: 'nodemailer',
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      from: cfg.from,
      replyTo: cfg.replyTo,
    };
  } catch (err) {
    const diagnosed = diagnoseEmailError(err, cfg);
    return {
      smtpEnabled: true,
      available: false,
      connected: false,
      configured: true,
      portAvailable: diagnosed.isPortIssue ? false : true,
      mode: diagnosed.isPortIssue ? 'port_blocked' : 'smtp_error',
      provider: 'nodemailer',
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      from: cfg.from,
      replyTo: cfg.replyTo,
      code: diagnosed.code,
      error: diagnosed.userMessage,
      userMessage: diagnosed.userMessage,
      hint: diagnosed.hint,
    };
  }
};

/**
 * Dispatches an email via Nodemailer SMTP when SMTP is enabled, configured, and port is available.
 * Otherwise skips cleanly (`skipped: true`) without breaking registrations, payments, or contact workflows.
 * Pass `strictLiveCheck: true` (used for diagnostic Test Email) to surface availability errors explicitly.
 */
export const sendEmail = async ({
  to,
  subject,
  html,
  text,
  attachments,
  replyTo: customReplyTo,
  configOverride,
  strictLiveCheck = false,
}) => {
  const recipient = String(to || '').trim();
  if (!isValidEmailAddress(recipient)) {
    const msg = `Invalid recipient email address: "${recipient || '(empty)'}". Email cannot be dispatched.`;
    return {
      success: false,
      emailAvailable: false,
      code: 'INVALID_RECIPIENT_EMAIL',
      error: msg,
      userMessage: msg,
      hint: 'Verify the recipient email address has a valid format.',
    };
  }

  const activeCfg = await getEmailConfig(configOverride);

  // 1. Respect Admin SMTP ON/OFF toggle
  if (!activeCfg.smtpEnabled) {
    appendLocalEmailLog({ to: recipient, from: activeCfg.from, subject, text }, 'SMTP_OFF');
    if (strictLiveCheck) {
      return {
        success: false,
        emailAvailable: false,
        mode: 'disabled',
        code: 'SMTP_DISABLED',
        error: 'SMTP email service is turned OFF.',
        userMessage: 'Email sending is disabled because SMTP is turned OFF in Website Contents.',
        hint: 'Toggle SMTP ON and configure a reachable SMTP port before sending test emails.',
      };
    }
    return {
      success: true,
      skipped: true,
      emailAvailable: false,
      mode: 'disabled',
      reason: 'SMTP_DISABLED_BY_ADMIN',
      info: { skipped: true },
    };
  }

  // 2. Check configured credentials
  if (!activeCfg.user || !activeCfg.pass) {
    appendLocalEmailLog({ to: recipient, from: activeCfg.from, subject, text }, 'NOT_CONFIGURED');
    if (strictLiveCheck) {
      return {
        success: false,
        emailAvailable: false,
        mode: 'not_configured',
        code: 'SMTP_NOT_CONFIGURED',
        error: 'SMTP credentials are not configured.',
        userMessage: 'SMTP Sender Email and 16-character App Password are required.',
        hint: 'Enter your Gmail & App Password in Email & SMTP Settings, or switch SMTP OFF.',
      };
    }
    return {
      success: true,
      skipped: true,
      emailAvailable: false,
      mode: 'not_configured',
      reason: 'SMTP_NOT_CONFIGURED',
      info: { skipped: true },
    };
  }

  // 3. Validate syntax
  const cfgCheck = validateSmtpConfig(activeCfg);
  if (!cfgCheck.valid) {
    return {
      success: false,
      emailAvailable: false,
      code: 'INVALID_SMTP_CONFIG',
      error: cfgCheck.message,
      userMessage: cfgCheck.message,
      hint: cfgCheck.hint,
    };
  }

  // 4. Fast port availability guard
  const portProbe = await checkSmtpPortAvailability(activeCfg.host, activeCfg.port, {
    useCache: !strictLiveCheck,
    timeoutMs: 3500,
  });

  if (!portProbe.available) {
    appendLocalEmailLog({ to: recipient, from: activeCfg.from, subject, text }, 'PORT_BLOCKED');
    if (strictLiveCheck) {
      return {
        success: false,
        emailAvailable: false,
        portAvailable: false,
        mode: 'port_blocked',
        code: portProbe.code || 'SMTP_PORT_UNAVAILABLE',
        error: portProbe.reason,
        userMessage: `SMTP port ${activeCfg.port} on ${activeCfg.host} is unavailable.`,
        hint: 'Switch SMTP port (try 465 SSL or 587 STARTTLS) or toggle SMTP OFF to run cleanly without emails.',
      };
    }
    return {
      success: true,
      skipped: true,
      emailAvailable: false,
      portAvailable: false,
      mode: 'port_blocked',
      reason: 'SMTP_PORT_UNAVAILABLE',
      info: { skipped: true },
    };
  }

  // 5. Real Nodemailer SMTP send
  try {
    const transporter = createSmtpTransporter(activeCfg);
    const from = activeCfg.from;
    const replyTo = customReplyTo || activeCfg.replyTo || undefined;

    const info = await transporter.sendMail({
      from,
      replyTo,
      to: recipient,
      subject,
      text: text || html.replace(/<[^>]*>?/gm, ''),
      html,
      attachments: attachments || [],
    });

    return {
      success: true,
      skipped: false,
      emailAvailable: true,
      portAvailable: true,
      mode: 'smtp',
      info,
    };
  } catch (error) {
    const diagnosed = diagnoseEmailError(error, activeCfg);
    if (diagnosed.isPortIssue) {
      portReachabilityCache.set(`${activeCfg.host.toLowerCase()}:${activeCfg.port}`, {
        available: false,
        host: activeCfg.host,
        port: activeCfg.port,
        checkedAt: Date.now(),
        code: diagnosed.code,
        reason: diagnosed.userMessage,
      });
    }

    console.error('[EmailService Error]', {
      to: recipient,
      code: diagnosed.code,
      reason: diagnosed.userMessage,
      raw: error.message,
    });

    if (!strictLiveCheck && diagnosed.isPortIssue) {
      return {
        success: true,
        skipped: true,
        emailAvailable: false,
        portAvailable: false,
        mode: 'port_blocked',
        reason: diagnosed.code,
        userMessage: diagnosed.userMessage,
        hint: diagnosed.hint,
      };
    }

    return {
      success: false,
      emailAvailable: !diagnosed.isPortIssue,
      code: diagnosed.code,
      error: diagnosed.userMessage,
      userMessage: diagnosed.userMessage,
      hint: diagnosed.hint,
      rawError: error.message,
    };
  }
};

/**
 * 1. Payment Verified Email with Inline QR Pass and WhatsApp Group Link
 */
export const sendPaymentVerifiedEmail = async ({
  to,
  studentName,
  eventTitle,
  ticketId,
  amountPaid = 0,
  utrNumber = '',
  whatsappGroupUrl = 'https://chat.whatsapp.com/ACES-KBTCOE-Events',
  eventDate = '',
  venue = 'Seminar Hall, KBTCOE',
}) => {
  const cfg = await getEmailConfig();
  const subject = `🎟️ Payment Verified! Your Pass for ${eventTitle} (${ticketId})`;
  const formattedFee = (amountPaid / 100).toFixed(2);

  let qrBuffer = null;
  try {
    qrBuffer = await QRCode.toBuffer(ticketId, {
      width: 260,
      margin: 1,
      color: { dark: '#000000', light: '#ffffff' },
    });
  } catch (err) {
    console.warn('[QRCode Error]', err.message);
  }

  const qrCid = `ticketqr_${ticketId}@aces.kbtcoe`;
  const qrSrc = qrBuffer
    ? `cid:${qrCid}`
    : `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(ticketId)}`;
  const attachments = qrBuffer
    ? [
        {
          filename: `ticket-${ticketId}.png`,
          content: qrBuffer,
          cid: qrCid,
          contentDisposition: 'inline',
        },
      ]
    : [];

  const html = `
  <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0a0f1d; color: #f1f5f9; padding: 30px; border-radius: 16px; border: 1px solid rgba(255,255,255,0.1);">
    <div style="text-align: center; margin-bottom: 24px;">
      <h1 style="color: #38bdf8; margin: 0; font-size: 24px;">${cfg.headerTitle || 'ACES KBTCOE'}</h1>
      <p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 13px;">${cfg.headerSubtitle || 'Official Departmental Event Registration Confirmation'}</p>
    </div>

    <div style="background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.3); border-radius: 12px; padding: 18px; text-align: center; margin-bottom: 20px;">
      <h2 style="color: #34d399; margin: 0 0 6px 0; font-size: 18px;">✓ Payment Verified & Seat Confirmed!</h2>
      <p style="color: #e2e8f0; margin: 0; font-size: 14px;">Your registration for <strong>${eventTitle}</strong> is active.</p>
    </div>

    <div style="background: #111827; border: 2px dashed #0284c7; border-radius: 16px; padding: 24px; text-align: center; margin: 20px 0;">
      <span style="color: #94a3b8; font-size: 11px; text-transform: uppercase; font-weight: bold; letter-spacing: 1.5px; display: block; margin-bottom: 8px;">Official Event Entry Pass</span>
      <div style="background: #ffffff; padding: 12px; display: inline-block; border-radius: 14px; margin: 8px auto 12px auto;">
        <img src="${qrSrc}" alt="Ticket Pass QR Code: ${ticketId}" width="170" height="170" style="display: block; border-radius: 6px; margin: 0 auto;" />
      </div>
      <div style="color: #38bdf8; font-size: 12px; font-weight: 700; margin-bottom: 8px;">
        📷 Present this QR Code at entry for instant check-in
      </div>
      <strong style="color: #ffffff; font-size: 22px; font-family: monospace; letter-spacing: 2px; display: block; margin: 4px 0;">${ticketId}</strong>
      <span style="color: #94a3b8; font-size: 13px;">Participant: <strong style="color: #e2e8f0;">${studentName}</strong></span>
    </div>

    <div style="background: #0f172a; border-radius: 12px; padding: 16px; margin: 20px 0; font-size: 13px;">
      <p style="margin: 6px 0; color: #cbd5e1;"><strong>Event:</strong> ${eventTitle}</p>
      ${eventDate ? `<p style="margin: 6px 0; color: #cbd5e1;"><strong>Date & Time:</strong> ${eventDate}</p>` : ''}
      <p style="margin: 6px 0; color: #cbd5e1;"><strong>Venue:</strong> ${venue}</p>
      <p style="margin: 6px 0; color: #cbd5e1;"><strong>Amount Verified:</strong> ₹${formattedFee}</p>
      <p style="margin: 6px 0; color: #cbd5e1;"><strong>UTR / Reference:</strong> <span style="font-family: monospace; color: #38bdf8;">${utrNumber}</span></p>
    </div>

    <div style="background: rgba(37, 211, 102, 0.12); border: 1px solid rgba(37, 211, 102, 0.35); border-radius: 14px; padding: 20px; text-align: center; margin: 24px 0;">
      <h3 style="color: #25d366; margin: 0 0 6px 0; font-size: 16px;">📲 Join the Official Event WhatsApp Group</h3>
      <p style="color: #cbd5e1; font-size: 13px; margin: 0 0 16px 0;">Stay informed about event schedules, resources, team groupings, and urgent announcements.</p>
      <a href="${whatsappGroupUrl}" style="background: #25d366; color: #042f1a; padding: 12px 28px; border-radius: 10px; font-weight: 800; text-decoration: none; display: inline-block; font-size: 14px;">
        Join Event WhatsApp Group →
      </a>
    </div>

    <div style="background: rgba(255,255,255,0.03); border-radius: 8px; padding: 12px; margin-top: 16px; font-size: 12px; color: #94a3b8; text-align: center;">
      ℹ️ ${cfg.eventNotes || 'Please show your QR Code at the registration desk on arrival.'}
    </div>

    <p style="font-size: 12px; color: #64748b; text-align: center; margin-top: 24px; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 16px;">
      ${cfg.footerDisclaimer || "ACES KBTCOE • Department of Computer Engineering • MVPS's K.B.T. College of Engineering, Nashik"}
    </p>
  </div>
  `;

  return sendEmail({ to, subject, html, attachments });
};

/**
 * 2. Free Event Registration Confirmation Email
 */
export const sendFreeEventRegistrationEmail = async ({
  to,
  studentName,
  eventTitle,
  eventCode = '',
  category = 'WORKSHOP',
  description = '',
  ticketId,
  eventDate = '',
  timeString = '',
  venue = 'Seminar Hall, KBTCOE',
  whatsappGroupUrl = 'https://chat.whatsapp.com/ACES-KBTCOE-Events',
  posterUrl = '',
  isGroupRegistration = false,
  groupName = '',
  groupMembers = [],
}) => {
  const cfg = await getEmailConfig();
  const subject = `🎟️ Registration Confirmed! Your Pass for ${eventTitle} (${ticketId})`;

  let qrBuffer = null;
  try {
    qrBuffer = await QRCode.toBuffer(ticketId, {
      width: 280,
      margin: 1,
      color: { dark: '#000000', light: '#ffffff' },
    });
  } catch (err) {
    console.warn('[QRCode Error]', err.message);
  }

  const qrCid = `ticketqr_${ticketId}@aces.kbtcoe`;
  const qrSrc = qrBuffer
    ? `cid:${qrCid}`
    : `https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(ticketId)}`;
  const attachments = qrBuffer
    ? [
        {
          filename: `ticket-${ticketId}.png`,
          content: qrBuffer,
          cid: qrCid,
          contentDisposition: 'inline',
        },
      ]
    : [];

  const html = `
  <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0a0f1d; color: #f1f5f9; padding: 30px; border-radius: 16px; border: 1px solid rgba(255,255,255,0.1);">
    <div style="text-align: center; margin-bottom: 24px;">
      <h1 style="color: #38bdf8; margin: 0; font-size: 24px;">${cfg.headerTitle || 'ACES KBTCOE'}</h1>
      <p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 13px;">${cfg.headerSubtitle || 'Official Departmental Event Registration Confirmation'}</p>
    </div>

    <div style="background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.3); border-radius: 12px; padding: 18px; text-align: center; margin-bottom: 20px;">
      <h2 style="color: #34d399; margin: 0 0 6px 0; font-size: 18px;">✓ Seat Confirmed (Free Event)!</h2>
      <p style="color: #e2e8f0; margin: 0; font-size: 14px;">Your registration for <strong>${eventTitle}</strong> is active and confirmed.</p>
    </div>

    ${
      posterUrl && posterUrl.startsWith('http')
        ? `
    <div style="text-align: center; margin: 16px 0;">
      <img src="${posterUrl}" alt="${eventTitle} Poster" style="max-width: 100%; max-height: 260px; border-radius: 12px; object-fit: contain;" />
    </div>
    `
        : ''
    }

    <div style="background: #111827; border: 2px dashed #0284c7; border-radius: 16px; padding: 24px; text-align: center; margin: 20px 0;">
      <span style="color: #94a3b8; font-size: 11px; text-transform: uppercase; font-weight: bold; letter-spacing: 1.5px; display: block; margin-bottom: 8px;">Official Event Entry Pass</span>
      <div style="background: #ffffff; padding: 12px; display: inline-block; border-radius: 14px; margin: 8px auto 12px auto;">
        <img src="${qrSrc}" alt="Ticket Pass QR Code: ${ticketId}" width="180" height="180" style="display: block; border-radius: 6px; margin: 0 auto;" />
      </div>
      <div style="color: #38bdf8; font-size: 12px; font-weight: 700; margin-bottom: 8px;">
        📷 Present this QR Code at the entry desk for instant check-in
      </div>
      <strong style="color: #ffffff; font-size: 22px; font-family: monospace; letter-spacing: 2px; display: block; margin: 4px 0;">${ticketId}</strong>
      <span style="color: #94a3b8; font-size: 13px;">Participant: <strong style="color: #e2e8f0;">${studentName}</strong></span>
      ${isGroupRegistration && groupName ? `<span style="display: block; color: #38bdf8; font-size: 12px; margin-top: 4px;">Team: ${groupName}</span>` : ''}
    </div>

    <div style="background: #0f172a; border-radius: 12px; padding: 18px; margin: 20px 0; font-size: 13px; border: 1px solid rgba(255,255,255,0.06);">
      <div style="margin-bottom: 8px;">
        ${eventCode ? `<span style="background: rgba(56, 189, 248, 0.15); color: #38bdf8; font-family: monospace; font-size: 11px; font-weight: bold; padding: 2px 8px; border-radius: 6px; margin-right: 6px;">${eventCode}</span>` : ''}
        <span style="background: rgba(167, 139, 250, 0.15); color: #c084fc; font-size: 11px; font-weight: bold; padding: 2px 8px; border-radius: 6px; text-transform: uppercase;">${category}</span>
      </div>
      <p style="margin: 6px 0; color: #ffffff; font-size: 15px;"><strong>Event:</strong> ${eventTitle}</p>
      ${description ? `<p style="margin: 6px 0 10px 0; color: #94a3b8; font-size: 12px; line-height: 1.5;">${description.length > 250 ? description.substring(0, 250) + '...' : description}</p>` : ''}
      <p style="margin: 6px 0; color: #cbd5e1;"><strong>Date & Time:</strong> ${eventDate} ${timeString ? `(${timeString})` : ''}</p>
      <p style="margin: 6px 0; color: #cbd5e1;"><strong>Venue:</strong> ${venue}</p>
      <p style="margin: 6px 0; color: #cbd5e1;"><strong>Registration Fee:</strong> <span style="color: #34d399; font-weight: bold;">FREE</span></p>
    </div>

    ${
      groupMembers && groupMembers.length > 0
        ? `
    <div style="background: #111827; border-radius: 12px; padding: 14px; margin: 16px 0; font-size: 12px;">
      <span style="color: #94a3b8; font-size: 11px; text-transform: uppercase; font-weight: bold; display: block; margin-bottom: 8px;">Registered Teammates:</span>
      ${groupMembers.map((m) => `<div style="color: #cbd5e1; margin: 4px 0;">• ${m.name || m.fullName} (${m.email || '—'})</div>`).join('')}
    </div>
    `
        : ''
    }

    <div style="background: rgba(37, 211, 102, 0.12); border: 1px solid rgba(37, 211, 102, 0.35); border-radius: 14px; padding: 20px; text-align: center; margin: 24px 0;">
      <h3 style="color: #25d366; margin: 0 0 6px 0; font-size: 16px;">📲 Join the Official Event WhatsApp Group</h3>
      <p style="color: #cbd5e1; font-size: 13px; margin: 0 0 16px 0;">Stay informed about event schedules, resources, team groupings, and urgent announcements.</p>
      <a href="${whatsappGroupUrl}" style="background: #25d366; color: #042f1a; padding: 12px 28px; border-radius: 10px; font-weight: 800; text-decoration: none; display: inline-block; font-size: 14px;">
        Join Event WhatsApp Group →
      </a>
    </div>

    <div style="background: rgba(255,255,255,0.03); border-radius: 8px; padding: 12px; margin-top: 16px; font-size: 12px; color: #94a3b8; text-align: center;">
      ℹ️ ${cfg.eventNotes || 'Please show your QR Code at the registration desk on arrival.'}
    </div>

    <p style="font-size: 12px; color: #64748b; text-align: center; margin-top: 24px; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 16px;">
      ${cfg.footerDisclaimer || "ACES KBTCOE • Department of Computer Engineering • MVPS's K.B.T. College of Engineering, Nashik"}
    </p>
  </div>
  `;

  return sendEmail({ to, subject, html, attachments });
};

/**
 * 3. Payment Rejected Email
 */
export const sendPaymentRejectedEmail = async ({
  to,
  studentName,
  eventTitle,
  ticketId,
  rejectionReason = 'Transaction UTR was not verified or payment screenshot was unclear.',
  utrNumber = '',
}) => {
  const cfg = await getEmailConfig();
  const subject = `⚠️ Action Required: Payment Proof Status for ${eventTitle}`;

  const html = `
  <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0a0f1d; color: #f1f5f9; padding: 30px; border-radius: 16px; border: 1px solid rgba(255,255,255,0.1);">
    <div style="text-align: center; margin-bottom: 24px;">
      <h1 style="color: #38bdf8; margin: 0; font-size: 24px;">${cfg.headerTitle || 'ACES KBTCOE'}</h1>
      <p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 13px;">${cfg.headerSubtitle || 'Official Departmental Event Desk'}</p>
    </div>

    <div style="background: rgba(244, 63, 94, 0.1); border: 1px solid rgba(244, 63, 94, 0.3); border-radius: 12px; padding: 18px; text-align: center; margin-bottom: 20px;">
      <h2 style="color: #fb7185; margin: 0 0 6px 0; font-size: 18px;">Payment Proof Could Not Be Verified</h2>
      <p style="color: #e2e8f0; margin: 0; font-size: 14px;">Event: <strong>${eventTitle}</strong> (Ticket ID: ${ticketId})</p>
    </div>

    <p style="font-size: 14px; line-height: 1.6; color: #cbd5e1;">
      Dear <strong>${studentName}</strong>,<br><br>
      Your payment submission for <strong>${eventTitle}</strong> was reviewed by the ACES verification desk. Unfortunately, the verification could not be completed for the following reason:
    </p>

    <div style="background: #111827; border: 1px solid #1f2937; border-radius: 10px; padding: 14px; margin: 16px 0;">
      <p style="color: #94a3b8; font-size: 11px; margin: 0 0 4px 0; text-transform: uppercase;">Verification Desk Feedback:</p>
      <p style="color: #fb7185; font-size: 14px; font-weight: bold; margin: 0;">"${rejectionReason}"</p>
      ${utrNumber ? `<p style="margin: 8px 0 0 0; font-size: 12px; color: #94a3b8;">Submitted UTR: <span style="font-family: monospace;">${utrNumber}</span></p>` : ''}
    </div>

    <p style="font-size: 13px; line-height: 1.6; color: #cbd5e1;">
      If you feel this is in error or you have a clear transaction statement, please revisit the event page to re-submit your receipt or contact ACES coordinators.
    </p>

    <p style="font-size: 12px; color: #64748b; text-align: center; margin-top: 24px; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 16px;">
      ${cfg.footerDisclaimer || "ACES KBTCOE • Department of Computer Engineering • MVPS's K.B.T. College of Engineering, Nashik"}
    </p>
  </div>
  `;

  return sendEmail({ to, subject, html });
};

/**
 * 4. Diagnostic Test Email (strictly verifies live SMTP & port)
 */
export const sendTestEmail = async ({ to, customSubject, customMessage, configOverride }) => {
  const cfg = await getEmailConfig(configOverride);
  const subject = customSubject || '🧪 ACES KBTCOE - SMTP Test Email';
  const html = `
  <div style="font-family: Arial, sans-serif; max-width: 550px; margin: 0 auto; background: #0a0f1d; color: #f1f5f9; padding: 26px; border-radius: 14px; border: 1px solid #38bdf8;">
    <div style="text-align: center; margin-bottom: 20px;">
      <h2 style="color: #38bdf8; margin: 0;">${cfg.headerTitle || 'ACES KBTCOE'}</h2>
      <p style="color: #94a3b8; font-size: 13px; margin: 4px 0 0 0;">${cfg.headerSubtitle || 'Nodemailer SMTP Delivery Diagnostic'}</p>
    </div>

    <div style="background: rgba(56, 189, 248, 0.1); border: 1px solid rgba(56, 189, 248, 0.3); border-radius: 10px; padding: 16px; margin: 16px 0;">
      <p style="color: #38bdf8; font-weight: bold; margin: 0 0 8px 0; font-size: 14px;">✓ Nodemailer SMTP Connection Verified Live!</p>
      <p style="color: #cbd5e1; font-size: 13px; margin: 0;">
        ${customMessage || 'Your Nodemailer SMTP server and port are open and delivering emails reliably.'}
      </p>
    </div>

    <div style="background: #111827; border-radius: 8px; padding: 12px; margin-top: 14px; font-size: 12px; color: #94a3b8;">
      <p style="margin: 2px 0;"><strong>SMTP Host / Port:</strong> ${cfg.host}:${cfg.port}</p>
      <p style="margin: 2px 0;"><strong>Active Sender:</strong> ${cfg.from}</p>
      <p style="margin: 2px 0;"><strong>Target Recipient:</strong> ${to}</p>
      <p style="margin: 2px 0;"><strong>Timestamp:</strong> ${new Date().toLocaleString()}</p>
    </div>

    <p style="font-size: 11px; color: #64748b; text-align: center; margin-top: 20px;">
      ${cfg.footerDisclaimer || 'ACES KBTCOE Departmental Club Platform'}
    </p>
  </div>
  `;

  return sendEmail({ to, subject, html, configOverride, strictLiveCheck: true });
};

const escapeHtml = (unsafe = '') =>
  String(unsafe)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

/**
 * 5. Visitor Contact Message Notification to Club President
 */
export const sendContactInquiryToPresidentEmail = async ({
  to,
  senderName,
  senderEmail,
  subject: inquirySubject,
  message,
}) => {
  const cfg = await getEmailConfig();
  const safeName = escapeHtml(senderName);
  const safeEmail = escapeHtml(senderEmail);
  const safeSubject = escapeHtml(inquirySubject || 'General Club Inquiry');
  const safeMessage = escapeHtml(message).replace(/\n/g, '<br />');

  const emailSubject = `📩 [ACES Contact Inquiry] ${inquirySubject || 'New Visitor Message'} — From ${senderName}`;

  const html = `
  <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0a0f1d; color: #f1f5f9; padding: 28px; border-radius: 16px; border: 1px solid rgba(56, 189, 248, 0.3);">
    <div style="text-align: center; margin-bottom: 20px;">
      <h2 style="color: #38bdf8; margin: 0;">${cfg.headerTitle || 'ACES KBTCOE'}</h2>
      <p style="color: #94a3b8; font-size: 12px; margin: 4px 0 0 0;">Committee Contact Inbox Alert • Sent to ACES President</p>
    </div>

    <div style="background: rgba(56, 189, 248, 0.1); border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 12px; padding: 16px; margin-bottom: 18px;">
      <span style="color: #38bdf8; font-size: 11px; text-transform: uppercase; font-weight: bold; letter-spacing: 1px;">New Message Received on Website</span>
      <h3 style="color: #ffffff; margin: 6px 0 0 0; font-size: 17px;">${safeSubject}</h3>
    </div>

    <div style="background: #111827; border-radius: 12px; padding: 16px; margin-bottom: 18px; font-size: 13px; border: 1px solid rgba(255,255,255,0.06);">
      <p style="margin: 4px 0; color: #cbd5e1;"><strong>Sender Name:</strong> ${safeName}</p>
      <p style="margin: 4px 0; color: #cbd5e1;"><strong>Sender Email:</strong> <a href="mailto:${safeEmail}" style="color: #38bdf8; text-decoration: none;">${safeEmail}</a></p>
      <p style="margin: 4px 0; color: #cbd5e1;"><strong>Received At:</strong> ${new Date().toLocaleString('en-IN')}</p>
    </div>

    <div style="background: #0f172a; border-left: 3px solid #38bdf8; border-radius: 8px; padding: 16px; margin-bottom: 20px;">
      <span style="color: #94a3b8; font-size: 11px; text-transform: uppercase; font-weight: bold; display: block; margin-bottom: 8px;">Visitor Message:</span>
      <p style="color: #f8fafc; font-size: 14px; line-height: 1.6; margin: 0;">${safeMessage}</p>
    </div>

    <div style="text-align: center; margin-top: 16px;">
      <a href="mailto:${safeEmail}?subject=Re: ${encodeURIComponent(inquirySubject || 'ACES KBTCOE Inquiry')}" style="background: #2563eb; color: #ffffff; padding: 10px 22px; border-radius: 10px; font-weight: bold; text-decoration: none; display: inline-block; font-size: 13px;">
        Reply Directly to ${safeName} →
      </a>
    </div>

    <p style="font-size: 11px; color: #64748b; text-align: center; margin-top: 24px; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 14px;">
      ${cfg.footerDisclaimer || 'ACES KBTCOE Departmental Club Platform'}
    </p>
  </div>
  `;

  return sendEmail({
    to,
    subject: emailSubject,
    html,
    replyTo: senderEmail,
  });
};
