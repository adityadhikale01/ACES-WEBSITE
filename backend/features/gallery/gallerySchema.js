import Joi from 'joi';

const optionalHttpUrl = Joi.string()
  .trim()
  .uri({ scheme: ['http', 'https'] })
  .allow('', null)
  .messages({
    'string.uri': 'must be a valid http:// or https:// URL',
  });

const albumFields = {
  title: Joi.string()
    .trim()
    .min(2)
    .max(150)
    .messages({
      'string.empty': 'Album title is required.',
      'string.min': 'Album title must be at least 2 characters.',
      'any.required': 'Album title is required.',
    }),
  slug: Joi.string().trim().lowercase().max(180).allow('', null),
  category: Joi.string().trim().max(60).default('EVENT'),
  description: Joi.string().trim().max(2000).allow('', null),
  eventId: Joi.string().trim().pattern(/^[0-9a-fA-F]{24}$/).allow('', null),
  eventDate: Joi.alternatives().try(Joi.date().iso(), Joi.valid('', null)),
  coverMediaUrl: Joi.string().trim().allow('', null),
  coverImageUrl: Joi.string().trim().allow('', null),
  driveLink: optionalHttpUrl,
  isPublished: Joi.boolean().default(true),
  displayOrder: Joi.number().integer().min(0).default(100),
};

export const createAlbumSchema = Joi.object({
  ...albumFields,
  title: albumFields.title.required(),
});

export const updateAlbumSchema = Joi.object(albumFields).min(1);

export const addMediaSchema = Joi.object({
  albumId: Joi.string().required(),
  mediaType: Joi.string().valid('IMAGE', 'VIDEO').default('IMAGE'),
  url: Joi.string().required(),
  caption: Joi.string().trim().max(300).allow('', null),
  displayOrder: Joi.number().integer().min(0).default(100),
});
