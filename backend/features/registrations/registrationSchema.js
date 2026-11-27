import Joi from 'joi';

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const optionalShortString = Joi.string().trim().max(200).allow('', null);

export const createRegistrationSchema = Joi.object({
  eventId: Joi.string()
    .trim()
    .pattern(objectIdPattern)
    .required()
    .messages({
      'string.pattern.base': 'Invalid event ID format.',
      'any.required': 'Event ID is required for registration.',
    }),
  fullName: Joi.string().trim().min(2).max(120).allow('', null),
  name: Joi.string().trim().min(2).max(120).allow('', null),
  email: Joi.string()
    .trim()
    .email({ tlds: { allow: false } })
    .required()
    .messages({
      'string.email': 'Please enter a valid email address.',
      'any.required': 'Email address is required.',
    }),
  phone: optionalShortString,
  college: Joi.string().trim().max(200).allow('', null),
  department: Joi.string().trim().max(120).default('Computer Engineering'),
  academicYear: Joi.string().trim().max(20).allow('', null).default('SE'),
  prn: Joi.string().trim().max(40).allow('', null),
  prnOrRoll: Joi.string().trim().max(40).allow('', null),
  notes: Joi.string().trim().max(1000).allow('', null),
  isGroupRegistration: Joi.alternatives().try(Joi.boolean(), Joi.string().valid('true', 'false', '')).default(false),
  groupName: Joi.string().trim().max(120).allow('', null),
  groupMembers: Joi.alternatives()
    .try(
      Joi.array().items(
        Joi.object({
          name: Joi.string().trim().allow('', null),
          email: Joi.string().trim().allow('', null),
          phone: Joi.string().trim().allow('', null),
          prn: Joi.string().trim().allow('', null),
          role: Joi.string().trim().allow('', null),
        })
      ),
      Joi.string().allow('', null)
    )
    .default([]),
  utrReference: Joi.string().trim().max(60).allow('', null),
  utrNumber: Joi.string().trim().max(60).allow('', null),
  payerUpiId: Joi.string().trim().max(100).allow('', null),
}).custom((value, helpers) => {
  const full = (value.fullName || value.name || '').trim();
  if (full.length < 2) {
    return helpers.message('Participant full name (at least 2 characters) is required.');
  }
  return value;
});

export const updateAttendanceSchema = Joi.object({
  attended: Joi.boolean(),
  status: Joi.string().valid('ATTENDED', 'REGISTERED', 'CANCELLED'),
}).or('attended', 'status');

export const scanCheckInSchema = Joi.object({
  qrData: Joi.string().trim().max(500).allow('', null),
  ticketId: Joi.string().trim().max(120).allow('', null),
  prn: Joi.string().trim().max(60).allow('', null),
  email: Joi.string().trim().max(150).allow('', null),
  eventId: Joi.string().trim().allow('', null),
}).custom((value, helpers) => {
  if (!(value.qrData || value.ticketId || value.prn || value.email)) {
    return helpers.message('Please provide a ticket ID, QR payload, PRN, or email to check in.');
  }
  return value;
});
