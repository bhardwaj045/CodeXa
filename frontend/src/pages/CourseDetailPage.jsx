import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { courseApi, mediaUrlWithToken, loadRazorpayScript } from '../api/courseApi';
import { parseVideoSource } from '../utils/videoUrl';
import { useAuth } from '../context/AuthContext';
import {
  ArrowLeft,
  BookOpen,
  Clock,
  Layers,
  CheckCircle2,
  Lock,
  PlayCircle,
  Eye,
  Award,
  IndianRupee,
  ShieldCheck,
  UserCheck,
  X
} from 'lucide-react';

const formatInr = (paise) => {
  const rs = Number(paise || 0) / 100;
  return `₹${rs.toLocaleString('en-IN', { minimumFractionDigits: rs % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
};

export const CourseDetailPage = () => {
  const { slugOrId } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();

  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [previewLesson, setPreviewLesson] = useState(null);

  const loadCourse = async () => {
    try {
      setLoading(true);
      const res = await courseApi.getCourseBySlugOrId(slugOrId);
      setCourse(res.data);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Course not found');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadCourse(); }, [slugOrId]);

  const handleEnrollFree = async () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    try {
      setBusy(true);
      await courseApi.enrollFreeCourse(course.id);
      navigate(`/learning/${course.id}`);
    } catch (err) {
      alert(err.response?.data?.message || 'Enrollment failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRazorpayCheckout = async () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    try {
      setBusy(true);
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        alert('Razorpay Checkout SDK could not be loaded. Check your network connection.');
        return;
      }

      const orderRes = await courseApi.createCheckoutOrder(course.id);
      const order = orderRes.data;

      const options = {
        key: order.razorpayKeyId,
        amount: order.amountPaise,
        currency: order.currency || 'INR',
        name: 'CodeXa Academy',
        description: order.courseTitle,
        order_id: order.razorpayOrderId,
        prefill: {
          name: order.studentName || user?.name || '',
          email: order.studentEmail || user?.email || '',
        },
        theme: { color: '#0D684D' },
        handler: async (response) => {
          try {
            await courseApi.verifyPayment({
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            await loadCourse();
            navigate(`/learning/${course.id}`);
          } catch (err) {
            alert(err.response?.data?.message || 'Payment verification failed. Contact support if debited.');
          }
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (resp) => {
        alert(resp.error?.description || 'Payment was not completed.');
        loadCourse();
      });
      rzp.open();
    } catch (err) {
      alert(err.response?.data?.message || 'Unable to initiate payment checkout');
    } finally {
      setBusy(false);
    }
  };

  const openPreview = async (lesson) => {
    try {
      const res = await courseApi.getLessonDetail(lesson.id);
      setPreviewLesson(res.data);
    } catch (err) {
      alert(err.response?.data?.message || 'Preview requires enrollment');
    }
  };

  if (loading) {
    return (
      <AppLayout title="Course Details">
        <div className="py-20 text-center text-xs text-slate-500">Loading course details...</div>
      </AppLayout>
    );
  }

  if (error || !course) {
    return (
      <AppLayout title="Course Details">
        <div className="max-w-3xl mx-auto py-16 text-center space-y-3">
          <p className="text-sm font-bold text-rose-700">{error || 'Course not found'}</p>
          <Link to="/certificates" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D684D] text-white text-xs font-bold">
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Courses &amp; Certificates</span>
          </Link>
        </div>
      </AppLayout>
    );
  }

  const effectivePrice =
    course.discountedPricePaise != null && course.discountedPricePaise > 0
      ? course.discountedPricePaise
      : course.originalPricePaise;

  const renderPrimaryCta = () => {
    if (course.accessState === 'COMPLETED') {
      return (
        <div className="space-y-2">
          <Link
            to="/certificates"
            className="w-full py-3 px-4 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm"
          >
            <Award className="w-4 h-4" />
            <span>View Certificate</span>
          </Link>
          <button
            type="button"
            onClick={() => navigate(`/learning/${course.id}`)}
            className="w-full py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
          >
            Review Course Lessons
          </button>
        </div>
      );
    }
    if (course.accessState === 'ENROLLED' || course.enrolled) {
      return (
        <button
          type="button"
          onClick={() => navigate(`/learning/${course.id}`)}
          className="w-full py-3 px-4 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer"
        >
          <PlayCircle className="w-4 h-4" />
          <span>Continue Learning</span>
        </button>
      );
    }
    if (course.accessState === 'PAYMENT_PENDING') {
      return (
        <button
          type="button"
          disabled={busy}
          onClick={handleRazorpayCheckout}
          className="w-full py-3 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer"
        >
          <IndianRupee className="w-4 h-4" />
          <span>{busy ? 'Opening Checkout...' : 'Complete Payment'}</span>
        </button>
      );
    }
    if (course.courseType === 'PAID') {
      return (
        <button
          type="button"
          disabled={busy}
          onClick={handleRazorpayCheckout}
          className="w-full py-3 px-4 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer"
        >
          <IndianRupee className="w-4 h-4" />
          <span>{busy ? 'Starting Checkout...' : `Buy Now • ${formatInr(effectivePrice)}`}</span>
        </button>
      );
    }
    return (
      <button
        type="button"
        disabled={busy}
        onClick={handleEnrollFree}
        className="w-full py-3 px-4 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer"
      >
        <CheckCircle2 className="w-4 h-4" />
        <span>{busy ? 'Enrolling...' : 'Enroll for Free'}</span>
      </button>
    );
  };

  return (
    <AppLayout title={course.title}>
      <div className="max-w-6xl mx-auto space-y-6 pb-12">
        <Link
          to="/certificates"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Course Section &amp; Certificates</span>
        </Link>

        {/* HERO OVERVIEW + PRICING CARD */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2 bg-white rounded-2xl p-6 sm:p-8 border border-slate-300 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-lg bg-[#EBF7F2] text-[#0D684D] border border-emerald-200 text-[11px] font-bold uppercase">
                {course.category || 'Course'}
              </span>
              <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold">
                {course.level || 'Beginner'}
              </span>
              <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${course.courseType === 'PAID' ? 'bg-violet-50 text-violet-700 border border-violet-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}>
                {course.courseType || 'FREE'}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {course.title}
            </h1>
            {course.shortDescription && (
              <p className="text-sm font-medium text-slate-600">{course.shortDescription}</p>
            )}
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">
              {course.description}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200 text-xs">
              <div className="flex items-center gap-2 text-slate-700">
                <UserCheck className="w-4 h-4 text-[#0D684D]" />
                <span>{course.instructorName || 'CodeXa Academy'}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <Clock className="w-4 h-4 text-[#0D684D]" />
                <span>{course.durationLabel || 'Self-Paced'}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <Layers className="w-4 h-4 text-[#0D684D]" />
                <span>{course.totalModules} Modules</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <BookOpen className="w-4 h-4 text-[#0D684D]" />
                <span>{course.totalLessons} Lessons</span>
              </div>
            </div>
          </div>

          {/* RIGHT SIDE PURCHASE / ACCESS CARD */}
          <div className="bg-white rounded-2xl p-5 border border-slate-300 shadow-sm space-y-4">
            {course.thumbnailUrl ? (
              <img
                src={mediaUrlWithToken(course.thumbnailUrl)}
                alt={course.title}
                className="w-full h-44 object-cover rounded-xl border border-slate-200"
              />
            ) : (
              <div className="w-full h-40 rounded-xl bg-gradient-to-br from-[#0D684D] to-emerald-700 text-white flex flex-col items-center justify-center gap-1 p-4 text-center">
                <BookOpen className="w-8 h-8 opacity-90" />
                <span className="text-sm font-bold">{course.courseLanguage || course.title}</span>
              </div>
            )}

            <div className="flex items-baseline justify-between">
              {course.courseType === 'PAID' ? (
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-slate-900">{formatInr(effectivePrice)}</span>
                  {course.discountedPricePaise > 0 && course.originalPricePaise > course.discountedPricePaise && (
                    <span className="text-sm text-slate-400 line-through">{formatInr(course.originalPricePaise)}</span>
                  )}
                </div>
              ) : (
                <span className="text-2xl font-extrabold text-[#0D684D]">FREE</span>
              )}
              <span className="text-[11px] font-semibold text-slate-500">INR • Lifetime Access</span>
            </div>

            {renderPrimaryCta()}

            <div className="pt-3 border-t border-slate-200 space-y-2 text-[11px] text-slate-600">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0D684D]" />
                <span>Verified Completion Certificate saved in Stored Certificates</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#0D684D]" />
                <span>Video lectures, downloadable notes, quizzes &amp; assignments</span>
              </div>
            </div>
          </div>
        </div>

        {/* LEARNING OUTCOMES & PREREQUISITES */}
        {(() => {
          const toLines = (v) => Array.isArray(v) ? v : String(v || '').split('\n').map((s) => s.trim()).filter(Boolean);
          const outcomes = toLines(course.whatStudentsWillLearn).length
            ? toLines(course.whatStudentsWillLearn)
            : toLines(course.learningObjectives);
          const prereqs = toLines(course.prerequisites);
          if (outcomes.length === 0 && prereqs.length === 0) return null;
          return (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl p-6 border border-slate-300 shadow-sm space-y-3">
                <h2 className="text-base font-bold text-slate-900">What You Will Learn</h2>
                <ul className="space-y-2 text-xs text-slate-700">
                  {outcomes.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#0D684D] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-white rounded-2xl p-6 border border-slate-300 shadow-sm space-y-3">
                <h2 className="text-base font-bold text-slate-900">Prerequisites &amp; Objectives</h2>
                <ul className="space-y-2 text-xs text-slate-700">
                  {prereqs.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Layers className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                  {prereqs.length === 0 && (
                    <li className="text-slate-500">Beginner friendly — basic familiarity with programming concepts.</li>
                  )}
                </ul>
              </div>
            </div>
          );
        })()}

        {/* CURRICULUM SECTION */}
        <div className="bg-white rounded-2xl p-6 border border-slate-300 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Course Curriculum</h2>
              <p className="text-xs text-slate-500">
                {course.totalModules} modules • {course.totalLessons} lessons
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {(course.modules || []).map((mod, mIdx) => (
              <div key={mod.id} className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="bg-slate-50 px-4 py-3 flex items-center justify-between border-b border-slate-200">
                  <div>
                    <p className="text-xs font-bold text-slate-900">Module {mIdx + 1}: {mod.title}</p>
                    {mod.description && <p className="text-[11px] text-slate-500">{mod.description}</p>}
                  </div>
                  <span className="text-[11px] font-mono text-slate-500">{(mod.lessons || []).length} lessons</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {(mod.lessons || []).map((les) => (
                    <div key={les.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {!les.locked ? (
                          <PlayCircle className="w-4 h-4 text-[#0D684D] shrink-0" />
                        ) : (
                          <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 truncate">{les.title}</p>
                          {les.shortDescription && (
                            <p className="text-[11px] text-slate-500 truncate">{les.shortDescription}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-mono text-slate-400">{les.durationMinutes} min</span>
                        {(les.preview ?? les.isPreview) && (
                          <button
                            type="button"
                            onClick={() => openPreview(les)}
                            className="px-2.5 py-1 rounded-lg bg-[#EBF7F2] text-[#0D684D] border border-emerald-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Preview</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* PREVIEW LESSON MODAL */}
      {previewLesson && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 space-y-4 max-h-[88vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-sky-100 text-sky-700">Free Preview</span>
                <h3 className="text-lg font-bold text-slate-900 mt-1">{previewLesson.title}</h3>
              </div>
              <button type="button" onClick={() => setPreviewLesson(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            {(previewLesson.contentBlocks || []).map((b) => (
              <div key={b.id} className="space-y-2 border-b border-slate-100 pb-4 last:border-b-0">
                {b.title && <h4 className="text-sm font-bold text-slate-800">{b.title}</h4>}
                {b.blockType === 'VIDEO' && b.videoUrl && (() => {
                  const parsed = parseVideoSource(b.videoUrl, mediaUrlWithToken);
                  if (parsed.kind === 'YOUTUBE' || parsed.kind === 'IFRAME') {
                    return <iframe title={b.title || 'Preview'} src={parsed.embedUrl} allowFullScreen className="w-full h-80 rounded-xl bg-black border-0" />;
                  }
                  return <video controls className="w-full rounded-xl bg-black max-h-80" src={parsed.src} />;
                })()}
                {b.blockType === 'TEXT' && (
                  <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">{b.contentText}</p>
                )}
                {b.blockType === 'CODE' && (
                  <pre className="p-3 rounded-xl bg-slate-900 text-emerald-300 text-xs font-mono overflow-x-auto">{b.codeSnippet}</pre>
                )}
              </div>
            ))}

            {(!previewLesson.contentBlocks || previewLesson.contentBlocks.length === 0) && (
              <p className="text-xs text-slate-600 whitespace-pre-line">{previewLesson.content}</p>
            )}
          </div>
        </div>
      )}
    </AppLayout>
  );
};
