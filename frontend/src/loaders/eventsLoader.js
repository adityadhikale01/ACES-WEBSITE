import { api } from '../services/api.js';

export function eventsLoader() {
  // Match EventsPage initial query & prewarm in parallel with route transition without blocking shell render
  void api.events.getAll({ status: 'ALL' }).catch(() => {});
  return { prewarmed: true };
}
