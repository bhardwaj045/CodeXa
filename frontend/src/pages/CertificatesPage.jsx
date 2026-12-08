import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { dashboardApi } from '../api/dashboardApi';
import { courseApi, mediaUrlWithToken, loadRazorpayScript } from '../api/courseApi';
import { useAuth } from '../context/AuthContext';
import { AppLayout } from '../components/AppLayout';
import {
  Award,
  CheckCircle2,
  Lock,
  Download,
  Printer,
  Eye,
  X,
  Trophy,
  BookOpen,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Check,
  Layers,
  Clock,
  IndianRupee,
  PlayCircle,
  Search
} from 'lucide-react';

// Render high-resolution certificate onto Canvas and download as PNG
const downloadCertificatePng = (cert, recipientName) => {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 1100;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 1600, 1100);
  bgGrad.addColorStop(0, '#FFFFFF');
  bgGrad.addColorStop(1, '#F3FBF7');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1600, 1100);

  // Outer emerald frame
  ctx.strokeStyle = '#0D684D';
  ctx.lineWidth = 18;
  ctx.strokeRect(36, 36, 1528, 1028);

  // Inner gold accent frame
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 4;
  ctx.strokeRect(62, 62, 1476, 976);

  // Subtle corner ornaments
  ctx.fillStyle = '#0D684D';
  [[62, 62], [1538, 62], [62, 1038], [1538, 1038]].forEach(([cx, cy]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fill();
  });

  // Top Brand Badge
  ctx.fillStyle = '#0D684D';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('</CodeXa>  CODING & ALGORITHM ACADEMY', 800, 165);

  // Category Pill
  ctx.fillStyle = '#EBF7F2';
  ctx.fillRect(620, 200, 360, 44);
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 2;
  ctx.strokeRect(620, 200, 360, 44);
  ctx.fillStyle = '#0D684D';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText((cert.badgeLabel || 'ACHIEVEMENT').toUpperCase(), 800, 229);

  // Main Certificate Heading
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 68px Georgia, serif';
  ctx.fillText('CERTIFICATE OF ACHIEVEMENT', 800, 335);

  // Subtitle
  ctx.fillStyle = '#475569';
  ctx.font = 'italic 28px Georgia, serif';
  ctx.fillText('This prestigious certificate is proudly presented to', 800, 415);

  // Recipient Name
  ctx.fillStyle = '#0D684D';
  ctx.font = 'bold 74px Georgia, serif';
  ctx.fillText(recipientName || 'CodeXa Student', 800, 520);

  // Divider line under name
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(380, 550);
  ctx.lineTo(1220, 550);
  ctx.stroke();

  // Achievement Title
  ctx.fillStyle = '#1E293B';
  ctx.font = 'bold 36px sans-serif';
  ctx.fillText(cert.title, 800, 625);

  // Description (word wrapped)
  ctx.fillStyle = '#475569';
  ctx.font = '24px sans-serif';
  const words = (cert.description || '').split(' ');
  let line = '';
  let y = 685;
  for (let i = 0; i < words.length; i++) {
    const testLine = line + words[i] + ' ';
    if (ctx.measureText(testLine).width > 1100 && i > 0) {
      ctx.fillText(line.trim(), 800, y);
      line = words[i] + ' ';
      y += 38;
    } else {
      line = testLine;
    }
  }
  if (line.trim()) ctx.fillText(line.trim(), 800, y);

  // Gold Seal Circle
  ctx.beginPath();
  ctx.arc(800, 860, 66, 0, Math.PI * 2);
  ctx.fillStyle = '#FEF3C7';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#D97706';
  ctx.stroke();
  ctx.fillStyle = '#B45309';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('VERIFIED', 800, 855);
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('CODEXA', 800, 882);

  // Footer Metadata (Left: Date, Right: Signature)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(cert.unlockedDate || new Date().toISOString().split('T')[0], 170, 910);
  ctx.strokeStyle = '#94A3B8';
  ctx.beginPath();
  ctx.moveTo(170, 926);
  ctx.lineTo(470, 926);
  ctx.stroke();
  ctx.fillStyle = '#64748B';
  ctx.font = '18px sans-serif';
  ctx.fillText('Date Awarded', 170, 956);
  ctx.fillText(`Certificate ID: ${cert.id}`, 170, 988);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0D684D';
  ctx.font = 'italic bold 30px Georgia, serif';
  ctx.fillText('CodeXa Academic Board', 1430, 910);
  ctx.beginPath();
  ctx.moveTo(1130, 926);
  ctx.lineTo(1430, 926);
  ctx.stroke();
  ctx.fillStyle = '#64748B';
  ctx.font = '18px sans-serif';
  ctx.fillText('Authorized Platform Signature', 1430, 956);

  const link = document.createElement('a');
  link.download = `CodeXa-${(cert.badgeLabel || 'Certificate').replace(/\s+/g, '-')}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
};

const printCertificate = (cert, recipientName) => {
  const win = window.open('', '_blank', 'width=1050,height=760');
  if (!win) {
    window.print();
    return;
  }
  const dateLabel = cert.unlockedDate || new Date().toISOString().split('T')[0];
  win.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>${cert.title} - ${recipientName}</title>
        <style>
          body { margin: 0; padding: 32px; font-family: Georgia, serif; background: #f8fafc; display: flex; justify-content: center; }
          .cert { width: 920px; padding: 48px; background: #fff; border: 12px solid #0D684D; outline: 3px solid #D97706; outline-offset: -24px; text-align: center; box-sizing: border-box; }
          .brand { color: #0D684D; font-size: 20px; font-weight: bold; letter-spacing: 2px; }
          .pill { display: inline-block; margin-top: 14px; padding: 6px 18px; background: #EBF7F2; color: #0D684D; border: 1px solid #10B981; font-family: sans-serif; font-size: 12px; font-weight: bold; letter-spacing: 1px; }
          h1 { font-size: 38px; color: #0f172a; margin: 24px 0 12px; }
          .sub { font-style: italic; color: #475569; font-size: 18px; }
          .name { font-size: 44px; color: #0D684D; font-weight: bold; margin: 18px auto 10px; border-bottom: 2px solid #cbd5e1; display: inline-block; padding: 0 36px 8px; }
          .title { font-family: sans-serif; font-size: 22px; font-weight: bold; color: #1e293b; margin-top: 18px; }
          .desc { font-family: sans-serif; font-size: 15px; color: #475569; max-width: 660px; margin: 10px auto 34px; line-height: 1.5; }
          .footer { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 40px; padding-top: 16px; }
          .col { width: 240px; font-family: sans-serif; font-size: 12px; color: #64748b; }
          .line { border-top: 1px solid #94a3b8; padding-top: 6px; margin-top: 6px; }
          .val { font-size: 15px; font-weight: bold; color: #0f172a; }
          .seal { width: 84px; height: 84px; border-radius: 50%; background: #fef3c7; border: 3px solid #d97706; display: flex; flex-direction: column; justify-content: center; font-family: sans-serif; font-size: 11px; font-weight: bold; color: #b45309; }
          @media print { body { background: #fff; padding: 0; } .cert { box-shadow: none; } }
        </style>
      </head>
      <body>
        <div class="cert">
          <div class="brand">&lt;/CodeXa&gt; CODING &amp; ALGORITHM ACADEMY</div>
          <div class="pill">${(cert.badgeLabel || 'ACHIEVEMENT').toUpperCase()}</div>
          <h1>CERTIFICATE OF ACHIEVEMENT</h1>
          <div class="sub">This certificate is proudly presented to</div>
          <div class="name">${recipientName}</div>
          <div class="title">${cert.title}</div>
          <div class="desc">${cert.description}</div>
          <div class="footer">
            <div class="col" style="text-align:left">
              <div class="val">${dateLabel}</div>
              <div class="line">Date Awarded • ID: ${cert.id}</div>
            </div>
            <div class="seal">VERIFIED<br/>CODEXA</div>
            <div class="col" style="text-align:right">
              <div class="val" style="color:#0D684D; font-family:Georgia,serif; font-style:italic">CodeXa Academic Board</div>
              <div class="line">Authorized Platform Signature</div>
            </div>
          </div>
        </div>
        <script>window.onload = () => { window.print(); };</script>
      </body>
    </html>
  `);
  win.document.close();
};

export const CertificatesPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCert, setSelectedCert] = useState(null);
  const [showStoredModal, setShowStoredModal] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [loadingCourse, setLoadingCourse] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [courseSearch, setCourseSearch] = useState('');

  const loadDashboard = async () => {
    try {
      const [dashRes, coursesRes] = await Promise.all([
        dashboardApi.getStudentDashboard(),
        courseApi.getAllCourses(),
      ]);
      setData(dashRes.data);
      setCourses(coursesRes.data || []);
    } catch (err) {
      console.error('Failed to load certificates & courses', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const formatInr = (paise) => {
    const rs = Number(paise || 0) / 100;
    return `₹${rs.toLocaleString('en-IN', { minimumFractionDigits: rs % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
  };

  const handleEnrollFree = async (course) => {
    try {
      setBusyId(`enroll-${course.id}`);
      await courseApi.enrollFreeCourse(course.id);
      navigate(`/learning/${course.id}`);
    } catch (err) {
      alert(err.response?.data?.message || 'Could not enroll in free course');
    } finally {
      setBusyId(null);
    }
  };

  const handleBuyCourse = async (course) => {
    try {
      setBusyId(`buy-${course.id}`);
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        alert('Razorpay Checkout SDK could not be loaded.');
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
            await loadDashboard();
            navigate(`/learning/${course.id}`);
          } catch (err) {
            alert(err.response?.data?.message || 'Payment verification failed');
          }
        },
      };
      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', () => loadDashboard());
      rzp.open();
    } catch (err) {
      alert(err.response?.data?.message || 'Unable to start Razorpay checkout');
    } finally {
      setBusyId(null);
    }
  };

  const openStoredCourseCert = (course) => {
    const existing = (data?.certificates || []).find((c) => c.courseId === course.id);
    if (existing) {
      setSelectedCert(existing);
    } else {
      setSelectedCert({
        id: course.certificateNumber || `CX-CERT-${course.id}`,
        courseId: course.id,
        category: 'COURSE',
        badgeLabel: `${course.category || 'Course'} Certificate`,
        title: course.title,
        description: `Awarded for completing all required lessons, quizzes, and assessments in ${course.title}.`,
        earnedDate: course.completedDate,
        unlocked: true,
      });
    }
  };

  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      if (courseFilter === 'FREE' && c.courseType !== 'FREE') return false;
      if (courseFilter === 'PAID' && c.courseType !== 'PAID') return false;
      if (courseFilter === 'ENROLLED' && !c.enrolled && !c.completed) return false;
      if (courseSearch.trim()) {
        const q = courseSearch.toLowerCase();
        if (
          !(c.title || '').toLowerCase().includes(q) &&
          !(c.category || '').toLowerCase().includes(q) &&
          !(c.shortDescription || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [courses, courseFilter, courseSearch]);

  const openCourseModal = async (cert) => {
    const cId = cert.courseId || Number((cert.id || '').split('-')[2]);
    if (!cId) return;
    try {
      setLoadingCourse(true);
      const res = await courseApi.getCourseById(cId);
      setSelectedCourse(res.data);
    } catch (err) {
      alert('Failed to open course modules: ' + (err.response?.data?.message || err.message));
    } finally {
      setLoadingCourse(false);
    }
  };

  const handleMarkLessonComplete = async (courseId, lessonId) => {
    try {
      setBusyId(lessonId);
      const res = await courseApi.completeLesson(courseId, lessonId);
      setSelectedCourse(res.data);
      loadDashboard();
    } catch (err) {
      alert('Could not update module progress: ' + (err.response?.data?.message || err.message));
    } finally {
      setBusyId(null);
    }
  };

  const handleCompleteCourse = async (courseId) => {
    try {
      setBusyId('all');
      const res = await courseApi.completeCourse(courseId);
      setSelectedCourse(res.data);
      loadDashboard();
    } catch (err) {
      alert('Could not complete course: ' + (err.response?.data?.message || err.message));
    } finally {
      setBusyId(null);
    }
  };

  const solvedCount = data?.problemsSolved ?? 0;
  const recipientName = data?.name || user?.name || 'CodeXa Student';
  const certificates = data?.certificates || [];

  const milestoneCerts = certificates.filter((c) => c.category === 'MILESTONE');
  const courseCerts = certificates.filter((c) => c.category === 'COURSE');

  const earnedCount = certificates.filter((c) => c.unlocked).length;
  const nextMilestone = milestoneCerts.find((c) => !c.unlocked);

  if (loading) {
    return (
      <AppLayout title="Certificates & Milestones">
        <div className="flex flex-col items-center justify-center py-24 space-y-3">
          <div className="w-9 h-9 border-3 border-[#0D684D] border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-medium text-slate-500">Loading your milestones and certificates...</p>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="Certificates & Milestones">
      <div className="max-w-6xl mx-auto space-y-6 pb-12">
        {/* HERO MILESTONE JOURNEY CARD */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-300 shadow-sm space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EBF7F2] text-[#0D684D] border border-emerald-200 text-xs font-bold">
                <Award className="w-3.5 h-3.5" />
                <span>ACHIEVEMENT &amp; CERTIFICATION TRACK</span>
              </div>
              <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                Your Milestones &amp; Earned Certificates
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                {nextMilestone
                  ? `Solve ${nextMilestone.targetCount - solvedCount} more unique problem${nextMilestone.targetCount - solvedCount === 1 ? '' : 's'} to unlock ${nextMilestone.badgeLabel} (${nextMilestone.targetCount} Questions).`
                  : 'Congratulations! You have unlocked all available problem-solving milestones!'}
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setShowStoredModal(true)}
                className="px-5 py-3 rounded-2xl bg-[#EBF7F2] hover:bg-emerald-100/80 border border-emerald-200 hover:border-emerald-400 text-center min-w-[140px] transition-all cursor-pointer group shadow-2xs"
                title="Click to view all stored certificates"
              >
                <p className="text-[11px] font-semibold text-[#0D684D]">Stored Certificates</p>
                <p className="text-2xl font-extrabold text-[#0D684D] mt-0.5">{earnedCount}</p>
                <p className="text-[10px] font-bold text-[#0D684D]/80 group-hover:underline mt-0.5 flex items-center justify-center gap-1">
                  <Eye className="w-3 h-3" />
                  <span>View Stored</span>
                </p>
              </button>
            </div>
          </div>
        </div>

        {/* SECTION 1: CURRENT MILESTONE TO COMPLETE (ONLY NEXT UNCOMPLETED MILESTONE) */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-500" />
                <span>Next Milestone to Complete</span>
              </h3>
            </div>
          </div>

          {nextMilestone ? (() => {
            const pct = Math.min(100, Math.round((nextMilestone.currentCount / Math.max(1, nextMilestone.targetCount)) * 100));
            return (
              <div className="rounded-2xl p-6 border border-slate-300 bg-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2.5 flex-1">
                  <div className="flex items-center gap-2.5">
                    <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200">
                      {nextMilestone.badgeLabel}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                      <Lock className="w-3.5 h-3.5 text-slate-400" />
                      <span>In Progress</span>
                    </span>
                  </div>

                  <h4 className="text-base font-bold text-slate-900">{nextMilestone.title}</h4>
                  <p className="text-xs text-slate-500">{nextMilestone.description}</p>

                  <div className="space-y-1.5 pt-1 max-w-xl">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-slate-500">Progress</span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                      <div
                        className="h-full rounded-full bg-amber-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <Link
                  to="/problems"
                  className="px-5 py-3 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors shrink-0 shadow-xs"
                >
                  <span>Solve {nextMilestone.targetCount - nextMilestone.currentCount} More to Complete</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            );
          })() : (
            <div className="rounded-2xl p-6 border border-emerald-300 bg-[#EBF7F2]/70 text-[#0D684D] flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 shrink-0" />
              <div className="text-xs sm:text-sm font-bold">
                Congratulations! You have completed all available Question-Solving Milestones!
              </div>
            </div>
          )}
        </div>

        {/* SECTION 2: COURSE SECTION & COMPLETION CERTIFICATES (DYNAMIC DISCOVERY & ENROLLMENT) */}
        <div className="space-y-4 pt-2">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#0D684D]" />
                <span>Course Section &amp; Completion Certificates</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Discover published free and paid courses. Enroll, study video lectures, notes &amp; quizzes, and earn verified certificates stored above.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={courseSearch}
                  onChange={(e) => setCourseSearch(e.target.value)}
                  placeholder="Search courses..."
                  className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#0D684D]/30"
                />
              </div>
              <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-xl p-1 text-[11px] font-semibold">
                {['ALL', 'FREE', 'PAID', 'ENROLLED'].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setCourseFilter(tab)}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                      courseFilter === tab ? 'bg-[#0D684D] text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tab === 'ALL' ? 'All' : tab === 'ENROLLED' ? 'My Enrolled' : tab}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredCourses.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 border border-slate-300 text-center space-y-2">
              <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-800">No Matching Courses Found</p>
              <p className="text-xs text-slate-500">Published courses added by Admin appear here dynamically.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredCourses.map((course) => {
                const pct = course.progressPercent ?? 0;
                const effectivePrice =
                  course.discountedPricePaise != null && course.discountedPricePaise > 0
                    ? course.discountedPricePaise
                    : course.originalPricePaise;
                const isPaid = course.courseType === 'PAID';

                return (
                  <div
                    key={course.id}
                    className={`rounded-2xl border shadow-sm flex flex-col justify-between overflow-hidden bg-white transition-shadow hover:shadow-md ${
                      course.completed ? 'border-emerald-300 ring-1 ring-emerald-100' : 'border-slate-300'
                    }`}
                  >
                    <div>
                      {/* Thumbnail */}
                      {course.thumbnailUrl ? (
                        <div className="relative h-36 bg-slate-100 border-b border-slate-200 overflow-hidden">
                          <img
                            src={mediaUrlWithToken(course.thumbnailUrl)}
                            alt={course.title}
                            className="w-full h-full object-cover"
                          />
                          <span className={`absolute top-3 right-3 px-2.5 py-0.5 rounded-lg text-[10px] font-bold shadow-xs ${
                            isPaid ? 'bg-violet-600 text-white' : 'bg-[#0D684D] text-white'
                          }`}>
                            {isPaid ? formatInr(effectivePrice) : 'FREE'}
                          </span>
                        </div>
                      ) : (
                        <div className="relative h-28 bg-gradient-to-br from-[#0D684D] to-emerald-700 p-4 flex items-end justify-between text-white">
                          <span className="text-xs font-bold uppercase tracking-wider opacity-90">
                            {course.courseLanguage || course.category}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold ${
                            isPaid ? 'bg-white text-violet-700' : 'bg-white/20 text-white border border-white/30'
                          }`}>
                            {isPaid ? formatInr(effectivePrice) : 'FREE'}
                          </span>
                        </div>
                      )}

                      <div className="p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-[#EBF7F2] text-[#0D684D] border border-emerald-200 text-[10px] font-bold uppercase">
                              {course.category || 'Programming'}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                              {course.level || 'Beginner'}
                            </span>
                          </div>
                          {course.completed && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Completed</span>
                            </span>
                          )}
                        </div>

                        <div>
                          <h4 className="text-sm font-bold text-slate-900 line-clamp-1">{course.title}</h4>
                          <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">
                            {course.shortDescription || course.description}
                          </p>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                          <span className="inline-flex items-center gap-1">
                            <Layers className="w-3.5 h-3.5 text-[#0D684D]" />
                            {course.totalModules || 0} Modules • {course.totalLessons || 0} Lessons
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-[#0D684D]" />
                            {course.durationLabel || 'Self-Paced'}
                          </span>
                        </div>

                        {isPaid && !course.enrolled && !course.completed && (
                          <div className="flex items-baseline gap-2 pt-0.5">
                            <span className="text-base font-extrabold text-slate-900">{formatInr(effectivePrice)}</span>
                            {course.discountedPricePaise > 0 && course.originalPricePaise > course.discountedPricePaise && (
                              <span className="text-xs text-slate-400 line-through">{formatInr(course.originalPricePaise)}</span>
                            )}
                          </div>
                        )}

                        {(course.enrolled || course.completed) && (
                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                              <span>Course Progress</span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                              <div className="h-full bg-[#0D684D] rounded-full transition-all" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="px-5 pb-5 pt-3 border-t border-slate-100 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/courses/${course.slug || course.id}`)}
                        className="px-3 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        View Course
                      </button>

                      {course.accessState === 'COMPLETED' ? (
                        <button
                          type="button"
                          onClick={() => openStoredCourseCert(course)}
                          className="flex-1 py-2 px-3 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Award className="w-3.5 h-3.5" />
                          <span>View Certificate</span>
                        </button>
                      ) : course.accessState === 'ENROLLED' || course.enrolled ? (
                        <button
                          type="button"
                          onClick={() => navigate(`/learning/${course.id}`)}
                          className="flex-1 py-2 px-3 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <PlayCircle className="w-3.5 h-3.5" />
                          <span>Continue Learning</span>
                        </button>
                      ) : course.accessState === 'PAYMENT_PENDING' ? (
                        <button
                          type="button"
                          disabled={busyId === `buy-${course.id}`}
                          onClick={() => handleBuyCourse(course)}
                          className="flex-1 py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <IndianRupee className="w-3.5 h-3.5" />
                          <span>{busyId === `buy-${course.id}` ? 'Opening...' : 'Complete Payment'}</span>
                        </button>
                      ) : course.courseType === 'PAID' ? (
                        <button
                          type="button"
                          disabled={busyId === `buy-${course.id}`}
                          onClick={() => handleBuyCourse(course)}
                          className="flex-1 py-2 px-3 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <IndianRupee className="w-3.5 h-3.5" />
                          <span>{busyId === `buy-${course.id}` ? 'Starting...' : 'Buy Now'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === `enroll-${course.id}`}
                          onClick={() => handleEnrollFree(course)}
                          className="flex-1 py-2 px-3 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                          <span>{busyId === `enroll-${course.id}` ? 'Enrolling...' : 'Enroll for Free'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* CERTIFICATE PREVIEW MODAL */}
        {selectedCert && createPortal(
          <div className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-4xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-6 max-h-[95vh] overflow-y-auto">
              {/* Top Modal Toolbar */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <ShieldCheck className="w-5 h-5 text-[#0D684D]" />
                  <span>Verified CodeXa Certificate</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => downloadCertificatePng(selectedCert, recipientName)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PNG</span>
                  </button>
                  <button
                    onClick={() => printCertificate(selectedCert, recipientName)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print / PDF</span>
                  </button>
                  <button
                    onClick={() => setSelectedCert(null)}
                    className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Rendered Official Certificate Card */}
              <div className="relative bg-gradient-to-br from-white via-[#F8FCFA] to-[#ECF8F2] border-[10px] border-[#0D684D] p-8 sm:p-12 text-center shadow-inner">
                <div className="border-2 border-amber-500/70 p-6 sm:p-10 space-y-5">
                  <p className="text-sm sm:text-base font-serif font-bold tracking-[0.2em] text-[#0D684D] uppercase">
                    &lt;/CodeXa&gt; Coding &amp; Algorithm Academy
                  </p>

                  <div>
                    <span className="inline-block px-4 py-1 rounded-full bg-[#EBF7F2] border border-emerald-400 text-[#0D684D] text-xs font-bold uppercase tracking-widest">
                      {selectedCert.badgeLabel}
                    </span>
                  </div>

                  <h2 className="text-2xl sm:text-4xl font-serif font-extrabold text-slate-900 tracking-wide">
                    CERTIFICATE OF ACHIEVEMENT
                  </h2>

                  <p className="text-sm sm:text-base italic font-serif text-slate-500">
                    This certificate is proudly presented to
                  </p>

                  <div className="py-1">
                    <p className="text-3xl sm:text-5xl font-serif font-bold text-[#0D684D] border-b-2 border-slate-300 inline-block px-8 pb-2">
                      {recipientName}
                    </p>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <h3 className="text-lg sm:text-xl font-bold text-slate-900">
                      {selectedCert.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
                      {selectedCert.description}
                    </p>
                  </div>

                  <div className="pt-8 grid grid-cols-1 sm:grid-cols-3 items-end gap-6 text-xs">
                    <div className="text-left space-y-1">
                      <p className="font-bold text-slate-900 text-sm">
                        {selectedCert.unlockedDate || new Date().toISOString().split('T')[0]}
                      </p>
                      <div className="border-t border-slate-400 pt-1 text-slate-500">
                        Date Awarded • ID: <span className="font-mono">{selectedCert.id}</span>
                      </div>
                    </div>

                    <div className="flex justify-center">
                      <div className="w-20 h-20 rounded-full bg-amber-100 border-4 border-amber-500 flex flex-col items-center justify-center text-amber-800 font-bold shadow-sm">
                        <span className="text-[10px] tracking-wider">VERIFIED</span>
                        <span className="text-[10px]">CODEXA</span>
                      </div>
                    </div>

                    <div className="text-right space-y-1">
                      <p className="font-serif italic font-bold text-[#0D684D] text-base">
                        CodeXa Academic Board
                      </p>
                      <div className="border-t border-slate-400 pt-1 text-slate-500">
                        Authorized Signature
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* COURSE SYLLABUS & COMPLETION MODAL */}
        {(selectedCourse || loadingCourse) && createPortal(
          <div className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] overflow-y-auto p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-5">
              {loadingCourse && !selectedCourse ? (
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
                      <button
                        onClick={() => {
                          const matchingCert = courseCerts.find(c => (c.courseId || Number((c.id || '').split('-')[2])) === selectedCourse.id);
                          setSelectedCourse(null);
                          if (matchingCert) setSelectedCert(matchingCert);
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-[#0D684D] text-white text-xs font-bold hover:bg-[#0A543E] cursor-pointer"
                      >
                        View Unlocked Certificate &rarr;
                      </button>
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

        {/* STORED CERTIFICATES MODAL (CLICKED FROM STORED CERTIFICATES BUTTON) */}
        {showStoredModal && createPortal(
          <div className="fixed inset-0 z-[9998] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#EBF7F2] text-[#0D684D] border border-emerald-200 flex items-center justify-center">
                    <Award className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">Your Stored Certificates ({earnedCount})</h3>
                    <p className="text-xs text-slate-500">All earned Milestone and Course certificates saved to your profile.</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowStoredModal(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {earnedCount === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <Award className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-800">No Certificates Stored Yet</p>
                  <p className="text-xs text-slate-500">
                    Complete Milestone 1 (6 unique questions) or finish a Course to store your first certificate here.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {certificates.filter((c) => c.unlocked).map((cert) => (
                    <div
                      key={cert.id}
                      className="rounded-2xl p-5 border border-emerald-300 bg-[#F8FCFA] shadow-xs flex flex-col justify-between space-y-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-[#EBF7F2] text-[#0D684D] border border-emerald-200">
                            {cert.badgeLabel}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Stored</span>
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-slate-900">{cert.title}</h4>
                        <p className="text-xs text-slate-500 leading-relaxed">{cert.description}</p>
                        {cert.unlockedDate && (
                          <p className="text-[11px] font-mono text-slate-400">
                            Awarded: {cert.unlockedDate} • ID: {cert.id}
                          </p>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-200 flex items-center gap-2">
                        <button
                          onClick={() => {
                            setShowStoredModal(false);
                            setSelectedCert(cert);
                          }}
                          className="flex-1 py-2 px-3 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Certificate</span>
                        </button>
                        <button
                          onClick={() => downloadCertificatePng(cert, recipientName)}
                          className="p-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
                          title="Download PNG Certificate"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => printCertificate(cert, recipientName)}
                          className="p-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
                          title="Print / PDF"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
      </div>
    </AppLayout>
  );
};
