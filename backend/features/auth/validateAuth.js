import { loginSchema, changePasswordSchema } from './authSchema.js';
import { validateBody } from '../../utils/validateRequest.js';

export const validateLogin = validateBody(loginSchema);
export const validateChangePassword = validateBody(changePasswordSchema);
