import Joi from 'joi';

export const EVENT_CATEGORIES = [
  'FLAGSHIP',
  'WORKSHOP',
  'CODING',
  'DEVELOPMENT',
  'CHALLENGE',
  'COMMUNITY',
  'MEETUP',
  'SEMINAR',
  'TECHFEST',
  'COMPETITION',
  'HACKATHON',
  'EXPERT_TALK',
  'CULTURAL',
  'CLUB_ACTIVITY',
  'OTHER',
];

export const EVENT_STATUSES = [
  'DRAFT',
  'PUBLISHED',
  'REGISTRATION_CLOSED',
  'CLOSED',
  'COMPLETED',
  'CANCELLED',
];

const optionalHttpUrl = Joi.string()
  .trim()
  .uri({ scheme: ['http', 'https'] })
  .allow('', null)
  .messages({
    'string.uri': 'must be a valid http:// or https:// URL',
  });

const optionalDateField = Joi.alternatives()
  .try(
    Joi.date().iso(),
    Joi.valid('', null)
  )
  .messages({
    'alternatives.match': 'must be a valid date & time',
  });

const eventFields = {
  title: Joi.string()
    .trim()
    .min(2)
    .max(200)
    .messages({
      'string.empty': 'Event title is required.',
      'string.min': 'Event title must be at least 2 characters.',
      'string.max': 'Event title cannot exceed 200 characters.',
      'any.required': 'Event title is required.',
    }),
  slug: Joi.string().trim().lowercase().max(220).allow('', null),
  eventCode: Joi.string().trim().uppercase().max(32).allow('', null),
  subtitle: Joi.string().trim().max(300).allow('', null),
  shortDescription: Joi.string().trim().max(500).allow('', null),
  description: Joi.string()
    .trim()
    .min(5)
    .max(10000)
    .messages({
      'string.empty': 'Event description is required.',
      'string.min': 'Event description must be at least 5 characters.',
      'any.required': 'Event description is required.',
    }),
  category: Joi.string().valid(...EVENT_CATEGORIES).default('WORKSHOP'),
  startDate: optionalDateField,
  eventDate: optionalDateField,
  endDate: optionalDateField,
  timeString: Joi.string().trim().max(120).allow('', null),
  registrationDeadline: optionalDateField,
  venue: Joi.string()
    .trim()
    .min(2)
    .max(300)
    .default('Dept. of Computer Engineering, MVPS KBTCOE Nashik')
    .messages({
      'string.min': 'Venue must be at least 2 characters.',
      'string.empty': 'Venue cannot be empty.',
    }),
  isOnline: Joi.boolean().default(false),
  meetingLink: optionalHttpUrl,
  onlineMeetingUrl: optionalHttpUrl,
  posterUrl: Joi.string().trim().allow('', null),
  isPaid: Joi.boolean().default(false),
  fee: Joi.number().integer().min(0).default(0),
  feeAmount: Joi.number().integer().min(0),
  feeAmountInPaise: Joi.number().integer().min(0).default(0),
  feeInRupees: Joi.number().min(0),
  paymentInstructions: Joi.string().trim().max(2000).allow('', null),
  paymentUpiId: Joi.string().trim().max(120).allow('', null),
  upiId: Joi.string().trim().max(120).allow('', null),
  paymentQrUrl: Joi.string().trim().allow('', null),
  upiQrCodeUrl: Joi.string().trim().allow('', null),
  refundPolicy: Joi.string().trim().max(1000).allow('', null),
  paymentDeadline: optionalDateField,
  capacity: Joi.alternatives()
    .try(Joi.number().integer().min(1).max(100000), Joi.valid('', null))
    .default(100)
    .messages({
      'alternatives.match': 'Capacity must be a positive whole number (at least 1 seat) or left blank.',
    }),
  maxCapacity: Joi.alternatives()
    .try(Joi.number().integer().min(1).max(100000), Joi.valid('', null))
    .default(100),
  registeredCount: Joi.number().integer().min(0).default(0),
  registrationCount: Joi.number().integer().min(0).default(0),
  eligibility: Joi.string().valid('OPEN_TO_ALL', 'MEMBERS_ONLY', 'DEPARTMENT_ONLY').default('OPEN_TO_ALL'),
  status: Joi.string().valid(...EVENT_STATUSES).default('PUBLISHED'),
  isFeatured: Joi.boolean().default(false),
  organizerInfo: Joi.string().trim().max(300).allow('', null),
  tags: Joi.array().items(Joi.string().trim().max(50)).default([]),
  prerequisites: Joi.array().items(Joi.string().trim().max(200)).default([]),
  learningOutcomes: Joi.array().items(Joi.string().trim().max(200)).default([]),
  facultyCoordinators: Joi.array()
    .items(Joi.object({ name: Joi.string().trim(), designation: Joi.string().trim().allow('', null) }))
    .default([]),
  studentCoordinators: Joi.array()
    .items(
      Joi.object({
        name: Joi.string().trim(),
        phone: Joi.string().trim().allow('', null),
        role: Joi.string().trim().allow('', null),
      })
    )
    .default([]),
  whatsappGroupUrl: optionalHttpUrl,
  whatsappLink: optionalHttpUrl,
  auditDriveFolderUrl: optionalHttpUrl,
  isGroupEvent: Joi.boolean().default(false),
  maxGroupSize: Joi.number().integer().min(1).max(20).default(4),
  minGroupSize: Joi.number().integer().min(1).max(20).default(1),
  groupMembers: Joi.array()
    .items(
      Joi.object({
        name: Joi.string().trim().allow('', null),
        email: Joi.string().trim().allow('', null),
        phone: Joi.string().trim().allow('', null),
        prn: Joi.string().trim().allow('', null),
        role: Joi.string().trim().allow('', null),
      })
    )
    .default([]),
};

export const createEventSchema = Joi.object({
  ...eventFields,
  title: eventFields.title.required(),
  description: eventFields.description.required(),
})
  .custom((value, helpers) => {
    const startVal = value.startDate || value.eventDate;
    if (!startVal) {
      return helpers.message('Event start date & time is required.');
    }

    if (value.isPaid) {
      const feeInPaise =
        value.fee > 0
          ? value.fee
          : value.feeAmountInPaise > 0
          ? value.feeAmountInPaise
          : value.feeAmount > 0
          ? value.feeAmount
          : value.feeInRupees > 0
          ? Math.round(Number(value.feeInRupees) * 100)
          : 0;
      if (feeInPaise <= 0) {
        return helpers.message('Paid events must specify a registration fee greater than Rs. 0.');
      }
    }

    if (value.endDate && startVal && new Date(value.endDate) < new Date(startVal)) {
      return helpers.message('Event end date cannot be earlier than the event start date.');
    }

    if (value.isGroupEvent && Number(value.maxGroupSize || 4) < Number(value.minGroupSize || 1)) {
      return helpers.message('Maximum group size cannot be smaller than minimum group size.');
    }

    return value;
  });

export const updateEventSchema = Joi.object(eventFields)
  .min(1)
  .options({ noDefaults: true })
  .custom((value, helpers) => {
    const startVal = value.startDate || value.eventDate;
    if (value.isPaid === true) {
      const feeProvided =
        value.fee !== undefined ||
        value.feeAmountInPaise !== undefined ||
        value.feeAmount !== undefined ||
        value.feeInRupees !== undefined;
      if (feeProvided) {
        const feeInPaise =
          (value.fee ?? value.feeAmountInPaise ?? value.feeAmount ?? 0) ||
          Math.round(Number(value.feeInRupees || 0) * 100);
        if (feeInPaise <= 0) {
          return helpers.message('Paid events must specify a registration fee greater than Rs. 0.');
        }
      }
    }

    if (value.endDate && startVal && new Date(value.endDate) < new Date(startVal)) {
      return helpers.message('Event end date cannot be earlier than the event start date.');
    }

    if (
      value.maxGroupSize !== undefined &&
      value.minGroupSize !== undefined &&
      Number(value.maxGroupSize) < Number(value.minGroupSize)
    ) {
      return helpers.message('Maximum group size cannot be smaller than minimum group size.');
    }

    return value;
  });
