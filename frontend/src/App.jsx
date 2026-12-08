import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { ProtectedRoute } from './components/ProtectedRoute';

// Pages
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ProblemsPage } from './pages/ProblemsPage';
import { ProblemDetailPage } from './pages/ProblemDetailPage';
import { UserDashboardPage } from './pages/UserDashboardPage';
import { MyProgressPage } from './pages/MyProgressPage';
import { CertificatesPage } from './pages/CertificatesPage';
import { CoursesPage } from './pages/CoursesPage';
import { SubmissionsPage } from './pages/SubmissionsPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminManageProblemsPage } from './pages/AdminManageProblemsPage';
import { AdminProblemFormPage } from './pages/AdminProblemFormPage';
import { AdminManageTestCasesPage } from './pages/AdminManageTestCasesPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { AdminCoursesPage } from './pages/AdminCoursesPage';
import { AdminCourseFormPage } from './pages/AdminCourseFormPage';
import { AdminCourseBuilderPage } from './pages/AdminCourseBuilderPage';
import {
  AdminCategoriesPage,
  AdminCourseModulesEntryPage,
  AdminEnrollmentsPage,
  AdminPaymentsPage,
  AdminCourseAnalyticsPage
} from './pages/AdminCourseSubPages';
import { CourseDetailPage } from './pages/CourseDetailPage';
import { CourseLearningPage } from './pages/CourseLearningPage';
import { ContestsListPage } from './pages/ContestsListPage';
import { ContestArenaPage } from './pages/ContestArenaPage';
import { AdminContestsPage } from './pages/AdminContestsPage';
import { AdminContestMonitorPage } from './pages/AdminContestMonitorPage';
import { AssessmentPage } from './pages/AssessmentPage';
import { SettingsPage } from './pages/SettingsPage';
import { PublicProfilePage } from './pages/PublicProfilePage';

const AppLayoutWrapper = () => {
  const location = useLocation();
  const { isAuthenticated } = useAuth();

  // Problem workspace and dedicated split screen pages manage their own chrome
  const isWorkspace = (location.pathname.startsWith('/problems/') && location.pathname !== '/problems') ||
                      location.pathname.startsWith('/learning/');
  const isAuthPage = location.pathname === '/login' || location.pathname === '/register';
  const isAppLayoutPage = location.pathname.startsWith('/dashboard') || 
                          location.pathname.startsWith('/admin') || 
                          location.pathname.startsWith('/progress') ||
                          location.pathname.startsWith('/certificates') ||
                          location.pathname.startsWith('/assessments') ||
                          location.pathname.startsWith('/settings') ||
                          location.pathname.startsWith('/courses') ||
                          location.pathname.startsWith('/contests') ||
                          location.pathname === '/problems' ||
                          location.pathname === '/submissions' ||
                          location.pathname === '/leaderboard';

  // Show top navbar/footer on Home Page, but not on workspace, auth, or internal app layout pages (which have their own sidebar)
  const showNavbarFooter = location.pathname === '/' || (!isAuthenticated && !isWorkspace && !isAuthPage && !isAppLayoutPage);

  return (
    <div className={`flex flex-col ${isAppLayoutPage ? 'h-screen max-h-screen overflow-hidden' : 'min-h-screen'} bg-[#F8FAFC] text-slate-900 font-sans`}>
      {showNavbarFooter && <Navbar />}
      <main className={`flex-1 ${isAppLayoutPage ? 'h-full max-h-full overflow-hidden' : ''}`}>
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<HomePage />} />
          <Route path="/problems" element={<ProblemsPage />} />
          <Route path="/problems/:id" element={<ProblemDetailPage />} />
          <Route path="/courses/:slugOrId" element={<CourseDetailPage />} />
          <Route path="/contests" element={<ContestsListPage />} />
          <Route path="/contests/:id" element={<ContestArenaPage />} />
          <Route path="/leaderboard" element={<LeaderboardPage />} />
          <Route path="/profiles/:userId" element={<PublicProfilePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Routes available to either authenticated role */}
          <Route element={<ProtectedRoute allowAdmin={true} />}>
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/assessments" element={<AssessmentPage />} />
            <Route path="/assessments/:id" element={<AssessmentPage />} />
            <Route path="/submissions" element={<SubmissionsPage />} />
          </Route>

          {/* Student Protected Routes */}
          <Route element={<ProtectedRoute requireAdmin={false} />}>
            <Route path="/dashboard" element={<UserDashboardPage />} />
            <Route path="/progress" element={<MyProgressPage />} />
            <Route path="/courses" element={<Navigate to="/certificates" replace />} />
            <Route path="/learning/:courseId" element={<CourseLearningPage />} />
            <Route path="/certificates" element={<CertificatesPage />} />
          </Route>

          {/* Admin Protected Routes */}
          <Route element={<ProtectedRoute requireAdmin={true} />}>
            <Route path="/admin" element={<AdminDashboardPage />} />
            <Route path="/admin/contests" element={<AdminContestsPage />} />
            <Route path="/admin/courses" element={<AdminCoursesPage />} />
            <Route path="/admin/courses/new" element={<AdminCourseFormPage />} />
            <Route path="/admin/courses/edit/:id" element={<AdminCourseFormPage />} />
            <Route path="/admin/courses/:id/builder" element={<AdminCourseBuilderPage />} />
            <Route path="/admin/courses/modules" element={<AdminCourseModulesEntryPage />} />
            <Route path="/admin/courses/categories" element={<AdminCategoriesPage />} />
            <Route path="/admin/courses/enrollments" element={<AdminEnrollmentsPage />} />
            <Route path="/admin/courses/payments" element={<AdminPaymentsPage />} />
            <Route path="/admin/courses/analytics" element={<AdminCourseAnalyticsPage />} />
            <Route path="/admin/contests/:id/monitor" element={<AdminContestMonitorPage />} />
            <Route path="/admin/users" element={<AdminUsersPage />} />
            <Route path="/admin/problems" element={<AdminManageProblemsPage />} />
            <Route path="/admin/problems/new" element={<AdminProblemFormPage />} />
            <Route path="/admin/problems/edit/:id" element={<AdminProblemFormPage />} />
            <Route path="/admin/problems/:id/test-cases" element={<AdminManageTestCasesPage />} />
          </Route>

          {/* Catch-all redirect */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {showNavbarFooter && <Footer />}
    </div>
  );
};

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppLayoutWrapper />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
