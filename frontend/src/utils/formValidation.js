/**
 * Shared client-side form validation & date formatting utilities matching backend Joi schemas.
 */

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value) {
  return EMAIL_REGEX.test(String(value || '').trim());
}

export function isValidPhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export function isValidHttpUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidUpiVpa(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return true;
  return /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(trimmed);
}

/**
 * Converts an ISO date or Date instance into a local `YYYY-MM-DDTHH:mm` string for <input type="datetime-local">.
 */
export function formatLocalDateTimeInput(value) {
  if (!value) return '';
  const date = new Date(value);
  if (isNaN(date.getTime())) return '';
  const offsetMs = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

/**
 * Validates the Event creation/edit form and returns `{ valid, errors, message }`.
 */
export function validateEventForm(eventForm) {
  const errors = {};
  const title = String(eventForm?.title || '').trim();
  const description = String(eventForm?.description || '').trim();
  const venue = String(eventForm?.venue || '').trim();
  const whatsappUrl = String(eventForm?.whatsappGroupUrl || '').trim();
  const rawCapacity = eventForm?.capacity;

  if (title.length < 2) {
    errors.title = 'Event title must be at least 2 characters.';
  } else if (title.length > 200) {
    errors.title = 'Event title cannot exceed 200 characters.';
  }

  if (!eventForm?.startDate) {
    errors.startDate = 'Event start date & time is required.';
  } else {
    const start = new Date(eventForm.startDate);
    if (isNaN(start.getTime())) {
      errors.startDate = 'Please select a valid start date & time.';
    }
  }

  if (eventForm?.registrationDeadline) {
    const deadline = new Date(eventForm.registrationDeadline);
    if (isNaN(deadline.getTime())) {
      errors.registrationDeadline = 'Please select a valid registration deadline.';
    }
  }

  if (venue.length < 2) {
    errors.venue = 'Venue / Hall is required (at least 2 characters).';
  }

  if (rawCapacity !== '' && rawCapacity !== null && rawCapacity !== undefined) {
    const capNum = Number(rawCapacity);
    if (!Number.isInteger(capNum) || capNum < 1) {
      errors.capacity = 'Capacity must be a positive whole number (at least 1) or left blank.';
    }
  }

  if (whatsappUrl && !isValidHttpUrl(whatsappUrl)) {
    errors.whatsappGroupUrl = 'WhatsApp invite link must start with https:// or http://.';
  }

  if (eventForm?.isGroupEvent) {
    const groupSize = Number(eventForm.maxGroupSize);
    if (!Number.isInteger(groupSize) || groupSize < 2 || groupSize > 20) {
      errors.maxGroupSize = 'Team max size must be a whole number between 2 and 20.';
    }
  }

  if (eventForm?.isPaid) {
    const fee = Number(eventForm.feeInRupees);
    if (isNaN(fee) || fee <= 0) {
      errors.feeInRupees = 'Paid events must have a registration fee greater than Rs. 0.';
    }
    if (eventForm.paymentUpiId && !isValidUpiVpa(eventForm.paymentUpiId)) {
      errors.paymentUpiId = 'Please enter a valid UPI ID (e.g. aces.kbtcoe@upi).';
    }
  }

  if (description.length < 5) {
    errors.description = 'Event description must be at least 5 characters.';
  }

  const messages = Object.values(errors);
  return {
    valid: messages.length === 0,
    errors,
    message: messages[0] || '',
  };
}
