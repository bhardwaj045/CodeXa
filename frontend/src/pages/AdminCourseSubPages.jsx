import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { courseApi } from '../api/courseApi';
import {
  Tag,
  Plus,
  Trash2,
  Edit3,
  Layers,
  Users,
  IndianRupee,
  BarChart3,
  Award,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Clock
} from 'lucide-react';

const formatInr = (paise) => {
  const rs = Number(paise || 0) / 100;
  return `₹${rs.toLocaleString('en-IN', { minimumFractionDigits: rs % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
};

// =====================================================
// 1. CATEGORIES MANAGEMENT PAGE
// =====================================================
export const AdminCategoriesPage = () => {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');

  const load = async () => {
    try {
      setLoading(true);
      const res = await courseApi.getAdminCategories();
      setCategories(res.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const resetForm = () => {
    setEditing(null);
    setName('');
    setSlug('');
    setDescription('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      const payload = { name: name.trim(), slug: slug.trim() || undefined, description: description.trim() };
      if (editing) {
        await courseApi.updateCategory(editing.id, payload);
      } else {
        await courseApi.createCategory(payload);
      }
      resetForm();
      await load();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save category');
    }
  };

  const handleDelete = async (catId) => {
    if (!window.confirm('Delete this category?')) return;
    await courseApi.deleteCategory(catId);
    await load();
  };

  return (
    <AppLayout title="Course Categories">
      <div className="max-w-5xl mx-auto space-y-6 pb-12">
        <div className="bg-white rounded-2xl p-6 border border-slate-300 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Tag className="w-5 h-5 text-[#0D684D]" />
            <h2 className="text-lg font-bold text-slate-900">
              {editing ? `Edit Category: ${editing.name}` : 'Add Course Category'}
            </h2>
          </div>

          <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Category Name (e.g. Data Structures)"
              className="px-3.5 py-2.5 text-xs rounded-xl border border-slate-300"
            />
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="Slug (auto if blank)"
              className="px-3.5 py-2.5 text-xs font-mono rounded-xl border border-slate-300"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description"
              className="px-3.5 py-2.5 text-xs rounded-xl border border-slate-300"
            />
            <div className="md:col-span-3 flex justify-end gap-2">
              {editing && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{editing ? 'Update Category' : 'Add Category'}</span>
              </button>
            </div>
          </form>
        </div>

        <div className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">Loading categories...</div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Slug</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4 text-center">Courses</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {categories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-bold text-slate-900">{cat.name}</td>
                    <td className="py-3 px-4 font-mono text-slate-500">{cat.slug}</td>
                    <td className="py-3 px-4 text-slate-600">{cat.description || '—'}</td>
                    <td className="py-3 px-4 text-center font-mono font-bold text-[#0D684D]">{cat.courseCount}</td>
                    <td className="py-3 px-4 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(cat);
                          setName(cat.name);
                          setSlug(cat.slug);
                          setDescription(cat.description || '');
                        }}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(cat.id)}
                        className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AppLayout>
  );
};

// =====================================================
// 2. COURSE MODULES QUICK PICKER PAGE
// =====================================================
export const AdminCourseModulesEntryPage = () => {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    courseApi.getAdminCoursesDashboard()
      .then((res) => setCourses(res.data?.courses || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppLayout title="Course Modules & Content Builder">
      <div className="max-w-6xl mx-auto space-y-6 pb-12">
        <div className="bg-white rounded-2xl p-6 border border-slate-300 shadow-sm flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Select a Course to Manage Modules &amp; Lessons</h2>
            <p className="text-xs text-slate-500">
              Open the dynamic drag-and-drop builder for any course to configure modules, videos, PDFs, rich text, code blocks, problems, quizzes, and assignments.
            </p>
          </div>
          <Link
            to="/admin/courses/new"
            className="px-4 py-2 rounded-xl bg-[#0D684D] text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>New Course</span>
          </Link>
        </div>

        {loading ? (
          <div className="py-16 text-center text-xs text-slate-500">Loading courses...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {courses.map((c) => (
              <div key={c.id} className="bg-white rounded-2xl p-5 border border-slate-300 shadow-2xs flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#EBF7F2] text-[#0D684D] border border-emerald-200 text-[10px] font-bold uppercase">
                      {c.category || 'Course'}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500">{c.status}</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{c.title}</h3>
                  <p className="text-xs text-slate-500 line-clamp-2">{c.shortDescription || c.description}</p>
                  <div className="flex items-center gap-4 text-[11px] font-mono text-slate-600 pt-1">
                    <span>{c.totalModules} Modules</span>
                    <span>{c.totalLessons} Lessons</span>
                    <span>{c.enrolledCount} Enrolled</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/admin/courses/${c.id}/builder`)}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Layers className="w-4 h-4" />
                  <span>Open Course Builder</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
};

// =====================================================
// 3. ENROLLMENTS & STUDENT PROGRESS PAGE
// =====================================================
export const AdminEnrollmentsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCourseId = searchParams.get('courseId') || '';
  const [enrollments, setEnrollments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState(initialCourseId);
  const [loading, setLoading] = useState(true);

  const loadData = async (cid) => {
    try {
      setLoading(true);
      const [enrRes, dashRes] = await Promise.all([
        courseApi.getAdminEnrollments(cid || undefined),
        courseApi.getAdminCoursesDashboard(),
      ]);
      setEnrollments(enrRes.data || []);
      setCourses(dashRes.data?.courses || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(initialCourseId); }, [initialCourseId]);

  return (
    <AppLayout title="Student Enrollments & Progress">
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        <div className="bg-white rounded-2xl p-5 border border-slate-300 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to="/admin/courses"
              className="p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition-colors shrink-0"
              title="Back to All Courses"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <Users className="w-5 h-5 text-[#0D684D] shrink-0" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">Student Course Enrollments</h2>
              <p className="text-xs text-slate-500">Monitor free &amp; paid access, lesson progress, and issued completion certificates.</p>
            </div>
          </div>

          <select
            value={selectedCourseId}
            onChange={(e) => {
              const cid = e.target.value;
              setSelectedCourseId(cid);
              setSearchParams(cid ? { courseId: cid } : {});
              loadData(cid);
            }}
            className="px-3.5 py-2 text-xs rounded-xl border border-slate-300 bg-white font-semibold"
          >
            <option value="">All Courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>
        </div>

        <div className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">Loading enrollments...</div>
          ) : enrollments.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">No enrollments found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Course</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-3">Progress</th>
                    <th className="py-3 px-3">Certificate</th>
                    <th className="py-3 px-4">Enrolled At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {enrollments.map((enr) => (
                    <tr key={enr.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{enr.studentName}</p>
                        <p className="text-[11px] text-slate-500">{enr.studentEmail}</p>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800">{enr.courseTitle}</td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${enr.enrollmentType === 'PAID' ? 'bg-violet-50 text-violet-700' : 'bg-emerald-50 text-emerald-700'}`}>
                          {enr.enrollmentType}
                        </span>
                      </td>
                      <td className="py-3 px-3 min-w-[160px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                            <div className="h-full bg-[#0D684D] rounded-full" style={{ width: `${enr.progressPercent}%` }} />
                          </div>
                          <span className="font-mono font-bold text-slate-700 w-9 text-right">{enr.progressPercent}%</span>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-0.5">{enr.completedLessons} / {enr.totalLessons} lessons</p>
                      </td>
                      <td className="py-3 px-3">
                        {enr.completed ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-mono text-[10px] font-bold">
                            <Award className="w-3 h-3" />
                            <span>{enr.certificateNumber || 'Issued'}</span>
                          </span>
                        ) : (
                          <span className="text-slate-400">In progress</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[11px] text-slate-500">
                        {enr.enrolledAt ? new Date(enr.enrolledAt).toLocaleString('en-IN') : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
};

// =====================================================
// 4. ORDERS & PAYMENTS PAGE
// =====================================================
export const AdminPaymentsPage = () => {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    courseApi.getAdminPayments()
      .then((res) => setPayments(res.data || []))
      .finally(() => setLoading(false));
  }, []);

  const totalPaidPaise = payments
    .filter((p) => p.status === 'PAID')
    .reduce((acc, p) => acc + (p.amountPaise || 0), 0);

  return (
    <AppLayout title="Orders & Payments">
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        <div className="bg-white rounded-2xl p-6 border border-slate-300 shadow-sm flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              to="/admin/courses"
              className="p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition-colors shrink-0"
              title="Back to All Courses"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <IndianRupee className="w-5 h-5 text-[#0D684D] shrink-0" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">Razorpay Course Orders &amp; Payments</h2>
              <p className="text-xs text-slate-500">Verified INR transactions stored in paise with signature validation.</p>
            </div>
          </div>
          <div className="px-4 py-2 rounded-xl bg-[#EBF7F2] border border-emerald-200 text-right">
            <p className="text-[10px] font-bold text-[#0D684D] uppercase">Collected Revenue</p>
            <p className="text-lg font-extrabold text-[#0D684D]">{formatInr(totalPaidPaise)}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">Loading payment orders...</div>
          ) : payments.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">No payment orders recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-3 px-4">Order / Receipt</th>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Course</th>
                    <th className="py-3 px-3">Amount</th>
                    <th className="py-3 px-3">Payment ID</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <p className="font-mono font-bold text-slate-800">{p.razorpayOrderId || p.receipt}</p>
                        <p className="text-[10px] text-slate-400 font-mono">{p.receipt}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{p.studentName}</p>
                        <p className="text-[11px] text-slate-500">{p.studentEmail}</p>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800">{p.courseTitle}</td>
                      <td className="py-3 px-3 font-bold text-slate-900">{formatInr(p.amountPaise)}</td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-600">{p.razorpayPaymentId || '—'}</td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          p.status === 'PAID'
                            ? 'bg-emerald-100 text-emerald-800'
                            : p.status === 'PENDING'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                        }`}>
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[11px] text-slate-500">
                        {p.createdAt ? new Date(p.createdAt).toLocaleString('en-IN') : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
};

// =====================================================
// 5. COURSE ANALYTICS PAGE
// =====================================================
export const AdminCourseAnalyticsPage = () => {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    courseApi.getAdminCourseAnalytics()
      .then((res) => setAnalytics(res.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <AppLayout title="Course Analytics">
        <div className="py-16 text-center text-xs text-slate-500">Loading course analytics...</div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="Course Analytics">
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        <div className="flex items-center">
          <Link
            to="/admin/courses"
            className="inline-flex items-center gap-1.5 p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition-colors"
            title="Back to All Courses"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-300 shadow-2xs space-y-1">
            <p className="text-xs font-semibold text-slate-500">Total Courses</p>
            <p className="text-2xl font-extrabold text-slate-900">{analytics?.totalCourses ?? 0}</p>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-slate-300 shadow-2xs space-y-1">
            <p className="text-xs font-semibold text-slate-500">Total Enrollments</p>
            <p className="text-2xl font-extrabold text-[#0D684D]">{analytics?.totalEnrollments ?? 0}</p>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-slate-300 shadow-2xs space-y-1">
            <p className="text-xs font-semibold text-slate-500">Total Revenue</p>
            <p className="text-2xl font-extrabold text-emerald-700">{formatInr(analytics?.totalRevenuePaise ?? 0)}</p>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-slate-300 shadow-2xs space-y-1">
            <p className="text-xs font-semibold text-slate-500">Overall Completion Rate</p>
            <p className="text-2xl font-extrabold text-slate-900">{analytics?.overallCompletionRate ?? 0}%</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-slate-300 shadow-sm space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <BarChart3 className="w-5 h-5 text-[#0D684D]" />
              <h3 className="text-base font-bold text-slate-900">Per-Course Performance</h3>
            </div>
            <div className="space-y-4">
              {(analytics?.courseBreakdown || []).map((c) => {
                const pct = c.enrolledCount > 0 ? Math.round((c.completedCount * 100) / c.enrolledCount) : 0;
                return (
                  <div key={c.courseId} className="p-4 rounded-xl border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{c.courseTitle}</p>
                        <p className="text-[11px] text-slate-500">{c.courseType} • Avg Progress {c.avgProgressPercent}%</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-bold text-emerald-700">{formatInr(c.revenuePaise)}</p>
                        <p className="text-[11px] text-slate-500">{c.completedCount}/{c.enrolledCount} completed</p>
                      </div>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-[#0D684D] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-300 shadow-sm space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <Clock className="w-5 h-5 text-[#0D684D]" />
              <h3 className="text-base font-bold text-slate-900">Recent Learning Activity</h3>
            </div>
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {(analytics?.recentActivities || []).map((act) => (
                <div key={act.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800">{act.studentName}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#EBF7F2] text-[#0D684D]">
                      {act.actionType}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">{act.courseTitle} — {act.details}</p>
                  <p className="text-[10px] text-slate-400">
                    {act.createdAt ? new Date(act.createdAt).toLocaleString('en-IN') : ''}
                  </p>
                </div>
              ))}
              {(!analytics?.recentActivities || analytics.recentActivities.length === 0) && (
                <p className="text-xs text-slate-400 text-center py-6">No recent activity yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
};
