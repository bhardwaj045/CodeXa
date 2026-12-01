import api from './axios';

export const contestApi = {
  getAllContests: () => api.get('/contests'),
  getContestDetail: (id) => api.get(`/contests/${id}`),
  createContest: (data) => api.post('/contests', data),
  publishContest: (id) => api.post(`/contests/${id}/publish`),
  assignProblems: (id, problems) => api.post(`/contests/${id}/problems`, problems),
  joinContest: (id) => api.post(`/contests/${id}/join`),
  startContestNow: (id) => api.post(`/contests/${id}/start-now`),
  finishContest: (id) => api.post(`/contests/${id}/finish`),
  finishContestKeepalive: (id) => {
    const token = localStorage.getItem('codexa_token') || localStorage.getItem('codehub_token');
    if (!token || !id) return;
    try {
      fetch(`/api/contests/${id}/finish`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        keepalive: true,
      }).catch(() => {});
    } catch {}
  },
  getContestLeaderboard: (id) => api.get(`/contests/${id}/leaderboard`),
  getContestSubmissions: (id) => api.get(`/contests/${id}/submissions`),
};
