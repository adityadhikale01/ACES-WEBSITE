import Joi from 'joi';

export const contactSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  email: Joi.string().trim().email().required(),
  subject: Joi.string().trim().max(200).allow('', null).default('Club Contact Inquiry'),
  message: Joi.string().trim().min(2).max(5000).required(),
});
