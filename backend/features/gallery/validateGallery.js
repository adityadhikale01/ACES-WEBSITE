import { createAlbumSchema, updateAlbumSchema, addMediaSchema } from './gallerySchema.js';
import { validateBody } from '../../utils/validateRequest.js';

export const validateCreateAlbum = validateBody(createAlbumSchema);
export const validateUpdateAlbum = validateBody(updateAlbumSchema, { noDefaults: true });
export const validateAddMedia = validateBody(addMediaSchema);
