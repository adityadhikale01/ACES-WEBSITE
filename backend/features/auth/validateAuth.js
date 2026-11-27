import { registerSchema, loginSchema, changePasswordSchema } from './authSchema.js';
import { validateBody } from '../../utils/validateRequest.js';

export const validateRegister = validateBody(registerSchema);
export const validateLogin = validateBody(loginSchema);
export const validateChangePassword = validateBody(changePasswordSchema);
