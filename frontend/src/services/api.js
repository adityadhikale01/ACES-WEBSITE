import { getAccessToken } from '../auth/authStorage.js';

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

const BACKEND_ORIGIN = /^https?:\/\//i.test(API_BASE)
  ? API_BASE.replace(/\/api\/v1\/?$/, '')
  : '';

/**
 * Resolves uploaded media paths (`/uploads/...`) against BACKEND_ORIGIN when frontend & backend are deployed on separate domains.
 */
export function resolveMediaUrl(url) {
  if (!url) return '';
  if (/^https?:\/\/|^data:|^blob:/i.test(url)) return url;
  if (url.startsWith('/uploads/') && BACKEND_ORIGIN) {
    return `${BACKEND_ORIGIN}${url}`;
  }
  return url;
}

export async function request(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const token = getAccessToken();

  const defaultHeaders = isFormData
    ? {}
    : {
        'Content-Type': 'application/json',
      };

  if (token) {
    defaultHeaders.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers: {
        ...defaultHeaders,
        ...(options.headers || {}),
      },
      credentials: 'include',
    });
  } catch {
    throw new Error('Unable to connect to the server. Please verify your network and try again.');
  }

  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    const errorMsg = data.message || `Request failed with status ${response.status}`;
    const err = new Error(errorMsg);
    if (data.hint) err.hint = data.hint;
    if (data.code) err.code = data.code;
    if (data.technicalError) err.technicalError = data.technicalError;
    if (data.registration) err.registration = data.registration;
    if (data.paymentCheck) err.paymentCheck = data.paymentCheck;
    if (data.paymentAlert !== undefined) err.paymentAlert = data.paymentAlert;
    if (data.eventTitle) err.eventTitle = data.eventTitle;
    throw err;
  }

  return data;
}

export const api = {
  // Auth (Superadmin & Admin only)
  auth: {
    login: (body) => request('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
    logout: () => request('/auth/logout', { method: 'POST' }),
    me: () => request('/auth/me'),
    changePassword: (body) => request('/auth/change-password', { method: 'PUT', body: JSON.stringify(body) }),
  },

  // Events
  events: {
    getAll: (params) => {
      if (typeof params === 'string') {
        return request(`/events${params ? (params.startsWith('?') ? params : `?${params}`) : ''}`);
      }
      const q = new URLSearchParams();
      if (params?.category) q.append('category', params.category);
      if (params?.status) q.append('status', params.status);
      if (params?.search) q.append('search', params.search);
      if (params?.featured) q.append('featured', 'true');
      const queryStr = q.toString() ? `?${q.toString()}` : '';
      return request(`/events${queryStr}`);
    },
    getBySlug: (slug) => request(`/events/${slug}`),
    create: (body) => request('/events', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/events/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    delete: (id) => request(`/events/${id}`, { method: 'DELETE' }),
    uploadPoster: (formData) => request('/events/upload-poster', { method: 'POST', body: formData }),
    uploadPaymentQr: (formData) => request('/events/upload-payment-qr', { method: 'POST', body: formData }),
  },

  // Registrations (Visitor public registration + Admin operations desk)
  registrations: {
    register: (body) => {
      const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
      return request('/registrations', {
        method: 'POST',
        body: isForm ? body : JSON.stringify(body),
      });
    },
    getDeviceStatus: (eventId, ticketId, extras = {}) => {
      const q = new URLSearchParams({ eventId });
      if (ticketId) q.append('ticketId', ticketId);
      if (extras.email) q.append('email', extras.email);
      if (extras.phone) q.append('phone', extras.phone);
      return request(`/registrations/status?${q.toString()}`);
    },
    getAttendees: (eventId) => request(`/registrations/event/${eventId}`),
    updateAttendance: (id, status) =>
      request(`/registrations/${id}/attendance`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    markAttendance: (id, attended) =>
      request(`/registrations/${id}/attendance`, { method: 'PATCH', body: JSON.stringify({ attended }) }),
    scanCheckIn: (body) =>
      request('/registrations/scan-checkin', { method: 'POST', body: JSON.stringify(body) }),
    getExportUrl: (eventId) => `${API_BASE}/registrations/event/${eventId}/export`,
    downloadAttendeesCSV: async (eventId, filename = 'attendees.csv') => {
      const token = getAccessToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`${API_BASE}/registrations/event/${eventId}/export`, {
        method: 'GET',
        headers,
        credentials: 'include',
      });
      if (!res.ok) {
        let msg = `Failed to export CSV (${res.status})`;
        try {
          const data = await res.json();
          if (data?.message) msg = data.message;
        } catch {}
        throw new Error(msg);
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    },
  },

  // Payments Verification
  payments: {
    getAdminQueue: (params) => {
      const q = new URLSearchParams();
      if (params?.status) q.append('status', params.status);
      if (params?.eventId) q.append('eventId', params.eventId);
      if (params?.search) q.append('search', params.search);
      const queryStr = q.toString() ? `?${q.toString()}` : '';
      return request(`/payments/admin/all${queryStr}`);
    },
    verifyProof: (id, body) =>
      request(`/payments/admin/${id}/verify`, { method: 'PATCH', body: JSON.stringify(body) }),
    syncEventAuditToDrive: (eventId) =>
      request(`/payments/admin/sync-drive/${eventId}`, { method: 'POST' }),
    cleanupEventStorage: (eventId, force = false) =>
      request(`/payments/admin/cleanup-storage/${eventId}`, {
        method: 'POST',
        body: JSON.stringify({ force }),
      }),
    cleanupExpiredStorage: () =>
      request('/payments/admin/cleanup-expired', { method: 'POST' }),
    getScreenshotUrl: (id) => `${API_BASE}/payments/screenshot/${id}`,
    fetchProtectedScreenshotBlob: async (paymentId) => {
      const token = getAccessToken();
      const res = await fetch(`${API_BASE}/payments/screenshot/${paymentId}`, {
        method: 'GET',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Receipt image unavailable');
      const blob = await res.blob();
      return URL.createObjectURL(blob);
    },
  },

  // Team Hierarchy (Administered purely by Superadmin)
  team: {
    getAll: () => request('/team'),
    getAllAdmin: () => request('/team/admin/all'),
    add: (body) => request('/team', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/team/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    delete: (id) => request(`/team/${id}`, { method: 'DELETE' }),
    reorder: (orderedIds) =>
      request('/team/reorder', { method: 'PATCH', body: JSON.stringify({ orderedIds }) }),
    uploadPhoto: (formData) =>
      request('/team/upload-photo', { method: 'POST', body: formData }),
  },

  // Gallery of Past Events (Albums, Photos & Google Drive Links)
  gallery: {
    getAlbums: (category) =>
      request(`/gallery/albums${category ? `?category=${category}` : ''}`),
    getAlbumById: (id) => request(`/gallery/albums/${id}`),
    getAllAlbumsAdmin: () => request('/gallery/admin/all'),
    createAlbum: (body) => request('/gallery/albums', { method: 'POST', body: JSON.stringify(body) }),
    updateAlbum: (id, body) =>
      request(`/gallery/albums/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    deleteAlbum: (id) => request(`/gallery/albums/${id}`, { method: 'DELETE' }),
    uploadCover: (formData) =>
      request('/gallery/upload-cover', { method: 'POST', body: formData }),
    uploadMedia: (albumId, formData) =>
      request(`/gallery/albums/${albumId}/media`, {
        method: 'POST',
        body: formData,
      }),
    deleteMedia: (albumId, mediaId) =>
      request(`/gallery/albums/${albumId}/media/${mediaId}`, { method: 'DELETE' }),
  },

  // Contact (Public submission + Admin/Superadmin shared inbox)
  contact: {
    submit: (body) => request('/contact', { method: 'POST', body: JSON.stringify(body) }),
    getAll: (resolved) => {
      const q = resolved !== undefined ? `?resolved=${resolved}` : '';
      return request(`/contact${q}`);
    },
    updateStatus: (id, body) =>
      request(`/contact/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (id) => request(`/contact/${id}`, { method: 'DELETE' }),
  },

  // Website Contents CMS (Superadmin edits + Admin read-only status)
  content: {
    get: (key) => request(`/content/${key}`),
    getPublicEmailStatus: () => request('/content/public-email-status'),
    getEmailStatus: (fresh = false) =>
      request(`/content/email-status${fresh ? '?fresh=1' : ''}`),
    getCloudinaryUsage: () => request('/content/cloudinary-usage'),
    checkSmtpPort: (body) =>
      request('/content/check-smtp-port', { method: 'POST', body: JSON.stringify(body) }),
    update: (key, data) => request(`/content/${key}`, { method: 'PUT', body: JSON.stringify({ data }) }),
    uploadImage: (formData, type) =>
      request(`/content/upload-image${type ? `?type=${type}` : ''}`, { method: 'POST', body: formData }),
    sendTestEmail: (body) =>
      request('/content/send-test-email', { method: 'POST', body: JSON.stringify(body) }),
  },

  // Admin & User Role Management (Superadmin only)
  admin: {
    getStats: () => request('/admin/stats'),
    getUsers: (params) => {
      const q = new URLSearchParams();
      if (params?.role) q.append('role', params?.role);
      if (params?.search) q.append('search', params?.search);
      const queryStr = q.toString() ? `?${q.toString()}` : '';
      return request(`/admin/users${queryStr}`);
    },
    createUser: (body) => request('/admin/users', { method: 'POST', body: JSON.stringify(body) }),
    updateUser: (id, body) => request(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    deleteUser: (id) => request(`/admin/users/${id}`, { method: 'DELETE' }),
  },
};

export default api;
