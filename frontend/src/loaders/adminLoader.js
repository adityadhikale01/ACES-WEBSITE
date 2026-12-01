import { api } from '../services/api.js';
import { getAccessToken } from '../auth/authStorage.js';

export async function adminLoader() {
  if (!getAccessToken()) {
    return {
      stats: {},
      recentRegistrations: [],
      pendingPaymentQueue: [],
      unauthenticated: true,
    };
  }

  try {
    const res = await api.admin.getStats();
    return {
      stats: res.stats || {},
      recentRegistrations: res.recentRegistrations || [],
      pendingPaymentQueue: res.pendingPaymentQueue || [],
    };
  } catch (error) {
    return {
      stats: {},
      recentRegistrations: [],
      pendingPaymentQueue: [],
      error: error.message,
    };
  }
}