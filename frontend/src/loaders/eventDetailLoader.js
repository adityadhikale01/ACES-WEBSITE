import { api } from '../services/api.js';

export function eventDetailLoader({ params }) {
  if (params?.slug) {
    void api.events.getBySlug(params.slug).catch(() => {});
    void api.content.getPublicEmailStatus().catch(() => {});
  }
  return { prewarmed: true };
}
