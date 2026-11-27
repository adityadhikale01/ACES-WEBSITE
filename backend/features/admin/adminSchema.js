import Joi from 'joi';

export const createAdminSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).allow('', null),
  fullName: Joi.string().trim().min(2).max(100).allow('', null),
  email: Joi.string()
    .trim()
    .email({ tlds: { allow: false } })
    .required()
    .messages({
      'string.email': 'Please enter a valid email address.',
      'any.required': 'Admin email is required.',
    }),
  password: Joi.string()
    .min(6)
    .max(100)
    .required()
    .messages({
      'string.min': 'Password must be at least 6 characters long.',
      'any.required': 'Initial password is required.',
    }),
  role: Joi.string().valid('SUPER_ADMIN', 'ADMIN').default('ADMIN'),
  phone: Joi.string().trim().max(30).allow('', null),
  department: Joi.string().trim().max(120).default('Computer Engineering'),
}).custom((value, helpers) => {
  const userName = (value.fullName || value.name || '').trim();
  if (userName.length < 2) {
    return helpers.message('Admin full name must be at least 2 characters.');
  }
  return value;
});

export const updateAdminSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100),
  role: Joi.string().valid('SUPER_ADMIN', 'ADMIN'),
  isActive: Joi.boolean(),
}).min(1);
