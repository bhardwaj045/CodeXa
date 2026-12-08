import React, { useState, useEffect, useRef } from 'react';
import { NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { notificationApi } from '../api/notificationApi';
import { problemApi } from '../api/problemApi';
import {
  LayoutDashboard,
  Code2,
  ClipboardList,
  FileText,
  TrendingUp,
  Trophy,
  PlusCircle,
  FolderKanban,
  Users,
  Settings,
  LogOut,
  Bell,
  Flame,
  Award,
  BookOpen,
  CheckCheck,
  Menu,
  X
} from 'lucide-react';

export const AppLayout = ({ children, title }) => {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pendingProblemCount, setPendingProblemCount] = useState(0);
  const notifRef = useRef(null);

  const loadNotifications = async () => {
    if (!user) return;
    try {
      const res = await notificationApi.getNotifications();
      setNotifications(res.data?.notifications || []);
      setUnreadCount(res.data?.unreadCount || 0);
      if (isAdmin) {
        try {
          const pRes = await problemApi.getPendingCount();
          setPendingProblemCount(pRes.data?.pendingCount || 0);
        } catch {}
      }
    } catch {
      // ignore transient errors
    }
  };

  useEffect(() => {
    if (!user) return;
    loadNotifications();
    const timer = setInterval(loadNotifications, 15000);
    const onFocus = () => loadNotifications();
    window.addEventListener('focus', onFocus);
    window.addEventListener('codexa-refresh-notifications', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('codexa-refresh-notifications', onFocus);
    };
  }, [user?.id]);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleOpenNotifItem = async (item) => {
    if (!item.isRead) {
      try {
        await notificationApi.markRead(item.id);
        setNotifications((prev) => prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)));
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {}
    }
    setNotifOpen(false);
    if (item.type === 'PROBLEM_REVIEW' && isAdmin) {
      navigate(item.problemId ? `/admin/problems?review=${item.problemId}` : '/admin/problems');
    } else if (item.type === 'PROBLEM_REVIEW_RESULT' || item.problemId) {
      navigate('/problems');
    } else if (item.contestId) {
      navigate(isAdmin ? `/admin/contests/${item.contestId}/monitor` : `/contests/${item.contestId}`);
    } else if (item.assessmentId && !isAdmin) {
      navigate(`/assessments/${item.assessmentId}`);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationApi.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {}
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const studentNavItems = [
    { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    { name: 'Problems', path: '/problems', icon: Code2 },
    { name: 'Contests', path: '/contests', icon: Flame },
    { name: 'My Submissions', path: '/submissions', icon: FileText },
    { name: 'My Progress', path: '/progress', icon: TrendingUp },
    { name: 'Certificates', path: '/certificates', icon: Award },
    { name: 'Assessments', path: '/assessments', icon: ClipboardList },
    { name: 'Leaderboard', path: '/leaderboard', icon: Trophy },
  ];

  const adminNavItems = [
    { name: 'Dashboard', path: '/admin', icon: LayoutDashboard },
    { name: 'Manage Contests', path: '/admin/contests', icon: Flame },
    { name: 'Course Management', path: '/admin/courses', icon: BookOpen },
    { name: 'Add Problem', path: '/admin/problems/new', icon: PlusCircle },
    { name: 'Manage Problems', path: '/admin/problems', icon: FolderKanban },
    { name: 'Manage Users', path: '/admin/users', icon: Users },
  ];

  const navItems = isAdmin ? adminNavItems : studentNavItems;
  const sectionLabel = isAdmin ? 'ADMIN PANEL' : 'WORKSPACE';
  const roleInitial = user?.name ? user.name.charAt(0).toUpperCase() : (isAdmin ? 'S' : 'T');
  const displayName = user?.name || (isAdmin ? 'Shaik Vahedunnisa' : 'Test Student');
  const subtitle = isAdmin ? 'Manage your coding platform' : 'Your coding workspace';

  return (
    <div className="h-screen max-h-screen w-full flex font-sans antialiased bg-[#F0F2F5] text-slate-900 overflow-hidden">
      {/* MOBILE DRAWER BACKDROP */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* SIDEBAR: Fixed on desktop, clean slide-over drawer on mobile/narrow screens */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-300 flex flex-col shrink-0 h-full max-h-screen select-none shadow-lg lg:shadow-sm transition-transform duration-200 lg:static lg:translate-x-0 lg:z-30 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 flex items-center justify-between px-6 border-b border-slate-200 shrink-0">
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center gap-3 hover:opacity-90 transition-opacity group cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-[#0D684D] text-white flex items-center justify-center font-mono font-bold text-sm shadow-sm group-hover:scale-105 transition-transform">
              &lt;/&gt;
            </div>
            <span className="text-xl font-bold tracking-tight text-slate-900">
              CodeXa
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 lg:hidden cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section Label */}
        <div className="px-6 pt-4 pb-2 shrink-0">
          <p className="text-[11px] font-bold tracking-wider uppercase text-slate-400">
            {sectionLabel}
          </p>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-4 py-1 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            let active = false;
            if (item.path === '/admin/problems/new') {
              active = location.pathname === '/admin/problems/new';
            } else if (item.path === '/admin/problems') {
              active = location.pathname.startsWith('/admin/problems') && location.pathname !== '/admin/problems/new';
            } else if (item.path === '/admin/users') {
              active = location.pathname.startsWith('/admin/users');
            } else if (item.path === '/admin') {
              active = location.pathname === '/admin';
            } else if (item.path === '/dashboard') {
              active = location.pathname === '/dashboard';
            } else {
              active = location.pathname === item.path || location.pathname.startsWith(item.path + '/');
            }

            return (
              <NavLink
                key={item.name}
                to={item.path}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-[#EBF7F2] text-[#0D684D] font-semibold border border-emerald-200/60'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#0D684D]' : 'text-slate-400'}`} />
                  <span className="truncate">{item.name}</span>
                </span>
                {isAdmin && item.path === '/admin/problems' && pendingProblemCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
                    {pendingProblemCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Bottom Section (Settings & Logout) - Visible directly inside 100vh on open tab */}
        <div className="p-3.5 border-t border-slate-200 space-y-1 shrink-0 bg-white">
          <button
            onClick={() => navigate('/settings')}
            className="w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors text-slate-600 hover:text-slate-900 hover:bg-slate-100/80"
          >
            <Settings className="w-4 h-4 text-slate-400" />
            <span>Settings</span>
          </button>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors text-slate-600 hover:text-rose-600 hover:bg-rose-50"
          >
            <LogOut className="w-4 h-4 text-slate-400" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* MAIN VIEW: Header stays pinned, only page content scrolls */}
      <div className="flex-1 flex flex-col min-w-0 h-full max-h-screen overflow-hidden bg-[#F0F2F5]">
        {/* TOP HEADER: Fixed, never scrolls away */}
        <header className="h-16 px-4 sm:px-8 flex items-center justify-between shrink-0 bg-white border-b border-slate-300 shadow-xs z-20 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100 lg:hidden cursor-pointer shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 truncate">
                {title || 'Dashboard'}
              </h1>
              <p className="text-xs text-slate-500 font-medium -mt-0.5 truncate">
                {subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  const next = !notifOpen;
                  setNotifOpen(next);
                  if (next) loadNotifications();
                }}
                className="relative text-slate-500 hover:text-slate-800 p-2 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl border border-slate-200 shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                    <div className="flex items-center gap-2">
                      <Bell className="w-4 h-4 text-[#0D684D]" />
                      <span className="text-xs font-bold text-slate-900">Notifications</span>
                      {unreadCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">
                          {unreadCount} new
                        </span>
                      )}
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D684D] hover:underline cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Mark all read</span>
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="py-10 px-4 text-center space-y-1">
                        <Bell className="w-7 h-7 text-slate-300 mx-auto" />
                        <p className="text-xs font-semibold text-slate-700">No notifications yet</p>
                        <p className="text-[11px] text-slate-400">
                          {isAdmin ? 'User coding problem submissions and contest alerts appear here.' : 'Problem approvals, assessments, and contest announcements appear here.'}
                        </p>
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleOpenNotifItem(n)}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-start gap-2.5 cursor-pointer ${
                            !n.isRead ? 'bg-[#EBF7F2]/50' : 'bg-white'
                          }`}
                        >
                          <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${!n.isRead ? 'bg-[#0D684D]' : 'bg-slate-200'}`} />
                          <div className="space-y-0.5 min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className={`text-xs truncate ${!n.isRead ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'}`}>
                                {n.title}
                              </p>
                              {n.type === 'PROBLEM_REVIEW' && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold uppercase shrink-0">
                                  Review
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600 leading-relaxed">
                              {n.message}
                            </p>
                            {n.createdAt && (
                              <p className="text-[10px] text-slate-400 font-mono">
                                {new Date(n.createdAt).toLocaleString()}
                              </p>
                            )}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2.5 pl-3 border-l border-slate-300">
              <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs bg-[#EBF7F2] text-[#0D684D] border border-emerald-300">
                {roleInitial}
              </div>
              <span className="text-sm font-semibold text-slate-800">
                {displayName}
              </span>
            </div>
          </div>
        </header>

        {/* PAGE CONTENT: Only this container scrolls on overflow */}
        <main className="flex-1 p-6 lg:p-8 overflow-y-auto bg-[#F0F2F5]">
          {children}
        </main>
      </div>
    </div>
  );
};
