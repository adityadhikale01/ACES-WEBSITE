import Joi from 'joi';

export const registerSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100),
  fullName: Joi.string().trim().min(2).max(100),
  email: Joi.string().trim().email({ tlds: { allow: false } }).required(),
  password: Joi.string().min(6).max(100).required(),
  department: Joi.string().trim().default('Computer Engineering'),
  academicYear: Joi.string().trim().allow('', null),
  prn: Joi.string().trim().allow('', null),
  phone: Joi.string().trim().allow('', null),
}).or('name', 'fullName');

export const loginSchema = Joi.object({
  email: Joi.string()
    .trim()
    .email({ tlds: { allow: false } })
    .required()
    .messages({
      'string.email': 'Please enter a valid admin email address.',
      'any.required': 'Email is required.',
    }),
  password: Joi.string()
    .required()
    .messages({
      'string.empty': 'Password is required.',
      'any.required': 'Password is required.',
    }),
});

export const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().required().messages({
    'any.required': 'Current password is required.',
  }),
  newPassword: Joi.string().min(6).max(100).required().messages({
    'string.min': 'New password must be at least 6 characters long.',
    'any.required': 'New password is required.',
  }),
});
