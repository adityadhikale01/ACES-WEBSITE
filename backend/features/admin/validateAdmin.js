import { createAdminSchema, updateAdminSchema } from './adminSchema.js';
import { validateBody } from '../../utils/validateRequest.js';

export const validateCreateAdmin = validateBody(createAdminSchema);
export const validateUpdateAdmin = validateBody(updateAdminSchema, { noDefaults: true });
