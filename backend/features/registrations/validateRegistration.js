import {
  createRegistrationSchema,
  updateAttendanceSchema,
  scanCheckInSchema,
} from './registrationSchema.js';
import { validateBody } from '../../utils/validateRequest.js';

export const validateCreateRegistration = validateBody(createRegistrationSchema);
export const validateUpdateAttendance = validateBody(updateAttendanceSchema);
export const validateScanCheckIn = validateBody(scanCheckInSchema);
