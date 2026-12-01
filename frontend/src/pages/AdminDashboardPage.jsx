import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { dashboardApi } from '../api/dashboardApi';
import { contestApi } from '../api/contestApi';
import { submissionApi } from '../api/submissionApi';
import { AppLayout } from '../components/AppLayout';
import {
  Plus,
  ArrowRight,
  FolderKanban,
  Flame,
  Code2,
  Users,
  Clock,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

export const AdminDashboardPage = () => {
  const [metrics, setMetrics] = useState(null);
  const [contests, setContests] = useState([]);
  const [allSubmissions, setAllSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchRealData = async () => {
    try {
      const [dashRes, contestsRes, subsRes] = await Promise.allSettled([
        dashboardApi.getAdminDashboard(),
        contestApi.getAllContests(),
        submissionApi.getAllSubmissions()
      ]);

      if (dashRes.status === 'fulfilled' && dashRes.value?.data) {
        setMetrics(dashRes.value.data);
      }
      if (contestsRes.status === 'fulfilled' && contestsRes.value?.data) {
        setContests(Array.isArray(contestsRes.value.data) ? contestsRes.value.data : []);
      }
      if (subsRes.status === 'fulfilled' && subsRes.value?.data) {
        setAllSubmissions(Array.isArray(subsRes.value.data) ? subsRes.value.data : []);
      } else if (dashRes.status === 'fulfilled' && dashRes.value?.data?.recentSubmissions) {
        setAllSubmissions(dashRes.value.data.recentSubmissions);
      }
    } catch (err) {
      console.error('Failed to load real admin dashboard data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRealData();
    const interval = setInterval(fetchRealData, 10000);
    const onFocus = () => fetchRealData();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  // Calculate real submissions made today
  const todayStr = new Date().toDateString();
  const submissionsToday = allSubmissions.filter((sub) => {
    if (!sub.submittedAt) return false;
    return new Date(sub.submittedAt).toDateString() === todayStr;
  }).length;

  // Real Submissions by Language calculated from real database submissions
  const languageCounts = {
    Python: 0,
    Java: 0,
    'C++': 0,
    JavaScript: 0,
    C: 0
  };

  allSubmissions.forEach((sub) => {
    const lang = (sub.programmingLanguage || '').toUpperCase();
    if (lang.includes('PYTHON')) {
      languageCounts['Python']++;
    } else if (lang.includes('JAVA') && !lang.includes('SCRIPT')) {
      languageCounts['Java']++;
    } else if (lang.includes('CPP') || lang.includes('C++')) {
      languageCounts['C++']++;
    } else if (lang.includes('JAVASCRIPT') || lang.includes('JS')) {
      languageCounts['JavaScript']++;
    } else if (lang === 'C') {
      languageCounts['C']++;
    }
  });

  const languageChartList = [
    { name: 'Python', count: languageCounts['Python'], color: '#3B82F6' },
    { name: 'Java', count: languageCounts['Java'], color: '#F97316' },
    { name: 'C++', count: languageCounts['C++'], color: '#8B5CF6' },
    { name: 'JavaScript', count: languageCounts['JavaScript'], color: '#F59E0B' },
    { name: 'C', count: languageCounts['C'], color: '#14B8A6' }
  ];

  const maxLanguageCount = Math.max(...languageChartList.map((l) => l.count), 1);

  // Real Live Contests
  const liveContests = contests.filter((c) => c.status === 'LIVE');
  const liveCount = liveContests.length;

  const totalContestParticipants = contests.reduce(
    (acc, c) => acc + (c.totalParticipants || 0),
    0
  );

  // Helper to format contest time or remaining duration
  const getContestTimingText = (contest) => {
    if (!contest.startTime) return `${contest.durationMinutes || 120} mins duration`;

    const now = new Date();
    const start = new Date(contest.startTime);
    const durationMs = (contest.durationMinutes || 120) * 60 * 1000;
    const end = contest.endTime ? new Date(contest.endTime) : new Date(start.getTime() + durationMs);

    if (contest.status === 'LIVE') {
      const remainingMs = end.getTime() - now.getTime();
      if (remainingMs > 0) {
        const remainingHours = Math.floor(remainingMs / (1000 * 60 * 60));
        const remainingMinutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60));
        if (remainingHours > 0) {
          return `${remainingHours}h ${remainingMinutes}m left`;
        }
        return `${remainingMinutes}m left`;
      }
      return 'Ending soon';
    }

    if (contest.status === 'PUBLISHED') {
      const diffMs = start.getTime() - now.getTime();
      if (diffMs > 0) {
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        const diffHours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        if (diffDays > 0) {
          return `Starts in ${diffDays}d ${diffHours}h`;
        }
        return `Starts in ${diffHours}h`;
      }
      return `Starts ${start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }

    if (contest.status === 'CONCLUDED') {
      return 'Finished';
    }

    return `${contest.durationMinutes || 120} mins`;
  };

  // Helper for contest status badge styling
  const getContestBadge = (status) => {
    switch (status) {
      case 'LIVE':
        return { label: 'Live', className: 'bg-[#ECFDF5] text-[#059669]' };
      case 'PUBLISHED':
        return { label: 'Upcoming', className: 'bg-[#EFF6FF] text-[#2563EB]' };
      case 'CONCLUDED':
        return { label: 'Ended', className: 'bg-slate-100 text-slate-600' };
      default:
        return { label: status || 'Draft', className: 'bg-amber-50 text-amber-700' };
    }
  };

  // Helper for verdict styling
  const getVerdictBadge = (verdict) => {
    switch (verdict) {
      case 'ACCEPTED':
        return { label: 'Accepted', className: 'bg-[#DCFCE7] text-[#15803D]' };
      case 'WRONG_ANSWER':
        return { label: 'Wrong Ans.', className: 'bg-[#FEE2E2] text-[#B91C1C]' };
      case 'TIME_LIMIT_EXCEEDED':
        return { label: 'TLE', className: 'bg-[#FEF3C7] text-[#B45309]' };
      case 'MEMORY_LIMIT_EXCEEDED':
        return { label: 'MLE', className: 'bg-purple-100 text-purple-700' };
      case 'COMPILATION_ERROR':
        return { label: 'Compile Error', className: 'bg-rose-100 text-rose-700' };
      case 'RUNTIME_ERROR':
        return { label: 'Runtime Error', className: 'bg-rose-100 text-rose-700' };
      default:
        return { label: verdict || 'Submitted', className: 'bg-slate-100 text-slate-700' };
    }
  };

  return (
    <AppLayout title="Dashboard Overview">
      <div className="max-w-[1280px] mx-auto space-y-6 pb-12">
        {/* HEADER */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-[26px] font-extrabold text-slate-900 tracking-tight">
              Dashboard Overview
            </h1>
            <p className="text-xs text-slate-400 mt-1 font-medium">
              Online Code Execution & Practice Platform
            </p>
          </div>
        </div>

        {/* 4 TOP STAT CARDS (REAL DATA) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* 1. Active Users (Only regular users/students, excluding admin) */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.02)]">
            <div className="flex items-center gap-2.5">
              <span className="w-3.5 h-3.5 rounded-sm bg-[#8B5CF6] inline-block shrink-0" />
              <span className="text-xs font-medium text-slate-500">Active Users</span>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-3 tracking-tight">
              {metrics ? (metrics.totalStudents ?? 0).toLocaleString() : '—'}
            </p>
            <p className="text-xs text-slate-400 mt-2 font-normal">
              {metrics ? `${metrics.totalStudents ?? 0} active student${metrics.totalStudents === 1 ? '' : 's'}` : 'Registered student accounts'}
            </p>
          </div>

          {/* 2. Submissions Today */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.02)]">
            <div className="flex items-center gap-2.5">
              <span className="w-3.5 h-3.5 rounded-sm bg-[#3B82F6] inline-block shrink-0" />
              <span className="text-xs font-medium text-slate-500">Submissions Today</span>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-3 tracking-tight">
              {submissionsToday.toLocaleString()}
            </p>
            <p className="text-xs text-slate-400 mt-2 font-normal">
              {metrics?.overallAcceptanceRate !== undefined
                ? `${metrics.overallAcceptanceRate}% platform pass rate`
                : `${metrics?.totalSubmissions ?? allSubmissions.length} total judged`}
            </p>
          </div>

          {/* 3. Problems */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.02)]">
            <div className="flex items-center gap-2.5">
              <span className="w-3.5 h-3.5 rounded-sm bg-[#10B981] inline-block shrink-0" />
              <span className="text-xs font-medium text-slate-500">Problems</span>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-3 tracking-tight">
              {metrics ? (metrics.totalProblems ?? 0).toLocaleString() : '—'}
            </p>
            <p className="text-xs text-slate-400 mt-2 font-normal">
              {metrics
                ? `${metrics.easyProblems ?? 0} Easy · ${metrics.mediumProblems ?? 0} Med · ${metrics.hardProblems ?? 0} Hard`
                : 'Available challenges'}
            </p>
          </div>

          {/* 4. Contests Live */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.02)]">
            <div className="flex items-center gap-2.5">
              <span className="w-3.5 h-3.5 rounded-sm bg-[#F97316] inline-block shrink-0" />
              <span className="text-xs font-medium text-slate-500">Contests Live</span>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-3 tracking-tight">
              {liveCount}
            </p>
            <p className="text-xs text-slate-400 mt-2 font-normal">
              {totalContestParticipants} registered across {contests.length} contest{contests.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        {/* MIDDLE SECTION: 2 COLUMNS (REAL LANGUAGE BAR CHART & REAL CONTESTS) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT: Submissions by Language (Real Dynamic Bar Chart) */}
          <div className="lg:col-span-7 xl:col-span-8 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.02)] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                    Submissions by Language
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Real breakdown of code submissions across programming languages
                  </p>
                </div>
                <span className="text-xs text-slate-400 font-medium">
                  {allSubmissions.length} total judged
                </span>
              </div>
            </div>

            {/* Vertical Bar Chart */}
            <div className="pt-8 pb-2">
              <div className="h-56 flex items-end justify-between gap-3 sm:gap-6 px-4 sm:px-8 border-b border-slate-100">
                {languageChartList.map((item) => {
                  const hasSubmissions = allSubmissions.length > 0;
                  const barHeight = hasSubmissions && item.count > 0
                    ? Math.max(Math.round((item.count / maxLanguageCount) * 170), 16)
                    : 6;

                  return (
                    <div key={item.name} className="flex-1 flex flex-col items-center justify-end h-full group">
                      {/* Real count above bar */}
                      <span className="text-[11px] font-semibold text-slate-600 group-hover:text-slate-900 mb-2 transition-colors">
                        {item.count}
                      </span>

                      {/* Dynamic Bar */}
                      <div
                        className="w-full max-w-[54px] rounded-t-md transition-all duration-500 hover:brightness-105 cursor-pointer shadow-sm"
                        style={{
                          height: `${barHeight}px`,
                          backgroundColor: item.color,
                          opacity: item.count > 0 ? 1 : 0.25
                        }}
                        title={`${item.name}: ${item.count} submissions`}
                      />
                    </div>
                  );
                })}
              </div>

              {/* Language Labels */}
              <div className="flex items-center justify-between gap-3 sm:gap-6 px-4 sm:px-8 mt-3">
                {languageChartList.map((item) => (
                  <div key={item.name} className="flex-1 text-center">
                    <span className="text-xs font-medium text-slate-600 group-hover:text-slate-900">
                      {item.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT: Real Contests */}
          <div className="lg:col-span-5 xl:col-span-4 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.02)] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                  Contests
                </h2>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#ECFDF5] text-[#059669]">
                  {liveCount} live
                </span>
              </div>

              <div className="space-y-3">
                {contests.length === 0 ? (
                  <div className="py-8 text-center border border-dashed border-slate-200 rounded-xl">
                    <Flame className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs font-semibold text-slate-600">No contests created yet</p>
                    <p className="text-[11px] text-slate-400 mt-1">Create your first 2-hour competitive coding sprint.</p>
                    <Link
                      to="/admin/contests"
                      className="inline-flex items-center gap-1.5 mt-3 px-3 py-1.5 rounded-lg bg-[#0D684D] text-white text-xs font-medium hover:bg-[#0A543E]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create Contest</span>
                    </Link>
                  </div>
                ) : (
                  contests.slice(0, 4).map((contest) => {
                    const badge = getContestBadge(contest.status);
                    const timing = getContestTimingText(contest);
                    const isLive = contest.status === 'LIVE';

                    return (
                      <Link
                        key={contest.id}
                        to={`/admin/contests/${contest.id}/monitor`}
                        className="flex items-center justify-between p-3 rounded-xl border border-slate-100 hover:border-slate-200 hover:bg-slate-50/50 transition-all group"
                      >
                        <div className="flex items-start gap-2.5">
                          <span
                            className={`w-1 h-8 rounded-full shrink-0 mt-0.5 ${
                              isLive ? 'bg-[#10B981]' : contest.status === 'PUBLISHED' ? 'bg-[#3B82F6]' : 'bg-slate-300'
                            }`}
                          />
                          <div>
                            <h3 className="text-xs font-bold text-slate-900 group-hover:text-[#0D684D] transition-colors line-clamp-1">
                              {contest.title}
                            </h3>
                            <p className="text-[11px] text-slate-400 mt-0.5 font-normal">
                              {contest.totalParticipants || 0} participants &middot; {timing}
                            </p>
                          </div>
                        </div>

                        <span className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold shrink-0 ml-2 ${badge.className}`}>
                          {badge.label}
                        </span>
                      </Link>
                    );
                  })
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between mt-4">
              <span className="text-xs text-slate-400">Total {contests.length} contests</span>
              <Link
                to="/admin/contests"
                className="text-xs font-semibold text-[#0D684D] hover:underline flex items-center gap-1"
              >
                <span>Manage Contests</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* BOTTOM SECTION: REAL RECENT SUBMISSIONS */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.02)]">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                Recent Submissions
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Latest real code submissions with judge verdicts
              </p>
            </div>
            <Link
              to="/submissions"
              className="text-xs font-semibold text-[#0D684D] hover:underline flex items-center gap-1"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-3">Problem #</th>
                  <th className="py-3 px-3">User</th>
                  <th className="py-3 px-3">Problem</th>
                  <th className="py-3 px-3">Language</th>
                  <th className="py-3 px-3">Runtime</th>
                  <th className="py-3 px-3">Memory</th>
                  <th className="py-3 px-3">Verdict</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {allSubmissions.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="py-8 text-center text-slate-400">
                      No code submissions recorded in database yet.
                    </td>
                  </tr>
                ) : (
                  allSubmissions.slice(0, 10).map((sub) => {
                    const verdict = getVerdictBadge(sub.submissionStatus);
                    return (
                      <tr key={sub.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 px-3 font-mono font-medium text-[#7C3AED]">
                          #{sub.problemId || sub.id}
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-800">
                          {sub.userName || `User #${sub.userId || '—'}`}
                        </td>
                        <td className="py-3 px-3 text-slate-600 font-medium">
                          {sub.problemTitle || `Problem #${sub.problemId}`}
                        </td>
                        <td className="py-3 px-3 text-slate-500">
                          {sub.programmingLanguage || '—'}
                        </td>
                        <td className="py-3 px-3 text-slate-500">
                          {sub.executionTimeMs != null && sub.executionTimeMs > 0
                            ? `${sub.executionTimeMs} ms`
                            : '—'}
                        </td>
                        <td className="py-3 px-3 text-slate-500">
                          {sub.memoryUsedKb != null && sub.memoryUsedKb > 0
                            ? `${(sub.memoryUsedKb / 1024).toFixed(1)} MB`
                            : '—'}
                        </td>
                        <td className="py-3 px-3">
                          <span className={`inline-block px-3 py-0.5 rounded-full text-[11px] font-semibold ${verdict.className}`}>
                            {verdict.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* QUICK PLATFORM MANAGEMENT SHORTCUTS */}
        <div className="bg-slate-50/80 rounded-2xl p-5 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100/60 text-[#0D684D] flex items-center justify-center font-bold">
              <FolderKanban className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Platform Content Management
              </p>
              <p className="text-xs text-slate-500">
                Direct shortcuts to problem repository, contest organizer, and registered student users.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/admin/problems"
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:border-emerald-500 hover:text-[#0D684D] text-xs font-semibold text-slate-700 shadow-sm transition-all"
            >
              Manage Problems
            </Link>
            <Link
              to="/admin/contests"
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:border-emerald-500 hover:text-[#0D684D] text-xs font-semibold text-slate-700 shadow-sm transition-all"
            >
              Manage Contests
            </Link>
            <Link
              to="/admin/users"
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:border-emerald-500 hover:text-[#0D684D] text-xs font-semibold text-slate-700 shadow-sm transition-all"
            >
              Manage Users
            </Link>
          </div>
        </div>
      </div>
    </AppLayout>
  );
};
