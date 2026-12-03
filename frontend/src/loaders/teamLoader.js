import { api } from '../services/api.js';

export function teamLoader() {
  void api.team.getAll().catch(() => {});
  void api.content.get('branding').catch(() => {});
  return { prewarmed: true };
}
