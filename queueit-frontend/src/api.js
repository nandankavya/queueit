import { displayFields } from "./presentation.js";
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const request = async (path, { method = 'GET', body, auth = true } = {}) => {
  const headers = { 'Content-Type': 'application/json' };

  if (auth) {
    const token = localStorage.getItem('queueit_token');
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });

  const isCsv = res.headers.get('content-type')?.includes('text/csv');
  if (isCsv) {
    if (!res.ok) throw new Error('Export failed');
    return res.blob();
  }

  const data = await res.text().then(text => JSON.parse(text, displayFields)).catch(() => ({}));

  if (!res.ok) {
    const err = new Error(data.message || 'Something went wrong');
    Object.assign(err, data);
    throw err;
  }

  return data;
};

const qs = (params = {}) => {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (entries.length === 0) return '';
  return `?${new URLSearchParams(entries).toString()}`;
};

export const api = {
  register: (payload) => request('/auth/register', { method: 'POST', body: payload, auth: false }),
  login: (payload) => request('/auth/login', { method: 'POST', body: payload, auth: false }),

  // Public / user
  listVenues: () => request('/venues', { auth: false }),
  getVenue: (id) => request(`/venues/${id}`, { auth: false }),
  joinQueue: (queueId) => request(`/queues/${queueId}/join`, { method: 'POST' }),
  getSlots: (queueId, date) => request(`/queues/${queueId}/slots${date ? `?date=${date}` : ''}`, { auth: false }),
  bookSlot: (slotId) => request(`/slots/${slotId}/book`, { method: 'POST' }),
  getTokenStatus: (tokenId) => request(`/tokens/${tokenId}`),
  checkIn: (tokenId) => request(`/tokens/${tokenId}/checkin`, { method: 'PATCH' }),
  cancelToken: (tokenId) => request(`/tokens/${tokenId}/cancel`, { method: 'PATCH' }),

  // Vendor: venue
  registerVenue: (payload) => request('/vendor/venues', { method: 'POST', body: payload }),
  getMyVenue: () => request('/vendor/venues/me'),
  updateMyVenue: (payload) => request('/vendor/venues/me', { method: 'PATCH', body: payload }),
  toggleAdhocPause: (payload) => request('/vendor/venues/me/pause', { method: 'PATCH', body: payload }),
  getAllPendingActions: () => request('/vendor/venues/me/pending-actions'),

  // Vendor: staff (scoped access — Week 4)
  getStaff: () => request('/vendor/staff'),
  addStaffMember: (payload) => request('/vendor/staff', { method: 'POST', body: payload }),
  removeStaffMember: (userId) => request(`/vendor/staff/${userId}`, { method: 'DELETE' }),
  getMyStaffScope: () => request('/vendor/staff/me'),

  // Vendor: queues
  createQueue: (payload) => request('/vendor/queues', { method: 'POST', body: payload }),
  getQueueTokens: (queueId) => request(`/vendor/queues/${queueId}/tokens`),
  serveNext: (queueId) => request(`/vendor/queues/${queueId}/serve`, { method: 'PATCH' }),
  skipCurrent: (queueId) => request(`/vendor/queues/${queueId}/skip`, { method: 'PATCH' }),
  togglePauseQueue: (queueId) => request(`/vendor/queues/${queueId}/pause`, { method: 'PATCH' }),
  addWalkIn: (queueId, payload) => request(`/vendor/queues/${queueId}/walkin`, { method: 'POST', body: payload }),
  getPendingActions: (queueId) => request(`/vendor/queues/${queueId}/pending-actions`),
  getShiftCandidates: (queueId, slotId) => request(`/vendor/queues/${queueId}/shift-candidates${slotId ? `?slotId=${slotId}` : ''}`),
  resolveSlot: (slotId, payload) => request(`/vendor/slots/${slotId}/resolve`, { method: 'POST', body: payload }),

  // Vendor: records
  getVendorRecords: (params) => request(`/vendor/records${qs(params)}`),

  // Admin
  getPendingVendors: () => request('/admin/vendors/pending'),
  approveVendor: (id) => request(`/admin/vendors/${id}/approve`, { method: 'PATCH' }),
  rejectVendor: (id, reason) => request(`/admin/vendors/${id}/reject`, { method: 'PATCH', body: { reason } }),
  getAllVenues: () => request('/admin/venues'),
  toggleSuspendVenue: (id, reason) => request(`/admin/venues/${id}/suspend`, { method: 'PATCH', body: { reason } }),
  getApprovalHistory: (params) => request(`/admin/records/approvals${qs(params)}`),
  getVenueActivityRecords: (venueId, params) => request(`/admin/records/venue/${venueId}${qs(params)}`),
  getAnalytics: (params) => request(`/admin/analytics${qs(params)}`),
  getAnalyticsCsvBlob: (params) => request(`/admin/analytics/csv${qs(params)}`),
  testEmail: email => request('/admin/notifications/test', {method: 'POST', body: {email}}),
  getNotificationFeed: () => request('/admin/notifications')
};
