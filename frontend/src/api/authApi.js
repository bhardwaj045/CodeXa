import api from './axios';

export const authApi = {
  login: (data) => api.post('/auth/login', data),
  register: (data) => api.post('/auth/register', data),
  sendEmailOtp: (data) => api.post('/auth/email-otp/send', data),
  verifyEmailOtp: (data) => api.post('/auth/email-otp/verify', data),
  googleLogin: (data) => api.post('/auth/google', data),
  resetPassword: (data) => api.post('/auth/reset-password', data),
  getCurrentUser: () => api.get('/auth/me'),
};
