const DEVICE_REG_KEY = 'aces_device_event_registrations_v1';

/**
 * Calculates cache expiry timestamp: end of the day AFTER the event date
 * (event endDate/startDate + 1 calendar day at 23:59:59.999 local time).
 */
export function computeCacheExpiryMs(eventOrDate, nowMs = Date.now()) {
  const rawDate =
    typeof eventOrDate === 'object' && eventOrDate !== null
      ? eventOrDate.endDate || eventOrDate.startDate || eventOrDate.eventDate || eventOrDate.date
      : eventOrDate;

  if (rawDate) {
    const parsed = new Date(rawDate);
    if (!isNaN(parsed.getTime())) {
      const dayAfterEnd = new Date(
        parsed.getFullYear(),
        parsed.getMonth(),
        parsed.getDate() + 1,
        23,
        59,
        59,
        999
      );
      return dayAfterEnd.getTime();
    }
  }

  return nowMs + 2 * 24 * 60 * 60 * 1000;
}

export function isCacheEntryExpired(entry, eventObj = null, nowMs = Date.now()) {
  if (!entry || typeof entry !== 'object') return true;
  if (eventObj) {
    const dynamicExpiry = computeCacheExpiryMs(eventObj, nowMs);
    return nowMs > dynamicExpiry;
  }
  if (entry.expiresAt && Number(entry.expiresAt) > 0) {
    return nowMs > Number(entry.expiresAt);
  }
  if (entry.eventDate || entry.eventEndDate) {
    return nowMs > computeCacheExpiryMs(entry.eventEndDate || entry.eventDate, nowMs);
  }
  return false;
}

/**
 * Reads all cached device registrations and automatically purges any expired entries
 * whose event day + 1 day has already passed.
 */
export function readAllDeviceRegistrations() {
  try {
    const raw = localStorage.getItem(DEVICE_REG_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};

    const nowMs = Date.now();
    const cleaned = {};
    let mutated = false;

    for (const [evId, entry] of Object.entries(parsed)) {
      if (!entry || !entry.ticketId || isCacheEntryExpired(entry, null, nowMs)) {
        mutated = true;
      } else {
        cleaned[evId] = entry;
      }
    }

    if (mutated) {
      localStorage.setItem(DEVICE_REG_KEY, JSON.stringify(cleaned));
    }

    return cleaned;
  } catch {
    return {};
  }
}

export function getDeviceRegistration(eventId, eventObj = null) {
  if (!eventId) return null;
  const map = readAllDeviceRegistrations();
  const key = String(eventId);
  const entry = map[key];
  if (!entry) return null;

  if (eventObj) {
    const recomputedExpiry = computeCacheExpiryMs(eventObj);
    if (Date.now() > recomputedExpiry) {
      clearDeviceRegistration(key);
      return null;
    }
    if (entry.expiresAt !== recomputedExpiry || !entry.expiresAt) {
      try {
        map[key] = {
          ...entry,
          eventDate: eventObj.startDate || eventObj.eventDate || entry.eventDate || '',
          eventEndDate: eventObj.endDate || entry.eventEndDate || '',
          expiresAt: recomputedExpiry,
        };
        localStorage.setItem(DEVICE_REG_KEY, JSON.stringify(map));
        return map[key];
      } catch {
        return entry;
      }
    }
  }

  return entry;
}

export function saveDeviceRegistration(eventId, regData, eventMetaOrWhatsapp = '') {
  if (!eventId || !regData?.ticketId) return null;
  try {
    const map = readAllDeviceRegistrations();
    const isMetaObj = typeof eventMetaOrWhatsapp === 'object' && eventMetaOrWhatsapp !== null;
    const whatsappGroupUrl = isMetaObj
      ? eventMetaOrWhatsapp.whatsappGroupUrl || eventMetaOrWhatsapp.whatsappLink || regData.whatsappGroupUrl || ''
      : eventMetaOrWhatsapp || regData.whatsappGroupUrl || '';
    const eventObj = isMetaObj ? eventMetaOrWhatsapp : null;

    const eventDate = eventObj?.startDate || eventObj?.eventDate || regData.eventDate || '';
    const eventEndDate = eventObj?.endDate || regData.eventEndDate || '';
    const expiresAt = computeCacheExpiryMs(eventEndDate || eventDate || eventObj);

    const record = {
      _id: regData._id,
      eventId: String(eventId),
      eventTitle: eventObj?.title || regData.eventTitle || '',
      eventSlug: eventObj?.slug || regData.eventSlug || '',
      venue: eventObj?.venue || regData.venue || '',
      timeString: eventObj?.timeString || regData.timeString || '',
      eventDate,
      eventEndDate,
      ticketId: regData.ticketId,
      fullName: regData.fullName || regData.name || '',
      email: regData.email || '',
      phone: regData.phone || '',
      status: regData.status || 'REGISTERED',
      paymentStatus: regData.paymentStatus || 'FREE',
      isPaidEvent: Boolean(regData.isPaidEvent ?? eventObj?.isPaid),
      groupName: regData.groupName || '',
      utrReference: regData.utrReference || '',
      rejectionReason: regData.rejectionReason || '',
      whatsappGroupUrl,
      savedAt: new Date().toISOString(),
      expiresAt,
    };

    map[String(eventId)] = record;
    localStorage.setItem(DEVICE_REG_KEY, JSON.stringify(map));
    return record;
  } catch {
    return null;
  }
}

export function clearDeviceRegistration(eventId) {
  if (!eventId) return;
  try {
    const map = readAllDeviceRegistrations();
    delete map[String(eventId)];
    localStorage.setItem(DEVICE_REG_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage failures
  }
}

export function formatCacheExpiryDate(expiresAt) {
  if (!expiresAt) return '';
  const d = new Date(Number(expiresAt));
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
