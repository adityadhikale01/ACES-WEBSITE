import {
  teamMemberSchema,
  updateTeamMemberSchema,
  reorderMembersSchema,
  designationSchema,
} from './teamSchema.js';
import { validateBody } from '../../utils/validateRequest.js';

export const validateCreateMember = validateBody(teamMemberSchema);
export const validateUpdateMember = validateBody(updateTeamMemberSchema, { noDefaults: true });
export const validateReorderMembers = validateBody(reorderMembersSchema, { noDefaults: true });
export const validateDesignation = validateBody(designationSchema);
