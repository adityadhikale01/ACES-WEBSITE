import { submitProofSchema, verifyPaymentSchema } from './paymentSchema.js';
import { validateBody } from '../../utils/validateRequest.js';

export const validateSubmitProof = validateBody(submitProofSchema);
export const validateVerifyPayment = validateBody(verifyPaymentSchema);
