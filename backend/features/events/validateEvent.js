import { createEventSchema, updateEventSchema } from './eventSchema.js';
import { validateBody } from '../../utils/validateRequest.js';

export const validateCreateEvent = validateBody(createEventSchema);
export const validateUpdateEvent = validateBody(updateEventSchema, { noDefaults: true });
