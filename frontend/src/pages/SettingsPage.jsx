import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { accountApi } from '../api/accountApi';
import { useAuth } from '../context/AuthContext';
import {
  AlertCircle,
  Apple,
  Check,
  ExternalLink,
  Github,
  LoaderCircle,
  LockKeyhole,
  Monitor,
  Save,
  ShieldAlert,
  Trash2,
  UserRound,
} from 'lucide-react';

const profileFields = [
  'accountId',
  'name',
  'phoneNumber',
  'dateOfBirth',
  'gender',
  'location',
  'websiteUrl',
  'githubUrl',
  'linkedinUrl',
  'showEmail',
  'showPhoneNumber',
  'showDateOfBirth',
  'showProfileInfo',
];

const fieldClass = 'mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#0D684D] focus:ring-2 focus:ring-emerald-100';

const tabs = [
  { id: 'account', label: 'Account', icon: LockKeyhole },
  { id: 'profile', label: 'Profile Settings', icon: UserRound },
  { id: 'privacy', label: 'Privacy', icon: LockKeyhole },
];

const SettingSwitch = ({ label, description, checked, onChange }) => (
  <div className="flex items-center justify-between gap-5 border-b border-slate-100 py-4 last:border-b-0">
    <div>
      <p className="text-sm font-semibold text-slate-800">{label}</p>
      <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#0D684D] focus:ring-offset-2 ${
        checked ? 'bg-[#0D684D]' : 'bg-slate-300'
      }`}
    >
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  </div>
);

export const SettingsPage = () => {
  const { updateUser, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('account');
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [securityError, setSecurityError] = useState('');
  const [providerStatus, setProviderStatus] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [busyProvider, setBusyProvider] = useState('');
  const [revokingSession, setRevokingSession] = useState(null);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '' });
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleting, setDeleting] = useState(false);

  const refreshSecurity = async () => {
    try {
      const [providers, deviceSessions] = await Promise.all([
        accountApi.getOAuthStatus(),
        accountApi.getSessions(),
      ]);
      setProviderStatus(providers.data || []);
      setSessions(deviceSessions.data || []);
    } catch (requestError) {
      setSecurityError(requestError.response?.data?.message || 'Could not load account security settings.');
    }
  };

  useEffect(() => {
    let active = true;
    accountApi.getProfile()
      .then(({ data }) => {
        if (active) {
          setProfile(data);
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Could not load your profile settings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    refreshSecurity();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('oauth') === 'connected') {
      setSecurityError('');
      setPasswordMessage('Social account connected.');
      refreshSecurity();
      navigate('/settings', { replace: true });
    } else if (params.has('oauthError')) {
      setSecurityError(params.get('oauthError') || 'Could not connect the social account.');
      navigate('/settings', { replace: true });
    }
  }, [location.search]);

  const setField = (field, value) => {
    setProfile((current) => ({ ...current, [field]: value }));
    setSaved(false);
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const payload = Object.fromEntries(profileFields.map((field) => [field, profile[field]]));
      const { data } = await accountApi.updateProfile(payload);
      setProfile(data);
      updateUser({ name: data.name });
      setSaved(true);
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.response?.data?.error || 'Could not save your settings.');
    } finally {
      setSaving(false);
    }
  };

  const beginOAuthLink = async (provider) => {
    setBusyProvider(provider);
    setSecurityError('');
    try {
      const { data } = await accountApi.beginOAuthLink(provider);
      window.location.assign(data.authorizationUrl);
    } catch (requestError) {
      setSecurityError(requestError.response?.data?.message || 'Could not start account connection.');
      setBusyProvider('');
    }
  };

  const disconnectProvider = async (provider, label) => {
    if (!window.confirm(`Disconnect your ${label} account from CodeXa?`)) return;
    setBusyProvider(provider);
    setSecurityError('');
    try {
      await accountApi.disconnectOAuth(provider);
      await refreshSecurity();
    } catch (requestError) {
      setSecurityError(requestError.response?.data?.message || 'Could not disconnect the account.');
    } finally {
      setBusyProvider('');
    }
  };

  const revokeDevice = async (session) => {
    setRevokingSession(session.id);
    setSecurityError('');
    try {
      await accountApi.revokeSession(session.id);
      await refreshSecurity();
    } catch (requestError) {
      setSecurityError(requestError.response?.data?.message || 'Could not sign out this device.');
    } finally {
      setRevokingSession(null);
    }
  };

  const changePassword = async () => {
    setPasswordSaving(true);
    setPasswordMessage('');
    setSecurityError('');
    try {
      await accountApi.changePassword(passwordForm);
      setPasswordForm({ currentPassword: '', newPassword: '' });
      setPasswordMessage('Password updated. Other devices have been signed out.');
      await refreshSecurity();
    } catch (requestError) {
      setSecurityError(requestError.response?.data?.message || 'Could not update your password.');
    } finally {
      setPasswordSaving(false);
    }
  };

  const deleteAccount = async () => {
    setDeleting(true);
    setSecurityError('');
    try {
      await accountApi.deleteAccount({
        currentPassword: deletePassword,
        confirmation: deleteConfirmation,
      });
      await logout({ revokeSession: false });
      navigate('/login', { replace: true });
    } catch (requestError) {
      setSecurityError(requestError.response?.data?.message || 'Could not delete the account.');
      setDeleting(false);
    }
  };

  const currentTab = tabs.find((tab) => tab.id === activeTab);

  return (
    <AppLayout title="Settings">
      <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <h2 className="px-3 py-2 text-lg font-bold text-slate-900">Settings</h2>
          <nav aria-label="Settings sections" className="mt-2 space-y-1">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                type="button"
                key={id}
                onClick={() => setActiveTab(id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                  activeTab === id ? 'bg-slate-100 text-slate-900' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </nav>
        </aside>

        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="mb-6 border-b border-slate-100 pb-5">
            <h2 className="text-xl font-bold text-slate-900">{currentTab?.label}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {activeTab === 'privacy'
                ? 'Choose which profile details other people can see.'
                : activeTab === 'profile'
                  ? 'Manage the information shown on your CodeXa profile.'
                  : 'Manage your sign-in details and contact information.'}
            </p>
          </div>

          {error && (
            <div role="alert" className="mb-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {securityError && (
            <div role="alert" className="mb-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{securityError}</span>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
              <LoaderCircle className="h-4 w-4 animate-spin" /> Loading settings…
            </div>
          ) : profile ? (
            <form onSubmit={saveProfile}>
              {activeTab === 'account' && (
                <div className="space-y-5">
                  <div className="rounded-xl border border-slate-200 divide-y divide-slate-100">
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">Account ID</p>
                      </div>
                      <input
                        type="text"
                        required
                        maxLength={9}
                        value={profile.accountId || ''}
                        onChange={(event) => setField('accountId', event.target.value)}
                        className={`${fieldClass} mt-0 max-w-xs font-mono`}
                        aria-label="CodeXa account ID"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">Email</p>
                      </div>
                      <span className="text-sm text-slate-600">{profile.email}</span>
                    </div>
                  </div>
                  <label className="block text-sm font-semibold text-slate-700">
                    Phone number
                    <input
                      type="tel"
                      maxLength={32}
                      value={profile.phoneNumber || ''}
                      onChange={(event) => setField('phoneNumber', event.target.value)}
                      className={fieldClass}
                      placeholder="Enter your phone number (optional)"
                    />
                  </label>
                  <div className="rounded-xl border border-slate-200 p-4">
                    <h3 className="font-bold text-slate-900">Password</h3>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <input
                        type="password"
                        autoComplete="current-password"
                        value={passwordForm.currentPassword}
                        onChange={(event) => setPasswordForm((current) => ({ ...current, currentPassword: event.target.value }))}
                        className={fieldClass}
                        placeholder="Current password"
                        aria-label="Current password"
                      />
                      <input
                        type="password"
                        autoComplete="new-password"
                        minLength={8}
                        value={passwordForm.newPassword}
                        onChange={(event) => setPasswordForm((current) => ({ ...current, newPassword: event.target.value }))}
                        className={fieldClass}
                        placeholder="New password (at least 8 characters)"
                        aria-label="New password"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={passwordSaving || !passwordForm.currentPassword || !passwordForm.newPassword}
                      onClick={changePassword}
                      className="mt-3 rounded-xl bg-[#0D684D] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none"
                    >
                      {passwordSaving ? 'Updating…' : 'Update password'}
                    </button>
                    {passwordMessage && <p role="status" className="mt-2 text-xs font-medium text-emerald-700">{passwordMessage}</p>}
                  </div>

                  <section className="rounded-xl border border-slate-200 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-bold text-slate-900">Social Accounts</h3>
                        <p className="mt-1 text-xs text-slate-500">Connect an identity provider for account recovery and sign-in.</p>
                      </div>
                      <ExternalLink className="h-4 w-4 text-slate-400" />
                    </div>
                    <div className="mt-3 divide-y divide-slate-100">
                      {[
                        { id: 'GOOGLE', label: 'Google', icon: ExternalLink },
                        { id: 'GITHUB', label: 'GitHub', icon: Github },
                        { id: 'APPLE', label: 'Apple', icon: Apple },
                        { id: 'LINKEDIN', label: 'LinkedIn', icon: ExternalLink },
                      ].map(({ id: provider, label, icon: ProviderIcon }) => {
                        const status = providerStatus.find((item) => item.provider === provider);
                        return (
                          <div key={provider} className="flex flex-wrap items-center justify-between gap-3 py-3">
                            <div className="flex items-center gap-3">
                              <ProviderIcon className="h-4 w-4 text-slate-500" />
                              <div>
                                <p className="text-sm font-semibold text-slate-800">{label}</p>
                                <p className="text-xs text-slate-500">
                                  {status?.connected ? status.email || 'Connected' : status?.configured ? 'Not connected' : 'Provider setup required'}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={!status?.configured && !status?.connected || busyProvider === provider}
                              onClick={() => status?.connected ? disconnectProvider(provider, label) : beginOAuthLink(provider)}
                              className={`rounded-lg px-3.5 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
                                status?.connected ? 'bg-slate-100 text-slate-700 hover:bg-slate-200' : 'bg-[#0D684D] text-white hover:bg-emerald-800'
                              }`}
                              title={!status?.configured && !status?.connected ? 'Configure this provider’s OAuth credentials on the backend.' : undefined}
                            >
                              {busyProvider === provider ? 'Please wait…' : status?.connected ? 'Disconnect' : status?.configured ? 'Connect' : 'Unavailable'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  <section className="rounded-xl border border-slate-200 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-bold text-slate-900">Signed-in devices</h3>
                        <p className="mt-1 text-xs text-slate-500">Sign out other sessions. Device names are inferred from the browser.</p>
                      </div>
                      <Monitor className="h-4 w-4 text-slate-400" />
                    </div>
                    <div className="mt-3 divide-y divide-slate-100">
                      {sessions.map((session) => (
                        <div key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                          <div>
                            <p className="text-sm font-semibold text-slate-800">{session.deviceName}</p>
                            <p className="mt-1 text-xs text-slate-500">
                              {session.browserName} on {session.operatingSystem} · Session #{session.id}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {session.current ? 'Current session' : `Last active ${new Date(session.lastSeenAt).toLocaleString()}`}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={session.current || revokingSession === session.id}
                            onClick={() => revokeDevice(session)}
                            className="rounded-lg bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {session.current ? 'This device' : revokingSession === session.id ? 'Signing out…' : 'Sign out'}
                          </button>
                        </div>
                      ))}
                      {sessions.length === 0 && <p className="py-3 text-sm text-slate-500">No active devices were found.</p>}
                    </div>
                  </section>

                  <section className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
                    <div className="flex items-start gap-3">
                      <ShieldAlert className="mt-0.5 h-5 w-5 text-rose-600" />
                      <div className="flex-1">
                        <h3 className="font-bold text-rose-700">Danger Zone</h3>
                        <p className="mt-1 text-xs leading-5 text-rose-700/80">
                          Permanently remove this account, its created content, and all dependent learner records. This cannot be undone.
                        </p>
                        {!deleteOpen ? (
                          <button type="button" onClick={() => setDeleteOpen(true)} className="mt-3 inline-flex items-center gap-2 rounded-xl border border-rose-300 px-3.5 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100">
                            <Trash2 className="h-4 w-4" /> Delete account
                          </button>
                        ) : (
                          <div className="mt-4 space-y-3">
                            <input type="password" autoComplete="current-password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} className={fieldClass} placeholder="Confirm your current password" aria-label="Current password to delete account" />
                            <input value={deleteConfirmation} onChange={(event) => setDeleteConfirmation(event.target.value)} className={fieldClass} placeholder="Type DELETE to confirm" aria-label="Type DELETE to confirm account deletion" />
                            <div className="flex flex-wrap gap-2">
                              <button type="button" disabled={deleting || deleteConfirmation !== 'DELETE' || !deletePassword} onClick={deleteAccount} className="rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50">
                                {deleting ? 'Deleting…' : 'Permanently delete account'}
                              </button>
                              <button type="button" disabled={deleting} onClick={() => { setDeleteOpen(false); setDeletePassword(''); setDeleteConfirmation(''); }} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700">
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </section>
                </div>
              )}

              {activeTab === 'profile' && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="text-sm font-semibold text-slate-700">
                    Display name
                    <input required maxLength={100} value={profile.name || ''} onChange={(event) => setField('name', event.target.value)} className={fieldClass} />
                  </label>
                  <label className="text-sm font-semibold text-slate-700">
                    Gender
                    <input maxLength={40} value={profile.gender || ''} onChange={(event) => setField('gender', event.target.value)} className={fieldClass} placeholder="Optional" />
                  </label>
                  <label className="text-sm font-semibold text-slate-700">
                    Location
                    <input maxLength={160} value={profile.location || ''} onChange={(event) => setField('location', event.target.value)} className={fieldClass} placeholder="City, country" />
                  </label>
                  <label className="text-sm font-semibold text-slate-700">
                    Birthday
                    <input type="date" value={profile.dateOfBirth || ''} onChange={(event) => setField('dateOfBirth', event.target.value || null)} className={fieldClass} />
                  </label>
                  <label className="text-sm font-semibold text-slate-700">
                    Website
                    <input type="url" maxLength={2048} value={profile.websiteUrl || ''} onChange={(event) => setField('websiteUrl', event.target.value)} className={fieldClass} placeholder="https://example.com" />
                  </label>
                  <label className="text-sm font-semibold text-slate-700">
                    GitHub
                    <input type="url" maxLength={2048} value={profile.githubUrl || ''} onChange={(event) => setField('githubUrl', event.target.value)} className={fieldClass} placeholder="https://github.com/username" />
                  </label>
                  <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
                    LinkedIn
                    <input type="url" maxLength={2048} value={profile.linkedinUrl || ''} onChange={(event) => setField('linkedinUrl', event.target.value)} className={fieldClass} placeholder="https://linkedin.com/in/username" />
                  </label>
                </div>
              )}

              {activeTab === 'privacy' && (
                <div className="divide-y divide-slate-100">
                  <SettingSwitch
                    label="Show email"
                    description="Allow your email address to appear on your public profile and leaderboard."
                    checked={profile.showEmail}
                    onChange={(value) => setField('showEmail', value)}
                  />
                  <SettingSwitch
                    label="Show phone number"
                    description="Allow your phone number to appear on your public profile."
                    checked={profile.showPhoneNumber}
                    onChange={(value) => setField('showPhoneNumber', value)}
                  />
                  <SettingSwitch
                    label="Show date of birth"
                    description="Allow your birthday to appear on your public profile."
                    checked={profile.showDateOfBirth}
                    onChange={(value) => setField('showDateOfBirth', value)}
                  />
                  <SettingSwitch
                    label="Show profile information"
                    description="Allow your gender, location, website, GitHub, and LinkedIn links to appear publicly."
                    checked={profile.showProfileInfo}
                    onChange={(value) => setField('showProfileInfo', value)}
                  />
                </div>
              )}

              <div className="mt-7 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
                <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[#0D684D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60">
                  {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Save changes
                </button>
                {saved && <span role="status" className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700"><Check className="h-4 w-4" /> Saved</span>}
              </div>
            </form>
          ) : null}
        </section>
      </div>
    </AppLayout>
  );
};
