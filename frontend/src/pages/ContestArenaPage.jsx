import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import { contestApi } from '../api/contestApi';
import { useAuth } from '../context/AuthContext';
import { AppLayout } from '../components/AppLayout';
import { 
  Trophy, 
  Clock, 
  Calendar, 
  Users, 
  CheckCircle, 
  XCircle, 
  AlertCircle, 
  Code2, 
  ArrowLeft, 
  ExternalLink,
  Flame,
  Award,
  Sparkles,
  RefreshCw,
  Send,
  Radio,
  Eye,
  Lock,
  Unlock,
  ShieldCheck,
  Camera,
  X,
  Play,
  Ban
} from 'lucide-react';
import { ContestProctoring } from '../components/ContestProctoring';
import { proctoringService } from '../utils/proctoringService';

export const ContestArenaPage = () => {
  const { id } = useParams();
  const [contest, setContest] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [activeTab, setActiveTab] = useState('PROBLEMS'); // PROBLEMS, LEADERBOARD, SUBMISSIONS
  const [timeLeft, setTimeLeft] = useState({ hours: 0, minutes: 0, seconds: 0, isFinished: false });
  const [startCountdown, setStartCountdown] = useState({ hours: 0, minutes: 0, seconds: 0, started: false });
  const [previewProblem, setPreviewProblem] = useState(null);
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [finishingContest, setFinishingContest] = useState(false);
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const contestStateRef = useRef(null);
  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('tab') === 'results') {
      setActiveTab('LEADERBOARD');
    }
    loadContestData(params.get('start') === '1');
  }, [id, location.search]);

  // Live countdown timers: ticking towards start time (if upcoming) and towards end time (if live)
  useEffect(() => {
    if (!contest) return;

    const updateTimers = () => {
      const now = Date.now();
      setCurrentTime(now);
      const startMs = Date.parse(contest.startTime);
      const endMs = Date.parse(contest.endTime);

      // Countdown to start
      const toStart = startMs - now;
      if (toStart <= 0) {
        setStartCountdown({ hours: 0, minutes: 0, seconds: 0, started: true });
      } else {
        const s = Math.floor((toStart / 1000) % 60);
        const m = Math.floor((toStart / 1000 / 60) % 60);
        const h = Math.floor(toStart / (1000 * 60 * 60));
        setStartCountdown({ hours: h, minutes: m, seconds: s, started: false });
      }

      // Countdown to end
      const toEnd = endMs - now;
      if (toEnd <= 0) {
        setTimeLeft({ hours: 0, minutes: 0, seconds: 0, isFinished: true });
      } else {
        const s = Math.floor((toEnd / 1000) % 60);
        const m = Math.floor((toEnd / 1000 / 60) % 60);
        const h = Math.floor(toEnd / (1000 * 60 * 60));
        setTimeLeft({ hours: h, minutes: m, seconds: s, isFinished: false });
      }
    };

    updateTimers();
    const interval = setInterval(updateTimers, 1000);
    return () => clearInterval(interval);
  }, [contest]);

  const loadContestData = async (autoOpenFirst = false) => {
    try {
      setLoading(true);
      const [contestRes, lbRes, subRes] = await Promise.all([
        contestApi.getContestDetail(id),
        contestApi.getContestLeaderboard(id),
        contestApi.getContestSubmissions(id)
      ]);
      const cData = contestRes.data;
      setContest(cData);
      setLeaderboard(lbRes.data || []);
      setSubmissions(subRes.data || []);
      if (cData?.isFinishedByUser && !isAdmin) {
        setActiveTab('LEADERBOARD');
        return;
      }

      if (autoOpenFirst && !isAdmin && cData?.isRegistered && !cData?.isFinishedByUser) {
        const nowTs = Date.now();
        const sMs = cData.startTime ? Date.parse(cData.startTime) : 0;
        const eMs = cData.endTime ? Date.parse(cData.endTime) : 0;
        const finished = cData.status === 'COMPLETED' || (eMs > 0 && nowTs >= eMs);
        const upcoming = !finished && sMs > 0 && nowTs < sMs;
        const liveNow = !finished && !upcoming && (cData.status === 'LIVE' || (sMs > 0 && nowTs >= sMs && cData.status !== 'DRAFT'));
        const firstProb = (cData.problems || [])[0];
        if (liveNow && firstProb?.problemId) {
          navigate(`/problems/${firstProb.problemId}?contestId=${cData.id}`, { replace: true });
          return;
        }
      }
    } catch (err) {
      console.error('Failed to load contest', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterInArena = async () => {
    if (!user) {
      navigate(`/login?redirect=/contests/${id}`);
      return;
    }
    try {
      setRefreshing(true);
      await contestApi.joinContest(id);
      await loadContestData();
    } catch (err) {
      console.error(err);
      alert(err.response?.data?.message || 'Failed to register for contest.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleRefresh = async () => {
    try {
      setRefreshing(true);
      const [cRes, lbRes, subRes] = await Promise.all([
        contestApi.getContestDetail(id),
        contestApi.getContestLeaderboard(id),
        contestApi.getContestSubmissions(id)
      ]);
      setContest(cRes.data);
      setLeaderboard(lbRes.data || []);
      setSubmissions(subRes.data || []);
    } finally {
      setRefreshing(false);
    }
  };

  const handleSubmitContest = async (skipConfirm = false) => {
    if (!skipConfirm && !window.confirm('Submit and finish this contest now? Once submitted, you cannot submit any further solutions for this contest.')) {
      return;
    }
    try {
      setFinishingContest(true);
      autoSubmittedRef.current = true;
      const res = await contestApi.finishContest(id);
      setContest(res.data);
      setActiveTab('LEADERBOARD');
      const [lbRes, subRes] = await Promise.all([
        contestApi.getContestLeaderboard(id),
        contestApi.getContestSubmissions(id)
      ]);
      setLeaderboard(lbRes.data || []);
      setSubmissions(subRes.data || []);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to submit contest.');
    } finally {
      setFinishingContest(false);
    }
  };

  // Auto-submit contest when timer expires or when user exits contest completely
  useEffect(() => {
    if (!contest) return;
    const nowMs = currentTime;
    const startMsVal = contest.startTime ? Date.parse(contest.startTime) : 0;
    const endMsVal = contest.endTime ? Date.parse(contest.endTime) : 0;
    const ended = contest.status === 'COMPLETED' || (endMsVal > 0 && nowMs >= endMsVal);
    const upcoming = !ended && startMsVal > 0 && nowMs < startMsVal;
    const live = !ended && !upcoming && (contest.status === 'LIVE' || (startMsVal > 0 && nowMs >= startMsVal && contest.status !== 'DRAFT'));

    contestStateRef.current = {
      id: contest.id,
      isAdmin,
      isRegistered: contest.isRegistered,
      isLive: live,
      isFinishedByUser: Boolean(contest.isFinishedByUser)
    };

    if (ended && !isAdmin && contest.isRegistered && !contest.isFinishedByUser && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      contestApi.finishContest(contest.id).then((res) => setContest(res.data)).catch(() => {});
    }

    const firstProb = (contest.problems || [])[0];
    if (live && !isAdmin && contest.isRegistered && !contest.isFinishedByUser && firstProb?.problemId) {
      navigate(`/problems/${firstProb.problemId}?contestId=${contest.id}`, { replace: true });
    }
  }, [contest, isAdmin, currentTime, navigate]);

  useEffect(() => {
    return () => {
      const s = contestStateRef.current;
      if (s && !s.isAdmin && s.isRegistered && s.isLive && !s.isFinishedByUser && !autoSubmittedRef.current) {
        setTimeout(() => {
          const dest = window.location.pathname + window.location.search;
          const stayingInSameContest =
            dest.startsWith(`/contests/${s.id}`) ||
            (dest.startsWith('/problems/') && dest.includes(`contestId=${s.id}`));
          if (!stayingInSameContest) {
            autoSubmittedRef.current = true;
            contestApi.finishContestKeepalive(s.id);
          }
        }, 0);
      }
    };
  }, []);

  if (loading) {
    return (
      <AppLayout title="Contest Arena">
        <div className="flex flex-col items-center justify-center py-24 space-y-4">
          <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-sm font-medium text-slate-500">Entering Contest Arena...</p>
        </div>
      </AppLayout>
    );
  }

  if (!contest) {
    return (
      <AppLayout title="Contest Not Found">
        <div className="max-w-xl mx-auto py-16 text-center space-y-4">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
          <h2 className="text-xl font-bold text-slate-900">Contest Not Found</h2>
          <Link to="/contests" className="text-emerald-600 font-semibold hover:underline">
            &larr; Back to Contests Catalog
          </Link>
        </div>
      </AppLayout>
    );
  }

  const now = currentTime;
  const startMs = contest?.startTime ? Date.parse(contest.startTime) : 0;
  const endMs = contest?.endTime ? Date.parse(contest.endTime) : 0;
  const isFinished = contest?.status === 'COMPLETED' || (endMs > 0 && now >= endMs);
  const isUpcoming = !isFinished && startMs > 0 && now < startMs;
  const isLive = !isFinished && !isUpcoming && (contest?.status === 'LIVE' || (startMs > 0 && now >= startMs && contest?.status !== 'DRAFT'));

  return (
    <AppLayout title={contest.title}>
      <div className="max-w-6xl mx-auto space-y-8 pb-16">
        {/* TOP BAR / BREADCRUMB */}
        <div className="flex items-center justify-between">
          <Link
            to="/contests"
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>All Contests</span>
          </Link>

          <div className="flex items-center gap-2">
            {isAdmin && (
              <Link
                to={`/admin/contests/${contest.id}/monitor`}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0D684D] hover:bg-[#0A543E] text-white font-semibold text-xs shadow-xs transition-all"
              >
                <Radio className="w-3.5 h-3.5 text-emerald-300 animate-pulse" />
                <span>Live Monitor Dashboard</span>
              </Link>
            )}
            {!isAdmin && isLive && contest.isRegistered && !contest.isFinishedByUser && (
              <>
                {(contest.problems || []).length > 0 && (
                  <Link
                    to={`/problems/${contest.problems[0].problemId}?contestId=${contest.id}`}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs transition-all"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Start Contest</span>
                  </Link>
                )}
                <button
                  onClick={() => handleSubmitContest(false)}
                  disabled={finishingContest}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0D684D] hover:bg-[#0A543E] text-white font-bold text-xs shadow-xs transition-all cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>{finishingContest ? 'Submitting...' : 'Submit Contest'}</span>
                </button>
              </>
            )}
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 transition-all shadow-sm"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-emerald-600' : ''}`} />
              <span>Refresh Standings</span>
            </button>
          </div>
        </div>

        {/* ADMIN MONITORING NOTICE BANNER */}
        {isAdmin && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0D684D] text-white flex items-center justify-center font-bold shrink-0">
                <Eye className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-slate-900 text-sm">
                  {isLive 
                    ? 'Administrator Live Monitoring Mode' 
                    : isFinished 
                    ? 'Contest Concluded • Final Results' 
                    : 'Contest Scheduled • Waiting Room'}
                </h4>
                <p className="text-xs text-slate-600">
                  {isLive 
                    ? 'Live contest in progress. Live video camera feeds and anti-cheat telemetry are active.'
                    : isFinished
                    ? 'This contest has concluded. Live video monitoring is closed. You can view final standings and code submissions.'
                    : 'Contest is scheduled. Live video proctoring will start automatically once the contest begins.'}
                </p>
              </div>
            </div>
            <Link
              to={`/admin/contests/${contest.id}/monitor`}
              className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-white font-bold text-xs shadow-sm transition-all shrink-0 hover:scale-105 ${
                isLive 
                  ? 'bg-rose-600 hover:bg-rose-700 animate-pulse' 
                  : isFinished 
                  ? 'bg-slate-700 hover:bg-slate-800' 
                  : 'bg-[#0D684D] hover:bg-[#0A543E]'
              }`}
            >
              {isLive ? (
                <>
                  <Radio className="w-3.5 h-3.5 text-white" />
                  <span>Open Live Video Monitor</span>
                </>
              ) : isFinished ? (
                <>
                  <Trophy className="w-3.5 h-3.5 text-white" />
                  <span>View Final Results</span>
                </>
              ) : (
                <>
                  <Clock className="w-3.5 h-3.5 text-white" />
                  <span>Waiting Room Details</span>
                </>
              )}
            </Link>
          </div>
        )}

        {/* CONTEST HEADER ARENA BANNER */}
        <div className="relative overflow-hidden rounded-3xl bg-white/80 backdrop-blur-md text-slate-900 p-8 sm:p-10 shadow-sm border border-slate-400">
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="space-y-3 max-w-2xl">
              <div className="flex flex-wrap items-center gap-3">
                {isLive ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 animate-pulse">
                    <span className="w-2 h-2 rounded-full bg-rose-600"></span>
                    CONTEST IS LIVE • PROCTORED
                  </span>
                ) : isUpcoming ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                    <Clock className="w-3.5 h-3.5" />
                    UPCOMING • WAITING ROOM
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                    <CheckCircle className="w-3.5 h-3.5" />
                    CONTEST FINISHED
                  </span>
                )}
                <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
                  ⏱ {contest.durationMinutes} Minutes Duration
                </span>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-emerald-50 text-[#0D684D] border border-emerald-200">
                  🧩 {contest.problems?.length || 0} Challenges
                </span>
                {isAdmin ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                    <Eye className="w-3.5 h-3.5" />
                    ADMIN (MONITOR ONLY)
                  </span>
                ) : contest.isRegistered ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                    REGISTERED CONTESTANT
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300">
                    <Lock className="w-3.5 h-3.5 text-amber-600" />
                    NOT REGISTERED
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                {contest.title}
              </h1>
              <p className="text-slate-600 text-sm leading-relaxed">
                {contest.description}
              </p>
            </div>

            {/* LIVE COUNTDOWN CLOCK */}
            <div className="bg-slate-50/80 rounded-2xl p-6 border border-slate-300 flex flex-col items-center justify-center shrink-0 min-w-[220px]">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                <Clock className="w-4 h-4 text-[#0D684D]" />
                <span>{isLive ? 'Time Remaining' : isUpcoming ? 'Contest Starts In' : 'Contest Ended'}</span>
              </div>

              {isLive ? (
                <div className="flex items-center gap-2 font-mono text-3xl sm:text-4xl font-black text-[#0D684D]">
                  <div className="flex flex-col items-center">
                    <span>{timeLeft.hours.toString().padStart(2, '0')}</span>
                    <span className="text-[10px] font-sans font-medium text-slate-500 uppercase">Hours</span>
                  </div>
                  <span className="pb-4">:</span>
                  <div className="flex flex-col items-center">
                    <span>{timeLeft.minutes.toString().padStart(2, '0')}</span>
                    <span className="text-[10px] font-sans font-medium text-slate-500 uppercase">Mins</span>
                  </div>
                  <span className="pb-4">:</span>
                  <div className="flex flex-col items-center">
                    <span>{timeLeft.seconds.toString().padStart(2, '0')}</span>
                    <span className="text-[10px] font-sans font-medium text-slate-500 uppercase">Secs</span>
                  </div>
                </div>
              ) : isUpcoming ? (
                <div className="flex items-center gap-2 font-mono text-3xl sm:text-4xl font-black text-blue-600">
                  <div className="flex flex-col items-center">
                    <span>{startCountdown.hours.toString().padStart(2, '0')}</span>
                    <span className="text-[10px] font-sans font-medium text-slate-500 uppercase">Hours</span>
                  </div>
                  <span className="pb-4">:</span>
                  <div className="flex flex-col items-center">
                    <span>{startCountdown.minutes.toString().padStart(2, '0')}</span>
                    <span className="text-[10px] font-sans font-medium text-slate-500 uppercase">Mins</span>
                  </div>
                  <span className="pb-4">:</span>
                  <div className="flex flex-col items-center">
                    <span>{startCountdown.seconds.toString().padStart(2, '0')}</span>
                    <span className="text-[10px] font-sans font-medium text-slate-500 uppercase">Secs</span>
                  </div>
                </div>
              ) : (
                <div className="font-mono text-xl font-bold text-slate-500 py-2">
                  00:00:00
                </div>
              )}

              {!isAdmin && contest.isRegistered && isLive && (
                contest.isFinishedByUser ? (
                  <div className="mt-3 w-full px-3 py-2 rounded-xl bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold text-center flex items-center justify-center gap-1.5">
                    <CheckCircle className="w-4 h-4 text-emerald-700" />
                    <span>Contest Submitted</span>
                  </div>
                ) : (
                  <button
                    onClick={() => handleSubmitContest(false)}
                    disabled={finishingContest}
                    className="mt-3 w-full py-2 px-4 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{finishingContest ? 'Submitting Contest...' : 'Submit Contest'}</span>
                  </button>
                )
              )}
            </div>
          </div>
        </div>

        {/* REGISTERED LIVE CONTESTANT -> REDIRECTING DIRECTLY TO 1ST QUESTION */}
        {!isAdmin && contest.isRegistered && isLive && !contest.isFinishedByUser ? (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-12 text-center space-y-4">
            <div className="w-10 h-10 border-4 border-[#0D684D] border-t-transparent rounded-full animate-spin mx-auto" />
            <h3 className="text-lg font-bold text-slate-900">Opening Question 1...</h3>
            <p className="text-xs text-slate-500">Taking you directly into the first contest challenge.</p>
          </div>
        ) : !contest.isRegistered && !isAdmin ? (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-8 sm:p-12 text-center max-w-2xl mx-auto space-y-6 my-4">
            <div className="w-20 h-20 rounded-3xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto shadow-sm">
              <Lock className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <span className="px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-200 inline-block">
                Registration Required
              </span>
              <h3 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                Contestant Details &amp; Problems Locked
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed max-w-lg mx-auto">
                You are not registered for <strong className="text-slate-900">{contest.title}</strong>. Contest problems, live contestant rankings, and participant submissions are only accessible to registered participants.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center justify-around gap-4 font-medium">
              <div>
                <span className="text-slate-400 block text-[11px]">Registered Contestants</span>
                <strong className="text-slate-900 text-sm font-bold">{contest.totalParticipants}</strong>
              </div>
              <div className="h-8 w-px bg-slate-200"></div>
              <div>
                <span className="text-slate-400 block text-[11px]">Duration</span>
                <strong className="text-slate-900 text-sm font-bold">{contest.durationMinutes} mins</strong>
              </div>
              <div className="h-8 w-px bg-slate-200"></div>
              <div>
                <span className="text-slate-400 block text-[11px]">Status</span>
                <strong className={`text-sm font-bold ${isLive ? 'text-rose-600' : isUpcoming ? 'text-blue-600' : 'text-slate-700'}`}>
                  {isLive ? 'Live Now' : isUpcoming ? 'Upcoming' : 'Concluded'}
                </strong>
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              {!isUpcoming ? (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-rose-600">
                    {isFinished
                      ? 'This contest has concluded. Only contestants who registered before start can view past standings.'
                      : 'Registration Closed — This contest has already started. Registration is only allowed before the contest begins.'}
                  </p>
                  <Link
                    to="/contests"
                    className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-semibold text-xs transition-colors"
                  >
                    <span>&larr; Browse Other Contests</span>
                  </Link>
                </div>
              ) : (
                <>
                  <button
                    onClick={handleRegisterInArena}
                    disabled={refreshing}
                    className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white font-bold text-sm shadow-md transition-all hover:scale-105 active:scale-95 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>{refreshing ? 'Registering...' : 'Register for this Contest Now'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          /* REGISTERED CONTESTANTS & ADMINS: FULL ACCESS TO PROBLEMS, LEADERBOARD, AND SUBMISSIONS */
          <>
            {/* ARENA NAVIGATION TABS */}
            <div className="flex items-center gap-3 border-b border-slate-200">
              {[
                { id: 'PROBLEMS', label: 'Challenges', icon: Code2, count: contest.problems?.length || 0 },
                { id: 'LEADERBOARD', label: contest.isFinishedByUser || isFinished ? 'Results & Standings' : 'Live Leaderboard', icon: Trophy, count: leaderboard.length },
                { id: 'SUBMISSIONS', label: 'Submissions Feed', icon: Send, count: submissions.length },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-2 px-5 py-3 font-semibold text-sm border-b-2 transition-all -mb-px ${
                      active
                        ? 'border-[#0D684D] text-[#0D684D]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                    {tab.count !== undefined && (
                      <span className={`px-2 py-0.5 rounded-full text-xs ${
                        active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                      }`}>
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

        {/* TAB CONTENT: 1. PROBLEMS LIST */}
        {activeTab === 'PROBLEMS' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-800 text-sm">Contest Problem Set</h3>
              <span className="text-xs text-slate-500">
                {isAdmin 
                  ? 'Contest problem set. Admins monitor submissions and rankings (Solving is disabled).' 
                  : isUpcoming 
                  ? 'Problems will unlock automatically at the contest start time.' 
                  : isFinished
                  ? 'Contest concluded. Problem solving and viewing are closed (Problem names listed below).'
                  : !contest.isRegistered
                  ? 'Registration is closed. Unregistered users can only see problem names and live leaderboard.'
                  : 'Each challenge awards points upon getting Accepted • Live Proctoring Active'}
              </span>
            </div>

            {/* UPCOMING LOCK NOTICE FOR CONTESTANTS */}
            {isUpcoming && !isAdmin ? (
              <div className="p-12 text-center space-y-5">
                <div className="w-16 h-16 rounded-3xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto border border-blue-200 shadow-sm">
                  <Lock className="w-8 h-8" />
                </div>
                <div className="space-y-1.5 max-w-md mx-auto">
                  <h3 className="text-xl font-extrabold text-slate-900">Challenges Locked</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    This contest has not started yet. All 5 algorithmic challenges, test cases, and the code editor will unlock automatically when the contest begins.
                  </p>
                </div>
                
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                  <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-50 text-blue-700 font-mono font-bold text-sm border border-blue-200">
                    <Clock className="w-4 h-4 text-blue-500" />
                    <span>
                      Starts in {startCountdown.hours.toString().padStart(2, '0')}h {startCountdown.minutes.toString().padStart(2, '0')}m {startCountdown.seconds.toString().padStart(2, '0')}s
                    </span>
                  </div>

                  {!contest.isRegistered ? (
                    <button
                      onClick={handleRegisterInArena}
                      disabled={refreshing}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md transition-all hover:scale-105 cursor-pointer"
                    >
                      <CheckCircle className="w-4 h-4" />
                      <span>{refreshing ? 'Registering...' : 'Register Now (Before Contest Starts)'}</span>
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-50 text-emerald-800 font-semibold text-xs border border-emerald-200">
                      <CheckCircle className="w-4 h-4 text-emerald-600" />
                      <span>You are registered! Get ready for start.</span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {(contest.problems || []).map((cp) => {
                  const isAccepted = cp.isSolved;
                  return (
                    <div
                      key={cp.id}
                      className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors group"
                    >
                      <div className="flex items-center gap-4">
                        {/* Problem Order Badge (A, B, C, D, E) */}
                        <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-base shadow-sm shrink-0 group-hover:bg-[#0D684D] transition-colors">
                          {cp.orderLabel}
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center gap-2.5">
                            {isAdmin ? (
                              <button
                                onClick={() => setPreviewProblem(cp)}
                                className="font-bold text-base text-slate-900 hover:text-[#0D684D] transition-colors text-left"
                              >
                                {cp.title}
                              </button>
                            ) : ((isLive && contest.isRegistered && !contest.isFinishedByUser) || isFinished) ? (
                              <Link
                                to={`/problems/${cp.problemId}?contestId=${contest.id}`}
                                className="font-bold text-base text-slate-900 hover:text-[#0D684D] transition-colors"
                              >
                                {cp.title}
                              </Link>
                            ) : (
                              // Unregistered users and upcoming contests CANNOT click problem link - ONLY view problem name
                              <span className="font-bold text-base text-slate-800">
                                {isUpcoming ? `Challenge ${cp.orderLabel} (Locked)` : cp.title}
                              </span>
                            )}
                            {isAccepted && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                <CheckCircle className="w-3.5 h-3.5" />
                                Accepted
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3 text-xs text-slate-500">
                            <span className={`font-semibold px-2 py-0.5 rounded ${
                              cp.difficulty === 'EASY'
                                ? 'bg-emerald-50 text-emerald-700'
                                : cp.difficulty === 'MEDIUM'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}>
                              {cp.difficulty}
                            </span>
                            <span>•</span>
                            <span>{cp.topic}</span>
                            <span>•</span>
                            <span className="font-bold text-slate-700">★ {cp.points} Points</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0 sm:self-center">
                        {isAdmin ? (
                          // ADMIN NEVER HAS A SOLVE BUTTON
                          <button
                            onClick={() => setPreviewProblem(cp)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-all shadow-xs cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-slate-500" />
                            <span>Preview Details</span>
                          </button>
                        ) : isUpcoming ? (
                          // CONTESTANTS CANNOT SOLVE BEFORE CONTEST BEGINS
                          <button
                            disabled
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold text-xs text-slate-400 bg-slate-100 border border-slate-200 cursor-not-allowed"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Locked until start</span>
                          </button>
                        ) : isFinished ? (
                          // AFTER CONTEST ENDS: CONTESTANTS CAN OPEN AND UPSOLVE/PRACTICE PROBLEMS
                          <Link
                            to={`/problems/${cp.problemId}?contestId=${contest.id}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 transition-colors shadow-xs"
                          >
                            <Code2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Practice Problem</span>
                          </Link>
                        ) : !contest.isRegistered ? (
                          // UNREGISTERED CONTESTANTS CANNOT VIEW OR SOLVE LIVE CHALLENGES
                          <button
                            disabled
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold text-xs text-slate-400 bg-slate-100 border border-slate-200 cursor-not-allowed"
                            title="You did not register before this contest started"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Registration Closed</span>
                          </button>
                        ) : contest.isFinishedByUser ? (
                          <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold text-xs text-emerald-800 bg-emerald-50 border border-emerald-200">
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Contest Submitted</span>
                          </span>
                        ) : (
                          // ONLY REGISTERED LIVE CONTESTANTS CAN SOLVE
                          <Link
                            to={`/problems/${cp.problemId}?contestId=${contest.id}`}
                            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-all shadow-sm ${
                              isAccepted
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                : 'bg-[#0D684D] hover:bg-[#0A543E] text-white hover:scale-105'
                            }`}
                          >
                            <span>{isAccepted ? 'Review Solution' : 'Solve Challenge'}</span>
                            <Play className="w-3.5 h-3.5 fill-current" />
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB CONTENT: 2. LIVE LEADERBOARD & RESULTS */}
        {activeTab === 'LEADERBOARD' && (
          <div className="space-y-6">
            {/* CONTESTANT PERSONAL RESULT SUMMARY CARD (Shown after submitting contest or when contest ends) */}
            {!isAdmin && (contest.isFinishedByUser || isFinished) && contest.isRegistered && (() => {
              const myEntry = leaderboard.find((e) => user && e.userId === user.id);
              return (
                <div className="bg-gradient-to-r from-[#EBF7F2] via-white to-white rounded-2xl p-6 border-2 border-emerald-300 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0D684D] text-white text-[11px] font-bold uppercase tracking-wider">
                      <Trophy className="w-3.5 h-3.5 text-amber-300" />
                      <span>Your Contest Result</span>
                    </div>
                    <h3 className="text-xl font-extrabold text-slate-900">
                      {contest.isFinishedByUser ? 'Contest Attempt Submitted!' : 'Final Contest Results'}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {contest.userFinishedAt
                        ? `Submitted on ${new Date(contest.userFinishedAt).toLocaleString()}`
                        : 'Your official standings and problem scores are recorded below.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
                    <div className="px-4 py-3 rounded-xl bg-white border border-emerald-200 text-center">
                      <p className="text-[10px] font-bold uppercase text-slate-400">Rank</p>
                      <p className="text-xl font-black text-[#0D684D] font-mono">
                        #{myEntry?.rank ?? '-'}
                      </p>
                    </div>
                    <div className="px-4 py-3 rounded-xl bg-white border border-emerald-200 text-center">
                      <p className="text-[10px] font-bold uppercase text-slate-400">Score</p>
                      <p className="text-xl font-black text-emerald-600 font-mono">
                        {myEntry?.score ?? 0} pts
                      </p>
                    </div>
                    <div className="px-4 py-3 rounded-xl bg-white border border-emerald-200 text-center">
                      <p className="text-[10px] font-bold uppercase text-slate-400">Solved</p>
                      <p className="text-xl font-black text-slate-900 font-mono">
                        {myEntry?.problemsSolved ?? 0} / {contest.problems?.length || 0}
                      </p>
                    </div>
                    <div className="px-4 py-3 rounded-xl bg-white border border-emerald-200 text-center">
                      <p className="text-[10px] font-bold uppercase text-slate-400">Penalty</p>
                      <p className="text-xl font-black text-slate-700 font-mono">
                        {myEntry?.penaltyMinutes ?? 0}m
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* TOP 3 PODIUM */}
            {leaderboard.length >= 2 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                {/* 2nd Place */}
                {leaderboard[1] && (
                  <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm text-center flex flex-col items-center justify-between order-2 sm:order-1">
                    <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-700 font-bold flex items-center justify-center text-sm mb-2 border border-slate-300">
                      🥈 2
                    </div>
                    <p className="font-bold text-slate-900 text-base">{leaderboard[1].userName}</p>
                    <p className="text-xs text-slate-500 mt-1">{leaderboard[1].problemsSolved} Solved • {leaderboard[1].penaltyMinutes}m Penalty</p>
                    <div className="mt-3 px-3 py-1 rounded-full bg-slate-50 font-mono text-sm font-bold text-slate-800 border border-slate-200">
                      {leaderboard[1].score} pts
                    </div>
                  </div>
                )}

                {/* 1st Place */}
                {leaderboard[0] && (
                  <div className="bg-gradient-to-b from-amber-50 via-white to-white rounded-2xl p-6 border-2 border-amber-300 shadow-md text-center flex flex-col items-center justify-between order-1 sm:order-2 sm:-translate-y-2">
                    <div className="w-12 h-12 rounded-full bg-amber-400 text-white font-bold flex items-center justify-center text-xl mb-2 shadow-sm">
                      👑 1
                    </div>
                    <p className="font-extrabold text-slate-900 text-lg">{leaderboard[0].userName}</p>
                    <p className="text-xs text-amber-700 font-medium mt-1">{leaderboard[0].problemsSolved} Solved • {leaderboard[0].penaltyMinutes}m Penalty</p>
                    <div className="mt-3 px-4 py-1.5 rounded-full bg-amber-400 text-slate-900 font-mono text-base font-extrabold shadow-sm">
                      {leaderboard[0].score} pts
                    </div>
                  </div>
                )}

                {/* 3rd Place */}
                {leaderboard[2] && (
                  <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm text-center flex flex-col items-center justify-between order-3">
                    <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-800 font-bold flex items-center justify-center text-sm mb-2 border border-amber-200">
                      🥉 3
                    </div>
                    <p className="font-bold text-slate-900 text-base">{leaderboard[2].userName}</p>
                    <p className="text-xs text-slate-500 mt-1">{leaderboard[2].problemsSolved} Solved • {leaderboard[2].penaltyMinutes}m Penalty</p>
                    <div className="mt-3 px-3 py-1 rounded-full bg-slate-50 font-mono text-sm font-bold text-slate-800 border border-slate-200">
                      {leaderboard[2].score} pts
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* FULL RANKINGS TABLE */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase font-bold tracking-wider">
                      <th className="py-3.5 px-4 text-center w-16">Rank</th>
                      <th className="py-3.5 px-4">Contestant</th>
                      <th className="py-3.5 px-4 text-center">Score</th>
                      <th className="py-3.5 px-4 text-center">Solved</th>
                      <th className="py-3.5 px-4 text-center">Penalty</th>
                      {(contest.problems || []).map((p) => (
                        <th key={p.id} className="py-3.5 px-3 text-center">
                          {p.orderLabel} ({p.points})
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {leaderboard.length === 0 ? (
                      <tr>
                        <td colSpan={5 + (contest.problems?.length || 0)} className="py-12 text-center text-slate-500">
                          No submissions recorded yet. Be the first to solve a challenge!
                        </td>
                      </tr>
                    ) : (
                      leaderboard.map((entry) => {
                        const isCurrentUser = user && entry.userId === user.id;
                        return (
                          <tr
                            key={entry.userId}
                            className={`transition-colors hover:bg-slate-50 ${
                              isCurrentUser ? 'bg-emerald-50/70 font-semibold' : ''
                            }`}
                          >
                            <td className="py-4 px-4 text-center font-bold text-slate-700">
                              #{entry.rank}
                            </td>
                            <td className="py-4 px-4">
                              <div className="flex items-center gap-2">
                                <span className="text-slate-900 font-bold">{entry.userName}</span>
                                {isCurrentUser && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-600 text-white font-semibold">
                                    You
                                  </span>
                                )}
                                {entry.finished && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
                                    Submitted
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-4 px-4 text-center font-mono font-bold text-emerald-600">
                              {entry.score}
                            </td>
                            <td className="py-4 px-4 text-center text-slate-700">
                              {entry.problemsSolved} / {contest.problems?.length || 0}
                            </td>
                            <td className="py-4 px-4 text-center font-mono text-xs text-slate-500">
                              {entry.penaltyMinutes}m
                            </td>

                            {/* Per-Problem Status Badges */}
                            {(contest.problems || []).map((cp) => {
                              const pResult = entry.problemResults?.[cp.problemId];
                              if (pResult?.solved) {
                                return (
                                  <td key={cp.id} className="py-4 px-3 text-center">
                                    <span className="inline-flex flex-col items-center px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-xs font-bold font-mono">
                                      <span>+{pResult.points}</span>
                                      <span className="text-[9px] text-emerald-700 font-normal">{pResult.solvedMinutes}m</span>
                                    </span>
                                  </td>
                                );
                              } else if (pResult?.attempts > 0) {
                                return (
                                  <td key={cp.id} className="py-4 px-3 text-center">
                                    <span className="inline-flex items-center px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-xs font-mono">
                                      -{pResult.attempts}
                                    </span>
                                  </td>
                                );
                              }
                              return (
                                <td key={cp.id} className="py-4 px-3 text-center text-slate-300">
                                  -
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB CONTENT: 3. SUBMISSIONS FEED */}
        {activeTab === 'SUBMISSIONS' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200">
              <h3 className="font-bold text-slate-800 text-sm">Real-Time Contest Submissions</h3>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 text-xs uppercase font-bold tracking-wider border-b border-slate-200">
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4">Contestant</th>
                    <th className="py-3 px-4">Problem</th>
                    <th className="py-3 px-4">Language</th>
                    <th className="py-3 px-4 text-center">Verdict</th>
                    <th className="py-3 px-4 text-right">Runtime</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {submissions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500">
                        No submissions received yet.
                      </td>
                    </tr>
                  ) : (
                    submissions.map((sub) => {
                      const isAccepted = sub.submissionStatus === 'ACCEPTED';
                      return (
                        <tr key={sub.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-3.5 px-4 text-xs text-slate-500 font-mono">
                            {new Date(sub.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-800">
                            {sub.userName}
                          </td>
                          <td className="py-3.5 px-4 text-slate-700">
                            {sub.problemTitle}
                          </td>
                          <td className="py-3.5 px-4 text-xs font-mono text-slate-600">
                            {sub.programmingLanguage}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                              isAccepted
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}>
                              {isAccepted ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                              {sub.submissionStatus}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-500">
                            {sub.executionTimeMs != null ? `${sub.executionTimeMs} ms` : '-'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ADMIN READ-ONLY PROBLEM PREVIEW MODAL (Rendered at document.body for full-screen edge-to-edge blur) */}
        {previewProblem && createPortal(
          <div className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-5 max-h-[85vh] overflow-y-auto animate-in zoom-in-95">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-slate-900 text-white font-bold text-xs flex items-center justify-center">
                    {previewProblem.orderLabel}
                  </span>
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">{previewProblem.title}</h3>
                    <p className="text-[11px] text-slate-500">{previewProblem.topic} • {previewProblem.points} Points • {previewProblem.difficulty}</p>
                  </div>
                </div>
                <button onClick={() => setPreviewProblem(null)} className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                <Eye className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  <strong>Admin Preview Mode:</strong> Administrators oversee contest submissions and do not solve challenges.
                </span>
              </div>

              <div className="space-y-3 text-sm text-slate-700">
                <p className="font-semibold text-xs uppercase tracking-wider text-slate-400">Challenge Overview</p>
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                  <p><strong>Difficulty:</strong> {previewProblem.difficulty}</p>
                  <p><strong>Topic / Tag:</strong> {previewProblem.topic}</p>
                  <p><strong>Contest Points:</strong> {previewProblem.points} pts awarded on Accepted verdict</p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <Link
                  to={`/admin/contests/${contest.id}/monitor`}
                  className="px-4 py-2 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white font-bold text-xs shadow-sm transition-all"
                >
                  Go to Live Monitor Console
                </Link>
                <button
                  onClick={() => setPreviewProblem(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
        </>
      )}

        {/* LIVE WEBCAM PROCTORING WIDGET FOR CONTESTANTS DURING LIVE CONTEST (REGISTERED & NOT FINISHED ONLY) */}
        {!isAdmin && isLive && contest.isRegistered && !contest.isFinishedByUser && (
          <ContestProctoring 
            contestId={contest.id}
            contestTitle={contest.title}
            userId={user?.id}
            userName={user?.name}
          />
        )}
      </div>
    </AppLayout>
  );
};
