import { updateContentSchema, sendTestEmailSchema } from './contentSchema.js';
import { validateBody } from '../../utils/validateRequest.js';

export const validateUpdateContent = validateBody(updateContentSchema, (body) => {
  if (body && !body.data && typeof body === 'object') {
    return { data: body };
  }
  return body;
});

export const validateSendTestEmail = validateBody(sendTestEmailSchema);
