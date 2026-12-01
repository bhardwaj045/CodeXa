import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { courseApi } from '../api/courseApi';
import { AppLayout } from '../components/AppLayout';
import {
  BookOpen,
  Plus,
  Edit3,
  Trash2,
  X,
  Clock,
  CheckCircle2,
  Layers,
  Award
} from 'lucide-react';

const emptyLesson = () => ({ title: '', content: '', durationMinutes: 20 });

export const AdminCoursesPage = () => {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: 'Java',
    level: 'Beginner',
    description: '',
    durationLabel: '4 Hours',
    published: true,
    lessons: [emptyLesson()]
  });

  useEffect(() => {
    fetchCourses();
  }, []);

  const fetchCourses = async () => {
    try {
      setLoading(true);
      const res = await courseApi.getAllCourses();
      setCourses(res.data || []);
    } catch (err) {
      console.error('Failed to load courses', err);
    } finally {
      setLoading(false);
    }
  };

  const openCreateModal = () => {
    setEditingId(null);
    setForm({
      title: '',
      category: 'Java',
      level: 'Beginner',
      description: '',
      durationLabel: '4 Hours',
      published: true,
      lessons: [
        { title: 'Module 1: Introduction & Setup', content: '', durationMinutes: 20 },
        { title: 'Module 2: Core Concepts & Practice', content: '', durationMinutes: 30 }
      ]
    });
    setShowModal(true);
  };

  const openEditModal = async (courseSummary) => {
    try {
      const res = await courseApi.getCourseById(courseSummary.id);
      const c = res.data;
      setEditingId(c.id);
      setForm({
        title: c.title || '',
        category: c.category || 'Java',
        level: c.level || 'Beginner',
        description: c.description || '',
        durationLabel: c.durationLabel || '4 Hours',
        published: c.published !== false,
        lessons: (c.lessons && c.lessons.length > 0)
          ? c.lessons.map((l) => ({
              id: l.id,
              title: l.title || '',
              content: l.content || '',
              durationMinutes: l.durationMinutes || 20
            }))
          : [emptyLesson()]
      });
      setShowModal(true);
    } catch (err) {
      alert('Failed to load course details.');
    }
  };

  const handleDelete = async (course) => {
    if (!window.confirm(`Delete course "${course.title}"? This will also remove student lesson progress for this course.`)) {
      return;
    }
    try {
      await courseApi.deleteCourse(course.id);
      fetchCourses();
    } catch (err) {
      alert('Failed to delete course: ' + (err.response?.data?.message || err.message));
    }
  };

  const handleLessonChange = (idx, field, value) => {
    setForm((prev) => {
      const next = [...prev.lessons];
      next[idx] = { ...next[idx], [field]: value };
      return { ...prev, lessons: next };
    });
  };

  const addLessonRow = () => {
    setForm((prev) => ({
      ...prev,
      lessons: [...prev.lessons, emptyLesson()]
    }));
  };

  const removeLessonRow = (idx) => {
    setForm((prev) => ({
      ...prev,
      lessons: prev.lessons.length > 1 ? prev.lessons.filter((_, i) => i !== idx) : prev.lessons
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validLessons = form.lessons.filter((l) => l.title.trim() !== '');
    if (validLessons.length === 0) {
      alert('Please add at least one lesson module to the course.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        lessons: validLessons.map((l) => ({
          title: l.title.trim(),
          content: l.content || '',
          durationMinutes: parseInt(l.durationMinutes, 10) || 20
        }))
      };

      if (editingId) {
        await courseApi.updateCourse(editingId, payload);
      } else {
        await courseApi.createCourse(payload);
      }
      setShowModal(false);
      fetchCourses();
    } catch (err) {
      alert('Failed to save course: ' + (err.response?.data?.message || err.message));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppLayout title="Manage Courses">
      <div className="max-w-6xl mx-auto space-y-6 pb-12">
        {/* TOP HEADER */}
        <div className="bg-white rounded-2xl p-6 border border-slate-300 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EBF7F2] text-[#0D684D] text-[11px] font-bold border border-emerald-200 mb-2">
              <Award className="w-3.5 h-3.5" />
              <span>COURSE CERTIFICATION CATALOG</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">Manage Learning Courses (Java, Python, C++, etc.)</h2>
            <p className="text-xs text-slate-500 mt-1">
              Create structured courses with lessons. Students earn a verified Course Completion Certificate when they finish all modules in a course (independent of judge questions).
            </p>
          </div>

          <button
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Course</span>
          </button>
        </div>

        {/* COURSES GRID */}
        {loading ? (
          <div className="py-20 text-center text-slate-500 text-xs">Loading courses...</div>
        ) : courses.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 border border-slate-300 text-center space-y-3">
            <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="font-bold text-slate-800">No Courses Added Yet</h3>
            <p className="text-xs text-slate-500">Click "Add New Course" to publish Java, Python, or custom certification courses.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {courses.map((course) => (
              <div
                key={course.id}
                className="bg-white rounded-2xl p-6 border border-slate-300 shadow-sm flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-[#EBF7F2] text-[#0D684D] border border-emerald-200 uppercase">
                      {course.category}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      course.published
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                    }`}>
                      {course.published ? 'Published' : 'Draft'}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900">{course.title}</h3>
                  <p className="text-xs text-slate-500 line-clamp-3 leading-relaxed">
                    {course.description || 'Structured programming course with certification upon completion.'}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 font-medium pt-1">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5 text-[#0D684D]" />
                      <span>{course.totalLessons} Modules</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{course.durationLabel}</span>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px]">
                      {course.level}
                    </span>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 flex items-center gap-2">
                  <button
                    onClick={() => openEditModal(course)}
                    className="flex-1 py-2 px-3 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Course</span>
                  </button>
                  <button
                    onClick={() => handleDelete(course)}
                    className="p-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                    title="Delete Course"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* CREATE / EDIT COURSE MODAL */}
        {showModal && createPortal(
          <div className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] overflow-y-auto p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {editingId ? 'Edit Course' : 'Add New Certification Course'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Define the course details and modules. Students earn a certificate upon completing all modules.
                  </p>
                </div>
                <button
                  onClick={() => setShowModal(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-semibold text-slate-700">Course Title *</label>
                    <input
                      type="text"
                      required
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      placeholder="e.g., Java Programming Course, Python Masterclass, C++ Bootcamp..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#0D684D]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Language / Category</label>
                    <input
                      type="text"
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      placeholder="Java, Python, C++, Web Dev..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#0D684D]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Level</label>
                    <select
                      value={form.level}
                      onChange={(e) => setForm({ ...form, level: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#0D684D]"
                    >
                      <option value="Beginner">Beginner</option>
                      <option value="Intermediate">Intermediate</option>
                      <option value="Advanced">Advanced</option>
                      <option value="Beginner to Intermediate">Beginner to Intermediate</option>
                      <option value="All Levels">All Levels</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Estimated Duration</label>
                    <input
                      type="text"
                      value={form.durationLabel}
                      onChange={(e) => setForm({ ...form, durationLabel: e.target.value })}
                      placeholder="e.g., 5 Hours"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#0D684D]"
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-5">
                    <input
                      id="coursePublished"
                      type="checkbox"
                      checked={form.published}
                      onChange={(e) => setForm({ ...form, published: e.target.checked })}
                      className="w-4 h-4 accent-[#0D684D]"
                    />
                    <label htmlFor="coursePublished" className="font-semibold text-slate-700 cursor-pointer">
                      Publish course immediately to students
                    </label>
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-semibold text-slate-700">Course Description</label>
                    <textarea
                      rows={2}
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                      placeholder="Brief overview of what students will learn in this course..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#0D684D]"
                    />
                  </div>
                </div>

                {/* LESSONS / MODULES BUILDER */}
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">Course Modules / Lessons</h4>
                      <p className="text-[11px] text-slate-500">
                        Students complete all modules below to earn the Course Completion Certificate.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={addLessonRow}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EBF7F2] text-[#0D684D] border border-emerald-200 font-bold hover:bg-emerald-100 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Module</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    {form.lessons.map((lesson, idx) => (
                      <div key={idx} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-700">Module #{idx + 1}</span>
                          {form.lessons.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeLessonRow(idx)}
                              className="text-rose-600 hover:underline font-semibold cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                          <input
                            type="text"
                            required
                            value={lesson.title}
                            onChange={(e) => handleLessonChange(idx, 'title', e.target.value)}
                            placeholder="Module title (e.g., OOP & Inheritance in Java)"
                            className="sm:col-span-3 px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-[#0D684D]"
                          />
                          <input
                            type="number"
                            min={1}
                            value={lesson.durationMinutes}
                            onChange={(e) => handleLessonChange(idx, 'durationMinutes', e.target.value)}
                            placeholder="Mins"
                            className="px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-[#0D684D]"
                          />
                        </div>
                        <textarea
                          rows={2}
                          value={lesson.content}
                          onChange={(e) => handleLessonChange(idx, 'content', e.target.value)}
                          placeholder="Module notes, concepts, or code summary..."
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-[#0D684D]"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white font-bold shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : editingId ? 'Update Course' : 'Publish Course'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
      </div>
    </AppLayout>
  );
};
