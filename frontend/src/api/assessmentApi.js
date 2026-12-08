import api from './axios';

export const assessmentApi = {
  getMyAssessments: () => api.get('/assessments'),
  getMyHistory: () => api.get('/assessments/history'),
  getAssessment: (id) => api.get(`/assessments/${id}`),
  createAssessment: (payload) => api.post('/assessments', payload),
  startAssessment: (id) => api.post(`/assessments/${id}/start`),
  recordProctorViolation: (id, payload) => api.post(`/assessments/${id}/proctor/violation`, payload),
  submitAssessment: (id, payload) => api.post(`/assessments/${id}/submissions`, payload),
  getSubmissions: (id) => api.get(`/assessments/${id}/submissions`),
  getCreatorReport: (id) => api.get(`/assessments/${id}/report`),
};
