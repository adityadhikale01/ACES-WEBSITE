import Joi from 'joi';

const emailField = Joi.string().trim().email({ tlds: { allow: false } }).allow('', null);
const optionalHttpUrl = Joi.string().trim().uri({ scheme: ['http', 'https'] }).allow('', null);

export const updateContentSchema = Joi.object({
  data: Joi.object({
    contactEmail: emailField,
    presidentEmail: emailField,
    email: emailField,
    smtpHost: Joi.string().trim().max(160).allow('', null),
    smtpPort: Joi.alternatives().try(Joi.number().integer().min(1).max(65535), Joi.string().trim().allow('', null)),
    smtpUser: emailField,
    smtpPass: Joi.string().max(250).allow('', null),
    emailFrom: Joi.string().trim().max(200).allow('', null),
    replyTo: emailField,
    googleDriveScriptUrl: optionalHttpUrl,
    googleDriveFolderId: Joi.string().trim().max(150).allow('', null),
    googleDriveWebhookSecret: Joi.string().trim().max(150).allow('', null),
  })
    .unknown(true)
    .required()
    .messages({
      'string.email': 'Please provide a valid email address.',
      'any.required': 'Content data object is required.',
    }),
});

export const sendTestEmailSchema = Joi.object({
  to: Joi.string().trim().email({ tlds: { allow: false } }).allow('', null),
  recipient: Joi.string().trim().email({ tlds: { allow: false } }).allow('', null),
  customSubject: Joi.string().trim().max(200).allow('', null),
  customMessage: Joi.string().trim().max(5000).allow('', null),
  message: Joi.string().trim().max(5000).allow('', null),
  smtpHost: Joi.string().trim().max(160).allow('', null),
  smtpPort: Joi.alternatives().try(Joi.number().integer().min(1).max(65535), Joi.string().trim().allow('', null)),
  smtpUser: emailField,
  smtpPass: Joi.string().max(250).allow('', null),
  emailFrom: Joi.string().trim().max(200).allow('', null),
}).or('to', 'recipient').messages({
  'string.email': 'Please enter a valid recipient test email address.',
  'object.missing': 'Recipient email address (to) is required to run the test.',
});
