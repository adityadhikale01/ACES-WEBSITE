import { contactSchema } from './contactSchema.js';
import { validateBody } from '../../utils/validateRequest.js';

export const validateContact = validateBody(contactSchema);
