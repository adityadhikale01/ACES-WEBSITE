import { getAccessToken } from '../auth/authStorage.js';

export function adminLoader() {
  if (!getAccessToken()) {
    return { unauthenticated: true };
  }
  return { authenticated: true };
}