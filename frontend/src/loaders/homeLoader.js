import { api } from '../services/api.js';

export function homeLoader() {
  // Prewarm deduped public data in background without blocking initial Hero paint on slow/cold backends
  void api.content.get('branding').catch(() => {});
  void api.events.getAll('status=PUBLISHED').catch(() => {});
  return { prewarmed: true };
}
