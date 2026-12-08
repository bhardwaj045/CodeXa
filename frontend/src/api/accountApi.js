import api from './axios';

export const accountApi = {
  getProfile: () => api.get('/account/profile'),
  updateProfile: (data) => api.put('/account/profile', data),
  getPublicProfile: (userId) => api.get(`/profiles/${userId}`),
  getOAuthStatus: () => api.get('/account/oauth/status'),
  beginOAuthLink: (provider) => api.post(`/account/oauth/${provider.toLowerCase()}/authorize`),
  disconnectOAuth: (provider) => api.delete(`/account/oauth/${provider.toLowerCase()}`),
  getSessions: () => api.get('/account/sessions'),
  revokeSession: (sessionId) => api.delete(`/account/sessions/${sessionId}`),
  changePassword: (data) => api.put('/account/password', data),
  deleteAccount: (data) => api.delete('/account', { data }),
  logout: () => api.post('/account/logout'),
};
