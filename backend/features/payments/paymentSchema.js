import Joi from 'joi';

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

export const submitProofSchema = Joi.object({
  registrationId: Joi.string()
    .trim()
    .pattern(objectIdPattern)
    .required()
    .messages({
      'string.pattern.base': 'Invalid registration ID format.',
      'any.required': 'registrationId is required.',
    }),
  utrNumber: Joi.string().trim().min(4).max(60).allow('', null),
  utrReference: Joi.string().trim().min(4).max(60).allow('', null),
  payerUpiId: Joi.string().trim().max(100).allow('', null),
}).custom((value, helpers) => {
  if (!(value.utrNumber || value.utrReference)) {
    return helpers.message('Transaction Reference / UTR number (at least 4 characters) is required.');
  }
  return value;
});

export const verifyPaymentSchema = Joi.object({
  status: Joi.string().valid('VERIFIED', 'APPROVED', 'REJECTED'),
  decision: Joi.string().valid('VERIFIED', 'APPROVED', 'REJECTED'),
  rejectionReason: Joi.string().trim().max(500).allow('', null),
  adminNotes: Joi.string().trim().max(500).allow('', null),
  sendEmail: Joi.boolean().optional(),
}).or('status', 'decision');
