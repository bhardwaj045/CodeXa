import api from './axios';

export const proctoringApi = {
  sendHeartbeat: (contestId, data) => api.post(`/proctoring/contests/${contestId}/heartbeat`, data),
  recordViolation: (contestId, data) => api.post(`/proctoring/contests/${contestId}/violation`, data),
  getContestFeeds: (contestId) => api.get(`/proctoring/contests/${contestId}/feeds`),
  getStudentFeed: (contestId, userId) => api.get(`/proctoring/contests/${contestId}/feeds/${userId}`),
  adminAction: (contestId, data) => api.post(`/proctoring/contests/${contestId}/admin/action`, data),
};
