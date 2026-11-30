import { api } from '../services/api.js';

export async function eventDetailLoader({ params }) {
  try {
    const res = await api.events.getBySlug(params.slug);
    return { event: res?.event || null };
  } catch (error) {
    return { event: null, error: error?.message || 'Event not found' };
  }
}
