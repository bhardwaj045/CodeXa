import api from './axios';

export const problemApi = {
  getProblems: (params) => api.get('/problems', { params }),
  getAllProblems: (params) => api.get('/problems', { params }),
  getMySubmissions: () => api.get('/problems/my-submissions'),
  getAdminProblems: (status) => api.get('/problems/admin/all', { params: status ? { status } : {} }),
  getPendingCount: () => api.get('/problems/admin/pending-count'),
  getProblemById: (id) => api.get(`/problems/${id}`),
  getTopics: () => api.get('/problems/topics'),
  getCompanies: () => api.get('/problems/companies'),
  createProblem: (data) => api.post('/problems', data),
  updateProblem: (id, data) => api.put(`/problems/${id}`, data),
  approveProblem: (id, reviewNote) => api.post(`/problems/${id}/approve`, { reviewNote }),
  rejectProblem: (id, reviewNote) => api.post(`/problems/${id}/reject`, { reviewNote }),
  deleteProblem: (id) => api.delete(`/problems/${id}`),
};
