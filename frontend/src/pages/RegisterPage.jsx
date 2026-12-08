import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../api/authApi';
import { dashboardApi } from '../api/dashboardApi';
import { ArrowLeft, X, AlertCircle, CheckCircle2, ShieldCheck, Mail } from 'lucide-react';

export const RegisterPage = () => {
  const [role, setRole] = useState('STUDENT'); // 'STUDENT' or 'ADMIN'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [adminSecretKey, setAdminSecretKey] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [capacityInfo, setCapacityInfo] = useState(null);
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpInfo, setOtpInfo] = useState('');
  const [devPreviewOtp, setDevPreviewOtp] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const { register, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Google Sign-up View & State
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [googleView, setGoogleView] = useState('choose_account'); // 'choose_account' | 'another_account'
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

  const handleOpenGoogle = () => {
    setGoogleError('');
    setGoogleView('choose_account');
    setAnotherEmail('');
    setAnotherPassword('');
    setShowAnotherPassword(false);
    setAnotherName('');
    setShowGoogleModal(true);
  };

  const handleExecuteGoogleLogin = async (selectedEmail, selectedName, pwd = null, shouldSaveToDevice = false) => {
    const targetEmail = (selectedEmail || anotherEmail).trim();
    if (!targetEmail) {
      setGoogleError('Please enter a valid Google account email address.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(targetEmail)) {
      setGoogleError('Wrong email format: Please enter a valid email address (e.g. name@gmail.com).');
      return;
    }

    if (shouldSaveToDevice || pwd !== null) {
      if (!pwd || pwd.trim().length < 6) {
        setGoogleError('Password is too short: Must be at least 6 characters long.');
        return;
      }
    }

    setGoogleLoading(true);
    setGoogleError('');
    try {
      const derivedName = selectedName || anotherName || targetEmail.split('@')[0];
      const capitalizedName = derivedName.charAt(0).toUpperCase() + derivedName.slice(1);

      const user = await loginWithGoogle({
        email: targetEmail,
        name: capitalizedName,
        password: pwd || undefined,
      });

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
      const searchParams = new URLSearchParams(location.search);
      const redirectParam = searchParams.get('redirect');
      if (redirectParam) {
        navigate(redirectParam);
      } else if (user.userRole === 'ADMIN') {
        navigate('/admin');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setGoogleError(err.response?.data?.message || err.message || 'Google sign-up failed. Please check your email and password.');
    } finally {
      setGoogleLoading(false);
    }
  };

  useEffect(() => {
    const fetchLimit = async () => {
      try {
        const res = await dashboardApi.getRegistrationLimit();
        setCapacityInfo(res.data);
      } catch (err) {
        console.error('Failed to load registration limit info', err);
      }
    };
    fetchLimit();
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const isRegistrationClosed = role === 'STUDENT' && capacityInfo && (!capacityInfo.registrationEnabled || capacityInfo.remainingSpots <= 0);

  const handleRoleToggle = (selectedRole) => {
    setRole(selectedRole);
    setError('');
  };

  const handleSendOtp = async () => {
    setError('');
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Wrong email format: Please enter a valid email address (e.g. you@example.com).');
      return;
    }
    setOtpSending(true);
    try {
      const res = await authApi.sendEmailOtp({ email: trimmedEmail, purpose: 'REGISTER' });
      const data = res.data || {};
      setOtpSent(true);
      setOtpVerified(false);
      setOtp('');
      setOtpInfo(data.message || 'Verification code sent.');
      setDevPreviewOtp(!data.deliveredViaSmtp && data.previewOtp ? data.previewOtp : '');
      setResendCooldown(30);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to send verification code.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError('');
    const trimmedEmail = email.trim();
    const trimmedOtp = otp.trim();
    if (!trimmedOtp) {
      setError('Please enter the 6-digit verification code.');
      return;
    }
    setOtpVerifying(true);
    try {
      const res = await authApi.verifyEmailOtp({ email: trimmedEmail, purpose: 'REGISTER', otp: trimmedOtp });
      setOtpVerified(Boolean(res.data?.verified ?? true));
      setOtpInfo(res.data?.message || 'Email verified successfully.');
    } catch (err) {
      setOtpVerified(false);
      setError(err.response?.data?.message || err.message || 'Verification failed.');
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (isRegistrationClosed) {
      setError('Student registration is currently closed by the administrator.');
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Wrong email format: Please enter a valid email address (e.g. you@example.com).');
      return;
    }

    if (!otpSent) {
      setError('Email verification required: Please click "Send Code" to verify your email address.');
      return;
    }

    if (!otpVerified && otp.trim().length < 6) {
      setError('Please enter the 6-digit email verification code sent to your email.');
      return;
    }

    if (password.length < 6) {
      setError('Password is too short: Must be at least 6 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter matching passwords.');
      return;
    }

    if (role === 'ADMIN' && !adminSecretKey.trim()) {
      setError("Administrator registration is restricted. Please enter the Admin Secret Key or switch to the 'Student' tab to register.");
      return;
    }

    setLoading(true);
    try {
      const user = await register(name, trimmedEmail, password, role, role === 'ADMIN' ? adminSecretKey.trim() : null, otp.trim());
      const searchParams = new URLSearchParams(location.search);
      const redirectParam = searchParams.get('redirect');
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
        setError('Registration failed');
      }
    } finally {
      setLoading(false);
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
            <span>START YOUR CODING JOURNEY</span>
          </div>

          <h1 className="text-4xl sm:text-5xl font-black text-slate-900 leading-tight tracking-tight">
            Learn Today.<br />
            <span className="text-[#0D684D]">Code Better.</span><br />
            Grow Tomorrow.
          </h1>

          <p className="text-sm text-slate-600 leading-relaxed">
            Create your account and take the next step towards becoming a confident programmer. Practice, learn and improve every day.
          </p>

          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-700">
              <div className="w-5 h-5 rounded-full bg-emerald-100 text-[#0D684D] flex items-center justify-center text-[10px] font-bold">
                ✓
              </div>
              <span>Access coding practice problems</span>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-700">
              <div className="w-5 h-5 rounded-full bg-emerald-100 text-[#0D684D] flex items-center justify-center text-[10px] font-bold">
                ✓
              </div>
              <span>Submit and evaluate your solutions</span>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-700">
              <div className="w-5 h-5 rounded-full bg-emerald-100 text-[#0D684D] flex items-center justify-center text-[10px] font-bold">
                ✓
              </div>
              <span>Monitor your coding progress</span>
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
          <p className="text-[#0D684D] font-bold">const journey = &#123;</p>
          <p className="pl-4 text-slate-600">learn: true,</p>
          <p className="pl-4 text-slate-600">practice: true,</p>
          <p className="pl-4 text-slate-600">improve: true</p>
          <p className="text-[#0D684D] font-bold">&#125;;</p>
        </div>
      </div>

      {/* RIGHT REGISTER FORM */}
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
              CREATE YOUR ACCOUNT
            </p>
            <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">
              Join CodeXa
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Enter your details to create your student account and start coding.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          {/* GOOGLE SIGN-UP BUTTON (For Student Role) */}
          {role === 'STUDENT' && (
            <div className="space-y-4">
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

              <div className="relative flex items-center justify-center">
                <div className="w-full border-t border-slate-200"></div>
                <span className="bg-white px-3 text-[11px] font-semibold text-slate-400 uppercase tracking-wider absolute">
                  or register with email
                </span>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Full Name */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your full name"
                required
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50/80 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0D684D] focus:bg-white transition-all"
              />
            </div>

            {/* Email Address + Verification Code */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700">
                  Email Address
                </label>
                {otpVerified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-[#0D684D]">
                    <CheckCircle2 className="w-3 h-3" /> Verified
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setOtpSent(false);
                    setOtpVerified(false);
                    setOtp('');
                    setOtpInfo('');
                    setDevPreviewOtp('');
                    setResendCooldown(0);
                    if (error) setError('');
                  }}
                  placeholder="you@example.com"
                  required
                  className={`flex-1 px-4 py-3 rounded-xl border text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-all ${
                    email.trim().length === 0
                      ? 'border-slate-200 bg-slate-50/80 focus:border-[#0D684D] focus:bg-white'
                      : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
                      ? 'border-emerald-500 bg-emerald-50/20 focus:border-emerald-600 focus:bg-white'
                      : 'border-rose-400 bg-rose-50/20 focus:border-rose-500 focus:bg-white'
                  }`}
                />
                <button
                  type="button"
                  onClick={handleSendOtp}
                  disabled={otpSending || resendCooldown > 0 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())}
                  className="shrink-0 px-3.5 py-2.5 rounded-xl border border-[#0D684D] text-xs font-bold text-[#0D684D] hover:bg-emerald-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {otpSending ? 'Sending...' : resendCooldown > 0 ? `Resend (${resendCooldown}s)` : otpSent ? 'Resend' : 'Send Code'}
                </button>
              </div>
              {email.trim().length > 0 && (
                <p className={`text-[11px] font-medium flex items-center gap-1 ${
                  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? 'text-emerald-600' : 'text-rose-600'
                }`}>
                  {/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? (
                    <>✓ Email format is valid</>
                  ) : (
                    <>✕ Wrong email format (e.g. you@example.com)</>
                  )}
                </p>
              )}

              {otpSent && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-2">
                  <div className="flex items-start gap-2 text-[11px] font-medium text-emerald-900">
                    <Mail className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#0D684D]" />
                    <span>{otpInfo}</span>
                  </div>
                  {devPreviewOtp && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 flex items-center justify-between">
                      <span>Local Dev Verification Code:</span>
                      <span className="font-mono text-sm font-extrabold tracking-widest text-amber-950">{devPreviewOtp}</span>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={8}
                      value={otp}
                      onChange={(e) => {
                        setOtp(e.target.value.replace(/\D/g, ''));
                        if (otpVerified) setOtpVerified(false);
                        if (error) setError('');
                      }}
                      placeholder="Enter OTP from email"
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-mono tracking-widest text-slate-900 focus:outline-none focus:border-[#0D684D]"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyOtp}
                      disabled={otpVerifying || otpVerified || otp.trim().length < 6}
                      className="shrink-0 px-3 py-2 rounded-lg bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold disabled:opacity-50 transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {otpVerified ? 'Verified' : otpVerifying ? 'Checking...' : 'Verify'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Password */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-[11px] font-semibold text-[#0D684D] hover:underline cursor-pointer"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Create a password (min 6 characters)"
                required
                className={`w-full px-4 py-3 rounded-xl border text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-all ${
                  password.length === 0
                    ? 'border-slate-200 bg-slate-50/80 focus:border-[#0D684D] focus:bg-white'
                    : password.length >= 6
                    ? 'border-emerald-500 bg-emerald-50/20 focus:border-emerald-600 focus:bg-white'
                    : 'border-rose-400 bg-rose-50/20 focus:border-rose-500 focus:bg-white'
                }`}
              />
              {password.length > 0 && (
                <p className={`text-[11px] mt-1 font-medium flex items-center gap-1 ${
                  password.length >= 6 ? 'text-emerald-600' : 'text-rose-600'
                }`}>
                  {password.length >= 6 ? (
                    <>✓ Password length is good (6+ characters)</>
                  ) : (
                    <>✕ Password too short: at least 6 characters required ({password.length}/6)</>
                  )}
                </p>
              )}
            </div>

            {/* Confirm Password */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Confirm Password
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Re-enter your password"
                required
                className={`w-full px-4 py-3 rounded-xl border text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-all ${
                  confirmPassword.length === 0
                    ? 'border-slate-200 bg-slate-50/80 focus:border-[#0D684D] focus:bg-white'
                    : confirmPassword === password
                    ? 'border-emerald-500 bg-emerald-50/20 focus:border-emerald-600 focus:bg-white'
                    : 'border-rose-400 bg-rose-50/20 focus:border-rose-500 focus:bg-white'
                }`}
              />
              {confirmPassword.length > 0 && (
                <p className={`text-[11px] mt-1 font-medium flex items-center gap-1 ${
                  confirmPassword === password ? 'text-emerald-600' : 'text-rose-600'
                }`}>
                  {confirmPassword === password ? (
                    <>✓ Passwords match</>
                  ) : (
                    <>✕ Passwords do not match</>
                  )}
                </p>
              )}
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-4 rounded-xl text-white text-sm font-semibold bg-[#0D684D] hover:bg-[#0A543E] shadow-sm transition-all flex items-center justify-center gap-1.5 active:scale-98 cursor-pointer"
            >
              <span>{loading ? 'Creating account...' : 'Create Student Account →'}</span>
            </button>
          </form>

          <p className="text-center text-xs text-slate-500 pt-2">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-[#0D684D] hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>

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
