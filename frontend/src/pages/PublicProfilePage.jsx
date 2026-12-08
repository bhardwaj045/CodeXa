import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { accountApi } from '../api/accountApi';
import { ArrowLeft, ExternalLink, MapPin, Trophy } from 'lucide-react';

export const PublicProfilePage = () => {
  const { userId } = useParams();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    accountApi.getPublicProfile(userId)
      .then(({ data }) => {
        if (active) setProfile(data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Profile not found.');
      });
    return () => { active = false; };
  }, [userId]);

  return (
    <div className="min-h-screen bg-[#F0F2F5] px-4 py-8 text-slate-900">
      <div className="mx-auto max-w-3xl">
        <Link to="/leaderboard" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-[#0D684D]">
          <ArrowLeft className="h-4 w-4" /> Back to leaderboard
        </Link>
        {error ? (
          <div role="alert" className="mt-6 rounded-2xl border border-rose-200 bg-white p-6 text-rose-700">{error}</div>
        ) : !profile ? (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading profile…</div>
        ) : (
          <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="bg-gradient-to-r from-emerald-50 to-white p-6 sm:p-8">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#0D684D] text-2xl font-bold text-white">
                {profile.name?.charAt(0)?.toUpperCase() || '?'}
              </div>
              <h1 className="mt-4 text-2xl font-bold">{profile.name}</h1>
              {profile.location && <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600"><MapPin className="h-4 w-4" />{profile.location}</p>}
              <p className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-[#0D684D] ring-1 ring-emerald-100">
                <Trophy className="h-4 w-4" /> {profile.problemsSolved} solved · {profile.totalPoints} points
              </p>
            </div>
            <div className="grid gap-4 p-6 sm:grid-cols-2 sm:p-8">
              {profile.email && <ProfileField label="Email" value={profile.email} />}
              {profile.phoneNumber && <ProfileField label="Phone" value={profile.phoneNumber} />}
              {profile.dateOfBirth && <ProfileField label="Birthday" value={profile.dateOfBirth} />}
              {profile.gender && <ProfileField label="Gender" value={profile.gender} />}
              {profile.websiteUrl && <ProfileLink label="Website" href={profile.websiteUrl} />}
              {profile.githubUrl && <ProfileLink label="GitHub" href={profile.githubUrl} />}
              {profile.linkedinUrl && <ProfileLink label="LinkedIn" href={profile.linkedinUrl} />}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

const ProfileField = ({ label, value }) => (
  <div className="rounded-xl bg-slate-50 p-4">
    <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p>
    <p className="mt-1 break-words text-sm font-medium text-slate-800">{value}</p>
  </div>
);

const ProfileLink = ({ label, href }) => (
  <a href={href} target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-xl bg-slate-50 p-4 text-sm font-medium text-[#0D684D] hover:bg-emerald-50">
    {label}<ExternalLink className="h-4 w-4" />
  </a>
);
