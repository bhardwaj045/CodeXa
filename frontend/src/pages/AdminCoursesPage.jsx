import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { courseApi, mediaUrlWithToken } from '../api/courseApi';
import {
  BookOpen,
  Plus,
  Eye,
  Edit3,
  Layers,
  Globe,
  Archive,
  Trash2,
  CheckCircle2,
  FileEdit,
  IndianRupee,
  Users,
  Sparkles,
  Tag,
  Volume2,
  LayoutGrid,
  List
} from 'lucide-react';

const formatInrFromPaise = (paise) => {
  const rs = (Number(paise || 0) / 100);
  return `₹${rs.toLocaleString('en-IN', { minimumFractionDigits: rs % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
};

export const AdminCoursesPage = () => {
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterTab, setFilterTab] = useState('ALL'); // ALL, FREE, PAID, PUBLISHED, DRAFT
  const [viewMode, setViewMode] = useState('CARDS'); // CARDS | TABLE
  const [busyId, setBusyId] = useState(null);

  const loadDashboard = async () => {
    try {
      setLoading(true);
      const res = await courseApi.getAdminCoursesDashboard();
      setDashboard(res.data);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load courses dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handlePublishToggle = async (course) => {
    try {
      setBusyId(course.id);
      const nextPublish = course.status !== 'PUBLISHED';
      await courseApi.publishCourse(course.id, nextPublish);
      await loadDashboard();
    } catch (err) {
      alert(err.response?.data?.message || 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleArchive = async (course) => {
    if (!window.confirm(`Archive "${course.title}"? Existing enrolled students keep access, but it is hidden from new catalog discovery.`)) {
      return;
    }
    try {
      setBusyId(course.id);
      await courseApi.archiveCourse(course.id);
      await loadDashboard();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to archive course');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (course) => {
    if (!window.confirm(`Delete "${course.title}" permanently? Only courses with 0 enrollments/payments can be deleted.`)) {
      return;
    }
    try {
      setBusyId(course.id);
      await courseApi.deleteCourse(course.id);
      await loadDashboard();
    } catch (err) {
      alert(err.response?.data?.message || 'Cannot delete course');
    } finally {
      setBusyId(null);
    }
  };

  const courses = dashboard?.courses || [];
  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      if (filterTab === 'FREE' && c.courseType !== 'FREE') return false;
      if (filterTab === 'PAID' && c.courseType !== 'PAID') return false;
      if (filterTab === 'PUBLISHED' && c.status !== 'PUBLISHED') return false;
      if (filterTab === 'DRAFT' && c.status !== 'DRAFT') return false;
      return true;
    });
  }, [courses, filterTab]);

  const summaryCards = [
    { label: 'Total Courses', value: dashboard?.totalCourses ?? 0, icon: BookOpen, color: 'text-[#0D684D] bg-[#EBF7F2] border-emerald-200', filterKey: 'ALL' },
    { label: 'Published', value: dashboard?.publishedCourses ?? 0, icon: CheckCircle2, color: 'text-emerald-700 bg-emerald-50 border-emerald-200', filterKey: 'PUBLISHED' },
    { label: 'Drafts', value: dashboard?.draftCourses ?? 0, icon: FileEdit, color: 'text-amber-700 bg-amber-50 border-amber-200', filterKey: 'DRAFT' },
    { label: 'Free Courses', value: dashboard?.freeCourses ?? 0, icon: Sparkles, color: 'text-sky-700 bg-sky-50 border-sky-200', filterKey: 'FREE' },
    { label: 'Paid Courses', value: dashboard?.paidCourses ?? 0, icon: Tag, color: 'text-violet-700 bg-violet-50 border-violet-200', filterKey: 'PAID' },
    { label: 'Enrollments', value: dashboard?.totalEnrollments ?? 0, icon: Users, color: 'text-teal-700 bg-teal-50 border-teal-200', to: '/admin/courses/enrollments' },
    { label: 'Total Revenue', value: formatInrFromPaise(dashboard?.totalRevenuePaise ?? 0), icon: IndianRupee, color: 'text-emerald-800 bg-emerald-100/70 border-emerald-300', to: '/admin/courses/payments' },
  ];

  return (
    <AppLayout title="Course Management">
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        {/* TOP HEADER BANNER */}
        <div className="bg-white rounded-2xl p-6 border border-slate-300 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EBF7F2] text-[#0D684D] border border-emerald-200 text-[11px] font-bold">
              <BookOpen className="w-3.5 h-3.5" />
              <span>ADMIN COURSE STUDIO</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">All Courses Dashboard</h2>
            <p className="text-xs text-slate-500">
              Create free or paid INR courses, organize modules &amp; lessons, configure quizzes, assignments, and track enrollments.
            </p>
          </div>
          <div className="flex flex-nowrap items-center gap-2.5 shrink-0">
            <Link
              to="/admin/courses/analytics"
              className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap transition-colors"
            >
              Course Analytics
            </Link>
            <Link
              to="/admin/courses/new"
              className="px-4 py-2.5 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-semibold flex items-center gap-2 whitespace-nowrap shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Course</span>
            </Link>
          </div>
        </div>

        {/* 7 SUMMARY CARDS (WORKABLE FILTERS & NAVIGATION) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
          {summaryCards.map((card) => {
            const Icon = card.icon;
            const isSelected = Boolean(card.filterKey && filterTab === card.filterKey);
            const inner = (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-500">{card.label}</span>
                  <div className={`w-7 h-7 rounded-lg border flex items-center justify-center ${card.color}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                </div>
                <p className="text-xl font-extrabold text-slate-900 tracking-tight">{card.value}</p>
              </>
            );
            if (card.to) {
              return (
                <Link
                  key={card.label}
                  to={card.to}
                  className="bg-white rounded-2xl p-4 border border-slate-300 hover:border-[#0D684D] hover:shadow-sm shadow-2xs flex flex-col justify-between gap-2 transition-all"
                  title={`Open ${card.label}`}
                >
                  {inner}
                </Link>
              );
            }
            return (
              <button
                key={card.label}
                type="button"
                onClick={() => setFilterTab((prev) => (prev === card.filterKey && card.filterKey !== 'ALL' ? 'ALL' : card.filterKey))}
                className={`text-left rounded-2xl p-4 border shadow-2xs flex flex-col justify-between gap-2 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#EBF7F2]/50 border-[#0D684D] ring-2 ring-[#0D684D]/30 shadow-sm'
                    : 'bg-white border-slate-300 hover:border-[#0D684D] hover:shadow-sm'
                }`}
                title={`Filter by ${card.label}`}
              >
                {inner}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {/* VIEW SWITCHER + COURSES LIST */}
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-slate-500">
            Showing <span className="font-bold text-slate-800">{filteredCourses.length}</span> courses — click a course card to open its Table of Contents &amp; Content Studio
          </p>
          <div className="inline-flex items-center bg-white border border-slate-300 rounded-xl p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('CARDS')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'CARDS' ? 'bg-[#0D684D] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Cards</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('TABLE')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'TABLE' ? 'bg-[#0D684D] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Table</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-300 py-16 text-center text-xs text-slate-500">
            Loading courses...
          </div>
        ) : filteredCourses.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-300 py-16 text-center space-y-2">
            <BookOpen className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-800">No courses match your filter</p>
            <p className="text-xs text-slate-500">Try clearing the filter or create a new course.</p>
          </div>
        ) : viewMode === 'CARDS' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {filteredCourses.map((c) => {
              const hasContent = (c.totalModules ?? 0) > 0 && (c.totalLessons ?? 0) > 0;
              const readinessPct = c.status === 'PUBLISHED' && hasContent ? 100 : (hasContent ? 75 : (c.totalModules > 0 ? 40 : 15));
              return (
                <div
                  key={c.id}
                  onClick={() => navigate(`/admin/courses/${c.id}/builder`)}
                  className="bg-white rounded-2xl border border-slate-200 hover:border-[#0D684D] shadow-sm hover:shadow-md transition-all overflow-hidden flex flex-col justify-between cursor-pointer group"
                >
                  <div>
                    <div className="relative h-40 bg-slate-900 overflow-hidden">
                      {c.thumbnailUrl ? (
                        <img
                          src={mediaUrlWithToken(c.thumbnailUrl)}
                          alt={c.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-slate-900 via-[#0D684D]/80 to-slate-800 flex flex-col items-center justify-center text-white p-4 text-center">
                          <span className="text-2xl font-black tracking-tight opacity-90">
                            {c.courseLanguage || c.category || 'CodeXa'}
                          </span>
                          <span className="text-[11px] text-emerald-200 mt-1">
                            {c.totalModules ?? 0} Modules • {c.totalLessons ?? 0} Topics
                          </span>
                        </div>
                      )}
                      <span
                        className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shadow-sm ${
                          c.status === 'PUBLISHED'
                            ? 'bg-emerald-500 text-white'
                            : c.status === 'ARCHIVED'
                              ? 'bg-slate-600 text-white'
                              : 'bg-amber-500 text-white'
                        }`}
                      >
                        {c.status || 'DRAFT'}
                      </span>
                    </div>

                    <div className="p-4 space-y-3">
                      <h3 className="text-sm font-bold text-slate-900 line-clamp-2 min-h-[2.5rem] group-hover:text-[#0D684D] transition-colors">
                        {c.title}
                      </h3>

                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1.5">
                          <Volume2 className="w-3.5 h-3.5 text-slate-400" />
                          <span>{c.courseLanguage || 'English'}</span>
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {c.totalModules ?? 0}M • {c.totalLessons ?? 0}T
                        </span>
                      </div>

                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-500 font-medium">Setup Progress</span>
                          <span className="font-bold text-slate-900">{readinessPct}%</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#0D684D] rounded-full transition-all"
                            style={{ width: `${readinessPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => navigate(`/admin/courses/${c.id}/builder`)}
                      className="text-[11px] font-bold text-[#0D684D] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Manage Content</span>
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => navigate(`/courses/${c.slug || c.id}`)}
                        className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 cursor-pointer"
                        title="Preview Course"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/courses/edit/${c.id}`)}
                        className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 cursor-pointer"
                        title="Edit Course Details"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => handleDelete(c)}
                        className="p-1.5 rounded-lg hover:bg-rose-100 text-rose-600 cursor-pointer"
                        title="Delete Course"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
        /* COURSES TABLE */
        <div className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 px-4">Course</th>
                    <th className="py-3.5 px-3">Category</th>
                    <th className="py-3.5 px-3">Type</th>
                    <th className="py-3.5 px-3">Price</th>
                    <th className="py-3.5 px-3 text-center">Modules</th>
                    <th className="py-3.5 px-3 text-center">Lessons</th>
                    <th className="py-3.5 px-3 text-center">Enrolled</th>
                    <th className="py-3.5 px-3">Status</th>
                    <th className="py-3.5 px-3">Created</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredCourses.map((c) => {
                    const effectivePrice =
                      c.discountedPricePaise != null && c.discountedPricePaise > 0
                        ? c.discountedPricePaise
                        : c.originalPricePaise;
                    const createdLabel = c.createdAt
                      ? new Date(c.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                      : '—';

                    return (
                      <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3 min-w-[230px]">
                            {c.thumbnailUrl ? (
                              <img
                                src={mediaUrlWithToken(c.thumbnailUrl)}
                                alt={c.title}
                                className="w-12 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-12 h-9 rounded-lg bg-[#EBF7F2] border border-emerald-200 text-[#0D684D] flex items-center justify-center font-bold text-xs shrink-0">
                                {c.courseLanguage?.slice(0, 2).toUpperCase() || 'CX'}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 truncate max-w-[220px]">{c.title}</p>
                              <p className="text-[11px] text-slate-400 font-mono truncate max-w-[220px]">/{c.slug}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium text-[11px]">
                            {c.category || 'General'}
                          </span>
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                              c.courseType === 'PAID'
                                ? 'bg-violet-50 text-violet-700 border border-violet-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {c.courseType || 'FREE'}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                          {c.courseType === 'PAID' ? (
                            <div className="flex flex-col">
                              <span>{formatInrFromPaise(effectivePrice)}</span>
                              {c.discountedPricePaise > 0 && c.originalPricePaise > c.discountedPricePaise && (
                                <span className="text-[10px] text-slate-400 line-through">
                                  {formatInrFromPaise(c.originalPricePaise)}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-emerald-700">Free</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-center font-mono font-semibold text-slate-700">
                          {c.totalModules ?? 0}
                        </td>
                        <td className="py-3.5 px-3 text-center font-mono font-semibold text-slate-700">
                          {c.totalLessons ?? 0}
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          <Link
                            to={`/admin/courses/enrollments?courseId=${c.id}`}
                            className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#EBF7F2] hover:text-[#0D684D] font-mono font-semibold text-slate-800 transition-colors"
                            title="View enrollments for this course"
                          >
                            {c.enrolledCount ?? 0}
                          </Link>
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              c.status === 'PUBLISHED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : c.status === 'ARCHIVED'
                                  ? 'bg-slate-200 text-slate-700'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {c.status || (c.published ? 'PUBLISHED' : 'DRAFT')}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-[11px] text-slate-500 whitespace-nowrap">
                          {createdLabel}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => navigate(`/admin/courses/${c.id}/builder`)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#EBF7F2] border border-emerald-200 text-[#0D684D] hover:bg-emerald-100 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              title="Manage Modules, Topics, Videos & Quizzes"
                            >
                              <Layers className="w-3.5 h-3.5" />
                              <span>Content</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => navigate(`/courses/${c.slug || c.id}`)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                              title="View Course Preview"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => navigate(`/admin/courses/edit/${c.id}`)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                              title="Edit Course Details"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busyId === c.id}
                              onClick={() => handleDelete(c)}
                              className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Delete (only if 0 enrollments)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
        </div>
        )}
      </div>
    </AppLayout>
  );
};
