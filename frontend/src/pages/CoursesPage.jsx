import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { courseApi } from '../api/courseApi';
import { AppLayout } from '../components/AppLayout';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Layers,
  Award,
  ArrowRight,
  X,
  Check
} from 'lucide-react';

export const CoursesPage = () => {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [busyId, setBusyId] = useState(null);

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

  const openCourse = async (course) => {
    try {
      setLoadingDetail(true);
      const res = await courseApi.getCourseById(course.id);
      setSelectedCourse(res.data);
    } catch (err) {
      alert('Failed to open course details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleMarkLessonComplete = async (courseId, lessonId) => {
    try {
      setBusyId(lessonId);
      const res = await courseApi.completeLesson(courseId, lessonId);
      setSelectedCourse(res.data);
      fetchCourses();
    } catch (err) {
      alert('Could not update lesson progress: ' + (err.response?.data?.message || err.message));
    } finally {
      setBusyId(null);
    }
  };

  const handleCompleteCourse = async (courseId) => {
    try {
      setBusyId('all');
      const res = await courseApi.completeCourse(courseId);
      setSelectedCourse(res.data);
      fetchCourses();
    } catch (err) {
      alert('Could not complete course: ' + (err.response?.data?.message || err.message));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppLayout title="Courses">
      <div className="max-w-6xl mx-auto space-y-6 pb-12">
        {/* TOP BANNER */}
        <div className="bg-white rounded-2xl p-6 border border-slate-300 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EBF7F2] text-[#0D684D] text-[11px] font-bold border border-emerald-200 mb-2">
              <BookOpen className="w-3.5 h-3.5" />
              <span>LEARNING COURSES</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">Complete Courses &amp; Earn Certificates</h2>
            <p className="text-xs text-slate-500 mt-1">
              Study any course added by administrators (Java, Python, and more). Complete all course modules to earn your verified Course Completion Certificate.
            </p>
          </div>

          <Link
            to="/certificates"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold shadow-sm transition-colors shrink-0"
          >
            <Award className="w-4 h-4" />
            <span>View My Certificates</span>
          </Link>
        </div>

        {/* COURSE CARDS */}
        {loading ? (
          <div className="py-20 text-center text-xs text-slate-500">Loading courses...</div>
        ) : courses.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 border border-slate-300 text-center space-y-2">
            <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="font-bold text-slate-800">No Courses Available Yet</h3>
            <p className="text-xs text-slate-500">Administrators have not published any courses yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {courses.map((course) => {
              const total = course.totalLessons || 0;
              const done = course.completedLessons || 0;
              const pct = total > 0 ? Math.round((done / total) * 100) : 0;

              return (
                <div
                  key={course.id}
                  className={`bg-white rounded-2xl p-6 border shadow-sm flex flex-col justify-between space-y-4 ${
                    course.completed ? 'border-emerald-300 ring-1 ring-emerald-100' : 'border-slate-300'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-[#EBF7F2] text-[#0D684D] border border-emerald-200 uppercase">
                        {course.category}
                      </span>
                      {course.completed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>Completed</span>
                        </span>
                      ) : (
                        <span className="text-[11px] font-mono text-slate-500">{pct}% done</span>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-slate-900">{course.title}</h3>
                    <p className="text-xs text-slate-500 line-clamp-3 leading-relaxed">
                      {course.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 font-medium">
                      <span className="inline-flex items-center gap-1">
                        <Layers className="w-3.5 h-3.5 text-[#0D684D]" />
                        <span>{done} / {total} Modules</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>{course.durationLabel}</span>
                      </span>
                    </div>

                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                      <div
                        className="h-full bg-[#0D684D] rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-200 flex items-center gap-2">
                    <button
                      onClick={() => openCourse(course)}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span>{course.completed ? 'Review Course' : 'Open Course Modules'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* COURSE SYLLABUS & COMPLETION MODAL */}
        {(selectedCourse || loadingDetail) && createPortal(
          <div className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] overflow-y-auto p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-5">
              {loadingDetail && !selectedCourse ? (
                <div className="py-16 text-center text-xs text-slate-500">Loading course modules...</div>
              ) : selectedCourse && (
                <>
                  <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-[#EBF7F2] text-[#0D684D] border border-emerald-200 uppercase">
                          {selectedCourse.category}
                        </span>
                        <span className="text-xs text-slate-500">{selectedCourse.level} • {selectedCourse.durationLabel}</span>
                      </div>
                      <h3 className="text-xl font-bold text-slate-900">{selectedCourse.title}</h3>
                      <p className="text-xs text-slate-500">{selectedCourse.description}</p>
                    </div>
                    <button
                      onClick={() => setSelectedCourse(null)}
                      className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Progress Summary */}
                  <div className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
                    selectedCourse.completed
                      ? 'bg-[#EBF7F2] border-emerald-300 text-[#0D684D]'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}>
                    <div className="text-xs font-semibold">
                      {selectedCourse.completed ? (
                        <span className="flex items-center gap-1.5 font-bold">
                          <Award className="w-4 h-4" />
                          <span>Course Completed! Your Certificate is now unlocked.</span>
                        </span>
                      ) : (
                        <span>
                          Completed {selectedCourse.completedLessons} of {selectedCourse.totalLessons} modules to unlock your Course Certificate.
                        </span>
                      )}
                    </div>

                    {selectedCourse.completed ? (
                      <Link
                        to="/certificates"
                        className="px-3.5 py-1.5 rounded-xl bg-[#0D684D] text-white text-xs font-bold hover:bg-[#0A543E]"
                      >
                        View Certificate &rarr;
                      </Link>
                    ) : (
                      <button
                        onClick={() => handleCompleteCourse(selectedCourse.id)}
                        disabled={busyId === 'all'}
                        className="px-3.5 py-1.5 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        {busyId === 'all' ? 'Completing...' : 'Mark Course Complete'}
                      </button>
                    )}
                  </div>

                  {/* Lessons List */}
                  <div className="space-y-3">
                    {(selectedCourse.lessons || []).map((lesson) => (
                      <div
                        key={lesson.id}
                        className={`p-4 rounded-2xl border transition-all ${
                          lesson.completed
                            ? 'bg-[#EBF7F2]/50 border-emerald-300'
                            : 'bg-white border-slate-200'
                        } space-y-2`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <h4 className="text-sm font-bold text-slate-900">{lesson.title}</h4>
                            <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                              {lesson.content || 'Complete this module to advance toward course certification.'}
                            </p>
                          </div>
                          <div className="shrink-0 flex flex-col items-end gap-2">
                            <span className="text-[11px] font-mono text-slate-500">{lesson.durationMinutes} min</span>
                            {lesson.completed ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                                <Check className="w-3.5 h-3.5" />
                                <span>Completed</span>
                              </span>
                            ) : (
                              <button
                                onClick={() => handleMarkLessonComplete(selectedCourse.id, lesson.id)}
                                disabled={busyId === lesson.id}
                                className="px-3 py-1.5 rounded-lg bg-[#0D684D] hover:bg-[#0A543E] text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                              >
                                {busyId === lesson.id ? 'Saving...' : 'Mark Complete'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>,
          document.body
        )}
      </div>
    </AppLayout>
  );
};
