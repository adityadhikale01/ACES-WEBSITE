import Joi from 'joi';

const optionalHttpUrl = Joi.string()
  .trim()
  .uri({ scheme: ['http', 'https'] })
  .allow('', null)
  .messages({
    'string.uri': 'must be a valid http:// or https:// URL',
  });

const teamFields = {
  name: Joi.string()
    .trim()
    .min(2)
    .max(100)
    .messages({
      'string.empty': 'Member name is required.',
      'string.min': 'Member name must be at least 2 characters.',
      'any.required': 'Member name is required.',
    }),
  designation: Joi.string()
    .trim()
    .min(2)
    .max(100)
    .allow('', null),
  role: Joi.string().trim().max(100).allow('', null),
  tier: Joi.string()
    .valid('FACULTY', 'PRESIDENT', 'VICE_PRESIDENT', 'EXECUTIVE', 'COMMITTEE')
    .default('COMMITTEE'),
  category: Joi.string()
    .valid('FACULTY', 'LEADERSHIP', 'TECHNICAL', 'CREATIVE', 'OPERATIONS', 'DOCUMENTATION', 'COMMITTEE')
    .default('COMMITTEE'),
  department: Joi.string().trim().max(120).default('Computer Engineering'),
  email: Joi.string().trim().email({ tlds: { allow: false } }).allow('', null),
  photoUrl: Joi.string().trim().allow('', null),
  linkedin: optionalHttpUrl,
  linkedinUrl: optionalHttpUrl,
  github: optionalHttpUrl,
  githubUrl: optionalHttpUrl,
  bio: Joi.string().trim().max(1000).allow('', null),
  displayOrder: Joi.number().integer().min(0).max(9999).default(100),
  isCurrent: Joi.boolean().default(true),
  isPublished: Joi.boolean().default(true),
  academicYear: Joi.string().trim().max(20).default('TE'),
};

export const teamMemberSchema = Joi.object({
  ...teamFields,
  name: teamFields.name.required(),
});

export const updateTeamMemberSchema = Joi.object(teamFields).min(1);

export const reorderMembersSchema = Joi.object({
  orderedIds: Joi.array().items(Joi.string().trim().pattern(/^[0-9a-fA-F]{24}$/)),
  orders: Joi.array().items(
    Joi.object({
      id: Joi.string().trim().pattern(/^[0-9a-fA-F]{24}$/).required(),
      displayOrder: Joi.number().integer().min(0).required(),
    })
  ),
}).or('orderedIds', 'orders');

export const designationSchema = Joi.object({
  title: Joi.string().trim().min(2).max(100).required(),
  category: Joi.string().trim().allow('', null),
  tierLevel: Joi.number().integer().min(0).default(1),
});
