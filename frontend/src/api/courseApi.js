import api from './axios';

const API_BASE = import.meta.env.VITE_API_URL || '';

export const mediaUrlWithToken = (url) => {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  if (url.startsWith('/api/media/public/')) return `${API_BASE}${url}`;
  const token = localStorage.getItem('codexa_token') || localStorage.getItem('codehub_token') || localStorage.getItem('token');
  const sep = url.includes('?') ? '&' : '?';
  return token ? `${API_BASE}${url}${sep}token=${encodeURIComponent(token)}` : `${API_BASE}${url}`;
};

export const loadRazorpayScript = () => {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

export const courseApi = {
  // ==============================
  // STUDENT DISCOVERY & ENROLLMENT
  // ==============================
  getAllCourses: () => api.get('/courses'),
  getCourseBySlugOrId: (slugOrId) => api.get(`/courses/${slugOrId}`),
  getPublicCategories: () => api.get('/categories'),
  enrollFreeCourse: (courseId) => api.post(`/courses/${courseId}/enroll`),
  createCheckoutOrder: (courseId) => api.post(`/checkout/${courseId}`),
  verifyPayment: (payload) => api.post('/payments/verify', payload),

  // ==============================
  // STUDENT LEARNING & PROGRESS
  // ==============================
  getMyLearning: () => api.get('/my-learning'),
  getMyLearningCourse: (courseId) => api.get(`/my-learning/${courseId}`),
  getLessonDetail: (lessonId) => api.get(`/lessons/${lessonId}`),
  updateLessonProgress: (lessonId, data) => api.post(`/lessons/${lessonId}/progress`, data),
  completeLesson: (courseId, lessonId) => api.post(`/courses/${courseId}/lessons/${lessonId}/complete`),
  completeCourse: (courseId) => api.post(`/courses/${courseId}/complete`),
  submitQuizAttempt: (quizId, answers) => api.post(`/quizzes/${quizId}/attempt`, { answers }),
  submitAssignment: (assignmentId, payload) => {
    if (payload instanceof FormData) {
      return api.post(`/assignments/${assignmentId}/submit`, payload, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
    }
    return api.post(`/assignments/${assignmentId}/submit`, payload);
  },
  getMyCertificates: () => api.get('/my-certificates'),
  verifyCertificate: (certNumber) => api.get(`/certificates/verify/${encodeURIComponent(certNumber)}`),

  // ==============================
  // ADMIN COURSE MANAGEMENT
  // ==============================
  getAdminCoursesDashboard: () => api.get('/admin/courses'),
  getAdminCourseDetail: (id) => api.get(`/admin/courses/${id}`),
  createCourse: (data) => api.post('/admin/courses', data),
  updateCourse: (id, data) => api.put(`/admin/courses/${id}`, data),
  publishCourse: (id, publish = true) => api.post(`/admin/courses/${id}/publish`, null, { params: { publish } }),
  archiveCourse: (id) => api.post(`/admin/courses/${id}/archive`),
  deleteCourse: (id) => api.delete(`/admin/courses/${id}`),
  uploadThumbnail: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return api.post('/admin/courses/upload-thumbnail', fd, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },

  // CATEGORIES
  getAdminCategories: () => api.get('/admin/categories'),
  createCategory: (data) => api.post('/admin/categories', data),
  updateCategory: (id, data) => api.put(`/admin/categories/${id}`, data),
  deleteCategory: (id) => api.delete(`/admin/categories/${id}`),

  // MODULES & LESSONS & BUILDER
  createModule: (courseId, data) => api.post(`/admin/courses/${courseId}/modules`, data),
  updateModule: (moduleId, data) => api.put(`/admin/modules/${moduleId}`, data),
  deleteModule: (moduleId) => api.delete(`/admin/modules/${moduleId}`),
  reorderModules: (courseId, orderedIds) => api.put(`/admin/courses/${courseId}/modules/reorder`, { orderedIds }),

  createLesson: (moduleId, data) => api.post(`/admin/modules/${moduleId}/lessons`, data),
  updateLesson: (lessonId, data) => api.put(`/admin/lessons/${lessonId}`, data),
  deleteLesson: (lessonId) => api.delete(`/admin/lessons/${lessonId}`),
  reorderLessons: (moduleId, orderedIds) => api.put(`/admin/modules/${moduleId}/lessons/reorder`, { orderedIds }),
  upsertPrimaryVideo: (lessonId, data) => api.put(`/admin/lessons/${lessonId}/primary-video`, data),

  createContentBlock: (lessonId, data) => api.post(`/admin/lessons/${lessonId}/blocks`, data),
  updateContentBlock: (blockId, data, lessonId) =>
    api.put(`/admin/blocks/${blockId}`, data, { params: lessonId ? { lessonId } : {} }),
  deleteContentBlock: (blockId) => api.delete(`/admin/blocks/${blockId}`),
  reorderBlocks: (lessonId, orderedIds) => api.put(`/admin/lessons/${lessonId}/blocks/reorder`, { orderedIds }),

  uploadLessonResource: (lessonId, file, meta = {}) => {
    const fd = new FormData();
    fd.append('file', file);
    if (meta.title) fd.append('title', meta.title);
    if (meta.description) fd.append('description', meta.description);
    fd.append('resourceType', meta.resourceType || 'PDF');
    fd.append('downloadable', meta.downloadable !== false ? 'true' : 'false');
    return api.post(`/admin/lessons/${lessonId}/resources`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  deleteResource: (resourceId) => api.delete(`/admin/resources/${resourceId}`),

  linkProblemToLesson: (lessonId, data) => api.post(`/admin/lessons/${lessonId}/problems`, data),
  unlinkProblemFromLesson: (lessonProblemId) => api.delete(`/admin/lesson-problems/${lessonProblemId}`),

  // QUIZZES & ASSIGNMENTS
  createQuiz: (courseId, data) => api.post(`/admin/courses/${courseId}/quizzes`, data),
  updateQuiz: (quizId, data) => api.put(`/admin/quizzes/${quizId}`, data),
  deleteQuiz: (quizId) => api.delete(`/admin/quizzes/${quizId}`),

  createAssignment: (courseId, data) => api.post(`/admin/courses/${courseId}/assignments`, data),
  updateAssignment: (assignmentId, data) => api.put(`/admin/assignments/${assignmentId}`, data),
  deleteAssignment: (assignmentId) => api.delete(`/admin/assignments/${assignmentId}`),
  getAssignmentSubmissions: (assignmentId) => api.get(`/admin/assignments/${assignmentId}/submissions`),
  gradeAssignmentSubmission: (submissionId, data) => api.put(`/admin/assignment-submissions/${submissionId}/grade`, data),

  // ENROLLMENTS, PAYMENTS, ANALYTICS
  getAdminEnrollments: (courseId) =>
    api.get('/admin/enrollments', { params: courseId ? { courseId } : {} }),
  getAdminPayments: () => api.get('/admin/payments'),
  getAdminCourseAnalytics: () => api.get('/admin/course-analytics'),
};
