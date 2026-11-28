import nodemailer from 'nodemailer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import QRCode from 'qrcode';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../..');
const emailLogFile = path.resolve(projectRoot, 'backend/uploads/emails.log');

// Ensure email log directory exists
try {
  const dir = path.dirname(emailLogFile);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
} catch (e) {
  // Ignore directory creation error
}

let dynamicEmailConfig = null;

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmailAddress(email) {
  return EMAIL_REGEX.test(String(email || '').trim());
}

/**
 * Validates SMTP email settings and returns clear, human-readable validation errors & warnings.
 */
export function validateSmtpConfig(cfg = {}) {
  const user = String(cfg.smtpUser ?? cfg.user ?? '').trim();
  const pass = String(cfg.smtpPass ?? cfg.pass ?? '').replace(/\s+/g, '');
  const host = String(cfg.smtpHost ?? cfg.host ?? '').trim();
  const rawPort = cfg.smtpPort ?? cfg.port ?? 587;
  const port = Number(rawPort);
  const emailFrom = String(cfg.emailFrom ?? cfg.from ?? '').trim();
  const replyTo = String(cfg.replyTo ?? '').trim();

  if (user && !isValidEmailAddress(user)) {
    return {
      valid: false,
      message: `Sender SMTP email "${user}" is not a valid email address.`,
      hint: 'Enter a valid email address such as aces.kbtcoe@gmail.com.',
    };
  }
  if (user && !pass) {
    return {
      valid: false,
      message: 'SMTP password / Google App Password is required when Sender Email is set.',
      hint: 'Generate a 16-character App Password in Google Account -> Security -> 2-Step Verification -> App Passwords.',
    };
  }
  if (pass && !user) {
    return {
      valid: false,
      message: 'Sender Email (SMTP User) is required when SMTP Password is entered.',
      hint: 'Enter the Gmail or SMTP account email corresponding to this password.',
    };
  }
  if (user && pass) {
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return {
        valid: false,
        message: `Invalid SMTP Port "${rawPort}". Use 587 (TLS/STARTTLS) or 465 (SSL).`,
        hint: 'Gmail uses port 587 (recommended) or 465.',
      };
    }
    if (host && /\s/.test(host)) {
      return {
        valid: false,
        message: 'SMTP Host cannot contain spaces (e.g., use "smtp.gmail.com").',
        hint: 'Set SMTP Host to smtp.gmail.com for Gmail.',
      };
    }
  }
  if (replyTo && !isValidEmailAddress(replyTo)) {
    return {
      valid: false,
      message: `Reply-To address "${replyTo}" is not a valid email address.`,
      hint: 'Enter a valid email address for replies or leave Reply-To blank.',
    };
  }
  if (emailFrom && !emailFrom.includes('@')) {
    return {
      valid: false,
      message: `From header "${emailFrom}" must include a valid email address (e.g. "ACES KBTCOE" <aces.kbtcoe@gmail.com>).`,
      hint: 'Use format: "Display Name" <email@domain.com>.',
    };
  }

  return { valid: true };
}

/**
 * Translates raw Nodemailer / SMTP exceptions into actionable messages for admins & logs.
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
      userMessage: `SMTP authentication failed for ${userLabel}. Gmail rejected the email or password.`,
      hint: 'For Gmail, never use your normal Gmail login password. Enable 2-Step Verification and generate a 16-character Google App Password (no spaces).',
    };
  }

  if (
    code.includes('ENOTFOUND') ||
    code.includes('EAI_AGAIN') ||
    /getaddrinfo/i.test(rawMessage)
  ) {
    return {
      code: 'SMTP_HOST_UNREACHABLE',
      userMessage: `Mail server host "${hostLabel}" could not be resolved (DNS/Network error).`,
      hint: 'Check that SMTP Host is spelled correctly (e.g. smtp.gmail.com) and the server has internet access.',
    };
  }

  if (
    code.includes('ETIMEDOUT') ||
    code.includes('ECONNREFUSED') ||
    code.includes('ESOCKET') ||
    code.includes('ECONNRESET') ||
    /timeout|connection closed|socket/i.test(rawMessage)
  ) {
    return {
      code: 'SMTP_CONNECTION_FAILED',
      userMessage: `Could not establish connection to mail server ${hostLabel}:${portLabel}.`,
      hint: 'Verify SMTP port (try 465 with SSL or 587 with STARTTLS) and ensure outbound SMTP is not blocked by your firewall or hosting network.',
    };
  }

  if (
    /certificate|tls|ssl|self signed|wrong version number/i.test(rawMessage)
  ) {
    return {
      code: 'SMTP_TLS_MISMATCH',
      userMessage: `TLS/SSL handshake failed with ${hostLabel}:${portLabel}.`,
      hint: 'Port 587 uses STARTTLS (secure: false) and port 465 uses direct SSL (secure: true). Adjust SMTP Port to 587 or 465.',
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
      userMessage: `Mail server rejected the sender or recipient address (${rawMessage}).`,
      hint: 'Verify that both the sender email and participant recipient email address are valid and exist.',
    };
  }

  return {
    code: code || 'EMAIL_DELIVERY_ERROR',
    userMessage: `Email delivery failed: ${rawMessage}`,
    hint: 'Open Admin Panel -> Website Contents -> Email Sender (SMTP) and run "Send Test Email" to inspect SMTP connectivity.',
  };
}

export const clearTransporterCache = () => {
  dynamicEmailConfig = null;
};

export const getEmailConfig = async (overrides = null) => {
  if (dynamicEmailConfig && !overrides) return dynamicEmailConfig;

  let host = (process.env.SMTP_HOST || '').trim();
  let user = (process.env.SMTP_USER || '').trim();
  let pass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');
  let port = parseInt(process.env.SMTP_PORT, 10) || 587;
  let customFrom = (process.env.EMAIL_FROM || '').trim();
  let replyTo = (process.env.REPLY_TO || '').trim();
  let headerTitle = 'ACES KBTCOE';
  let headerSubtitle = "Association of Computer Engineering Students • MVPS KBTCOE Nashik";
  let footerDisclaimer = "ACES KBTCOE • Department of Computer Engineering • MVPS's K.B.T. College of Engineering, Udoji Maratha Boarding Campus, Gangapur Road, Nashik - 422013";
  let eventNotes = 'Please bring your college ID card and reach the venue 15 minutes before the start time.';

  try {
    const SiteContent = (await import('../features/content/contentModel.js')).default;
    const content = await SiteContent.findOne({ key: 'email_settings' });
    if (content?.data) {
      const d = content.data;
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
  } catch (err) {
    // If DB is not yet available, fallback to env
  }

  if (overrides) {
    if (overrides.smtpHost !== undefined) host = String(overrides.smtpHost || '').trim();
    if (overrides.smtpUser !== undefined) user = String(overrides.smtpUser || '').trim();
    if (overrides.smtpPass) pass = String(overrides.smtpPass).replace(/\s+/g, '');
    if (overrides.smtpPort) port = parseInt(overrides.smtpPort, 10) || port;
    if (overrides.emailFrom !== undefined) customFrom = String(overrides.emailFrom || '').trim();
    if (overrides.replyTo !== undefined) replyTo = String(overrides.replyTo || '').trim();
  }

  // If SMTP credentials are configured in Admin Panel without specifying host, default cleanly for Gmail/standard SMTP
  if (!host && (user || pass)) {
    host = 'smtp.gmail.com';
  }

  const from =
    customFrom ||
    (user ? `"${headerTitle || 'ACES KBTCOE'}" <${user}>` : '"ACES KBTCOE" <aces.kbtcoe@gmail.com>');
  const resolvedReplyTo = replyTo || user || 'aces.kbtcoe@gmail.com';

  const resolvedConfig = {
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
    dynamicEmailConfig = resolvedConfig;
  }

  return resolvedConfig;
};

// Create Nodemailer Transporter dynamically
const getTransporter = async (cfgInput = null) => {
  const cfg = cfgInput || (await getEmailConfig());

  if (cfg.user && cfg.pass && cfg.host) {
    const isGmail = cfg.host.toLowerCase().includes('gmail') && cfg.port === 587;
    const transportConfig = isGmail
      ? {
          service: 'gmail',
          auth: { user: cfg.user, pass: cfg.pass },
          connectionTimeout: 12000,
          greetingTimeout: 10000,
          socketTimeout: 15000,
        }
      : {
          host: cfg.host,
          port: cfg.port,
          secure: cfg.port === 465,
          auth: { user: cfg.user, pass: cfg.pass },
          connectionTimeout: 12000,
          greetingTimeout: 10000,
          socketTimeout: 15000,
        };
    return {
      isLiveSmtp: true,
      transporter: nodemailer.createTransport(transportConfig),
      cfg,
    };
  }

  // Development / fallback logger transporter
  return {
    isLiveSmtp: false,
    cfg,
    transporter: {
      sendMail: async (mailOptions) => {
        const logEntry = `
================================================================================
📧 [ACES EMAIL SERVICE] Outgoing Email (${new Date().toISOString()})
To: ${mailOptions.to}
From: ${mailOptions.from || cfg.from}
Subject: ${mailOptions.subject}
--------------------------------------------------------------------------------
${mailOptions.text || '(HTML Email)'}
--------------------------------------------------------------------------------
HTML Preview:
${mailOptions.html ? mailOptions.html.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').substring(0, 300) + '...' : ''}
================================================================================
`;
        console.log(logEntry);

        try {
          fs.appendFileSync(emailLogFile, logEntry);
        } catch (err) {
          // ignore log write failure
        }

        return {
          messageId: `mock-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
          response: 'Logged to console and emails.log',
        };
      },
    },
  };
};

export const sendEmail = async ({ to, subject, html, text, attachments, replyTo: customReplyTo, configOverride }) => {
  const recipient = String(to || '').trim();
  if (!isValidEmailAddress(recipient)) {
    const msg = `Invalid recipient email address: "${recipient || '(empty)'}". Email cannot be dispatched.`;
    console.error('[EmailService Validation Error]', msg);
    return {
      success: false,
      code: 'INVALID_RECIPIENT_EMAIL',
      error: msg,
      userMessage: msg,
      hint: 'Verify the participant email address has a valid domain and format.',
    };
  }

  let activeCfg = null;
  try {
    activeCfg = await getEmailConfig(configOverride);
    if (activeCfg.user || activeCfg.pass) {
      const cfgCheck = validateSmtpConfig(activeCfg);
      if (!cfgCheck.valid) {
        console.error('[EmailService Config Error]', cfgCheck.message);
        return {
          success: false,
          code: 'INVALID_SMTP_CONFIG',
          error: cfgCheck.message,
          userMessage: cfgCheck.message,
          hint: cfgCheck.hint,
        };
      }
    }

    const { transporter, isLiveSmtp } = await getTransporter(activeCfg);
    const from = activeCfg.from || '"ACES KBTCOE" <aces.kbtcoe@gmail.com>';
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
      mode: isLiveSmtp ? 'smtp' : 'logger',
      info,
    };
  } catch (error) {
    const diagnosed = diagnoseEmailError(error, activeCfg || {});
    console.error('[EmailService Error]', {
      to: recipient,
      code: diagnosed.code,
      reason: diagnosed.userMessage,
      hint: diagnosed.hint,
      raw: error.message,
    });
    return {
      success: false,
      code: diagnosed.code,
      error: diagnosed.userMessage,
      userMessage: diagnosed.userMessage,
      hint: diagnosed.hint,
      rawError: error.message,
    };
  }
};

/**
 * 1. Payment Verified Email with Pass and WhatsApp Group Link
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

    <!-- Pass Ticket Box with Embedded QR Code -->
    <div style="background: #111827; border: 2px dashed #0284c7; border-radius: 16px; padding: 24px; text-align: center; margin: 20px 0;">
      <span style="color: #94a3b8; font-size: 11px; text-transform: uppercase; font-weight: bold; letter-spacing: 1.5px; display: block; margin-bottom: 8px;">Official Event Entry Pass</span>

      <!-- QR Code Container -->
      <div style="background: #ffffff; padding: 12px; display: inline-block; border-radius: 14px; margin: 8px auto 12px auto; box-shadow: 0 4px 20px rgba(0,0,0,0.5);">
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

    <!-- Official WhatsApp Group CTA -->
    <div style="background: rgba(37, 211, 102, 0.12); border: 1px solid rgba(37, 211, 102, 0.35); border-radius: 14px; padding: 20px; text-align: center; margin: 24px 0;">
      <h3 style="color: #25d366; margin: 0 0 6px 0; font-size: 16px;">📲 Join the Official Event WhatsApp Group</h3>
      <p style="color: #cbd5e1; font-size: 13px; margin: 0 0 16px 0;">Stay informed about event schedules, resources, team groupings, and urgent announcements.</p>
      <a href="${whatsappGroupUrl}" style="background: #25d366; color: #042f1a; padding: 12px 28px; border-radius: 10px; font-weight: 800; text-decoration: none; display: inline-block; font-size: 14px; box-shadow: 0 4px 14px rgba(37, 211, 102, 0.3);">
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
 * 3. Free Event Registration Confirmation Email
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
      <img src="${posterUrl}" alt="${eventTitle} Poster" style="max-width: 100%; max-height: 260px; border-radius: 12px; object-fit: contain; box-shadow: 0 4px 15px rgba(0,0,0,0.5);" />
    </div>
    `
        : ''
    }

    <!-- Pass Ticket Box with Embedded QR Code -->
    <div style="background: #111827; border: 2px dashed #0284c7; border-radius: 16px; padding: 24px; text-align: center; margin: 20px 0;">
      <span style="color: #94a3b8; font-size: 11px; text-transform: uppercase; font-weight: bold; letter-spacing: 1.5px; display: block; margin-bottom: 8px;">Official Event Entry Pass</span>

      <!-- QR Code Container -->
      <div style="background: #ffffff; padding: 12px; display: inline-block; border-radius: 14px; margin: 8px auto 12px auto; box-shadow: 0 4px 20px rgba(0,0,0,0.5);">
        <img src="${qrSrc}" alt="Ticket Pass QR Code: ${ticketId}" width="180" height="180" style="display: block; border-radius: 6px; margin: 0 auto;" />
      </div>

      <div style="color: #38bdf8; font-size: 12px; font-weight: 700; margin-bottom: 8px;">
        📷 Present this QR Code at the entry desk for instant check-in
      </div>

      <strong style="color: #ffffff; font-size: 22px; font-family: monospace; letter-spacing: 2px; display: block; margin: 4px 0;">${ticketId}</strong>
      <span style="color: #94a3b8; font-size: 13px;">Participant: <strong style="color: #e2e8f0;">${studentName}</strong></span>
      ${isGroupRegistration && groupName ? `<span style="display: block; color: #38bdf8; font-size: 12px; margin-top: 4px;">Team: ${groupName}</span>` : ''}
    </div>

    <!-- Complete Event Dossier -->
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
      ${groupMembers.map((m) => `<div style="color: #cbd5e1; margin: 4px 0;">• ${m.name || m.fullName} (${m.email})</div>`).join('')}
    </div>
    `
        : ''
    }

    <!-- Official WhatsApp Group CTA -->
    <div style="background: rgba(37, 211, 102, 0.12); border: 1px solid rgba(37, 211, 102, 0.35); border-radius: 14px; padding: 20px; text-align: center; margin: 24px 0;">
      <h3 style="color: #25d366; margin: 0 0 6px 0; font-size: 16px;">📲 Join the Official Event WhatsApp Group</h3>
      <p style="color: #cbd5e1; font-size: 13px; margin: 0 0 16px 0;">Stay informed about event schedules, resources, team groupings, and urgent announcements.</p>
      <a href="${whatsappGroupUrl}" style="background: #25d366; color: #042f1a; padding: 12px 28px; border-radius: 10px; font-weight: 800; text-decoration: none; display: inline-block; font-size: 14px; box-shadow: 0 4px 14px rgba(37, 211, 102, 0.3);">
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
 * 4. Payment Rejected Email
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
      If you feel this is in error or you have a clear transaction statement, please contact the ACES student coordinators or reply to this email with your valid UTR and bank receipt.
    </p>

    <p style="font-size: 12px; color: #64748b; text-align: center; margin-top: 24px; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 16px;">
      ${cfg.footerDisclaimer || "ACES KBTCOE • Department of Computer Engineering • MVPS's K.B.T. College of Engineering, Nashik"}
    </p>
  </div>
  `;

  return sendEmail({ to, subject, html });
};

/**
 * Diagnostic Test Email
 */
export const sendTestEmail = async ({ to, customSubject, customMessage, configOverride }) => {
  const cfg = await getEmailConfig(configOverride);
  const subject = customSubject || '🧪 ACES KBTCOE - SMTP Test Email';
  const html = `
  <div style="font-family: Arial, sans-serif; max-width: 550px; margin: 0 auto; background: #0a0f1d; color: #f1f5f9; padding: 26px; border-radius: 14px; border: 1px solid #38bdf8;">
    <div style="text-align: center; margin-bottom: 20px;">
      <h2 style="color: #38bdf8; margin: 0;">${cfg.headerTitle || 'ACES KBTCOE'}</h2>
      <p style="color: #94a3b8; font-size: 13px; margin: 4px 0 0 0;">${cfg.headerSubtitle || 'Email Delivery Diagnostic Test'}</p>
    </div>

    <div style="background: rgba(56, 189, 248, 0.1); border: 1px solid rgba(56, 189, 248, 0.3); border-radius: 10px; padding: 16px; margin: 16px 0;">
      <p style="color: #38bdf8; font-weight: bold; margin: 0 0 8px 0; font-size: 14px;">✓ SMTP Connection Verified Live!</p>
      <p style="color: #cbd5e1; font-size: 13px; margin: 0;">
        ${customMessage || 'Your email configuration is working properly and ready to deliver real emails to students and participants.'}
      </p>
    </div>

    <div style="background: #111827; border-radius: 8px; padding: 12px; margin-top: 14px; font-size: 12px; color: #94a3b8;">
      <p style="margin: 2px 0;"><strong>Active Sender:</strong> ${cfg.from}</p>
      <p style="margin: 2px 0;"><strong>Target Recipient:</strong> ${to}</p>
      <p style="margin: 2px 0;"><strong>Timestamp:</strong> ${new Date().toLocaleString()}</p>
    </div>

    <p style="font-size: 11px; color: #64748b; text-align: center; margin-top: 20px;">
      ${cfg.footerDisclaimer || 'ACES KBTCOE Departmental Club Platform'}
    </p>
  </div>
  `;

  return sendEmail({ to, subject, html, configOverride });
};

const escapeHtml = (unsafe = '') =>
  String(unsafe)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

/**
 * 7. Visitor Contact Message Notification to Club President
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

/**
 * Verify SMTP connection health
 */
export const verifyEmailService = async (configOverride = null) => {
  const cfg = await getEmailConfig(configOverride);
  if (cfg.user || cfg.pass) {
    const cfgCheck = validateSmtpConfig(cfg);
    if (!cfgCheck.valid) {
      return {
        connected: false,
        configured: true,
        mode: 'smtp_invalid',
        host: cfg.host,
        port: cfg.port,
        user: cfg.user,
        error: cfgCheck.message,
        userMessage: cfgCheck.message,
        hint: cfgCheck.hint,
      };
    }
  }

  const { transporter, isLiveSmtp } = await getTransporter(cfg);
  if (isLiveSmtp && transporter && typeof transporter.verify === 'function') {
    try {
      await transporter.verify();
      console.log(`✅ [Email Service] Real SMTP connection verified (${cfg.user} via ${cfg.host}:${cfg.port}).`);
      return {
        connected: true,
        configured: true,
        mode: 'smtp',
        host: cfg.host,
        port: cfg.port,
        user: cfg.user,
      };
    } catch (err) {
      const diagnosed = diagnoseEmailError(err, cfg);
      console.error('❌ [Email Service] SMTP verification failed:', diagnosed.userMessage);
      return {
        connected: false,
        configured: true,
        mode: 'smtp_error',
        host: cfg.host,
        port: cfg.port,
        user: cfg.user,
        code: diagnosed.code,
        error: diagnosed.userMessage,
        userMessage: diagnosed.userMessage,
        hint: diagnosed.hint,
      };
    }
  } else {
    console.log('ℹ️ [Email Service] No SMTP credentials provided in .env or settings. Running in development logger mode (outputs to console and uploads/emails.log).');
    return {
      connected: true,
      configured: false,
      mode: 'logger',
      host: '',
      port: cfg.port,
      user: cfg.user || '',
      hint: 'Development logger mode is active. Add Sender Email (Gmail) and 16-char Google App Password to send real emails.',
    };
  }
};
