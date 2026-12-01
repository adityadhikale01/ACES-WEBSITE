/**
 * Shared helpers for deterministic sequential event serial ticket codes
 * e.g. CODEQUEST -> ACES-CODEQUEST01, ACES-CODEQUEST02, ACES-CODEQUEST03...
 */

export function normalizeEventBaseCode(eventOrCode, fallbackSlugOrTitle = '') {
  const raw =
    typeof eventOrCode === 'object' && eventOrCode !== null
      ? eventOrCode.eventCode || eventOrCode.slug || eventOrCode.title || fallbackSlugOrTitle
      : eventOrCode || fallbackSlugOrTitle || 'EVT';

  const stripped = String(raw)
    .toUpperCase()
    .trim()
    .replace(/^ACES[-_]+/i, '')
    .replace(/[^A-Z0-9]/g, '');

  const clean = (stripped || 'EVT').slice(0, 16);
  return clean;
}

export function normalizeEventSerialPrefix(eventOrCode, fallbackSlugOrTitle = '') {
  return `ACES-${normalizeEventBaseCode(eventOrCode, fallbackSlugOrTitle)}`;
}

export function formatSerialTicketCode(eventOrPrefix, serialNumber = 1) {
  const prefix =
    typeof eventOrPrefix === 'string' && eventOrPrefix.toUpperCase().startsWith('ACES-')
      ? `ACES-${normalizeEventBaseCode(eventOrPrefix)}`
      : normalizeEventSerialPrefix(eventOrPrefix);

  const seq = Math.max(1, parseInt(serialNumber, 10) || 1);
  const padded = String(seq).padStart(2, '0');
  return `${prefix}${padded}`;
}

export function formatSerialBadge(serialNumber, ticketId = '') {
  if (serialNumber !== undefined && serialNumber !== null && Number(serialNumber) > 0) {
    return String(Number(serialNumber)).padStart(2, '0');
  }
  const match = String(ticketId || '').match(/(\d+)$/);
  return match ? match[1].padStart(2, '0') : '';
}

export default {
  normalizeEventBaseCode,
  normalizeEventSerialPrefix,
  formatSerialTicketCode,
  formatSerialBadge,
};
