import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../api/authApi';
import { ArrowLeft, CheckCircle2, Lock, Mail, KeyRound, X, AlertCircle, Settings, ShieldCheck } from 'lucide-react';

export const LoginPage = () => {
  const [role, setRole] = useState('STUDENT'); // 'STUDENT' or 'ADMIN'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Forgot Password Modal State
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [showForgotNewPassword, setShowForgotNewPassword] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotOtpSent, setForgotOtpSent] = useState(false);
  const [forgotOtpVerified, setForgotOtpVerified] = useState(false);
  const [forgotOtpSending, setForgotOtpSending] = useState(false);
  const [forgotOtpVerifying, setForgotOtpVerifying] = useState(false);
  const [forgotOtpInfo, setForgotOtpInfo] = useState('');
  const [forgotDevOtp, setForgotDevOtp] = useState('');
  const [forgotCooldown, setForgotCooldown] = useState(0);

  // Google Sign-in View & State
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [googleView, setGoogleView] = useState('choose_account'); // 'choose_account' | 'another_account'
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleName, setGoogleName] = useState('');
  const [anotherEmail, setAnotherEmail] = useState('');
  const [anotherPassword, setAnotherPassword] = useState('');
  const [showAnotherPassword, setShowAnotherPassword] = useState(false);
  const [anotherName, setAnotherName] = useState('');
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState('');

  // Initial Default accounts from device
  const DEFAULT_DEVICE_ACCOUNTS = [
    {
      id: 'satyam-gmail',
      name: 'Satyam Bhardwaj',
      email: 'satyambhardwaj21547@gmail.com',
      avatarBg: 'bg-gradient-to-tr from-amber-500 via-rose-500 to-indigo-600',
      avatarLetter: 'S',
    },
    {
      id: 'satyam-university',
      name: 'Satyam Bhardwaj',
      email: 'Satyam.25SCSE1010245@galgotiasuniversity.ac.in',
      avatarBg: 'bg-[#0f766e]',
      avatarLetter: 'S',
    },
    {
      id: 'raj-gmail',
      name: 'Raj',
      email: 'rajpratap4756@gmail.com',
      avatarBg: 'bg-[#ea580c]',
      avatarLetter: 'R',
    },
  ];

  // Device Google accounts saved in browser storage
  const [deviceAccounts, setDeviceAccounts] = useState(() => {
    try {
      const saved = localStorage.getItem('codexa_device_google_accounts');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Failed to parse saved device accounts', e);
    }
    return DEFAULT_DEVICE_ACCOUNTS;
  });

  const { login, loginWithGoogle, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const searchParams = new URLSearchParams(location.search);
  const redirectParam = searchParams.get('redirect');

  const handleRoleToggle = (selectedRole) => {
    setRole(selectedRole);
    setError('');
  };

  const handleOpenGoogle = () => {
    setGoogleError('');
    setGoogleView('choose_account');
    setAnotherEmail('');
    setAnotherPassword('');
    setShowAnotherPassword(false);
    setAnotherName('');
    setShowGoogleModal(true);
  };

  const handleExecuteGoogleLogin = async (selectedEmail, selectedName, password = null, shouldSaveToDevice = false) => {
    const targetEmail = (selectedEmail || anotherEmail || googleEmail).trim();
    if (!targetEmail) {
      setGoogleError('Please enter a valid Google account email address.');
      return;
    }

    // Check if email format is wrong or right
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(targetEmail)) {
      setGoogleError('Wrong email format: Please enter a valid email address (e.g. name@gmail.com).');
      return;
    }

    // Check if password is wrong (too short or missing) when entering new account
    if (shouldSaveToDevice || password !== null) {
      if (!password || password.trim().length < 6) {
        setGoogleError('Password is too short: Must be at least 6 characters long.');
        return;
      }
    }

    setGoogleLoading(true);
    setGoogleError('');
    try {
      const derivedName = selectedName || anotherName || googleName || targetEmail.split('@')[0];
      const capitalizedName = derivedName.charAt(0).toUpperCase() + derivedName.slice(1);

      const user = await loginWithGoogle({
        email: targetEmail,
        name: capitalizedName,
        password: password || undefined,
      });

      // If signing up with a new Gmail, save this Gmail into the device accounts list!
      if (shouldSaveToDevice) {
        setDeviceAccounts((prev) => {
          const exists = prev.some((acc) => acc.email.toLowerCase() === targetEmail.toLowerCase());
          if (exists) return prev;
          const bgColors = ['bg-[#0f766e]', 'bg-[#ea580c]', 'bg-[#2563eb]', 'bg-[#7c3aed]', 'bg-[#059669]', 'bg-[#c026d3]'];
          const randomBg = bgColors[prev.length % bgColors.length];
          const updated = [
            ...prev,
            {
              id: `account-${Date.now()}`,
              name: capitalizedName,
              email: targetEmail,
              avatarBg: randomBg,
              avatarLetter: capitalizedName.charAt(0).toUpperCase() || 'G',
            },
          ];
          try {
            localStorage.setItem('codexa_device_google_accounts', JSON.stringify(updated));
          } catch (e) {
            console.warn('Failed to save to localStorage', e);
          }
          return updated;
        });
      }

      setShowGoogleModal(false);
      if (redirectParam) {
        navigate(redirectParam);
      } else if (user.userRole === 'ADMIN') {
        navigate('/admin');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setGoogleError(err.response?.data?.message || err.message || 'Google sign-in failed. Please check your email and password.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Wrong email format: Please enter a valid email address (e.g. name@example.com).');
      return;
    }

    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);

    try {
      const user = await login(email, password, role);

      // Strict enforcement: Ensure authenticated user role matches the selected role
      if (role === 'ADMIN' && user.userRole !== 'ADMIN') {
        logout();
        setError("Access Denied: This account is a Student account, not an Administrator. Please select the 'Student' tab to sign in.");
        return;
      }

      if (role === 'STUDENT' && user.userRole === 'ADMIN') {
        logout();
        setError("Access Denied: This account is an Administrator account, not a Student. Please select the 'Admin' tab to sign in.");
        return;
      }

      if (redirectParam) {
        navigate(redirectParam);
      } else if (user.userRole === 'ADMIN') {
        navigate('/admin');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      if (err.response?.data?.message) {
        setError(err.response.data.message);
      } else if (err.message) {
        setError(err.message);
      } else if (err.code === 'ERR_NETWORK' || !err.response) {
        setError('Cannot connect to backend server. Please make sure the backend is running on http://localhost:8080.');
      } else {
        setError('Invalid email or password');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (forgotCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setForgotCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [forgotCooldown]);

  const resetForgotOtpState = () => {
    setForgotOtp('');
    setForgotOtpSent(false);
    setForgotOtpVerified(false);
    setForgotOtpInfo('');
    setForgotDevOtp('');
    setForgotCooldown(0);
  };

  const handleSendForgotOtp = async () => {
    setForgotError('');
    setForgotSuccess('');
    const targetEmail = forgotEmail.trim();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setForgotError('Please enter a valid registered email address.');
      return;
    }
    setForgotOtpSending(true);
    try {
      const res = await authApi.sendEmailOtp({ email: targetEmail, purpose: 'FORGOT_PASSWORD' });
      const data = res.data || {};
      setForgotOtpSent(true);
      setForgotOtpVerified(false);
      setForgotOtp('');
      setForgotOtpInfo(data.message || 'Verification code sent.');
      setForgotDevOtp(!data.deliveredViaSmtp && data.previewOtp ? data.previewOtp : '');
      setForgotCooldown(30);
    } catch (err) {
      setForgotError(err.response?.data?.message || err.message || 'Failed to send verification code.');
    } finally {
      setForgotOtpSending(false);
    }
  };

  const handleVerifyForgotOtp = async () => {
    setForgotError('');
    const targetEmail = forgotEmail.trim();
    const trimmedOtp = forgotOtp.trim();
    if (!trimmedOtp) {
      setForgotError('Please enter the 6-digit verification code.');
      return;
    }
    setForgotOtpVerifying(true);
    try {
      const res = await authApi.verifyEmailOtp({ email: targetEmail, purpose: 'FORGOT_PASSWORD', otp: trimmedOtp });
      setForgotOtpVerified(Boolean(res.data?.verified ?? true));
      setForgotOtpInfo(res.data?.message || 'Email verified successfully.');
    } catch (err) {
      setForgotOtpVerified(false);
      setForgotError(err.response?.data?.message || err.message || 'Invalid verification code.');
    } finally {
      setForgotOtpVerifying(false);
    }
  };

  // Reset Password Handler
  const handleResetPassword = async (e) => {
    e.preventDefault();
    setForgotError('');
    setForgotSuccess('');

    const targetEmail = forgotEmail.trim();
    if (!targetEmail) {
      setForgotError('Please enter your account email address.');
      return;
    }
    if (!forgotOtpSent) {
      setForgotError('Please click "Send Code" and verify your email OTP first.');
      return;
    }
    if (!forgotOtpVerified && forgotOtp.trim().length < 6) {
      setForgotError('Please enter the 6-digit verification code sent to your email.');
      return;
    }
    if (forgotNewPassword.length < 6) {
      setForgotError('New password must be at least 6 characters long.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setForgotError('Passwords do not match.');
      return;
    }

    setForgotLoading(true);
    try {
      const res = await authApi.resetPassword({
        email: targetEmail,
        otp: forgotOtp.trim(),
        newPassword: forgotNewPassword,
      });

      setForgotSuccess(res.data?.message || 'Password updated successfully! You can now log in.');
      setEmail(targetEmail);
      setPassword(forgotNewPassword);

      setTimeout(() => {
        setShowForgotModal(false);
        setForgotSuccess('');
        setForgotNewPassword('');
        setForgotConfirmPassword('');
        resetForgotOtpState();
      }, 1800);
    } catch (err) {
      setForgotError(err.response?.data?.message || err.message || 'Failed to reset password. Please check your email.');
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-white font-sans antialiased text-slate-900">
      {/* LEFT MINT HERO PANEL */}
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-emerald-50/80 via-teal-50/50 to-slate-50 border-r border-slate-200/80 p-12 flex-col justify-between relative overflow-hidden">
        {/* Brand */}
        <Link to="/" className="flex items-center gap-2.5 z-10 group cursor-pointer w-fit">
          <div className="w-9 h-9 rounded-xl bg-[#0D684D] text-white flex items-center justify-center font-mono font-bold text-sm shadow-sm group-hover:scale-105 transition-transform">
            &lt;/&gt;
          </div>
          <span className="text-xl font-bold tracking-tight text-slate-900">
            CodeXa
          </span>
        </Link>

        {/* Hero Copy */}
        <div className="max-w-md z-10 space-y-6">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0D684D] uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-[#0D684D]"></span>
            <span>YOUR CODING JOURNEY STARTS HERE</span>
          </div>

          <h1 className="text-4xl sm:text-5xl font-black text-slate-900 leading-tight tracking-tight">
            Think Code.<br />
            <span className="text-[#0D684D]">Build Skills.</span><br />
            Crack Interviews.
          </h1>

          <p className="text-sm text-slate-600 leading-relaxed">
            Practice coding problems, strengthen your problem-solving skills and prepare yourself for technical interviews.
          </p>

          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-700">
              <div className="w-5 h-5 rounded-full bg-emerald-100 text-[#0D684D] flex items-center justify-center shrink-0">
                ✓
              </div>
              <span>Curated problem sets & real-world challenges</span>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-700">
              <div className="w-5 h-5 rounded-full bg-emerald-100 text-[#0D684D] flex items-center justify-center shrink-0">
                ✓
              </div>
              <span>Multi-language code execution engine</span>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-700">
              <div className="w-5 h-5 rounded-full bg-emerald-100 text-[#0D684D] flex items-center justify-center shrink-0">
                ✓
              </div>
              <span>Improve your programming skills</span>
            </div>
          </div>
        </div>

        {/* Code Mockup Card at Bottom */}
        <div className="bg-white rounded-2xl p-5 shadow-md border border-slate-200/80 max-w-sm z-10 font-mono text-xs text-slate-800">
          <div className="flex gap-1.5 mb-3">
            <div className="w-2.5 h-2.5 rounded-full bg-slate-200"></div>
            <div className="w-2.5 h-2.5 rounded-full bg-slate-200"></div>
            <div className="w-2.5 h-2.5 rounded-full bg-slate-200"></div>
          </div>
          <p className="text-[#0D684D] font-bold">function solveProblem() &#123;</p>
          <p className="pl-4 text-slate-600">const skills = "practice";</p>
          <p className="pl-4 text-slate-600">return skills + " + consistency";</p>
          <p className="text-[#0D684D] font-bold">&#125;</p>
        </div>
      </div>

      {/* RIGHT SIGN IN FORM */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8 sm:p-12 bg-white">
        <div className="w-full max-w-sm space-y-6">
          <div className="flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 font-medium transition-colors group"
            >
              <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
              <span>Back to Home</span>
            </Link>
            <Link to="/" className="lg:hidden flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <span className="text-[#0D684D]">&lt;/&gt;</span> CodeXa
            </Link>
          </div>

          <div>
            <p className="text-xs font-bold text-[#0D684D] uppercase tracking-wider mb-1">
              WELCOME BACK
            </p>
            <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">
              Sign in to continue
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Enter your credentials to access your account.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          {/* Account Type Toggle */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Select your account type
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-50 border border-slate-200 rounded-xl">
              <button
                type="button"
                onClick={() => handleRoleToggle('STUDENT')}
                className={`py-2 text-xs font-bold rounded-lg transition-all ${
                  role === 'STUDENT'
                    ? 'bg-white text-[#0D684D] border border-emerald-300 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Student
              </button>
              <button
                type="button"
                onClick={() => handleRoleToggle('ADMIN')}
                className={`py-2 text-xs font-bold rounded-lg transition-all ${
                  role === 'ADMIN'
                    ? 'bg-white text-slate-900 border border-slate-300 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Admin
              </button>
            </div>
          </div>

          {/* GOOGLE SIGN-IN BUTTON (For Student Role) */}
          {role === 'STUDENT' && (
            <button
              type="button"
              onClick={handleOpenGoogle}
              disabled={googleLoading}
              className="w-full py-3 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold shadow-xs transition-all flex items-center justify-center gap-3 hover:border-slate-400 active:scale-[0.98] cursor-pointer disabled:opacity-60"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>{googleLoading ? 'Connecting...' : 'Continue with Google'}</span>
            </button>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email Address */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                required
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50/80 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0D684D] focus:bg-white transition-all"
              />
            </div>

            {/* Password */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Password
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="text-[11px] font-semibold text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                  <span className="text-slate-300">•</span>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(email || '');
                      setForgotError('');
                      setForgotSuccess('');
                      resetForgotOtpState();
                      setShowForgotModal(true);
                    }}
                    className="text-[11px] font-semibold text-[#0D684D] hover:underline transition-colors cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50/80 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0D684D] focus:bg-white transition-all"
              />
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-4 rounded-xl text-white text-sm font-semibold bg-[#0D684D] hover:bg-[#0A543E] shadow-sm transition-all flex items-center justify-center gap-1.5 active:scale-98 cursor-pointer disabled:opacity-60"
            >
              <span>{loading ? 'Signing in...' : `Sign in as ${role === 'ADMIN' ? 'Admin' : 'Student'} →`}</span>
            </button>
          </form>

          {role === 'ADMIN' ? (
            <p className="text-center text-xs text-slate-400 pt-1">
              Admin credentials are provisioned by system administrators.
            </p>
          ) : (
            <p className="text-center text-xs text-slate-500 pt-1">
              New to CodeXa?{' '}
              <Link
                to={redirectParam ? `/register?redirect=${encodeURIComponent(redirectParam)}` : "/register"}
                className="font-semibold text-[#0D684D] hover:underline"
              >
                Create an account
              </Link>
            </p>
          )}
        </div>
      </div>

      {/* FORGOT PASSWORD MODAL */}
      {showForgotModal && createPortal(
        <div className="fixed inset-0 z-[9999] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-5 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-[#0D684D] flex items-center justify-center">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Reset your password</h3>
                  <p className="text-xs text-slate-500">Update your CodeXa account credentials</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {forgotError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{forgotError}</span>
              </div>
            )}

            {forgotSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{forgotSuccess}</span>
              </div>
            )}

            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Registered Email Address *
                  </label>
                  {forgotOtpVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-[#0D684D]">
                      <CheckCircle2 className="w-3 h-3" /> Verified
                    </span>
                  )}
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => {
                        setForgotEmail(e.target.value);
                        resetForgotOtpState();
                        setForgotError('');
                      }}
                      placeholder="Enter your account email"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D684D]"
                    />
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  </div>
                  <button
                    type="button"
                    onClick={handleSendForgotOtp}
                    disabled={forgotOtpSending || forgotCooldown > 0 || !forgotEmail.trim()}
                    className="shrink-0 px-3.5 py-2.5 rounded-xl border border-[#0D684D] text-xs font-bold text-[#0D684D] hover:bg-emerald-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {forgotOtpSending ? 'Sending...' : forgotCooldown > 0 ? `${forgotCooldown}s` : forgotOtpSent ? 'Resend' : 'Send Code'}
                  </button>
                </div>
              </div>

              {forgotOtpSent && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-2">
                  <p className="text-[11px] font-medium text-emerald-900">{forgotOtpInfo}</p>
                  {forgotDevOtp && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 flex items-center justify-between">
                      <span>Local Dev Verification Code:</span>
                      <span className="font-mono text-sm font-extrabold tracking-widest text-amber-950">{forgotDevOtp}</span>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={8}
                      value={forgotOtp}
                      onChange={(e) => {
                        setForgotOtp(e.target.value.replace(/\D/g, ''));
                        if (forgotOtpVerified) setForgotOtpVerified(false);
                        setForgotError('');
                      }}
                      placeholder="Enter OTP from email"
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D684D]"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyForgotOtp}
                      disabled={forgotOtpVerifying || forgotOtpVerified || forgotOtp.trim().length < 6}
                      className="shrink-0 px-3 py-2 rounded-lg bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold disabled:opacity-50 transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {forgotOtpVerified ? 'Verified' : forgotOtpVerifying ? 'Checking...' : 'Verify'}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    New Password *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowForgotNewPassword(!showForgotNewPassword)}
                    className="text-[11px] font-semibold text-[#0D684D] hover:underline"
                  >
                    {showForgotNewPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showForgotNewPassword ? 'text' : 'password'}
                    required
                    value={forgotNewPassword}
                    onChange={(e) => setForgotNewPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D684D]"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Confirm New Password *
                </label>
                <div className="relative">
                  <input
                    type={showForgotNewPassword ? 'text' : 'password'}
                    required
                    value={forgotConfirmPassword}
                    onChange={(e) => setForgotConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D684D]"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="px-5 py-2 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold shadow-md transition-all flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {forgotLoading ? 'Updating...' : 'Reset Password'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* AUTHENTIC GOOGLE "CHOOSE AN ACCOUNT" MODAL (DARK THEME EXACT REPLICA) */}
      {showGoogleModal && createPortal(
        <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#131314] text-white rounded-[28px] max-w-2xl w-full shadow-2xl border border-[#3c4043] overflow-hidden animate-in zoom-in-95 font-sans">
            {/* Top Google Header Bar */}
            <div className="flex items-center justify-between px-6 sm:px-8 pt-5 pb-3 border-b border-[#28292a]">
              <div className="flex items-center gap-2.5">
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span className="text-xs font-medium text-[#e8eaed]">Sign in with Google</span>
              </div>
              <button
                type="button"
                onClick={() => setShowGoogleModal(false)}
                className="p-1 rounded-full text-slate-400 hover:text-white hover:bg-[#28292a] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {googleError && (
              <div className="mx-6 sm:mx-8 mt-4 p-3 rounded-xl bg-rose-950/80 border border-rose-800 text-xs font-medium text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{googleError}</span>
              </div>
            )}

            {/* Main Content Grid: Left branding, Right accounts */}
            <div className="grid grid-cols-1 md:grid-cols-2 p-6 sm:p-8 gap-8 items-start">
              {/* Left Column: CodeXa Branding */}
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-xl bg-[#0D684D] text-white font-mono font-bold text-lg flex items-center justify-center shadow-md border border-emerald-500/30">
                  &lt;/&gt;
                </div>
                <h2 className="text-3xl sm:text-4xl font-normal text-white tracking-tight leading-tight pt-2">
                  Choose an account
                </h2>
                <p className="text-sm text-[#e8eaed]">
                  to continue to <span className="text-[#8ab4f8] font-medium hover:underline cursor-pointer">CodeXa</span>
                </p>
              </div>

              {/* Right Column: Account List or "Use another account" view */}
              <div>
                {googleView === 'choose_account' ? (
                  <div className="space-y-1">
                    <div className="divide-y divide-[#3c4043] border-b border-[#3c4043]">
                      {/* Dynamically list all device accounts */}
                      {deviceAccounts.map((account) => (
                        <button
                          key={account.id || account.email}
                          type="button"
                          onClick={() => handleExecuteGoogleLogin(account.email, account.name)}
                          disabled={googleLoading}
                          className="w-full py-3.5 px-3 rounded-xl hover:bg-[#28292a] transition-colors flex items-center gap-3.5 text-left group cursor-pointer"
                        >
                          <div className={`w-9 h-9 rounded-full ${account.avatarBg || 'bg-indigo-600'} text-white font-bold text-sm flex items-center justify-center shrink-0 ring-1 ring-white/10 shadow-sm`}>
                            {account.avatarLetter || account.name?.charAt(0) || 'G'}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium text-[#e8eaed] group-hover:text-white truncate">
                              {account.name}
                            </div>
                            <div className="text-xs text-[#9aa0a6] truncate font-mono text-[11px]">
                              {account.email}
                            </div>
                          </div>
                        </button>
                      ))}

                      {/* Option: Use another account */}
                      <button
                        type="button"
                        onClick={() => {
                          setGoogleError('');
                          setAnotherEmail('');
                          setAnotherPassword('');
                          setShowAnotherPassword(false);
                          setAnotherName('');
                          setGoogleView('another_account');
                        }}
                        className="w-full py-3.5 px-3 rounded-xl hover:bg-[#28292a] transition-colors flex items-center gap-3.5 text-left group cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-full border border-[#5f6368] text-[#e8eaed] flex items-center justify-center shrink-0">
                          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M5.121 17.804A13.937 13.937 0 0112 16c2.5 0 4.847.655 6.879 1.804M15 10a3 3 0 11-6 0 3 3 0 016 0zm6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        </div>
                        <div className="text-sm font-medium text-[#e8eaed] group-hover:text-white">
                          Use another account
                        </div>
                      </button>
                    </div>

                    {/* Footer Policy Notes */}
                    <div className="pt-6 text-xs text-[#9aa0a6] leading-relaxed">
                      Before using this app, you can review CodeXa’s{' '}
                      <span className="text-[#8ab4f8] hover:underline cursor-pointer">Privacy Policy</span> and{' '}
                      <span className="text-[#8ab4f8] hover:underline cursor-pointer">Terms of Service</span>.
                    </div>
                  </div>
                ) : (
                  /* Form for "Use another account": Takes Gmail + Password, signs in and saves to device */
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleExecuteGoogleLogin(anotherEmail, anotherName, anotherPassword, true);
                    }}
                    className="space-y-4 animate-in fade-in-50"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setGoogleError('');
                          setGoogleView('choose_account');
                        }}
                        className="text-xs text-[#8ab4f8] hover:underline flex items-center gap-1 mb-2 cursor-pointer font-medium"
                      >
                        ← Back to account list
                      </button>
                      <h3 className="text-base font-medium text-white">
                        Sign in with Google
                      </h3>
                      <p className="text-xs text-[#9aa0a6] mt-0.5">
                        Enter your Gmail and password to sign in and save this account to your device
                      </p>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[#e8eaed] mb-1">
                        Gmail address *
                      </label>
                      <input
                        type="email"
                        required
                        value={anotherEmail}
                        onChange={(e) => {
                          setAnotherEmail(e.target.value);
                          if (googleError) setGoogleError('');
                        }}
                        placeholder="yourname@gmail.com"
                        className={`w-full px-3.5 py-2.5 rounded-lg border bg-[#1e1f20] text-white text-sm focus:outline-none transition-colors ${
                          anotherEmail.trim().length === 0
                            ? 'border-[#5f6368] focus:border-[#8ab4f8]'
                            : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(anotherEmail.trim())
                            ? 'border-emerald-500 focus:border-emerald-400'
                            : 'border-rose-500 focus:border-rose-400'
                        }`}
                      />
                      {anotherEmail.trim().length > 0 && (
                        <p className={`text-[11px] mt-1 font-medium flex items-center gap-1 ${
                          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(anotherEmail.trim())
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                        }`}>
                          {/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(anotherEmail.trim()) ? (
                            <>✓ Email format is correct</>
                          ) : (
                            <>✕ Wrong email format (e.g. name@gmail.com)</>
                          )}
                        </p>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[11px] font-medium text-[#e8eaed]">
                          Password *
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowAnotherPassword(!showAnotherPassword)}
                          className="text-[11px] text-[#8ab4f8] hover:underline cursor-pointer"
                        >
                          {showAnotherPassword ? 'Hide' : 'Show'}
                        </button>
                      </div>
                      <input
                        type={showAnotherPassword ? 'text' : 'password'}
                        required
                        value={anotherPassword}
                        onChange={(e) => {
                          setAnotherPassword(e.target.value);
                          if (googleError) setGoogleError('');
                        }}
                        placeholder="Enter your password (min 6 characters)"
                        className={`w-full px-3.5 py-2.5 rounded-lg border bg-[#1e1f20] text-white text-sm focus:outline-none transition-colors ${
                          anotherPassword.length === 0
                            ? 'border-[#5f6368] focus:border-[#8ab4f8]'
                            : anotherPassword.length >= 6
                            ? 'border-emerald-500 focus:border-emerald-400'
                            : 'border-rose-500 focus:border-rose-400'
                        }`}
                      />
                      {anotherPassword.length > 0 && (
                        <p className={`text-[11px] mt-1 font-medium flex items-center gap-1 ${
                          anotherPassword.length >= 6 ? 'text-emerald-400' : 'text-rose-400'
                        }`}>
                          {anotherPassword.length >= 6 ? (
                            <>✓ Password length is good (6+ characters)</>
                          ) : (
                            <>✕ Password too short: at least 6 characters required ({anotherPassword.length}/6)</>
                          )}
                        </p>
                      )}
                      <p className="text-[11px] text-[#9aa0a6] mt-1.5 flex items-center gap-1">
                        🔒 Authenticates existing accounts or creates a new student account &amp; saves to this device
                      </p>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[#e8eaed] mb-1">
                        Your Name (Optional)
                      </label>
                      <input
                        type="text"
                        value={anotherName}
                        onChange={(e) => setAnotherName(e.target.value)}
                        placeholder="e.g. Satyam Bhardwaj"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#5f6368] bg-[#1e1f20] text-white text-sm focus:border-[#8ab4f8] focus:outline-none focus:ring-1 focus:ring-[#8ab4f8]"
                      />
                    </div>

                    <div className="flex items-center justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setGoogleView('choose_account')}
                        className="px-4 py-2 text-xs font-medium text-[#8ab4f8] hover:bg-[#28292a] rounded-full transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={googleLoading}
                        className="px-6 py-2 rounded-full bg-[#8ab4f8] hover:bg-[#a8c7fa] text-[#040c19] text-xs font-semibold shadow-md transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {googleLoading ? 'Signing in...' : 'Sign In & Save to Device'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
