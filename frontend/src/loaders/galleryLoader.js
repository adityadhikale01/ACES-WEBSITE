import { api } from '../services/api.js';

export function galleryLoader() {
  void api.gallery.getAlbums().catch(() => {});
  return { prewarmed: true };
}
