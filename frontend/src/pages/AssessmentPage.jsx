import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { assessmentApi } from '../api/assessmentApi';
import { problemApi } from '../api/problemApi';
import { testCaseApi } from '../api/testCaseApi';
import { submissionApi } from '../api/submissionApi';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  Bot,
  Building2,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Code2,
  Copy,
  History,
  Lock,
  Mail,
  Maximize2,
  Play,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';

const SECTION_TYPES = [
  { value: 'QUIZ', label: 'MCQ Quiz' },
  { value: 'LONG_ANSWER', label: 'Long Answer (AI Graded)' },
  { value: 'SHORT_ANSWER', label: 'Short Answer (AI Graded)' },
  { value: 'CODING', label: 'Coding' },
];

const LANGUAGES = ['JAVA', 'PYTHON', 'JAVASCRIPT', 'CPP'];
const DURATION_PRESETS = [15, 30, 45, 60, 90, 120];
const ORGANIZATION_PRESETS = ['Google', 'Amazon', 'Microsoft', 'Meta', 'TCS', 'Infosys', 'Wipro', 'Flipkart'];
const DEFAULT_ASSESSMENT_STARTER = `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        // Write your solution here
    }
}`;
const inputClass = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#0D684D] focus:ring-2 focus:ring-emerald-100';
const buttonClass = 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D684D] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer';

const newQuestion = (type) => ({
  prompt: '',
  options: type === 'QUIZ' ? ['', '', '', ''] : [],
  correctOptionIndex: 0,
  correctOptionIndices: [0],
  allowMultipleAnswers: false,
  starterCode: type === 'CODING' ? DEFAULT_ASSESSMENT_STARTER : '',
  language: 'JAVA',
  difficulty: 'MEDIUM',
  topic: 'Assessment',
  problemConstraints: 'Standard constraints apply',
  problemId: null,
  sampleInput: '',
  expectedOutput: '',
  expectedAnswer: '',
  points: type === 'LONG_ANSWER' || type === 'CODING' ? 5 : 1,
});

const newSection = (type) => ({
  title: '',
  type,
  questions: [newQuestion(type)],
});

const toLocalDatetimeInput = (date) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const defaultDraft = () => ({
  title: '',
  organizations: '',
  description: '',
  startMode: 'SCHEDULED', // IMMEDIATE | SCHEDULED
  startTime: toLocalDatetimeInput(new Date()),
  durationMinutes: 45,
  maxStartDelayMinutes: 15,
  proctored: true,
  maxProctorWarnings: 5,
  recipientEmails: '',
  sections: [],
});

const getErrorMessage = (error) =>
  error.response?.data?.message || error.response?.data?.error || error.message || 'Something went wrong.';

const parseRecipientEmails = (value) => [...new Set(
  value.split(/[\n,;]+/).map((email) => email.trim().toLowerCase()).filter(Boolean)
)];
const parseOrganizationNames = (value) => {
  const seen = new Set();
  const out = [];
  for (const part of String(value || '').split(/[\n,;]+/)) {
    const clean = part.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
};
const isValidEmail = (email) => /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}$/.test(email);

const formatDurationClock = (seconds) => {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
};

const playWarningBeep = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(440, ctx.currentTime);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {
    // ignore audio block
  }
};

export const AssessmentPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [topTab, setTopTab] = useState('ALL'); // ALL | HISTORY
  const [roleFilter, setRoleFilter] = useState('ALL'); // ALL | CREATED | ASSIGNED
  const [assessments, setAssessments] = useState([]);
  const [history, setHistory] = useState([]);
  const [assessment, setAssessment] = useState(null);
  const [creatorReport, setCreatorReport] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  // Creator form
  const [showCreator, setShowCreator] = useState(false);
  const [nextSectionType, setNextSectionType] = useState('QUIZ');
  const [draft, setDraft] = useState(defaultDraft);
  const [catalogProblems, setCatalogProblems] = useState([]);
  const [catalogSavingKey, setCatalogSavingKey] = useState('');
  const [catalogNotice, setCatalogNotice] = useState('');
  const [codingRunState, setCodingRunState] = useState({});

  // Active Proctored Exam state
  const [examActive, setExamActive] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(null);
  const [proctorWarnings, setProctorWarnings] = useState([]);
  const [proctorCount, setProctorCount] = useState(0);
  const [proctorBanner, setProctorBanner] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const warningsRef = useRef(proctorWarnings);
  warningsRef.current = proctorWarnings;
  const countRef = useRef(proctorCount);
  countRef.current = proctorCount;
  const autoSubmittingRef = useRef(false);
  const lastViolationAtRef = useRef(0);

  const recipientEmails = useMemo(() => parseRecipientEmails(draft.recipientEmails), [draft.recipientEmails]);
  const invalidRecipientEmails = recipientEmails.filter((email) => !isValidEmail(email));

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const loadPage = async () => {
    setLoading(true);
    setError('');
    try {
      if (id) {
        const response = await assessmentApi.getAssessment(id);
        const data = response.data;
        setAssessment(data);
        setProctorWarnings(data.proctorWarnings || []);
        setProctorCount(data.proctorWarningsCount || 0);
        if (data.creator) {
          const reportResp = await assessmentApi.getCreatorReport(id);
          setCreatorReport(reportResp.data);
        } else {
          setCreatorReport(null);
          if (data.submitted) {
            const histResp = await assessmentApi.getMyHistory();
            const match = (histResp.data || []).find((h) => String(h.assessmentId) === String(id));
            if (match) setResult(match);
          } else if (data.accessStatus === 'STARTED') {
            setExamActive(true);
            if (data.remainingSeconds != null) setRemainingSeconds(data.remainingSeconds);
          }
        }
      } else {
        const [listResp, histResp] = await Promise.all([
          assessmentApi.getMyAssessments(),
          assessmentApi.getMyHistory(),
        ]);
        setAssessments(listResp.data || []);
        setHistory(histResp.data || []);
        setAssessment(null);
        setCreatorReport(null);
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      setAssessment(null);
      setCreatorReport(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setResult(null);
    setAnswers({});
    setExamActive(false);
    setProctorBanner('');
    autoSubmittingRef.current = false;
    stopCamera();
    loadPage();
    problemApi.getProblems().then((res) => setCatalogProblems(res.data || [])).catch(() => {});
    return () => stopCamera();
  }, [id]);

  // Attach webcam stream when exam becomes active
  useEffect(() => {
    if (!examActive || !assessment?.proctored) return;
    let active = true;
    const initCamera = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) return;
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 240 }, height: { ideal: 180 }, facingMode: 'user' },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        setCameraActive(true);
        if (videoRef.current) videoRef.current.srcObject = stream;
      } catch {
        setCameraActive(false);
      }
    };
    initCamera();
    return () => {
      active = false;
      stopCamera();
    };
  }, [examActive, assessment?.proctored, stopCamera]);

  const submitExamPayload = useCallback(async (isAuto = false) => {
    if (!assessment || autoSubmittingRef.current) return;
    autoSubmittingRef.current = true;
    setError('');
    setSaving(true);
    try {
      const currAns = answersRef.current;
      const response = await assessmentApi.submitAssessment(assessment.id, {
        autoSubmitted: isAuto,
        proctorWarningsCount: countRef.current,
        proctorWarnings: warningsRef.current,
        answers: assessment.sections.flatMap((section) => section.questions.map((question) => {
          const answer = currAns[question.id] || {};
          return {
            questionId: question.id,
            answerText: answer.answerText || (section.type === 'CODING' ? (question.starterCode || '') : ''),
            language: answer.language || question.language || 'JAVA',
            selectedOptionIndex: answer.selectedOptionIndex ?? null,
            selectedOptionIndices: answer.selectedOptionIndices || [],
          };
        })),
      });
      setResult(response.data);
      setExamActive(false);
      setAssessment((current) => current ? { ...current, submitted: true } : current);
      stopCamera();
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    } catch (requestError) {
      autoSubmittingRef.current = false;
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }, [assessment, stopCamera]);

  const triggerProctorViolation = useCallback(async (violationType, reason) => {
    if (!assessment || !examActive || !assessment.proctored || autoSubmittingRef.current) return;
    const now = Date.now();
    if (now - lastViolationAtRef.current < 1500) return;
    lastViolationAtRef.current = now;

    playWarningBeep();
    setProctorBanner(`Proctoring Warning: ${reason}`);
    try {
      const res = await assessmentApi.recordProctorViolation(assessment.id, {
        violationType,
        reason,
      });
      const data = res.data;
      setProctorCount(data.warningsCount);
      setProctorWarnings(data.warnings || []);
      if (data.autoSubmitRequired) {
        setProctorBanner('Maximum proctoring warnings reached. Auto-submitting your assessment...');
        await submitExamPayload(true);
      }
    } catch {
      const nextCount = countRef.current + 1;
      setProctorCount(nextCount);
      if (nextCount >= (assessment.maxProctorWarnings || 5)) {
        await submitExamPayload(true);
      }
    }
  }, [assessment, examActive, submitExamPayload]);

  // Proctoring enforcement listeners during active exam
  useEffect(() => {
    if (!examActive || !assessment?.proctored) return;

    const handleVisibility = () => {
      if (document.hidden) {
        triggerProctorViolation('TAB_SWITCH', 'Tab switch or window minimized detected.');
      }
    };
    const handleBlur = () => {
      triggerProctorViolation('WINDOW_BLUR', 'Window focus lost during proctored exam.');
    };
    const handleFullscreen = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs) {
        triggerProctorViolation('FULLSCREEN_EXIT', 'Exited fullscreen mode during exam.');
      }
    };
    const handleBlockClipboard = (e) => {
      e.preventDefault();
      triggerProctorViolation('COPY_PASTE', 'Copy/cut/paste action is blocked in proctored mode.');
    };
    const handleContextMenu = (e) => {
      e.preventDefault();
      triggerProctorViolation('RIGHT_CLICK', 'Right-click context menu is disabled.');
    };
    const handleKeyDown = (e) => {
      if (
        e.key === 'F12'
        || (e.ctrlKey && e.shiftKey && ['I', 'J', 'C'].includes(e.key.toUpperCase()))
        || (e.ctrlKey && e.key.toUpperCase() === 'U')
      ) {
        e.preventDefault();
        triggerProctorViolation('DEVTOOLS_SHORTCUT', 'Developer tools / source inspection shortcut blocked.');
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('fullscreenchange', handleFullscreen);
    document.addEventListener('copy', handleBlockClipboard);
    document.addEventListener('cut', handleBlockClipboard);
    document.addEventListener('paste', handleBlockClipboard);
    document.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('fullscreenchange', handleFullscreen);
      document.removeEventListener('copy', handleBlockClipboard);
      document.removeEventListener('cut', handleBlockClipboard);
      document.removeEventListener('paste', handleBlockClipboard);
      document.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [examActive, assessment?.proctored, triggerProctorViolation]);

  // Countdown timer when durationMinutes is set
  useEffect(() => {
    if (!examActive || remainingSeconds === null) return;
    if (remainingSeconds <= 0) {
      submitExamPayload(true);
      return;
    }
    const timer = setInterval(() => {
      setRemainingSeconds((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [examActive, remainingSeconds, submitExamPayload]);

  const handleStartExam = async () => {
    if (!assessment) return;
    setError('');
    setSaving(true);
    try {
      const resp = await assessmentApi.startAssessment(assessment.id);
      const data = resp.data;
      setAssessment(data);
      setRemainingSeconds(data.remainingSeconds ?? (data.durationMinutes ? data.durationMinutes * 60 : null));
      setProctorWarnings(data.proctorWarnings || []);
      setProctorCount(data.proctorWarningsCount || 0);
      if (data.proctored && document.documentElement.requestFullscreen) {
        try {
          await document.documentElement.requestFullscreen();
          setIsFullscreen(true);
        } catch {
          setIsFullscreen(false);
        }
      }
      setExamActive(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleDraftOrganization = (orgName) => {
    setDraft((current) => {
      const list = parseOrganizationNames(current.organizations);
      const exists = list.some((item) => item.toLowerCase() === orgName.toLowerCase());
      const next = exists
        ? list.filter((item) => item.toLowerCase() !== orgName.toLowerCase())
        : [...list, orgName];
      return { ...current, organizations: next.join(', ') };
    });
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (invalidRecipientEmails.length > 0) {
        setError(`Enter valid email addresses: ${invalidRecipientEmails.join(', ')}`);
        return;
      }
      const response = await assessmentApi.createAssessment({
        title: draft.title,
        organizations: parseOrganizationNames(draft.organizations),
        description: draft.description,
        startTime: draft.startMode === 'IMMEDIATE' ? null : (draft.startTime || null),
        durationMinutes: draft.durationMinutes ? Number(draft.durationMinutes) : null,
        maxStartDelayMinutes: draft.startMode === 'IMMEDIATE'
          ? null
          : (draft.maxStartDelayMinutes !== '' ? Number(draft.maxStartDelayMinutes) : null),
        proctored: Boolean(draft.proctored),
        maxProctorWarnings: Number(draft.maxProctorWarnings) || 5,
        recipientEmails,
        sections: draft.sections,
      });
      setShowCreator(false);
      setDraft(defaultDraft());
      navigate(`/assessments/${response.data.id}`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  const updateSection = (sectionIndex, changes) => {
    setDraft((current) => ({
      ...current,
      sections: current.sections.map((section, index) =>
        index === sectionIndex ? { ...section, ...changes } : section
      ),
    }));
  };

  const updateQuestion = (sectionIndex, questionIndex, changes) => {
    setDraft((current) => ({
      ...current,
      sections: current.sections.map((section, sectionPosition) =>
        sectionPosition !== sectionIndex
          ? section
          : {
              ...section,
              questions: section.questions.map((question, questionPosition) =>
                questionPosition === questionIndex ? { ...question, ...changes } : question
              ),
            }
      ),
    }));
  };

  const updateOption = (sectionIndex, questionIndex, optionIndex, value) => {
    const question = draft.sections[sectionIndex].questions[questionIndex];
    updateQuestion(sectionIndex, questionIndex, {
      options: question.options.map((option, index) => index === optionIndex ? value : option),
    });
  };

  const setQuizAnswerMode = (sectionIndex, questionIndex, allowMultipleAnswers) => {
    const question = draft.sections[sectionIndex].questions[questionIndex];
    if (allowMultipleAnswers) {
      const correctOptionIndices = question.correctOptionIndices?.length
        ? question.correctOptionIndices
        : [question.correctOptionIndex ?? 0];
      updateQuestion(sectionIndex, questionIndex, { allowMultipleAnswers: true, correctOptionIndices });
    } else {
      const correctOptionIndex = question.correctOptionIndices?.[0] ?? question.correctOptionIndex ?? 0;
      updateQuestion(sectionIndex, questionIndex, {
        allowMultipleAnswers: false,
        correctOptionIndex,
        correctOptionIndices: [correctOptionIndex],
      });
    }
  };

  const toggleCorrectOption = (sectionIndex, questionIndex, optionIndex) => {
    const question = draft.sections[sectionIndex].questions[questionIndex];
    const currentIndices = question.correctOptionIndices?.length
      ? question.correctOptionIndices
      : [question.correctOptionIndex ?? 0];
    const correctOptionIndices = currentIndices.includes(optionIndex)
      ? currentIndices.filter((index) => index !== optionIndex)
      : [...currentIndices, optionIndex];
    updateQuestion(sectionIndex, questionIndex, {
      correctOptionIndices,
      correctOptionIndex: correctOptionIndices[0] ?? null,
    });
  };

  const removeQuizOption = (sectionIndex, questionIndex, optionIndex) => {
    const question = draft.sections[sectionIndex].questions[questionIndex];
    const currentIndices = question.allowMultipleAnswers
      ? question.correctOptionIndices || []
      : question.correctOptionIndex == null ? [] : [question.correctOptionIndex];
    const correctOptionIndices = currentIndices
      .filter((index) => index !== optionIndex)
      .map((index) => index > optionIndex ? index - 1 : index);
    updateQuestion(sectionIndex, questionIndex, {
      options: question.options.filter((_, index) => index !== optionIndex),
      correctOptionIndices,
      correctOptionIndex: correctOptionIndices[0] ?? null,
    });
  };

  const addQuestion = (sectionIndex) => {
    const section = draft.sections[sectionIndex];
    updateSection(sectionIndex, { questions: [...section.questions, newQuestion(section.type)] });
  };

  const removeQuestion = (sectionIndex, questionIndex) => {
    const section = draft.sections[sectionIndex];
    updateSection(sectionIndex, {
      questions: section.questions.filter((_, index) => index !== questionIndex),
    });
  };

  const changeSectionType = (sectionIndex, type) => {
    const currentSection = draft.sections[sectionIndex];
    updateSection(sectionIndex, {
      type,
      questions: currentSection.questions.map((question) => ({
        ...newQuestion(type),
        prompt: question.prompt,
      })),
    });
  };

  const changeAnswer = (questionId, value) => {
    setAnswers((current) => ({ ...current, [questionId]: value }));
  };

  const handleImportCatalogProblem = (sectionIndex, questionIndex, problemIdStr) => {
    if (!problemIdStr) {
      updateQuestion(sectionIndex, questionIndex, { problemId: null });
      return;
    }
    const prob = catalogProblems.find((p) => String(p.id) === String(problemIdStr));
    if (!prob) return;
    let starter = prob.starterCode || DEFAULT_ASSESSMENT_STARTER;
    try {
      if (starter.trim().startsWith('{')) {
        const parsed = JSON.parse(starter);
        starter = parsed.JAVA || parsed.PYTHON || parsed.JAVASCRIPT || Object.values(parsed)[0] || starter;
      }
    } catch {}
    const promptBody = `${prob.title}\n\n${prob.description || ''}${
      prob.problemConstraints ? `\n\nConstraints:\n${prob.problemConstraints}` : ''
    }${prob.sampleInput ? `\n\nSample Input:\n${prob.sampleInput}` : ''}${
      prob.sampleOutput ? `\n\nSample Output:\n${prob.sampleOutput}` : ''
    }`;
    updateQuestion(sectionIndex, questionIndex, {
      problemId: prob.id,
      prompt: promptBody,
      starterCode: starter,
      sampleInput: prob.sampleInput || '',
      expectedOutput: prob.sampleOutput || '',
    });
  };

  const handleSaveQuestionToCatalog = async (sectionIndex, questionIndex) => {
    const q = draft.sections[sectionIndex]?.questions[questionIndex];
    if (!q || !q.prompt.trim()) {
      setError('Write the coding problem description first before adding to Problem Catalog.');
      return;
    }
    const firstLine = q.prompt.trim().split('\n')[0].slice(0, 80);
    const key = `${sectionIndex}:${questionIndex}`;
    setCatalogSavingKey(key);
    setCatalogNotice('');
    setError('');
    try {
      const draftOrgs = parseOrganizationNames(draft.organizations).slice(0, 7);
      const created = await problemApi.createProblem({
        title: firstLine || 'Assessment Coding Challenge',
        description: q.prompt.trim(),
        difficulty: q.difficulty || 'MEDIUM',
        topic: q.topic?.trim() || 'Assessment',
        companies: draftOrgs.join(', '),
        problemConstraints: q.problemConstraints?.trim() || 'Standard constraints apply',
        sampleInput: q.sampleInput || '',
        sampleOutput: q.expectedOutput || '',
        starterCode: q.starterCode || DEFAULT_ASSESSMENT_STARTER,
      });
      const createdProb = created.data;
      if (createdProb?.id && (q.expectedOutput?.trim() || q.sampleInput?.trim())) {
        await testCaseApi.addTestCase(createdProb.id, {
          inputData: q.sampleInput || '',
          expectedOutput: q.expectedOutput || '',
          isHidden: false,
          testCaseOrder: 1,
        });
      }
      if (createdProb?.approvalStatus === 'PENDING') {
        setCatalogProblems((prev) => [createdProb, ...prev.filter((p) => p.id !== createdProb.id)]);
        updateQuestion(sectionIndex, questionIndex, { problemId: createdProb.id });
        setCatalogNotice(`Saved "${createdProb.title}" and linked it to this assessment! Sent to Admin for Problem Catalog approval.`);
      } else {
        setCatalogProblems((prev) => [createdProb, ...prev.filter((p) => p.id !== createdProb.id)]);
        updateQuestion(sectionIndex, questionIndex, { problemId: createdProb.id });
        setCatalogNotice(`Saved "${createdProb.title}" to Problem Catalog (#${createdProb.displayNumber || createdProb.id}) and linked it here.`);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setCatalogSavingKey('');
    }
  };

  const handleRunAssessmentCode = async (question) => {
    const qState = answers[question.id] || {};
    const code = qState.answerText ?? question.starterCode ?? '';
    const lang = qState.language || question.language || 'JAVA';
    const customInput = qState.customInput ?? '';
    const expectedOut = qState.expectedOutput ?? '';

    if (!question.problemId) {
      setCodingRunState((prev) => ({
        ...prev,
        [question.id]: {
          running: false,
          error: 'Link a Problem Catalog problem to enable live server execution & test case verification, or submit your code directly.',
        },
      }));
      return;
    }

    setCodingRunState((prev) => ({ ...prev, [question.id]: { running: true, result: null, error: '' } }));
    try {
      const res = await submissionApi.runCode({
        problemId: question.problemId,
        programmingLanguage: lang,
        sourceCode: code,
        customInput,
        expectedOutput: expectedOut,
      });
      setCodingRunState((prev) => ({ ...prev, [question.id]: { running: false, result: res.data, error: '' } }));
    } catch (err) {
      setCodingRunState((prev) => ({
        ...prev,
        [question.id]: { running: false, result: null, error: getErrorMessage(err) },
      }));
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    await submitExamPayload(false);
  };

  const filteredAssessments = useMemo(() => {
    if (roleFilter === 'CREATED') return assessments.filter((a) => a.creator);
    if (roleFilter === 'ASSIGNED') return assessments.filter((a) => !a.creator);
    return assessments;
  }, [assessments, roleFilter]);

  const assignedCount = useMemo(
    () => draft.recipientEmails.split(/[\n,;]+/).map((email) => email.trim()).filter(Boolean).length,
    [draft.recipientEmails]
  );

  if (loading) {
    return (
      <AppLayout title="Assessments">
        <div className="flex min-h-64 items-center justify-center text-sm font-medium text-slate-500">Loading assessments…</div>
      </AppLayout>
    );
  }

  if (id && !assessment) {
    return (
      <AppLayout title="Assessment">
        <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="font-semibold text-rose-700">{error || 'Assessment not found.'}</p>
          <Link to="/assessments" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#0D684D]">
            <ArrowLeft className="h-4 w-4" /> Back to assessments
          </Link>
        </div>
      </AppLayout>
    );
  }

  // =====================================================
  // SINGLE ASSESSMENT PAGE (CREATOR REPORT OR STUDENT EXAM)
  // =====================================================
  if (assessment) {
    if (examActive && !assessment.creator && !assessment.submitted && !result) {
      return (
        <AppLayout title={assessment.title}>
          <div className="-m-6 lg:-m-8 flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-[#F0F2F5]">
            {/* DOCKED NON-OVERLAPPING PROCTORING & COUNTDOWN BAR */}
            <div className="shrink-0 bg-slate-900 border-b border-slate-800 text-white px-4 sm:px-8 py-3 shadow-md flex flex-wrap items-center justify-between gap-3 z-20">
              <div className="flex items-center gap-3 min-w-0">
                {cameraActive ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-14 h-10 rounded-lg object-cover border border-emerald-500/60 bg-black shrink-0"
                  />
                ) : (
                  <div className="w-14 h-10 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
                    <Camera className="w-4 h-4 text-slate-400" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      {assessment.proctored ? 'Proctoring Active' : 'Exam In Progress'}
                    </span>
                    <span className="text-[11px] text-slate-300 font-medium">
                      · Warnings: <strong className={proctorCount > 0 ? 'text-rose-400' : 'text-emerald-400'}>{proctorCount} / {assessment.maxProctorWarnings || 5}</strong>
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-200 truncate mt-0.5">{assessment.title}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {assessment.proctored && !isFullscreen && (
                  <button
                    type="button"
                    onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" /> Fullscreen
                  </button>
                )}
                {remainingSeconds !== null && (
                  <div className={`px-3 py-1.5 rounded-xl font-mono text-sm font-bold flex items-center gap-1.5 ${
                    remainingSeconds <= 120 ? 'bg-rose-600 text-white animate-pulse' : 'bg-slate-800 text-emerald-400'
                  }`}>
                    <Clock3 className="w-4 h-4" />
                    <span>{formatDurationClock(remainingSeconds)}</span>
                  </div>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => submitExamPayload(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D684D] hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{saving ? 'Submitting…' : 'Submit Exam'}</span>
                </button>
              </div>
            </div>

            {/* SCROLLABLE EXAM WORKSPACE BELOW BAR (ZERO OVERLAP) */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
              <div className="mx-auto max-w-5xl space-y-5 pb-10">
                {error && <ErrorBanner message={error} />}

                {proctorBanner && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border-2 border-rose-300 text-rose-800 text-xs font-bold flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{proctorBanner}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                {assessment.sections.map((section, sectionIndex) => (
                  <section key={section.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#0D684D]">Section {sectionIndex + 1} · {formatType(section.type)}</p>
                        <h3 className="mt-1 text-lg font-bold text-slate-900">{section.title}</h3>
                      </div>
                      {(section.type === 'LONG_ANSWER' || section.type === 'SHORT_ANSWER') && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold">
                          <Sparkles className="w-3.5 h-3.5" /> AI Evaluated
                        </span>
                      )}
                    </div>

                    <div className="space-y-6">
                      {section.questions.map((question, questionIndex) => (
                        <div key={question.id} className="rounded-xl border border-slate-200 p-4">
                          <div className="flex items-start gap-3">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-xs font-bold text-[#0D684D]">
                              {questionIndex + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className="whitespace-pre-wrap text-sm font-semibold leading-6 text-slate-900">{question.prompt}</p>
                                <span className="shrink-0 text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                                  {question.points} pt{question.points === 1 ? '' : 's'}
                                </span>
                              </div>

                              {section.type === 'QUIZ' ? (
                                <div className="mt-4 space-y-2">
                                  {question.options.map((option, optionIndex) => (
                                    <label key={optionIndex} className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 text-sm ${
                                      (question.allowMultipleAnswers
                                        ? (answers[question.id]?.selectedOptionIndices || []).includes(optionIndex)
                                        : answers[question.id]?.selectedOptionIndex === optionIndex)
                                        ? 'border-emerald-400 bg-emerald-50 text-slate-900'
                                        : 'border-slate-200 hover:bg-slate-50'
                                    }`}>
                                      <input
                                        type={question.allowMultipleAnswers ? 'checkbox' : 'radio'}
                                        name={`question-${question.id}`}
                                        checked={question.allowMultipleAnswers
                                          ? (answers[question.id]?.selectedOptionIndices || []).includes(optionIndex)
                                          : answers[question.id]?.selectedOptionIndex === optionIndex}
                                        onChange={() => {
                                          if (question.allowMultipleAnswers) {
                                            const selectedOptionIndices = answers[question.id]?.selectedOptionIndices || [];
                                            const nextIndices = selectedOptionIndices.includes(optionIndex)
                                              ? selectedOptionIndices.filter((index) => index !== optionIndex)
                                              : [...selectedOptionIndices, optionIndex];
                                            changeAnswer(question.id, { selectedOptionIndices: nextIndices });
                                          } else {
                                            changeAnswer(question.id, { selectedOptionIndex: optionIndex });
                                          }
                                        }}
                                        className="mt-0.5 accent-[#0D684D]"
                                      />
                                      <span>{option}</span>
                                    </label>
                                  ))}
                                </div>
                              ) : section.type === 'CODING' ? (
                                (() => {
                                  const qAns = answers[question.id] || {};
                                  const currentLang = qAns.language || question.language || 'JAVA';
                                  const currentCode = qAns.answerText ?? question.starterCode ?? '';
                                  const codeLines = currentCode.split('\n');
                                  const runInfo = codingRunState[question.id] || {};
                                  return (
                                    <div className="mt-4 rounded-xl border border-slate-300 bg-slate-900 text-slate-100 overflow-hidden shadow-xs">
                                      {/* Editor Toolbar */}
                                      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-slate-800 border-b border-slate-700 text-xs">
                                        <div className="flex items-center gap-2">
                                          <Code2 className="h-4 w-4 text-emerald-400" />
                                          <span className="font-bold text-slate-100">Code Editor</span>
                                          {question.problemId && (
                                            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[10px] font-bold border border-emerald-500/30">
                                              Catalog #{question.problemId}
                                            </span>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-2">
                                          <select
                                            value={currentLang}
                                            onChange={(e) => changeAnswer(question.id, { ...qAns, language: e.target.value, answerText: currentCode })}
                                            className="rounded-lg bg-slate-900 border border-slate-600 px-2.5 py-1 text-xs font-semibold text-white outline-none cursor-pointer"
                                          >
                                            {LANGUAGES.map((langOpt) => (
                                              <option key={langOpt} value={langOpt}>{langOpt}</option>
                                            ))}
                                          </select>
                                          <button
                                            type="button"
                                            onClick={() => changeAnswer(question.id, { ...qAns, answerText: question.starterCode || DEFAULT_ASSESSMENT_STARTER })}
                                            title="Reset to starter code"
                                            className="inline-flex items-center gap-1 rounded-lg border border-slate-600 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-slate-700 cursor-pointer"
                                          >
                                            <RotateCcw className="w-3 h-3" /> Reset
                                          </button>
                                          <button
                                            type="button"
                                            disabled={Boolean(runInfo.running)}
                                            onClick={() => handleRunAssessmentCode(question)}
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D684D] hover:bg-emerald-700 px-3 py-1 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                                          >
                                            <Play className="w-3 h-3 fill-current" />
                                            <span>{runInfo.running ? 'Running…' : 'Run Code'}</span>
                                          </button>
                                        </div>
                                      </div>

                                      {/* Line-Numbered Code Editor */}
                                      <div className="flex bg-[#161B22] max-h-80 overflow-auto">
                                        <div className="w-10 py-3 pr-2 text-right font-mono text-xs text-slate-500 bg-[#0D1117] border-r border-slate-800 select-none shrink-0">
                                          {codeLines.map((_, lineIdx) => (
                                            <div key={lineIdx} className="leading-6">{lineIdx + 1}</div>
                                          ))}
                                        </div>
                                        <textarea
                                          rows={Math.max(10, Math.min(18, codeLines.length + 1))}
                                          required
                                          value={currentCode}
                                          onChange={(event) => changeAnswer(question.id, {
                                            ...qAns,
                                            language: currentLang,
                                            answerText: event.target.value,
                                          })}
                                          placeholder={question.starterCode || 'Write your solution code here…'}
                                          className="w-full min-h-[240px] bg-transparent p-3 font-mono text-xs leading-6 text-slate-100 placeholder:text-slate-500 focus:outline-none resize-y"
                                          spellCheck="false"
                                        />
                                      </div>

                                      {/* Custom Input & Execution Output */}
                                      <div className="border-t border-slate-700 bg-slate-900 p-3 space-y-2.5 text-xs">
                                        <div className="grid sm:grid-cols-2 gap-2">
                                          <label className="block space-y-1 text-[11px] font-semibold text-slate-300">
                                            <span>Custom Stdin Input (Optional)</span>
                                            <textarea
                                              rows={2}
                                              value={qAns.customInput || ''}
                                              onChange={(e) => changeAnswer(question.id, { ...qAns, customInput: e.target.value })}
                                              placeholder="Leave blank to run sample/visible judge cases"
                                              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-emerald-500"
                                            />
                                          </label>
                                          <label className="block space-y-1 text-[11px] font-semibold text-slate-300">
                                            <span>Expected Output (Optional)</span>
                                            <textarea
                                              rows={2}
                                              value={qAns.expectedOutput || ''}
                                              onChange={(e) => changeAnswer(question.id, { ...qAns, expectedOutput: e.target.value })}
                                              placeholder="Compare stdout against expected output"
                                              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-emerald-500"
                                            />
                                          </label>
                                        </div>

                                        {runInfo.error && (
                                          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200 flex items-center gap-2">
                                            <Terminal className="w-3.5 h-3.5 shrink-0" />
                                            <span>{runInfo.error}</span>
                                          </div>
                                        )}

                                        {runInfo.result && (
                                          <div className="rounded-lg border border-slate-700 bg-slate-950 p-3 space-y-1.5">
                                            <div className="flex items-center justify-between">
                                              <span className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                                                runInfo.result.status === 'ACCEPTED' || runInfo.result.passed
                                                  ? 'bg-emerald-500/20 text-emerald-300'
                                                  : 'bg-rose-500/20 text-rose-300'
                                              }`}>
                                                {runInfo.result.status}
                                              </span>
                                              <span className="font-mono text-[11px] text-slate-400">
                                                Runtime: {runInfo.result.executionTimeMs || 0} ms
                                              </span>
                                            </div>
                                            {runInfo.result.stdout !== undefined && (
                                              <pre className="font-mono text-xs text-emerald-300 whitespace-pre-wrap break-words">
                                                Output: {runInfo.result.stdout || runInfo.result.actualOutput || '(no output)'}
                                              </pre>
                                            )}
                                            {runInfo.result.stderr && (
                                              <pre className="font-mono text-xs text-rose-300 whitespace-pre-wrap break-words">
                                                {runInfo.result.stderr}
                                              </pre>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })()
                              ) : (
                                <textarea
                                  rows={section.type === 'LONG_ANSWER' ? 7 : 4}
                                  required
                                  value={answers[question.id]?.answerText || ''}
                                  onChange={(event) => changeAnswer(question.id, { answerText: event.target.value })}
                                  placeholder={section.type === 'LONG_ANSWER' ? 'Write a detailed explanation (graded by AI)…' : 'Write your answer…'}
                                  className={`${inputClass} mt-4 resize-y`}
                                />
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
                <div className="flex justify-end">
                  <button type="submit" disabled={saving} className={buttonClass}>
                    <Send className="h-4 w-4" /> {saving ? 'Grading & Submitting…' : 'Submit assessment'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </AppLayout>
    );
    }

    return (
      <AppLayout title={assessment.title}>
        <div className="mx-auto max-w-5xl space-y-6">
          <Link to="/assessments" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-[#0D684D]">
            <ArrowLeft className="h-4 w-4" /> All assessments
          </Link>

          {/* Header Summary Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold uppercase tracking-wider ${
                    assessment.creator ? 'bg-emerald-50 text-[#0D684D]' : 'bg-blue-50 text-blue-700'
                  }`}>
                    {assessment.creator ? 'Created by you' : `Assigned by ${assessment.creatorName}`}
                  </span>
                  {assessment.proctored && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                      <ShieldCheck className="w-3.5 h-3.5" /> Full Proctored
                    </span>
                  )}
                  {(assessment.organizations || []).map((org, orgIdx) => (
                    <span key={orgIdx} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                      <Building2 className="w-3 h-3 text-[#0D684D]" /> {org}
                    </span>
                  ))}
                </div>
                <h2 className="mt-2 text-2xl font-bold text-slate-900">{assessment.title}</h2>
                {assessment.description && <p className="mt-1.5 whitespace-pre-wrap text-sm leading-6 text-slate-600">{assessment.description}</p>}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {assessment.creator && assessment.examLink && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(assessment.examLink);
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 2000);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#0D684D]" />
                    <span>{copiedLink ? 'Exam Link Copied!' : 'Copy Exam Link'}</span>
                  </button>
                )}
                <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 border border-slate-200">
                  <ClipboardList className="h-4 w-4 text-[#0D684D]" />
                  {assessment.sections.length} section{assessment.sections.length === 1 ? '' : 's'}
                </div>
              </div>
            </div>

            {/* Schedule Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-slate-500 font-semibold">Exam Start Time</p>
                <p className="mt-0.5 font-bold text-slate-900">
                  {assessment.startTime ? new Date(assessment.startTime).toLocaleString() : 'Available Immediately'}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-slate-500 font-semibold">Duration</p>
                <p className="mt-0.5 font-bold text-slate-900">
                  {assessment.durationMinutes ? `${assessment.durationMinutes} minutes` : 'Untimed'}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-slate-500 font-semibold">Max Start Delay</p>
                <p className="mt-0.5 font-bold text-slate-900">
                  {assessment.maxStartDelayMinutes != null ? `${assessment.maxStartDelayMinutes} minutes after start` : 'No delay limit'}
                </p>
              </div>
            </div>
          </section>

          {error && <ErrorBanner message={error} />}

          {/* CREATOR REPORT */}
          {assessment.creator ? (
            <CreatorReportView report={creatorReport} assessment={assessment} />
          ) : assessment.submitted || result ? (
            <StudentSubmissionResultCard result={result} assessment={assessment} />
          ) : (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
              {assessment.accessStatus === 'UPCOMING' && (
                <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-sm font-semibold flex items-center gap-2.5">
                  <Clock3 className="w-5 h-5 shrink-0" />
                  <span>{assessment.accessMessage} You can start once the scheduled time arrives.</span>
                </div>
              )}

              {assessment.accessStatus === 'MISSED_DELAY' && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold flex items-center gap-2.5">
                  <Lock className="w-5 h-5 shrink-0" />
                  <span>{assessment.accessMessage}</span>
                </div>
              )}

              <div className="space-y-3">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-[#0D684D]" />
                  <span>{assessment.proctored ? 'Full Proctoring Rules & Exam Instructions' : 'Ready to Start Assessment'}</span>
                </h3>
                <ul className="grid sm:grid-cols-2 gap-2.5 text-xs text-slate-600">
                  <li className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2">
                    <Maximize2 className="w-4 h-4 text-[#0D684D] shrink-0 mt-0.5" />
                    <span>Exam opens in Fullscreen mode. Exiting fullscreen logs a security warning.</span>
                  </li>
                  <li className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>Tab switches, window switches, copy/paste, and DevTools are tracked ({assessment.maxProctorWarnings || 5} warnings trigger auto-submit).</span>
                  </li>
                  <li className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2">
                    <Camera className="w-4 h-4 text-[#0D684D] shrink-0 mt-0.5" />
                    <span>Live webcam check runs during your exam session.</span>
                  </li>
                  <li className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2">
                    <Bot className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <span>MCQs &amp; Long Written Answers are graded automatically (AI evaluation) and marks are emailed upon submission.</span>
                  </li>
                </ul>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={saving || assessment.accessStatus === 'UPCOMING' || assessment.accessStatus === 'MISSED_DELAY'}
                  onClick={handleStartExam}
                  className={buttonClass}
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{saving ? 'Starting…' : assessment.proctored ? 'Start Proctored Exam' : 'Start Assessment'}</span>
                </button>
              </div>
            </section>
          )}
        </div>
      </AppLayout>
    );
  }

  // =====================================================
  // ASSESSMENTS DASHBOARD (LIST + CREATE + HISTORY)
  // =====================================================
  return (
    <AppLayout title="Assessments">
      <div className="mx-auto max-w-6xl space-y-6">
        {!showCreator && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setTopTab('ALL')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  topTab === 'ALL' ? 'bg-[#0D684D] text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Assessments ({assessments.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setTopTab('HISTORY')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  topTab === 'HISTORY' ? 'bg-[#0D684D] text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Assessment History ({history.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowCreator(true);
                setDraft(defaultDraft());
                setError('');
              }}
              className={buttonClass}
            >
              <Plus className="h-4 w-4" /> Create assessment
            </button>
          </div>
        )}

        {error && <ErrorBanner message={error} />}

        {/* CREATE ASSESSMENT FORM */}
        {showCreator && (
          <form onSubmit={handleCreate} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
              <button
                type="button"
                onClick={() => { setShowCreator(false); setError(''); }}
                aria-label="Back to assessments"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Create Proctored Assessment</h2>
                <p className="text-xs text-slate-500">Schedule your exam, configure AI-graded long answers &amp; MCQs, and email the exam link to students.</p>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2 items-start">
              <div className="space-y-4">
                <label className="block space-y-1.5 text-sm font-semibold text-slate-700">
                  Assessment title
                  <input required maxLength={200} value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} className={inputClass} placeholder="e.g. DSA & System Design Assessment" />
                </label>

                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                  <label className="block space-y-1 text-xs font-bold text-slate-700">
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#0D684D]" />
                      Organizations / Companies for this assessment (Optional)
                    </span>
                    <input
                      value={draft.organizations}
                      onChange={(event) => setDraft((current) => ({ ...current, organizations: event.target.value }))}
                      className={inputClass}
                      placeholder="e.g. Google, Amazon, TCS, Infosys"
                    />
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ORGANIZATION_PRESETS.map((orgName) => {
                      const active = parseOrganizationNames(draft.organizations)
                        .some((o) => o.toLowerCase() === orgName.toLowerCase());
                      return (
                        <button
                          key={orgName}
                          type="button"
                          onClick={() => toggleDraftOrganization(orgName)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0D684D] border-[#0D684D] text-white'
                              : 'bg-white border-slate-200 text-slate-600 hover:border-emerald-300'
                          }`}
                        >
                          {active ? `✓ ${orgName}` : `+ ${orgName}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <label className="space-y-1.5 text-sm font-semibold text-slate-700">
                Student emails (exam link will be mailed here)
                <textarea required rows={5} value={draft.recipientEmails} onChange={(event) => setDraft((current) => ({ ...current, recipientEmails: event.target.value }))} className={`${inputClass} ${invalidRecipientEmails.length ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100' : ''}`} placeholder="student@example.com, classmate@example.com" />
                <span className={`block text-xs font-normal ${invalidRecipientEmails.length ? 'text-rose-600' : 'text-slate-500'}`}>
                  {invalidRecipientEmails.length
                    ? `Invalid email format: ${invalidRecipientEmails.join(', ')}`
                    : `${recipientEmails.length} student${recipientEmails.length === 1 ? '' : 's'} · Separate with commas or new lines. Exam link & schedule are emailed automatically.`}
                </span>
              </label>
            </div>

            {/* Schedule & Proctoring Configuration */}
            <div className="rounded-2xl border border-emerald-200 bg-[#EBF7F2]/40 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0D684D]" />
                  <span>When Assessment Starts, Duration &amp; Proctoring</span>
                </h3>
                <label className="flex items-center gap-2 text-xs font-bold text-[#0D684D] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.proctored)}
                    onChange={(e) => setDraft((c) => ({ ...c, proctored: e.target.checked }))}
                    className="accent-[#0D684D]"
                  />
                  <span>Enable Full Proctoring (Fullscreen, Tab-Switch, Camera &amp; Copy Block)</span>
                </label>
              </div>

              {/* Start Timing Option: Immediately vs Scheduled Date & Time */}
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5 text-xs font-bold text-slate-700">
                  <span>When Assessment Starts *</span>
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setDraft((c) => ({ ...c, startMode: 'IMMEDIATE' }))}
                      className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        draft.startMode === 'IMMEDIATE'
                          ? 'bg-[#0D684D] text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Start Now
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraft((c) => ({
                        ...c,
                        startMode: 'SCHEDULED',
                        startTime: c.startTime || toLocalDatetimeInput(new Date()),
                      }))}
                      className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        draft.startMode !== 'IMMEDIATE'
                          ? 'bg-[#0D684D] text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Schedule Time
                    </button>
                  </div>
                  {draft.startMode !== 'IMMEDIATE' ? (
                    <input
                      type="datetime-local"
                      required
                      value={draft.startTime}
                      onChange={(e) => setDraft((c) => ({ ...c, startTime: e.target.value }))}
                      className={inputClass}
                    />
                  ) : (
                    <p className="text-[11px] font-medium text-emerald-700 bg-white border border-emerald-200 rounded-xl px-3 py-2">
                      Available immediately after creation.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5 text-xs font-bold text-slate-700">
                  <span>Duration of Assessment (Minutes) *</span>
                  <input
                    type="number"
                    required
                    min={1}
                    max={600}
                    value={draft.durationMinutes}
                    onChange={(e) => setDraft((c) => ({ ...c, durationMinutes: e.target.value }))}
                    className={inputClass}
                  />
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {DURATION_PRESETS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setDraft((c) => ({ ...c, durationMinutes: mins }))}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold border cursor-pointer ${
                          Number(draft.durationMinutes) === mins
                            ? 'bg-[#0D684D] border-[#0D684D] text-white'
                            : 'bg-white border-slate-200 text-slate-600 hover:border-emerald-300'
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>

                <label className="space-y-1.5 text-xs font-bold text-slate-700">
                  Max Delay to Start Exam (Minutes)
                  <input
                    type="number"
                    disabled={draft.startMode === 'IMMEDIATE'}
                    min={0}
                    max={1440}
                    value={draft.maxStartDelayMinutes}
                    onChange={(e) => setDraft((c) => ({ ...c, maxStartDelayMinutes: e.target.value }))}
                    className={`${inputClass} disabled:bg-slate-100 disabled:text-slate-400`}
                  />
                  <span className="block text-[11px] font-normal text-slate-500">
                    {draft.startMode === 'IMMEDIATE'
                      ? 'Applies only when Start Time is scheduled.'
                      : 'Students joining past this cutoff cannot start.'}
                  </span>
                </label>
              </div>
            </div>

            <label className="block space-y-1.5 text-sm font-semibold text-slate-700">
              Instructions (optional)
              <textarea rows={2} value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} className={inputClass} placeholder="Add any instructions for students taking this exam." />
            </label>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-bold text-slate-900">Sections and questions</h3>
                <div className="flex items-center gap-2">
                  <select value={nextSectionType} onChange={(event) => setNextSectionType(event.target.value)} className={`${inputClass} w-auto`}>
                    {SECTION_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
                  </select>
                  <button type="button" onClick={() => setDraft((current) => ({ ...current, sections: [...current.sections, newSection(nextSectionType)] }))} className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-[#0D684D] hover:bg-emerald-100 cursor-pointer">
                    <Plus className="h-4 w-4" /> Add section
                  </button>
                </div>
              </div>

              {draft.sections.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
                  Add a section (MCQ Quiz, AI-Graded Long Answer, Short Answer, or Coding), then add its questions.
                </div>
              )}

              {draft.sections.map((section, sectionIndex) => (
                <section key={sectionIndex} className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="min-w-[180px] flex-1 space-y-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                      Section title
                      <input required value={section.title} onChange={(event) => updateSection(sectionIndex, { title: event.target.value })} className={`${inputClass} normal-case tracking-normal`} placeholder="Write a section title" />
                    </label>
                    <label className="space-y-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                      Section type
                      <select value={section.type} onChange={(event) => changeSectionType(sectionIndex, event.target.value)} className={`${inputClass} normal-case tracking-normal`}>
                        {SECTION_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
                      </select>
                    </label>
                    <button type="button" onClick={() => setDraft((current) => ({ ...current, sections: current.sections.filter((_, index) => index !== sectionIndex) }))} aria-label="Remove section" className="rounded-lg p-2.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {section.questions.map((question, questionIndex) => (
                    <div key={questionIndex} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-bold text-slate-800">Question {questionIndex + 1}</p>
                        <div className="flex items-center gap-3">
                          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                            Marks
                            <input type="number" min={1} max={1000} value={question.points} onChange={(event) => updateQuestion(sectionIndex, questionIndex, { points: Number(event.target.value) })} className="w-16 rounded-lg border border-slate-300 px-2 py-1" />
                          </label>
                          {section.questions.length > 1 && (
                            <button type="button" onClick={() => removeQuestion(sectionIndex, questionIndex)} className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer">Remove</button>
                          )}
                        </div>
                      </div>

                      <label className="block space-y-1.5 text-sm font-semibold text-slate-700">
                        Question
                        <textarea required rows={3} value={question.prompt} onChange={(event) => updateQuestion(sectionIndex, questionIndex, { prompt: event.target.value })} className={inputClass} placeholder="Write the question here…" />
                      </label>

                      {(section.type === 'LONG_ANSWER' || section.type === 'SHORT_ANSWER') && (
                        <label className="block space-y-1.5 text-xs font-semibold text-indigo-800 bg-indigo-50/70 p-3 rounded-xl border border-indigo-200">
                          <span className="flex items-center gap-1.5">
                            <Bot className="w-3.5 h-3.5" /> Expected Answer / Key Points for AI Evaluation (recommended)
                          </span>
                          <textarea
                            rows={2}
                            value={question.expectedAnswer || ''}
                            onChange={(event) => updateQuestion(sectionIndex, questionIndex, { expectedAnswer: event.target.value })}
                            className={inputClass}
                            placeholder="Enter key points or model answer so AI grades student answers accurately as Right / Wrong…"
                          />
                        </label>
                      )}

                      {section.type === 'QUIZ' && (
                        <div className="space-y-2">
                          <label className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                            Answer selection
                            <select
                              value={question.allowMultipleAnswers ? 'MULTIPLE' : 'SINGLE'}
                              onChange={(event) => setQuizAnswerMode(sectionIndex, questionIndex, event.target.value === 'MULTIPLE')}
                              className={`${inputClass} w-auto normal-case tracking-normal`}
                            >
                              <option value="SINGLE">One correct answer</option>
                              <option value="MULTIPLE">Multiple correct answers</option>
                            </select>
                          </label>
                          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Options · mark the correct answer(s)</p>
                          {question.options.map((option, optionIndex) => (
                            <div key={optionIndex} className="flex items-center gap-2">
                              <input
                                type={question.allowMultipleAnswers ? 'checkbox' : 'radio'}
                                name={`correct-${sectionIndex}-${questionIndex}`}
                                checked={question.allowMultipleAnswers
                                  ? (question.correctOptionIndices || []).includes(optionIndex)
                                  : question.correctOptionIndex === optionIndex}
                                onChange={() => {
                                  if (question.allowMultipleAnswers) {
                                    toggleCorrectOption(sectionIndex, questionIndex, optionIndex);
                                  } else {
                                    updateQuestion(sectionIndex, questionIndex, {
                                      correctOptionIndex: optionIndex,
                                      correctOptionIndices: [optionIndex],
                                    });
                                  }
                                }}
                                className="accent-[#0D684D]"
                              />
                              <input required value={option} onChange={(event) => updateOption(sectionIndex, questionIndex, optionIndex, event.target.value)} className={inputClass} placeholder={`Option ${optionIndex + 1}`} />
                              {question.options.length > 2 && (
                                <button type="button" onClick={() => removeQuizOption(sectionIndex, questionIndex, optionIndex)} className="rounded-lg p-2 text-slate-400 hover:text-rose-600 cursor-pointer">
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          ))}
                          <button type="button" onClick={() => updateQuestion(sectionIndex, questionIndex, { options: [...question.options, ''] })} className="text-xs font-semibold text-[#0D684D] hover:underline cursor-pointer">+ Add option</button>
                        </div>
                      )}

                      {section.type === 'CODING' && (
                        <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D684D]">
                              <BookOpen className="w-3.5 h-3.5" />
                              Problem Catalog Integration
                            </span>
                            <button
                              type="button"
                              disabled={catalogSavingKey === `${sectionIndex}:${questionIndex}`}
                              onClick={() => handleSaveQuestionToCatalog(sectionIndex, questionIndex)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#0D684D] hover:bg-emerald-800 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>
                                {catalogSavingKey === `${sectionIndex}:${questionIndex}`
                                  ? 'Saving to Catalog...'
                                  : 'Add Coding Problem to Problem Catalog'}
                              </span>
                            </button>
                          </div>

                          {catalogNotice && (
                            <p className="text-xs font-semibold text-emerald-800 bg-white border border-emerald-200 rounded-lg px-3 py-1.5">
                              {catalogNotice}
                            </p>
                          )}

                          <div className="grid gap-3 sm:grid-cols-2">
                            <label className="space-y-1 text-xs font-bold text-slate-600">
                              Pick Existing Problem from Problem Catalog (optional)
                              <select
                                value={question.problemId || ''}
                                onChange={(e) => handleImportCatalogProblem(sectionIndex, questionIndex, e.target.value)}
                                className={inputClass}
                              >
                                <option value="">— Custom Coding Question —</option>
                                {catalogProblems.map((prob) => (
                                  <option key={prob.id} value={prob.id}>
                                    #{prob.displayNumber || prob.id}. {prob.title} ({prob.difficulty})
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="space-y-1 text-xs font-bold text-slate-600">
                              Default Programming Language
                              <select value={question.language} onChange={(event) => updateQuestion(sectionIndex, questionIndex, { language: event.target.value })} className={inputClass}>
                                {LANGUAGES.map((language) => <option key={language} value={language}>{language}</option>)}
                              </select>
                            </label>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-3">
                            <label className="space-y-1 text-xs font-bold text-slate-600">
                              Difficulty
                              <select
                                value={question.difficulty || 'MEDIUM'}
                                onChange={(e) => updateQuestion(sectionIndex, questionIndex, { difficulty: e.target.value })}
                                className={inputClass}
                              >
                                <option value="EASY">Easy</option>
                                <option value="MEDIUM">Medium</option>
                                <option value="HARD">Hard</option>
                              </select>
                            </label>
                            <label className="space-y-1 text-xs font-bold text-slate-600">
                              Topic
                              <input
                                value={question.topic ?? 'Assessment'}
                                onChange={(e) => updateQuestion(sectionIndex, questionIndex, { topic: e.target.value })}
                                className={inputClass}
                                placeholder="e.g. Arrays, DP, Strings"
                              />
                            </label>
                            <label className="space-y-1 text-xs font-bold text-slate-600">
                              Constraints
                              <input
                                value={question.problemConstraints ?? 'Standard constraints apply'}
                                onChange={(e) => updateQuestion(sectionIndex, questionIndex, { problemConstraints: e.target.value })}
                                className={`${inputClass} font-mono text-xs`}
                                placeholder="e.g. 1 <= n <= 10^5"
                              />
                            </label>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <label className="space-y-1 text-xs font-bold text-slate-600">
                              Sample Stdin Input (for Catalog Test Case)
                              <textarea rows={2} value={question.sampleInput || ''} onChange={(event) => updateQuestion(sectionIndex, questionIndex, { sampleInput: event.target.value })} className={`${inputClass} font-mono text-xs`} placeholder="e.g. 5" />
                            </label>
                            <label className="space-y-1 text-xs font-bold text-slate-600">
                              Expected Output (for Catalog Test Case)
                              <textarea rows={2} value={question.expectedOutput || ''} onChange={(event) => updateQuestion(sectionIndex, questionIndex, { expectedOutput: event.target.value })} className={`${inputClass} font-mono text-xs`} placeholder="e.g. 120" />
                            </label>
                          </div>

                          <label className="block space-y-1 text-xs font-bold text-slate-600">
                            Starter Code (shown in Assessment Code Editor)
                            <textarea rows={5} value={question.starterCode} onChange={(event) => updateQuestion(sectionIndex, questionIndex, { starterCode: event.target.value })} className={`${inputClass} font-mono text-xs`} placeholder="Provide starter code…" spellCheck="false" />
                          </label>
                        </div>
                      )}
                    </div>
                  ))}

                  <button type="button" onClick={() => addQuestion(sectionIndex)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0D684D] hover:underline cursor-pointer">
                    <Plus className="h-4 w-4" /> Add question
                  </button>
                </section>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <p className="text-xs text-slate-500">{assignedCount} student{assignedCount === 1 ? '' : 's'} · {draft.sections.length} section{draft.sections.length === 1 ? '' : 's'}</p>
              <button type="submit" disabled={saving || draft.sections.length === 0} className={buttonClass}>
                <Send className="h-4 w-4" /> {saving ? 'Creating & Sending Invites…' : 'Create & Email Exam Link'}
              </button>
            </div>
          </form>
        )}

        {/* TAB 1: ASSESSMENTS LIST */}
        {!showCreator && topTab === 'ALL' && (
          <>
            {assessments.length > 0 && (
              <div className="flex items-center gap-2 text-xs font-semibold">
                {[
                  { key: 'ALL', label: 'All' },
                  { key: 'CREATED', label: 'Created by Me (Report)' },
                  { key: 'ASSIGNED', label: 'Assigned to Me (Student)' },
                ].map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setRoleFilter(f.key)}
                    className={`px-3 py-1.5 rounded-lg border cursor-pointer ${
                      roleFilter === f.key
                        ? 'bg-emerald-50 border-emerald-300 text-[#0D684D]'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            {filteredAssessments.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
                <ClipboardList className="mx-auto h-10 w-10 text-slate-300" />
                <h2 className="mt-3 font-bold text-slate-800">No assessments yet</h2>
                <p className="mt-1 text-sm text-slate-500">Create a proctored assessment or open an assessment assigned to your email.</p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {filteredAssessments.map((item) => (
                  <Link key={item.id} to={`/assessments/${item.id}`} className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-xs font-bold uppercase tracking-wider ${item.creator ? 'text-[#0D684D]' : 'text-blue-700'}`}>
                            {item.creator ? 'Created by you' : `By ${item.creatorName}`}
                          </span>
                          {item.proctored && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] font-bold">
                              <ShieldCheck className="w-3 h-3" /> Proctored
                            </span>
                          )}
                          {(item.organizations || []).slice(0, 4).map((org, orgIdx) => (
                            <span key={orgIdx} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold border border-slate-200">
                              <Building2 className="w-2.5 h-2.5 text-[#0D684D]" /> {org}
                            </span>
                          ))}
                        </div>
                        <h2 className="mt-2 text-lg font-bold text-slate-900 group-hover:text-[#0D684D]">{item.title}</h2>
                      </div>
                      {item.submitted && !item.creator && (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold">
                          {item.totalScore ?? 0}/{item.totalPossiblePoints ?? 0} ({item.percentage ?? 0}%)
                        </span>
                      )}
                    </div>
                    {item.description && <p className="mt-2 line-clamp-2 text-sm text-slate-600">{item.description}</p>}
                    <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1"><ClipboardList className="h-3.5 w-3.5" />{item.sections.length} section{item.sections.length === 1 ? '' : 's'}</span>
                      {item.startTime && (
                        <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />{new Date(item.startTime).toLocaleString()}</span>
                      )}
                      {item.durationMinutes && <span>· {item.durationMinutes} min</span>}
                      {item.creator ? (
                        <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" />{item.recipientEmails.length} student{item.recipientEmails.length === 1 ? '' : 's'}</span>
                      ) : (
                        <span className="font-semibold text-slate-700">
                          {item.submitted ? 'Submitted' : item.accessStatus === 'MISSED_DELAY' ? 'Missed Window' : item.accessStatus === 'UPCOMING' ? 'Upcoming' : 'Open'}
                        </span>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </>
        )}

        {/* TAB 2: STUDENT ASSESSMENT HISTORY */}
        {!showCreator && topTab === 'HISTORY' && (
          <section className="space-y-4">
            {history.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
                <History className="mx-auto h-10 w-10 text-slate-300" />
                <h2 className="mt-3 font-bold text-slate-800">No submitted assessments in history yet</h2>
                <p className="mt-1 text-sm text-slate-500">Completed assessments with marks, AI feedback, and warnings appear here.</p>
              </div>
            ) : (
              history.map((item) => (
                <details key={item.submissionId} className="rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-4 p-5">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-blue-700">Host: {item.creatorName} ({item.creatorEmail})</p>
                      <h3 className="mt-1 text-base font-bold text-slate-900">{item.assessmentTitle}</h3>
                      <p className="mt-1 text-xs text-slate-500">Submitted: {new Date(item.submittedAt).toLocaleString()}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold">
                      <span className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0D684D] flex items-center gap-1.5">
                        <Award className="w-3.5 h-3.5" />
                        Marks: {item.totalScore} / {item.totalPossiblePoints} ({item.percentage}%)
                      </span>
                      <span className={`px-3 py-1.5 rounded-xl border ${
                        item.proctorWarningsCount > 0
                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}>
                        Warnings: {item.proctorWarningsCount}
                      </span>
                      {item.emailResultSent && (
                        <span className="px-2.5 py-1.5 rounded-xl bg-blue-50 text-blue-700 flex items-center gap-1">
                          <Mail className="w-3 h-3" /> Mailed
                        </span>
                      )}
                    </div>
                  </summary>
                  <div className="border-t border-slate-100 p-5 space-y-3">
                    <AnswerBreakdownList answers={item.answers} />
                  </div>
                </details>
              ))
            )}
          </section>
        )}
      </div>
    </AppLayout>
  );
};

const StudentSubmissionResultCard = ({ result, assessment }) => {
  const score = result?.totalScore ?? assessment?.totalScore ?? 0;
  const total = result?.totalPossiblePoints ?? assessment?.totalPossiblePoints ?? 0;
  const pct = result?.percentage ?? assessment?.percentage ?? 0;
  const warnings = result?.proctorWarningsCount ?? assessment?.proctorWarningsCount ?? 0;

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-emerald-900">
            <CheckCircle2 className="h-7 w-7 text-emerald-600 shrink-0" />
            <div>
              <h3 className="text-lg font-bold">Assessment Submitted &amp; Graded</h3>
              <p className="text-xs text-emerald-800 mt-0.5">
                Your marks report has been sent to your email and saved in your Assessment History.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="px-3.5 py-2 rounded-xl bg-white border border-emerald-300 text-[#0D684D]">
              Total Marks: {score} / {total} ({pct}%)
            </span>
            <span className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700">
              Warnings: {warnings}
            </span>
          </div>
        </div>
      </div>

      {result?.answers?.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h4 className="text-sm font-bold text-slate-900">Question-by-Question AI &amp; Quiz Evaluation</h4>
          <AnswerBreakdownList answers={result.answers} />
        </div>
      )}
    </section>
  );
};

const CreatorReportView = ({ report, assessment }) => {
  const students = report?.students || [];
  const emailLogs = report?.emailLogs || [];

  return (
    <section className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Invited Students</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{report?.totalInvited ?? assessment.recipientEmails.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Submitted</p>
          <p className="mt-1 text-2xl font-extrabold text-[#0D684D]">{report?.submittedCount ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Total Proctoring Warnings</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-600">{report?.totalWarnings ?? 0}</p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-slate-900">Student Marks &amp; Proctoring Warnings Report</h3>
          <span className="text-xs text-slate-500">{emailLogs.length} email notification(s) dispatched</span>
        </div>

        {students.length === 0 ? (
          <p className="text-sm text-slate-500">No students assigned.</p>
        ) : (
          <div className="space-y-3">
            {students.map((stu) => (
              <details key={stu.userId} className="rounded-xl border border-slate-200 bg-slate-50/50">
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-bold text-slate-900 text-sm">{stu.userName}</p>
                    <p className="text-xs text-slate-500">{stu.userEmail}{stu.submittedAt ? ` · Submitted ${new Date(stu.submittedAt).toLocaleString()}` : ''}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <span className={`px-2.5 py-1 rounded-lg ${
                      stu.status === 'SUBMITTED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : stu.status === 'IN_PROGRESS'
                          ? 'bg-blue-100 text-blue-800'
                          : stu.status === 'MISSED_DELAY'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-slate-200 text-slate-700'
                    }`}>
                      {stu.status === 'SUBMITTED' ? 'Submitted' : stu.status === 'IN_PROGRESS' ? 'In Progress' : stu.status === 'MISSED_DELAY' ? 'Missed Delay' : 'Not Started'}
                    </span>

                    {stu.status === 'SUBMITTED' && (
                      <span className="px-3 py-1 rounded-lg bg-white border border-emerald-300 text-[#0D684D]">
                        Marks: {stu.totalScore} / {stu.totalPossiblePoints} ({stu.percentage}%)
                      </span>
                    )}

                    <span className={`px-2.5 py-1 rounded-lg border ${
                      stu.proctorWarningsCount > 0
                        ? 'bg-amber-50 border-amber-300 text-amber-800'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}>
                      Warnings: {stu.proctorWarningsCount}
                    </span>
                  </div>
                </summary>

                <div className="border-t border-slate-200 bg-white p-4 space-y-4 rounded-b-xl">
                  {/* Proctoring Warnings Log */}
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Proctoring Warnings Log ({stu.proctorWarningsCount})</p>
                    {(!stu.proctorWarnings || stu.proctorWarnings.length === 0) ? (
                      <p className="text-xs text-emerald-700 font-medium">No proctoring violations recorded.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {stu.proctorWarnings.map((w, idx) => (
                          <div key={idx} className="text-xs px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-center justify-between gap-2">
                            <span><strong>{w.violationType}:</strong> {w.reason}</span>
                            <span className="font-mono text-[11px] shrink-0">{w.time}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Answers & AI Evaluation */}
                  {stu.answers?.length > 0 && (
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Answers &amp; AI Grading Breakdown</p>
                      <AnswerBreakdownList answers={stu.answers} />
                    </div>
                  )}
                </div>
              </details>
            ))}
          </div>
        )}
      </div>

      {/* Email Delivery Audit Log */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
            <Mail className="w-4 h-4 text-[#0D684D]" />
            <span>Email Delivery Status ({emailLogs.length})</span>
          </h3>
          {emailLogs.some((e) => !e.deliveredViaSmtp) && (
            <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
              SMTP host not configured — configure spring.mail.host / username / password to send to real Gmail inboxes
            </span>
          )}
        </div>
        {emailLogs.length === 0 ? (
          <p className="text-xs text-slate-500">No email notifications recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {emailLogs.map((logItem, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 truncate">{logItem.subject}</p>
                  <p className="text-slate-600">{logItem.recipientEmail} · {logItem.emailType}</p>
                </div>
                <span className={`px-2.5 py-1 rounded-lg font-bold text-[11px] shrink-0 ${
                  logItem.deliveredViaSmtp
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}>
                  {logItem.deliveredViaSmtp ? 'Sent via SMTP' : 'Logged Locally (SMTP Not Configured)'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

const AnswerBreakdownList = ({ answers = [] }) => (
  <div className="space-y-3">
    {answers.map((answer) => (
      <div key={answer.questionId} className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="text-sm font-semibold text-slate-900">{answer.prompt}</p>
          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 ${
            answer.correct
              ? 'bg-emerald-100 text-emerald-800'
              : answer.aiVerdict === 'PARTIAL'
                ? 'bg-amber-100 text-amber-800'
                : 'bg-rose-100 text-rose-800'
          }`}>
            {answer.correct ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
            {answer.aiVerdict || (answer.correct ? 'RIGHT' : 'WRONG')} · {answer.awardedPoints}/{answer.maxPoints} pts
          </span>
        </div>

        {answerOptionIndices(answer).length > 0 ? (
          <p className={`text-xs font-medium ${answer.correct ? 'text-emerald-700' : 'text-rose-700'}`}>
            Selected: {formatOptions(answer.options, answerOptionIndices(answer))}
            {answer.correct ? '' : ` · Correct: ${formatOptions(answer.options, correctOptionIndices(answer))}`}
          </p>
        ) : (
          <div className="space-y-2">
            <pre className="whitespace-pre-wrap break-words rounded-lg bg-white border border-slate-200 p-3 font-sans text-xs leading-5 text-slate-700">
              {answer.answerText || '(No answer submitted)'}
            </pre>
            {answer.gradedByAi && answer.aiFeedback && (
              <p className="text-xs text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2 flex items-start gap-1.5">
                <Bot className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{answer.aiFeedback}</span>
              </p>
            )}
          </div>
        )}
      </div>
    ))}
  </div>
);

const formatType = (type) => {
  if (type === 'LONG_ANSWER') return 'Long Answer (AI Graded)';
  if (type === 'SHORT_ANSWER') return 'Short Answer (AI Graded)';
  return SECTION_TYPES.find((sectionType) => sectionType.value === type)?.label || type;
};

const answerOptionIndices = (answer) => {
  if (answer.selectedOptionIndices?.length) return answer.selectedOptionIndices;
  return answer.selectedOptionIndex === null || answer.selectedOptionIndex === undefined
    ? []
    : [answer.selectedOptionIndex];
};

const correctOptionIndices = (answer) => {
  if (answer.correctOptionIndices?.length) return answer.correctOptionIndices;
  return answer.correctOptionIndex === null || answer.correctOptionIndex === undefined
    ? []
    : [answer.correctOptionIndex];
};

const formatOptions = (options, indices) =>
  indices.map((index) => options?.[index] || `Option ${index + 1}`).join(', ');

const ErrorBanner = ({ message }) => (
  <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{message}</div>
);
