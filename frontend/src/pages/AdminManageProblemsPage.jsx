import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { problemApi } from '../api/problemApi';
import { testCaseApi } from '../api/testCaseApi';
import { AppLayout } from '../components/AppLayout';
import { DifficultyBadge } from '../components/Badge';
import {
  CheckCircle2,
  XCircle,
  Hourglass,
  Eye,
  Trash2,
  Edit3,
  Layers,
  Plus,
  X,
  UserCheck,
  Code2,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';

export const AdminManageProblemsPage = () => {
  const [problems, setProblems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | PENDING | APPROVED | REJECTED
  const [searchParams, setSearchParams] = useSearchParams();
  const [reviewProblem, setReviewProblem] = useState(null);
  const [reviewCases, setReviewCases] = useState([]);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState('');

  useEffect(() => {
    fetchProblems();
  }, []);

  const fetchProblems = async () => {
    setLoading(true);
    try {
      const res = await problemApi.getAdminProblems();
      const list = Array.isArray(res.data) ? res.data : [];
      setProblems(list);

      const reviewId = searchParams.get('review');
      if (reviewId) {
        const match = list.find((p) => String(p.id) === String(reviewId));
        if (match) {
          openReviewModal(match);
        }
      }
    } catch (err) {
      console.error('Failed to load problems', err);
    } finally {
      setLoading(false);
    }
  };

  const openReviewModal = async (prob) => {
    setReviewProblem(prob);
    setReviewNote(prob.reviewNote || '');
    setReviewCases([]);
    try {
      const res = await testCaseApi.getTestCases(prob.id, true);
      setReviewCases(Array.isArray(res.data) ? res.data : []);
    } catch {
      setReviewCases([]);
    }
  };

  const closeReviewModal = () => {
    setReviewProblem(null);
    setReviewCases([]);
    setReviewNote('');
    if (searchParams.get('review')) {
      searchParams.delete('review');
      setSearchParams(searchParams, { replace: true });
    }
  };

  const handleDecision = async (probId, decision) => {
    setReviewSaving(true);
    setFeedbackBanner('');
    try {
      const res = decision === 'APPROVE'
        ? await problemApi.approveProblem(probId, reviewNote)
        : await problemApi.rejectProblem(probId, reviewNote);
      const updated = res.data;
      setProblems((prev) => prev.map((p) => (p.id === probId ? updated : p)));
      setFeedbackBanner(
        decision === 'APPROVE'
          ? `Approved "${updated.title}" — now live in the public Problem Catalog and author notified.`
          : `Declined "${updated.title}" — kept out of Problem Catalog and author notified.`
      );
      window.dispatchEvent(new Event('codexa-refresh-notifications'));
      closeReviewModal();
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Review decision failed.');
    } finally {
      setReviewSaving(false);
    }
  };

  const handleDelete = async (id, title) => {
    if (window.confirm(`Delete "${title}"?`)) {
      try {
        await problemApi.deleteProblem(id);
        setProblems((prev) => prev.filter((p) => p.id !== id));
      } catch (err) {
        alert('Failed to delete problem: ' + err.message);
      }
    }
  };

  const pendingProblems = problems.filter((p) => p.approvalStatus === 'PENDING');
  const approvedProblems = problems.filter((p) => !p.approvalStatus || p.approvalStatus === 'APPROVED');
  const rejectedProblems = problems.filter((p) => p.approvalStatus === 'REJECTED');

  const visibleProblems = problems.filter((p) => {
    const st = p.approvalStatus || 'APPROVED';
    if (statusFilter === 'ALL') return true;
    return st === statusFilter;
  });

  const renderApprovalBadge = (status) => {
    if (status === 'PENDING') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
          <Hourglass className="w-3 h-3" /> Pending Review
        </span>
      );
    }
    if (status === 'REJECTED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
          <XCircle className="w-3 h-3" /> Declined
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-[#0D684D] border border-emerald-200">
        <CheckCircle2 className="w-3 h-3" /> Catalog Live
      </span>
    );
  };

  return (
    <AppLayout title="Manage Problems">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* TOP TITLE & ACTION BAR */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
              Manage Problems &amp; Approvals
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Review user-submitted coding problems, grant catalog approval, and manage judge test cases.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {pendingProblems.length > 0 && (
              <button
                type="button"
                onClick={() => setStatusFilter('PENDING')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold hover:bg-amber-100 transition-colors cursor-pointer"
              >
                <Hourglass className="w-3.5 h-3.5 text-amber-600" />
                <span>{pendingProblems.length} Pending Approval{pendingProblems.length === 1 ? '' : 's'}</span>
              </button>
            )}
            <Link
              to="/admin/problems/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Problem</span>
            </Link>
          </div>
        </div>

        {feedbackBanner && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#0D684D] shrink-0" />
              {feedbackBanner}
            </span>
            <button type="button" onClick={() => setFeedbackBanner('')} className="text-slate-500 hover:text-slate-800 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* FILTER TABS */}
        <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-200 rounded-2xl p-1.5 w-fit shadow-2xs">
          {[
            { key: 'ALL', label: `All (${problems.length})` },
            { key: 'PENDING', label: `Pending Review (${pendingProblems.length})` },
            { key: 'APPROVED', label: `Approved Catalog (${approvedProblems.length})` },
            { key: 'REJECTED', label: `Declined (${rejectedProblems.length})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                statusFilter === tab.key
                  ? 'bg-[#0D684D] text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* PROBLEMS LIST */}
        <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 sm:p-6 space-y-5">
          {loading ? (
            <p className="text-center py-12 text-sm text-slate-500">Loading problems...</p>
          ) : visibleProblems.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Code2 className="w-9 h-9 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">No problems match this filter</p>
              <p className="text-xs text-slate-500">Switch tabs or create a new coding problem.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {visibleProblems.map((p, idx) => (
                <div
                  key={p.id}
                  className={`py-5 first:pt-1 last:pb-1 space-y-3 ${
                    p.approvalStatus === 'PENDING' ? 'bg-amber-50/40 -mx-3 px-3 rounded-xl' : ''
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {renderApprovalBadge(p.approvalStatus)}
                        <DifficultyBadge difficulty={p.difficulty || 'EASY'} />
                        <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                          {p.topic || 'General'}
                        </span>
                        <span className="text-[11px] text-slate-500 font-medium">
                          {p.testCasesCount ?? 0} test case{(p.testCasesCount ?? 0) === 1 ? '' : 's'}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          · By <strong className="text-slate-700">{p.createdByName || 'Admin'}</strong>
                          {p.createdByEmail ? ` (${p.createdByEmail})` : ''}
                        </span>
                      </div>
                      <h3 className="font-bold text-slate-900 text-base">
                        {p.displayNumber > 0 ? `${p.displayNumber}. ` : `#${p.id} · `}{p.title}
                      </h3>
                      <p className="text-slate-600 text-xs leading-relaxed line-clamp-2">
                        {p.description}
                      </p>
                      {p.reviewNote && (
                        <p className="text-[11px] text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg inline-block">
                          <strong>Review Note:</strong> {p.reviewNote}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openReviewModal(p)}
                        className={`inline-flex items-center gap-1.5 py-2 px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                          p.approvalStatus === 'PENDING'
                            ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-2xs'
                            : 'border border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{p.approvalStatus === 'PENDING' ? 'Review & Grant' : 'Inspect'}</span>
                      </button>
                      <Link
                        to={`/admin/problems/edit/${p.id}`}
                        className="inline-flex items-center gap-1 py-2 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </Link>
                      <Link
                        to={`/admin/problems/${p.id}/test-cases`}
                        className="inline-flex items-center gap-1 py-2 px-3.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[#0D684D] text-xs font-semibold transition-colors"
                      >
                        <Layers className="w-3.5 h-3.5" /> Test Cases
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleDelete(p.id, p.title)}
                        className="inline-flex items-center gap-1 py-2 px-3.5 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ADMIN REVIEW & GRANT MODAL */}
      {reviewProblem && createPortal(
        <div className="fixed inset-0 z-[9999] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-3xl w-full p-6 sm:p-7 shadow-2xl border border-slate-200 space-y-5 my-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {renderApprovalBadge(reviewProblem.approvalStatus)}
                  <DifficultyBadge difficulty={reviewProblem.difficulty} />
                  <span className="text-xs font-semibold text-slate-500">· {reviewProblem.topic || 'General'}</span>
                </div>
                <h2 className="text-xl font-extrabold text-slate-900">{reviewProblem.title}</h2>
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[#0D684D]" />
                  Submitted by <strong className="text-slate-700">{reviewProblem.createdByName || 'User'}</strong>
                  {reviewProblem.createdByEmail ? ` (${reviewProblem.createdByEmail})` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={closeReviewModal}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <p className="font-bold uppercase tracking-wider text-slate-500 mb-1.5">Problem Statement</p>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {reviewProblem.description}
                </div>
              </div>

              {reviewProblem.problemConstraints && (
                <div>
                  <p className="font-bold uppercase tracking-wider text-slate-500 mb-1.5">Constraints</p>
                  <pre className="rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 whitespace-pre-wrap">
                    {reviewProblem.problemConstraints}
                  </pre>
                </div>
              )}

              <div>
                <p className="font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Judge Test Cases ({reviewCases.length})
                </p>
                {reviewCases.length === 0 ? (
                  <p className="text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 font-medium flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    No dedicated test cases attached yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {reviewCases.map((tc, i) => (
                      <div key={tc.id || i} className="grid sm:grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400">
                            Case #{i + 1} Input {tc.isHidden ? '(Hidden)' : '(Sample)'}
                          </span>
                          <pre className="mt-0.5 text-slate-900 whitespace-pre-wrap">{tc.inputData || '(empty)'}</pre>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400">Expected Output</span>
                          <pre className="mt-0.5 text-emerald-800 font-semibold whitespace-pre-wrap">{tc.expectedOutput || '(empty)'}</pre>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Admin Review Note (Optional — sent to problem author)
                </label>
                <textarea
                  rows={2}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Optional feedback for the contributor (e.g. Approved cleanly, or please add constraints/test cases)..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#0D684D] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <Link
                to={`/problems/${reviewProblem.id}`}
                onClick={closeReviewModal}
                className="text-xs font-bold text-[#0D684D] hover:underline"
              >
                Open Full Problem Studio →
              </Link>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={reviewSaving}
                  onClick={() => handleDecision(reviewProblem.id, 'REJECT')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Reject (Do Not Add)</span>
                </button>
                <button
                  type="button"
                  disabled={reviewSaving}
                  onClick={() => handleDecision(reviewProblem.id, 'APPROVE')}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{reviewSaving ? 'Saving...' : 'Grant & Add to Catalog'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </AppLayout>
  );
};
