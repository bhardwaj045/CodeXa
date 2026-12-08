import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import { problemApi } from '../api/problemApi';
import { submissionApi } from '../api/submissionApi';
import { contestApi } from '../api/contestApi';
import { useAuth } from '../context/AuthContext';
import { getLeetCodeMetadata } from '../utils/problem';
import { Play, Send, RotateCcw, ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, History, Copy, Check, X, FileCode, Clock, Terminal, CheckCircle2, CheckCircle, XCircle, ChevronDown, ChevronUp, ThumbsUp, ThumbsDown, MessageSquare, Star, Share2, Maximize2, Code2, BookOpen, FileText, Lightbulb, Tag, Lock, Shield, Sun, Moon, Users, Eye, Zap, Cpu, Plus, AlertTriangle } from 'lucide-react';
import { ContestProctoring } from '../components/ContestProctoring';

// CodeXa colorful syntax highlighter (single-pass tokenizer)
const highlightCode = (code, lang, isDark) => {
  if (!code) return '';

  const cKeyword = isDark ? '#569CD6' : '#7C3AED';
  const cType = isDark ? '#4EC9B0' : '#0D9488';
  const cFunction = isDark ? '#DCDCAA' : '#2563EB';
  const cString = isDark ? '#CE9178' : '#059669';
  const cNumber = isDark ? '#B5CEA8' : '#D97706';
  const cComment = isDark ? '#6A9955' : '#94A3B8';

  const keywords = new Set([
    'class', 'public', 'private', 'protected', 'static', 'final', 'const', 'let', 'var',
    'def', 'return', 'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break',
    'continue', 'new', 'this', 'super', 'import', 'package', 'from', 'as', 'try',
    'catch', 'finally', 'throw', 'throws', 'lambda', 'null', 'true', 'false', 'function',
    'yield', 'async', 'await'
  ]);

  const types = new Set([
    'int', 'void', 'boolean', 'char', 'float', 'double', 'long', 'short', 'byte',
    'String', 'Integer', 'Boolean', 'Character', 'Double', 'Long', 'Map', 'HashMap',
    'List', 'ArrayList', 'Set', 'HashSet', 'Queue', 'LinkedList', 'Stack', 'Arrays',
    'Math', 'vector', 'string', 'bool', 'unordered_map', 'unordered_set', 'Solution', 'Main'
  ]);

  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const tokenRegex = /("[^"]*"|'[^']*'|`[^`]*`|\/\/.*|\/\*[\s\S]*?\*\/|#.*|[a-zA-Z_$][a-zA-Z0-9_$]*|\b\d+\b|[^\s\w]+|\s+)/g;

  return code.replace(tokenRegex, (match) => {
    if (match.startsWith('"') || match.startsWith("'") || match.startsWith('`')) {
      return `<span style="color:${cString};">${esc(match)}</span>`;
    }
    if (match.startsWith('//') || match.startsWith('#') || match.startsWith('/*')) {
      return `<span style="color:${cComment};font-style:italic;">${esc(match)}</span>`;
    }
    if (/^\d+$/.test(match)) {
      return `<span style="color:${cNumber};">${match}</span>`;
    }
    if (keywords.has(match)) {
      return `<span style="color:${cKeyword};font-weight:600;">${match}</span>`;
    }
    if (types.has(match)) {
      return `<span style="color:${cType};font-weight:500;">${match}</span>`;
    }
    if (/^[a-z][a-zA-Z0-9]*$/.test(match) && match.length > 2) {
      return `<span style="color:${cFunction};">${match}</span>`;
    }
    return esc(match);
  });
};

export const ProblemDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, user, isAdmin } = useAuth();
  const contestId = new URLSearchParams(location.search).get('contestId');
  const [contest, setContest] = useState(null);

  // Contest lock is active ONLY during live contest window. When contest is finished or outside contest, unlock all solutions & editorial!
  const isContestFinished = contest?.status === 'COMPLETED' || (contest?.endTime && Date.now() >= Date.parse(contest.endTime));
  const isContestantInContest = Boolean(contestId) && !isAdmin && !isContestFinished;
  const isContestMonitorPreview = Boolean(contestId) && isAdmin;
  const isUnregisteredContestUser = Boolean(contestId) && !isAdmin && contest && !contest.isRegistered;

  // Problem data
  const [problem, setProblem] = useState(null);
  const [loading, setLoading] = useState(true);

  // Workspace View State: 'description', 'solutions', 'editorial', 'submissions'
  const [leftTab, setLeftTab] = useState('description');
  const [theme, setTheme] = useState('light'); // 'light' (default) or 'dark'
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [disliked, setDisliked] = useState(false);
  const [starred, setStarred] = useState(false);

  // Accordion toggle states (Topics, Companies, Hints, Discussion)
  const [openAccordions, setOpenAccordions] = useState({
    topics: false,
    companies: false,
    hint1: false,
    hint2: false,
    hint3: false,
    similar: false,
    discussion: false
  });

  // Editor states
  const [language, setLanguage] = useState('JAVA');
  const [sourceCode, setSourceCode] = useState('');
  const [cursorPos, setCursorPos] = useState({ ln: 1, col: 1 });
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Console Drawer states: 'testcase' or 'result'
  const [activeConsoleTab, setActiveConsoleTab] = useState('result'); // 'testcase' or 'result'
  const [selectedTestCaseIdx, setSelectedTestCaseIdx] = useState(0);
  const [customInput, setCustomInput] = useState('');
  const [expectedCustomOutput, setExpectedCustomOutput] = useState('');
  const [lastRunInput, setLastRunInput] = useState('');
  const [lastRunExpected, setLastRunExpected] = useState('');
  const [consoleExpanded, setConsoleExpanded] = useState(false);

  // Execution states
  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [runResult, setRunResult] = useState(null);
  const [submitResult, setSubmitResult] = useState(null);
  const [hasRun, setHasRun] = useState(false);

  // Past submissions states
  const [problemSubmissions, setProblemSubmissions] = useState([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [selectedSubmissionCode, setSelectedSubmissionCode] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedEditorCode, setCopiedEditorCode] = useState(false);
  const [copiedSolutionCode, setCopiedSolutionCode] = useState(false);

  // Editor refs for synchronized scrolling with syntax highlight overlay
  const highlightRef = useRef(null);
  const textareaRef = useRef(null);
  const lastTemplateKeyRef = useRef(null);

  // Contest countdown & auto-submit refs/states
  const [contestTimeLeft, setContestTimeLeft] = useState({ hours: 0, minutes: 0, seconds: 0, totalMs: 0, isFinished: false });
  const [finishingContest, setFinishingContest] = useState(false);
  const contestAutoSubmittedRef = useRef(false);
  const contestExitStateRef = useRef(null);

  const meta = problem ? getLeetCodeMetadata(problem.title) : null;

  const resolveStarterCode = (prob, lang) => {
    if (!prob) return '';
    const langKey = (lang || '').toUpperCase();
    if (prob.starterCode && prob.starterCode.trim()) {
      let parsedTemplates = null;
      try {
        if (prob.starterCode.startsWith('{')) {
          parsedTemplates = JSON.parse(prob.starterCode);
        }
      } catch (e) {}

      if (parsedTemplates && (parsedTemplates[langKey] || parsedTemplates[lang])) {
        return parsedTemplates[langKey] || parsedTemplates[lang];
      }
      if (typeof prob.starterCode === 'string' && !parsedTemplates) {
        return prob.starterCode;
      }
    }
    const pMeta = getLeetCodeMetadata(prob.title);
    if (pMeta && pMeta.starterTemplates && (pMeta.starterTemplates[langKey] || pMeta.starterTemplates[lang])) {
      return pMeta.starterTemplates[langKey] || pMeta.starterTemplates[lang];
    }
    return `class Solution {\n    // Write your solution here\n}`;
  };

  useEffect(() => {
    setRunResult(null);
    setSubmitResult(null);
    setHasRun(false);
    setActiveConsoleTab('testcase');
    fetchProblemData();
    if (isAuthenticated) {
      fetchProblemSubmissions();
    }
    if (contestId) {
      contestApi.getContestDetail(contestId)
        .then(res => setContest(res.data))
        .catch(() => {});
    }
  }, [id, isAuthenticated, contestId]);

  useEffect(() => {
    if (contestId) {
      contestApi.getContestDetail(contestId)
        .then(res => setContest(res.data))
        .catch(err => console.error('Failed to load contest details in problem page', err));
    }
  }, [contestId]);

  // Live contest countdown timer while solving a problem inside a contest
  useEffect(() => {
    if (!contestId || !contest) return;

    const updateTimer = () => {
      const now = Date.now();
      const startMs = contest.startTime ? Date.parse(contest.startTime) : 0;
      const endMs = contest.endTime ? Date.parse(contest.endTime) : 0;
      const total = endMs > 0 ? Math.max(0, endMs - now) : 0;
      const ended = contest.status === 'COMPLETED' || (endMs > 0 && now >= endMs);
      const upcoming = !ended && startMs > 0 && now < startMs;
      const live = !ended && !upcoming && (contest.status === 'LIVE' || (startMs > 0 && now >= startMs && contest.status !== 'DRAFT'));

      setContestTimeLeft({
        hours: Math.floor(total / (1000 * 60 * 60)),
        minutes: Math.floor((total / 1000 / 60) % 60),
        seconds: Math.floor((total / 1000) % 60),
        totalMs: total,
        isFinished: ended
      });

      contestExitStateRef.current = {
        contestId,
        isAdmin,
        isRegistered: Boolean(contest.isRegistered),
        isLive: live,
        isFinishedByUser: Boolean(contest.isFinishedByUser)
      };

      if (ended && !isAdmin && contest.isRegistered && !contest.isFinishedByUser && !contestAutoSubmittedRef.current) {
        contestAutoSubmittedRef.current = true;
        contestApi.finishContest(contestId).then(res => setContest(res.data)).catch(() => {});
      }
    };

    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [contestId, contest, isAdmin]);

  // Auto-submit contest when exiting contest completely (navigating outside contest arena/problems)
  useEffect(() => {
    if (!contestId) return;
    return () => {
      const s = contestExitStateRef.current;
      if (s && !s.isAdmin && s.isRegistered && s.isLive && !s.isFinishedByUser && !contestAutoSubmittedRef.current) {
        setTimeout(() => {
          const dest = window.location.pathname + window.location.search;
          const stayingInSameContest =
            dest.startsWith(`/contests/${s.contestId}`) ||
            (dest.startsWith('/problems/') && dest.includes(`contestId=${s.contestId}`));
          if (!stayingInSameContest) {
            contestAutoSubmittedRef.current = true;
            contestApi.finishContestKeepalive(s.contestId);
          }
        }, 0);
      }
    };
  }, [contestId]);

  useEffect(() => {
    if (!problem) return;
    const templateKey = `${problem.id}:${language}`;
    if (lastTemplateKeyRef.current === templateKey) {
      // Preserve user's current editor code on silent problem refreshes (e.g. after submit)
      return;
    }
    lastTemplateKeyRef.current = templateKey;
    setSourceCode(resolveStarterCode(problem, language));
  }, [problem, language]);

  const fetchProblemData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const pRes = await problemApi.getProblemById(id);
      setProblem(pRes.data);
      if (!silent) {
        const m = getLeetCodeMetadata(pRes.data?.title) || getLeetCodeMetadata(pRes.data?.id);
        const firstInput = m?.examples?.[0]?.input || pRes.data?.sampleInput || '';
        const firstOutput = m?.examples?.[0]?.output || pRes.data?.sampleOutput || '';
        setCustomInput(firstInput);
        setExpectedCustomOutput(firstOutput);
      }
    } catch (err) {
      console.error('Error fetching problem details:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const fetchProblemSubmissions = async () => {
    if (!isAuthenticated) return;
    setLoadingSubmissions(true);
    try {
      const res = await submissionApi.getProblemSubmissions(id);
      setProblemSubmissions(res.data || []);
    } catch (err) {
      console.error('Error fetching past submissions for problem:', err);
    } finally {
      setLoadingSubmissions(false);
    }
  };

  const toggleAccordion = (name) => {
    setOpenAccordions(prev => ({ ...prev, [name]: !prev[name] }));
  };

  const handleLanguageChange = (newLang) => {
    setLanguage(newLang);
  };

  const handleResetCode = () => {
    if (!problem) return;
    lastTemplateKeyRef.current = `${problem.id}:${language}`;
    setSourceCode(resolveStarterCode(problem, language));
  };

  const handleEditorKeyDown = (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const textarea = e.target;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const tabSpaces = '    ';
      const updatedCode = sourceCode.substring(0, start) + tabSpaces + sourceCode.substring(end);
      setSourceCode(updatedCode);

      setTimeout(() => {
        textarea.selectionStart = textarea.selectionEnd = start + tabSpaces.length;
        updateCursorPosition(textarea);
      }, 0);
    }
  };

  const updateCursorPosition = (textarea) => {
    const selStart = textarea.selectionStart;
    const textLines = textarea.value.substr(0, selStart).split('\n');
    const currentLn = textLines.length;
    const currentCol = textLines[textLines.length - 1].length + 1;
    setCursorPos({ ln: currentLn, col: currentCol });
  };

  const copyEditorCode = () => {
    if (!sourceCode) return;
    navigator.clipboard.writeText(sourceCode);
    setCopiedEditorCode(true);
    setTimeout(() => setCopiedEditorCode(false), 2000);
  };

  const copyModalCode = (code) => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const getExecutableCode = (code, lang, probTitle) => {
    if (!code) return '';
    // Strip package declarations (e.g. "package com.example;") to prevent javac compilation error
    let sanitized = code.replace(/^\s*package\s+[^;]+;\s*/gm, '');

    // If the student already included a main method or driver, execute directly
    if (sanitized.includes('public static void main') || sanitized.includes('class Main') || sanitized.includes('if __name__ ==') || sanitized.includes('int main(')) {
      return sanitized;
    }
    const pMeta = getLeetCodeMetadata(probTitle) || getLeetCodeMetadata(problem?.id);
    if (pMeta?.driverCode && pMeta.driverCode[lang]) {
      if (lang === 'JAVA') {
        // In Java, inside Main.java only class Main can be public.
        // Convert any "public class ..." or "public interface ..." to package-private to avoid:
        // "error: class Solution is public, should be declared in a file named Solution.java"
        const javaCode = sanitized.replace(/\bpublic\s+(class|interface|record|enum)\s+(?!Main\b)/g, '$1 ');
        return `import java.util.*;\nimport java.io.*;\nimport java.math.*;\n\n${javaCode}\n\n${pMeta.driverCode.JAVA}`;
      } else if (lang === 'PYTHON') {
        return `import sys\nimport math\nimport collections\nimport itertools\nimport heapq\n\n${sanitized}\n\n${pMeta.driverCode.PYTHON}`;
      } else if (lang === 'CPP') {
        return `#include <iostream>\n#include <vector>\n#include <unordered_map>\n#include <unordered_set>\n#include <algorithm>\n#include <sstream>\n#include <string>\n#include <cmath>\nusing namespace std;\n\n${sanitized}\n\n${pMeta.driverCode.CPP}`;
      } else if (lang === 'JAVASCRIPT') {
        if (pMeta?.driverCode?.JAVASCRIPT) {
          return `${sanitized}\n\n${pMeta.driverCode.JAVASCRIPT}`;
        }
      }
    }
    return sanitized;
  };

  // Extracts ONLY the runtime code that user wrote/saw in the editor (strips injected imports & driver main function)
  const getCleanUserCode = (rawCode) => {
    if (!rawCode) return '';
    let clean = rawCode;

    // 1. Remove driver code at bottom
    const javaMainIdx = clean.search(/\bclass\s+Main\s*\{[\s\S]*public\s+static\s+void\s+main/);
    if (javaMainIdx !== -1) {
      clean = clean.substring(0, javaMainIdx);
    } else {
      const psvmIdx = clean.search(/\bpublic\s+static\s+void\s+main\s*\(/);
      if (psvmIdx !== -1) {
        const classMain = clean.lastIndexOf('class Main', psvmIdx);
        if (classMain !== -1) {
          clean = clean.substring(0, classMain);
        }
      }
    }

    const pyMainIdx = clean.search(/if\s+__name__\s*==\s*['"]__main__['"]:/);
    if (pyMainIdx !== -1) {
      clean = clean.substring(0, pyMainIdx);
    }

    const cppMainIdx = clean.search(/\bint\s+main\s*\([^)]*\)\s*\{/);
    if (cppMainIdx !== -1) {
      clean = clean.substring(0, cppMainIdx);
    }

    // 2. Remove leading injected imports/headers
    clean = clean.replace(/^(?:\s*import\s+[^;]+;\s*)+/g, '');
    clean = clean.replace(/^(?:\s*(?:import\s+\w+|from\s+\w+\s+import\s+[^;\n]+)\s*)+/g, '');
    clean = clean.replace(/^(?:\s*#include\s*<[^>]+>\s*|\s*using\s+namespace\s+\w+;\s*)+/g, '');

    return clean.trim();
  };

  // Estimates time complexity and space complexity accurately across Java, Python, C++, and JS
  const estimateComplexities = (code, meta) => {
    if (!code) {
      return { 
        timeComplexity: meta?.solutions?.[0]?.timeComplexity || 'O(n)', 
        spaceComplexity: meta?.solutions?.[0]?.spaceComplexity || 'O(1)',
        explanation: 'Optimal algorithmic complexity'
      };
    }

    // 1. Remove comments and string literals
    const stripped = code
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*/g, '')
      .replace(/#.*/g, '')
      .replace(/"(?:[^"\\]|\\.)*"/g, '""')
      .replace(/'(?:[^'\\]|\\.)*'/g, "''");

    const hasSorting = /(?:Arrays\.sort|Collections\.sort|\.sort\(|sorted\(|\bsort\s*\()/.test(stripped);
    const hasLogarithmicDivision = /(?:\/=\s*(?:2|10)\b|>>=\s*1\b|\*=\s*2\b|\b([a-zA-Z_]\w*)\s*=\s*\1\s*(?:\/\/?\s*(?:2|10)|>>\s*1|\*\s*2)\b|binarysearch|mid\s*=)/i.test(stripped);
    const hasTwoPointers = /(?:start\s*<\s*end|left\s*<\s*right|i\s*<\s*j|low\s*<\s*high)/i.test(stripped) &&
                         /(?:\+\+|--|\+=\s*1|-=\s*1)/.test(stripped);
    const hasHashMap = /(?:HashMap|HashSet|Map<|Set<|dict\(|\bset\(|unordered_map|unordered_set|\.containsKey|\.contains|\.has\(|\.add\()/i.test(stripped);
    const hasDynamicAllocation = /(?:HashMap|HashSet|Map<|Set<|dict\(|\bset\(|unordered_map|unordered_set|vector<|new\s+ArrayList|new\s+int\[\s*(?:nums|n|length|size|s\.length|str\.length))/i.test(stripped);

    let maxLoopDepth = 0;
    const isPythonCode = /\bdef\s+\w+\s*\(/.test(stripped) && !/;/.test(stripped);

    if (isPythonCode) {
      // Python indent-based loop depth
      const lines = stripped.split('\n');
      const pyLoopIndents = [];
      for (const rawLine of lines) {
        if (!rawLine.trim()) continue;
        const indentMatch = rawLine.match(/^(\s*)/);
        const indent = indentMatch ? indentMatch[1].length : 0;
        while (pyLoopIndents.length > 0 && indent <= pyLoopIndents[pyLoopIndents.length - 1]) {
          pyLoopIndents.pop();
        }
        if (/^\s*(?:for\s+[a-zA-Z0-9_,\s()]+\s+in\s+|while\s+)/.test(rawLine)) {
          pyLoopIndents.push(indent);
          if (pyLoopIndents.length > maxLoopDepth) maxLoopDepth = pyLoopIndents.length;
        }
      }
    } else {
      // C++/Java/JS token-based loop depth
      let depth = 0;
      const loopStack = [];
      const tokenRegex = /\{|\}|\b(?:for|while)\s*\(/g;
      let m;
      while ((m = tokenRegex.exec(stripped)) !== null) {
        const token = m[0];
        if (token === '{') {
          depth++;
        } else if (token === '}') {
          while (loopStack.length > 0 && loopStack[loopStack.length - 1] >= depth) {
            loopStack.pop();
          }
          depth = Math.max(0, depth - 1);
        } else {
          // Loop statement
          loopStack.push(depth);
          if (loopStack.length > maxLoopDepth) {
            maxLoopDepth = loopStack.length;
          }
        }
      }
    }

    let timeComplexity = 'O(n)';
    let spaceComplexity = hasDynamicAllocation ? 'O(n)' : (meta?.solutions?.[0]?.spaceComplexity || 'O(1)');
    let explanation = 'Linear Time — Single-pass scan';

    if (maxLoopDepth >= 3) {
      timeComplexity = 'O(n³)';
      explanation = 'Cubic Time — Triple nested loops (n × n × n)';
    } else if (maxLoopDepth === 2) {
      timeComplexity = 'O(n²)';
      explanation = 'Quadratic Time — Nested loops (n × n brute force)';
    } else if (hasSorting) {
      timeComplexity = 'O(n log n)';
      explanation = 'Log-Linear Time — Array sorting (n log n comparisons)';
    } else if (maxLoopDepth === 1) {
      if (hasTwoPointers) {
        timeComplexity = 'O(n)';
        explanation = 'Two Pointers In-Place (n/2 swaps — optimal linear time)';
        spaceComplexity = 'O(1)';
      } else if (hasLogarithmicDivision) {
        timeComplexity = 'O(log n)';
        explanation = 'Logarithmic Time — Repeated halving / digit division';
        spaceComplexity = 'O(1)';
      } else if (hasHashMap) {
        timeComplexity = 'O(n)';
        explanation = 'Linear Time — One-pass Hash Map lookup (O(1) search)';
        spaceComplexity = 'O(n)';
      } else {
        timeComplexity = 'O(n)';
        explanation = 'Linear Time — Single-pass traversal O(n)';
      }
    } else if (maxLoopDepth === 0) {
      timeComplexity = 'O(1)';
      spaceComplexity = 'O(1)';
      explanation = 'Constant Time — No loops O(1)';
    }

    return { timeComplexity, spaceComplexity, explanation };
  };

  const handleRunCode = async () => {
    setRunning(true);
    setRunResult(null);
    setSubmitResult(null);
    setHasRun(true);
    setActiveConsoleTab('result');
    setLastRunInput(customInput);
    setLastRunExpected(expectedCustomOutput);
    try {
      const payload = {
        problemId: problem.id,
        programmingLanguage: language,
        sourceCode: getExecutableCode(sourceCode, language, problem.title),
        customInput: customInput || '',
        expectedOutput: expectedCustomOutput || '',
      };
      const res = await submissionApi.runCode(payload);
      setRunResult(res.data);
    } catch (err) {
      console.error('Run failed', err);
      setRunResult({
        status: 'RUNTIME_ERROR',
        stderr: err.response?.data?.message || 'Execution error occurred',
        passed: false,
      });
    } finally {
      setRunning(false);
    }
  };

  const handleSubmit = async () => {
    if (!isAuthenticated) {
      alert('Please sign in to submit your solution!');
      navigate(`/login?redirect=/problems/${id}`);
      return;
    }

    setSubmitting(true);
    setSubmitResult(null);
    setHasRun(true);
    setActiveConsoleTab('result');
    try {
      const searchParams = new URLSearchParams(location.search);
      const contestId = searchParams.get('contestId');
      const payload = {
        problemId: problem.id,
        programmingLanguage: language,
        sourceCode: getExecutableCode(sourceCode, language, problem.title),
        userSourceCode: getCleanUserCode(sourceCode),
        contestId: contestId ? parseInt(contestId) : null,
      };
      const res = await submissionApi.submit(payload);
      setSubmitResult(res.data);
      // Immediately refresh past submissions and problem statistics without resetting editor code
      fetchProblemSubmissions();
      fetchProblemData(true);
      if (contestId) {
        contestApi.getContestDetail(contestId)
          .then(res => setContest(res.data))
          .catch(() => {});
      }
    } catch (err) {
      console.error('Submit failed', err);
      if (err.response?.status === 401) {
        alert('Your session has expired. Please sign in again.');
        navigate(`/login?redirect=/problems/${id}`);
      } else {
        alert('Submission failed: ' + (err.response?.data?.message || err.message));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitAndExitContest = async (skipConfirm = false, destination = `/contests/${contestId}?tab=results`) => {
    if (!contestId) return;
    if (!skipConfirm && !window.confirm('Submit and finish the entire contest now? Once submitted, you cannot submit any further solutions in this contest.')) {
      return;
    }
    setFinishingContest(true);
    contestAutoSubmittedRef.current = true;
    try {
      // Auto-submit current problem code if edited & not yet submitted
      const starter = resolveStarterCode(problem, language);
      if (isAuthenticated && sourceCode && sourceCode.trim() !== starter.trim() && !submitResult) {
        try {
          await submissionApi.submit({
            problemId: problem.id,
            programmingLanguage: language,
            sourceCode: getExecutableCode(sourceCode, language, problem.title),
            userSourceCode: getCleanUserCode(sourceCode),
            contestId: parseInt(contestId, 10),
          });
        } catch {}
      }
      await contestApi.finishContest(contestId);
      navigate(destination);
    } catch (err) {
      contestAutoSubmittedRef.current = false;
      alert('Failed to submit contest: ' + (err.response?.data?.message || err.message));
    } finally {
      setFinishingContest(false);
    }
  };

  if (loading || !problem) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${theme === 'dark' ? 'bg-[#1A1A1A] text-white' : 'bg-white text-slate-900'}`}>
        <div className="w-8 h-8 border-3 border-[#2CBB5D] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  const lines = sourceCode.split('\n');
  const isSolved = problem.status === 'SOLVED' || problemSubmissions.some(s => (s.submissionStatus || s.status) === 'ACCEPTED');

  // Number of users who tried to solve it (ensuring the current active user is counted)
  let usersTriedCount = Number(problem?.attemptedUsersCount) || 0;
  const userAlreadyInDb = problemSubmissions.some(s => s.userId === user?.id);
  if (!userAlreadyInDb) {
    usersTriedCount = usersTriedCount + 1;
  }
  usersTriedCount = Math.max(1, usersTriedCount);

  // Dynamic difficulty badge color
  const diffBadgeColor = () => {
    const diff = (meta?.difficulty || problem.difficulty || 'EASY').toUpperCase();
    if (diff === 'HARD') return 'text-rose-400 bg-rose-500/10 border-rose-500/20';
    if (diff === 'MEDIUM') return 'text-amber-400 bg-amber-500/10 border-amber-500/20';
    return 'text-teal-400 bg-teal-500/10 border-teal-500/20'; // Easy teal badge
  };

  // Color classes for Dark / Light theme
  const isDark = theme === 'dark';
  const bgMain = isDark ? 'bg-[#1A1A1A] text-[#E0E0E0]' : 'bg-[#DFE3E8] text-slate-900';
  const bgPane = isDark ? 'bg-[#262626] border-[#383838]' : 'bg-white border-slate-300 shadow-sm';
  const bgSubPane = isDark ? 'bg-[#202020]' : 'bg-[#F1F3F6]';
  const borderCol = isDark ? 'border-[#383838]' : 'border-slate-300';
  const textMuted = isDark ? 'text-[#8A8A8A]' : 'text-slate-500';
  const textHead = isDark ? 'text-white' : 'text-slate-900';

  if (loading || !problem) {
    return (
      <div className={`h-screen flex flex-col items-center justify-center font-sans ${isDark ? 'bg-[#1A1A1A] text-white' : 'bg-[#F0F2F5] text-slate-900'}`}>
        <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
        <p className="mt-4 text-sm font-medium text-slate-400">Loading Problem Workspace...</p>
      </div>
    );
  }

  // Strict contest security guards:
  if (contest && !isAdmin) {
    const now = Date.now();
    const contestStartMs = contest.startTime ? Date.parse(contest.startTime) : 0;
    const contestEndMs = contest.endTime ? Date.parse(contest.endTime) : 0;
    const isContestUpcoming = contestStartMs > 0 && now < contestStartMs;
    const isContestFinished = contest.status === 'COMPLETED' || (contestEndMs > 0 && now >= contestEndMs);

    // 1. Contest not started yet (Waiting Room)
    if (isContestUpcoming) {
      return (
        <div className={`h-screen flex flex-col items-center justify-center font-sans ${isDark ? 'bg-[#1A1A1A] text-white' : 'bg-[#F0F2F5] text-slate-900'} p-6 text-center space-y-6`}>
          <div className="w-16 h-16 rounded-3xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto border border-blue-200 shadow-md">
            <Lock className="w-8 h-8" />
          </div>
          <div className="space-y-2 max-w-md">
            <h2 className="text-2xl font-extrabold tracking-tight">Contest Has Not Started Yet</h2>
            <p className="text-sm text-slate-500 leading-relaxed">
              "{contest.title}" is currently in waiting room status. Challenges, problem descriptions, test cases, and code editors unlock automatically at the scheduled contest start time.
            </p>
          </div>
          <Link
            to={`/contests/${contestId}`}
            className="px-6 py-2.5 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white font-semibold text-sm shadow-md transition-all hover:scale-105 inline-flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Contest Waiting Room</span>
          </Link>
        </div>
      );
    }

    // 2. Unregistered user: Not allowed to view or solve questions
    if (!contest.isRegistered) {
      return (
        <div className={`h-screen flex flex-col items-center justify-center font-sans ${isDark ? 'bg-[#1A1A1A] text-white' : 'bg-[#F0F2F5] text-slate-900'} p-6 text-center space-y-6`}>
          <div className="w-16 h-16 rounded-3xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-200 shadow-md">
            <Lock className="w-8 h-8" />
          </div>
          <div className="space-y-2 max-w-md">
            <h2 className="text-2xl font-extrabold tracking-tight">Contest Registration Required</h2>
            <p className="text-sm text-slate-500 leading-relaxed">
              You are not registered for "{contest.title}". Only participants who registered before the contest started are permitted to view questions and solve challenges.
            </p>
          </div>
          <Link
            to={`/contests/${contestId}`}
            className="px-6 py-2.5 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white font-semibold text-sm shadow-md transition-all hover:scale-105 inline-flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Contest Arena</span>
          </Link>
        </div>
      );
    }

    // 3. Contest ended or contestant already submitted/finished contest
    if (isContestFinished || contest.isFinishedByUser) {
      const submittedByUser = Boolean(contest.isFinishedByUser) && !isContestFinished;
      return (
        <div className={`h-screen flex flex-col items-center justify-center font-sans ${isDark ? 'bg-[#1A1A1A] text-white' : 'bg-[#F0F2F5] text-slate-900'} p-6 text-center space-y-6`}>
          <div className={`w-16 h-16 rounded-3xl flex items-center justify-center mx-auto border shadow-md ${
            submittedByUser
              ? 'bg-emerald-50 text-emerald-600 border-emerald-200'
              : 'bg-slate-100 text-slate-600 border-slate-300'
          }`}>
            {submittedByUser ? <CheckCircle className="w-8 h-8" /> : <Lock className="w-8 h-8" />}
          </div>
          <div className="space-y-2 max-w-md">
            <h2 className="text-2xl font-extrabold tracking-tight">
              {submittedByUser ? 'Contest Already Submitted' : 'Contest Has Concluded'}
            </h2>
            <p className="text-sm text-slate-500 leading-relaxed">
              {submittedByUser
                ? `You have already submitted and finalized your attempt for "${contest.title}". Further edits and submissions are locked.`
                : `"${contest.title}" has concluded. Problem viewing and code submissions are closed after the contest ends. You can view the problem names and rankings in the contest arena.`}
            </p>
          </div>
          <Link
            to={`/contests/${contestId}?tab=results`}
            className="px-6 py-2.5 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white font-semibold text-sm shadow-md transition-all hover:scale-105 inline-flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>View Contest Results & Standings</span>
          </Link>
        </div>
      );
    }
  }

  // Formatted examples (supports parsed JSON array from Admin form or metadata fallback)
  let parsedExamples = null;
  if (problem?.sampleInput && typeof problem.sampleInput === 'string' && problem.sampleInput.trim().startsWith('[')) {
    try {
      parsedExamples = JSON.parse(problem.sampleInput);
    } catch (e) {}
  }
  const examplesList = Array.isArray(parsedExamples) && parsedExamples.length > 0
    ? parsedExamples
    : (meta?.examples || [
        {
          id: 1,
          input: problem?.sampleInput || 'Standard test input',
          output: problem?.sampleOutput || 'Standard expected output',
          explanation: 'Computed according to problem specifications.'
        }
      ]);

  // Formatted constraints
  const constraintsList = meta?.constraints || (
    problem?.problemConstraints 
      ? problem.problemConstraints.split('\n').filter(Boolean)
      : ['1 <= n <= 10^5']
  );

  // Dynamic hints (Admin entered or fallback to standard defaults)
  let problemHints = meta?.hints || ['Break down the problem using two pointers or hash maps to optimize time complexity.'];
  if (problem?.hints) {
    try {
      const parsed = JSON.parse(problem.hints);
      if (Array.isArray(parsed) && parsed.length > 0) {
        problemHints = parsed;
      } else {
        const lines = problem.hints.split('\n').filter(Boolean);
        if (lines.length > 0) problemHints = lines;
      }
    } catch {
      const lines = problem.hints.split('\n').filter(Boolean);
      if (lines.length > 0) problemHints = lines;
    }
  }

  let problemCompanies = (meta?.companies || ['Amazon', 'Google', 'Apple', 'Microsoft', 'Meta']).slice(0, 7);
  if (problem?.companyList?.length > 0) {
    problemCompanies = problem.companyList.slice(0, 7);
  } else if (problem?.companies && problem.companies.trim()) {
    const list = problem.companies.split(',').map((c) => c.trim()).filter(Boolean);
    if (list.length > 0) {
      problemCompanies = [...new Set(list)].slice(0, 7);
    }
  }

  // Follow-up question
  const followUpQuestion = problem?.followUp?.trim() || meta?.followUp;

  // Real platform metrics for this problem
  const totalSubs = problem?.totalSubmissions != null ? problem.totalSubmissions : problemSubmissions.length;
  const acceptedSubs = problem?.acceptedSubmissions != null 
    ? problem.acceptedSubmissions 
    : problemSubmissions.filter(s => (s.submissionStatus || s.status) === 'ACCEPTED').length;
  const acceptanceRate = totalSubs > 0 
    ? `${((acceptedSubs / totalSubs) * 100).toFixed(1)}%` 
    : '0.0%';

  const contestProblems = contest?.problems || [];
  const currentContestIdx = contestId ? contestProblems.findIndex(cp => Number(cp.problemId) === Number(id)) : -1;
  const prevContestProblem = currentContestIdx > 0 ? contestProblems[currentContestIdx - 1] : null;
  const nextContestProblem = (currentContestIdx >= 0 && currentContestIdx < contestProblems.length - 1)
    ? contestProblems[currentContestIdx + 1]
    : null;
  const isLastContestQuestion = contestProblems.length > 0 && currentContestIdx === contestProblems.length - 1;

  return (
    <div className={`min-h-screen lg:h-screen flex flex-col font-sans antialiased overflow-y-auto lg:overflow-hidden ${bgMain} selection:bg-[#2CBB5D]/30`}>
      {/* TOP WORKSPACE BAR */}
      <header className={`h-12 ${bgPane} border-b ${borderCol} px-4 flex items-center justify-between shrink-0 z-20 gap-2`}>
        <div className="flex items-center gap-3 min-w-0">
          {contestId && !isAdmin ? (
            <button
              type="button"
              disabled={finishingContest}
              onClick={() => {
                if (!contest?.isFinishedByUser) {
                  handleSubmitAndExitContest(true, '/contests');
                } else {
                  navigate('/contests');
                }
              }}
              className={`p-1.5 rounded-lg border ${borderCol} hover:${bgSubPane} ${textMuted} transition-colors shrink-0 cursor-pointer disabled:opacity-50`}
              title="Back to Contests (auto-submits contest)"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : (
            <Link
              to={contestId ? `/admin/contests/${contestId}/monitor` : isAdmin ? '/admin/problems' : '/problems'}
              className={`p-1.5 rounded-lg border ${borderCol} hover:${bgSubPane} ${textMuted} transition-colors shrink-0`}
              title={contestId ? 'Back to Monitor' : isAdmin ? 'Back to Admin Problems' : 'Problem List'}
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
          )}
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-6 h-6 rounded bg-[#2CBB5D] text-white flex items-center justify-center font-mono font-bold text-xs shadow-xs">
              &lt;/&gt;
            </div>
            <span className={`font-bold text-sm tracking-tight ${textHead}`}>CodeXa</span>
            {contestId && (
              <span className="ml-1 hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></span>
                {isAdmin ? 'Contest Problem Preview' : 'Contest Arena'}
              </span>
            )}
          </div>

          {/* Contest Question Traversal Bar */}
          {contestId && contest && !isAdmin && !contest.isFinishedByUser && contestProblems.length > 0 && (
            <div className={`hidden md:flex items-center gap-1 ml-2 pl-3 border-l ${borderCol} overflow-x-auto`}>
              <button
                type="button"
                disabled={!prevContestProblem}
                onClick={() => prevContestProblem && navigate(`/problems/${prevContestProblem.problemId}?contestId=${contestId}`)}
                className={`p-1 rounded-md border ${borderCol} ${prevContestProblem ? `${textMuted} hover:${textHead} cursor-pointer` : 'opacity-35 cursor-not-allowed text-slate-400'}`}
                title={prevContestProblem ? `Previous: ${prevContestProblem.orderLabel}. ${prevContestProblem.title}` : 'First Question'}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {contestProblems.map((cp, idx) => {
                const isActive = Number(cp.problemId) === Number(id);
                return (
                  <button
                    key={cp.problemId}
                    type="button"
                    onClick={() => navigate(`/problems/${cp.problemId}?contestId=${contestId}`)}
                    title={`Question ${cp.orderLabel || idx + 1}: ${cp.title}`}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer shrink-0 ${
                      isActive
                        ? 'bg-[#0D684D] text-white shadow-xs'
                        : cp.isSolved
                        ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 hover:bg-emerald-500/25'
                        : `border ${borderCol} ${textMuted} hover:${textHead}`
                    }`}
                  >
                    <span>Q{idx + 1}</span>
                    {cp.isSolved && <Check className="w-3 h-3" />}
                  </button>
                );
              })}

              <button
                type="button"
                disabled={!nextContestProblem}
                onClick={() => nextContestProblem && navigate(`/problems/${nextContestProblem.problemId}?contestId=${contestId}`)}
                className={`p-1 rounded-md border ${borderCol} ${nextContestProblem ? `${textMuted} hover:${textHead} cursor-pointer` : 'opacity-35 cursor-not-allowed text-slate-400'}`}
                title={nextContestProblem ? `Next: ${nextContestProblem.orderLabel}. ${nextContestProblem.title}` : 'Last Question'}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Global Controls */}
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Contest Countdown Timer & Submit Contest Button (only on last question) */}
          {contestId && contest && !isAdmin && !contest.isFinishedByUser && (
            <>
              <div
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg border font-mono text-xs font-bold ${
                  contestTimeLeft.totalMs > 0 && contestTimeLeft.totalMs <= 120000
                    ? 'bg-rose-500/15 text-rose-400 border-rose-500/30 animate-pulse'
                    : contestTimeLeft.totalMs > 0 && contestTimeLeft.totalMs <= 600000
                    ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                    : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                }`}
                title="Contest time remaining"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>
                  {String(contestTimeLeft.hours).padStart(2, '0')}:
                  {String(contestTimeLeft.minutes).padStart(2, '0')}:
                  {String(contestTimeLeft.seconds).padStart(2, '0')}
                </span>
              </div>

              {isLastContestQuestion && (
                <button
                  onClick={() => handleSubmitAndExitContest(false)}
                  disabled={finishingContest}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>{finishingContest ? 'Submitting...' : 'Submit Contest'}</span>
                </button>
              )}
            </>
          )}

          {/* Theme Toggle (Dark / Light) */}
          <button
            onClick={() => setTheme(isDark ? 'light' : 'dark')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${borderCol} text-xs font-semibold ${textMuted} hover:${textHead} transition-colors`}
            title={`Switch to ${isDark ? 'Light' : 'Dark'} theme`}
          >
            {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-600" />}
            <span>{isDark ? 'Light' : 'Dark'}</span>
          </button>

          {contestId && !isAdmin ? (
            <button
              onClick={() => handleSubmitAndExitContest(true)}
              disabled={finishingContest}
              className="px-3 py-1 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              title="Exit contest and automatically submit your attempt"
            >
              {finishingContest ? 'Exiting...' : 'Exit Contest'}
            </button>
          ) : (
            <Link
              to={contestId ? `/admin/contests/${contestId}/monitor` : isAdmin ? '/admin/problems' : '/problems'}
              className={`px-3 py-1 rounded-lg border ${borderCol} text-xs font-semibold ${textMuted} hover:${textHead} transition-colors`}
            >
              {contestId ? 'Back to Monitor' : 'Exit'}
            </Link>
          )}
        </div>
      </header>

      {/* WORKSPACE: FULL-WIDTH PROBLEM VIEW FOR ADMIN, DUAL-PANE WORKSPACE FOR STUDENTS */}
      {isUnregisteredContestUser ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className={`max-w-md w-full p-8 rounded-3xl border ${borderCol} ${bgPane} text-center space-y-5 shadow-xl`}>
            <div className="w-16 h-16 rounded-3xl bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center justify-center mx-auto shadow-sm">
              <Lock className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <span className="px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-amber-500/10 text-amber-500 border border-amber-500/20">
                Registration Required
              </span>
              <h3 className={`text-xl font-bold ${textHead}`}>
                Contest Registration Required
              </h3>
              <p className={`text-xs ${textMuted} leading-relaxed`}>
                You are not registered for this contest. Contest challenges, contestant details, and submissions are only available to registered contestants.
              </p>
            </div>
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                to={`/contests/${contestId}`}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-1.5"
              >
                <span>Enter Arena &amp; Register</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                to="/problems"
                className={`w-full sm:w-auto px-5 py-2.5 rounded-xl border ${borderCol} text-xs font-semibold ${textMuted} hover:${textHead} transition-colors`}
              >
                Practice Other Problems
              </Link>
            </div>
          </div>
        </div>
      ) : (
      <div className={`flex-1 min-h-0 flex overflow-hidden p-2 gap-2 ${isContestMonitorPreview ? 'justify-center max-w-5xl mx-auto w-full' : 'flex-col lg:flex-row'}`}>
        {/* PROBLEM STATEMENT PANE */}
        <div className={`flex flex-col rounded-xl overflow-hidden border ${borderCol} ${bgPane} shadow-sm min-h-[380px] lg:min-h-0 ${isContestMonitorPreview ? 'w-full' : 'w-full lg:w-1/2'}`}>
          {/* Top Tabs Bar - Hidden only in Admin Contest Monitor Preview */}
          {!isContestMonitorPreview && (
            <div className={`h-10 border-b ${borderCol} px-3 flex items-center justify-between shrink-0 ${bgSubPane}`}>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setLeftTab('description')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    leftTab === 'description' 
                      ? isDark ? 'bg-[#333333] text-white shadow-xs' : 'bg-white text-slate-900 font-bold shadow-xs border border-[#E2E8F0]'
                      : `${textMuted} hover:${textHead}`
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 text-blue-400" />
                  <span>Description</span>
                </button>

                <button
                  disabled={isContestantInContest}
                  onClick={() => {
                    if (isContestantInContest) return;
                    setLeftTab('solutions');
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    isContestantInContest
                      ? 'opacity-60 cursor-not-allowed text-slate-400'
                      : leftTab === 'solutions' 
                        ? isDark ? 'bg-[#333333] text-white shadow-xs' : 'bg-white text-slate-900 font-bold shadow-xs border border-[#E2E8F0]'
                        : `${textMuted} hover:${textHead}`
                  }`}
                  title={isContestantInContest ? 'Solutions are locked during contest' : 'View solutions'}
                >
                  {isContestantInContest ? (
                    <Lock className="w-3.5 h-3.5 text-amber-500" />
                  ) : (
                    <Code2 className="w-3.5 h-3.5 text-cyan-400" />
                  )}
                  <span>Solutions</span>
                  {isContestantInContest && (
                    <span className="text-[10px] px-1 py-0.5 rounded bg-amber-100 text-amber-800 font-bold border border-amber-200">
                      Locked
                    </span>
                  )}
                </button>

                <button
                  disabled={isContestantInContest}
                  onClick={() => {
                    if (isContestantInContest) return;
                    setLeftTab('editorial');
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    isContestantInContest
                      ? 'opacity-60 cursor-not-allowed text-slate-400'
                      : leftTab === 'editorial' 
                        ? isDark ? 'bg-[#333333] text-white shadow-xs' : 'bg-white text-slate-900 font-bold shadow-xs border border-[#E2E8F0]'
                        : `${textMuted} hover:${textHead}`
                  }`}
                  title={isContestantInContest ? 'Editorial is locked during contest' : 'View editorial'}
                >
                  {isContestantInContest ? (
                    <Lock className="w-3.5 h-3.5 text-amber-500" />
                  ) : (
                    <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  <span>Editorial</span>
                  {isContestantInContest && (
                    <span className="text-[10px] px-1 py-0.5 rounded bg-amber-100 text-amber-800 font-bold border border-amber-200">
                      Locked
                    </span>
                  )}
                </button>

                <button
                  onClick={() => {
                    setLeftTab('submissions');
                    if (isAuthenticated) fetchProblemSubmissions();
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    leftTab === 'submissions' 
                      ? isDark ? 'bg-[#333333] text-white shadow-xs' : 'bg-white text-slate-900 font-bold shadow-xs border border-[#E2E8F0]'
                      : `${textMuted} hover:${textHead}`
                  }`}
                >
                  <History className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Submissions {problemSubmissions.length > 0 ? `(${problemSubmissions.length})` : ''}</span>
                </button>
              </div>

              <div className={`flex items-center gap-1 ${textMuted}`}>
                <button 
                  onClick={() => setIsFullscreen(!isFullscreen)} 
                  className={`p-1 rounded hover:${textHead}`}
                  title="Toggle View"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Left Pane Content Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {(leftTab === 'description' || isContestMonitorPreview) ? (
              <>
                {/* Title & Solved Checkmark */}
                <div className="flex items-center justify-between">
                  <h1 className={`text-2xl font-bold tracking-tight ${textHead}`}>
                    {problem.displayNumber || problem.id}. {problem.title}
                  </h1>
                  {isSolved && !isAdmin && (
                    <div className="flex items-center gap-1 text-emerald-500 text-xs font-bold bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full">
                      <span>Solved</span>
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </div>
                  )}
                </div>

                {/* Pill Badges Row: [Difficulty] */}
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${diffBadgeColor()}`}>
                    {meta?.difficulty || problem.difficulty}
                  </span>
                </div>

                {/* Main Problem Description */}
                <div className={`text-[13.5px] leading-relaxed space-y-3 font-normal ${isDark ? 'text-[#D0D0D0]' : 'text-slate-700'}`}>
                  <p className="whitespace-pre-line">
                    {meta ? meta.description : problem.description}
                  </p>
                </div>

                {/* Dynamic Examples */}
                <div className="space-y-4">
                  {examplesList.map((ex) => (
                    <div key={ex.id} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <p className={`text-xs font-bold ${textHead}`}>Example {ex.id}:</p>
                        {ex.id === 1 && (
                          <span className={`text-[10px] font-mono px-2 py-0.5 rounded ${isDark ? 'bg-[#333] text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
                            Original
                          </span>
                        )}
                      </div>
                      <div className={`p-4 rounded-xl border ${borderCol} ${bgSubPane} font-mono text-xs space-y-1.5`}>
                        <p>
                          <span className={textMuted}>Input: </span>
                          <span className={textHead}>{ex.input}</span>
                        </p>
                        <p>
                          <span className={textMuted}>Output: </span>
                          <span className={textHead}>{ex.output}</span>
                        </p>
                        {ex.explanation && (
                          <p className="pt-1 text-[11px] font-sans">
                            <span className={textMuted}>Explanation: </span>
                            <span className={isDark ? 'text-slate-300' : 'text-slate-600'}>{ex.explanation}</span>
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Constraints */}
                <div className="space-y-2">
                  <p className={`text-xs font-bold ${textHead}`}>Constraints:</p>
                  <ul className={`list-disc list-inside space-y-1 font-mono text-xs ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    {constraintsList.map((c, idx) => (
                      <li key={idx}>
                        <span className={`px-1.5 py-0.5 rounded text-[11px] ${isDark ? 'bg-[#333]' : 'bg-slate-100'}`}>{c}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Follow-up question */}
                {followUpQuestion && (
                  <div className={`p-3.5 rounded-xl border ${borderCol} ${bgSubPane} text-xs`}>
                    <span className={`font-bold ${textHead}`}>Follow-up: </span>
                    <span className={textMuted}>{followUpQuestion}</span>
                  </div>
                )}

                {/* Accepted Metrics Bar (Platform Real Data) */}
                <div className={`pt-4 border-t ${borderCol} flex items-center justify-between text-xs`}>
                  <div className="flex items-center gap-2">
                    <span className={textMuted}>Accepted</span>
                    <span className={`font-bold ${textHead}`}>
                      {acceptedSubs.toLocaleString()} / {totalSubs.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={textMuted}>Acceptance Rate</span>
                    <span className={`font-bold ${textHead}`}>{acceptanceRate}</span>
                  </div>
                </div>

                {/* Dropdown Accordions */}
                <div className={`space-y-1.5 pt-2 border-t ${borderCol}`}>
                  {/* Topics Accordion */}
                  <div className={`border ${borderCol} rounded-xl overflow-hidden`}>
                    <button
                      onClick={() => toggleAccordion('topics')}
                      className={`w-full p-3 flex items-center justify-between text-xs font-semibold ${textHead} hover:${bgSubPane} transition-colors`}
                    >
                      <div className="flex items-center gap-2">
                        <Tag className="w-3.5 h-3.5 text-blue-400" />
                        <span>Topics</span>
                      </div>
                      {openAccordions.topics ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    {openAccordions.topics && (
                      <div className={`p-3 border-t ${borderCol} ${bgSubPane} flex flex-wrap gap-2 text-xs`}>
                        {(meta?.topics || [problem.topic || 'General']).map((t, idx) => (
                          <span key={idx} className={`px-2.5 py-1 rounded-lg border ${borderCol} font-medium`}>{t}</span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Companies Accordion */}
                  <div className={`border ${borderCol} rounded-xl overflow-hidden`}>
                    <button
                      onClick={() => toggleAccordion('companies')}
                      className={`w-full p-3 flex items-center justify-between text-xs font-semibold ${textHead} hover:${bgSubPane} transition-colors`}
                    >
                      <div className="flex items-center gap-2">
                        <Lock className="w-3.5 h-3.5 text-amber-400" />
                        <span>Companies</span>
                      </div>
                      {openAccordions.companies ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    {openAccordions.companies && (
                      <div className={`p-3 border-t ${borderCol} ${bgSubPane} space-y-2.5 text-xs`}>
                        <div className="flex flex-wrap gap-2">
                          {problemCompanies.slice(0, 7).map((c, idx) => (
                            <span key={idx} className={`px-2.5 py-1 rounded-lg border ${borderCol} font-medium`}>{c}</span>
                          ))}
                        </div>
                        {problem?.companyAskHistory?.length > 0 && (
                          <div className={`pt-2 border-t ${borderCol} space-y-1 text-[11px] opacity-85`}>
                            <p className="font-bold uppercase tracking-wider text-[10px]">Recorded Assessment History</p>
                            {problem.companyAskHistory.slice(0, 7).map((rec, idx) => (
                              <p key={idx}>
                                <strong>{rec.companyName}</strong>
                                {rec.assessmentCount > 0 ? ` · ${rec.assessmentCount} assessment${rec.assessmentCount === 1 ? '' : 's'}` : ''}
                                {rec.latestAssessmentTitle ? ` (${rec.latestAssessmentTitle})` : ''}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Dynamic Hints */}
                  {problemHints.map((hint, idx) => {
                    const hintKey = `hint${idx + 1}`;
                    return (
                      <div key={idx} className={`border ${borderCol} rounded-xl overflow-hidden`}>
                        <button
                          onClick={() => toggleAccordion(hintKey)}
                          className={`w-full p-3 flex items-center justify-between text-xs font-semibold ${textHead} hover:${bgSubPane} transition-colors`}
                        >
                          <div className="flex items-center gap-2">
                            <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                            <span>Hint {idx + 1}</span>
                          </div>
                          {openAccordions[hintKey] ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                        {openAccordions[hintKey] && (
                          <div className={`p-3 border-t ${borderCol} ${bgSubPane} text-xs leading-relaxed ${textMuted}`}>
                            {hint}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            ) : leftTab === 'solutions' ? (
              /* Solutions Tab */
              isContestantInContest ? (
                <div className="py-16 text-center space-y-4 max-w-md mx-auto">
                  <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-500 flex items-center justify-center mx-auto shadow-inner">
                    <Lock className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className={`text-base font-bold ${textHead}`}>Solutions Locked During Contest</h3>
                    <p className={`text-xs ${textMuted} mt-1.5 leading-relaxed`}>
                      Official reference solutions and peer implementations are strictly locked during active contest participation to ensure competitive integrity. Reference solutions will become available once the contest concludes.
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-800/60 border border-slate-700/60 text-slate-300 text-xs font-mono">
                    <Shield className="w-3.5 h-3.5 text-amber-400" />
                    <span>Contest Arena Mode Active</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <h3 className={`text-lg font-bold ${textHead}`}>Optimal Approaches & Reference Solutions</h3>
                  
                  {/* Admin-defined Solution Code & Approach */}
                  {(problem.solutionCode || problem.solutionApproach) && (
                    <div className={`p-4 rounded-xl border ${borderCol} ${bgSubPane} space-y-3`}>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-emerald-500 uppercase tracking-wider">
                          {problem.solutionApproach || 'Optimal Solution'}
                        </span>
                        {problem.solutionCode && (
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(problem.solutionCode);
                              setCopiedSolutionCode(true);
                              setTimeout(() => setCopiedSolutionCode(false), 2000);
                            }}
                            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-emerald-500 font-mono transition-colors"
                          >
                            {copiedSolutionCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedSolutionCode ? 'Copied' : 'Copy Code'}</span>
                          </button>
                        )}
                      </div>
                      {problem.solutionCode && (
                        <pre className={`p-4 rounded-xl border ${borderCol} font-mono text-xs overflow-x-auto leading-relaxed ${isDark ? 'bg-[#181818] text-emerald-300' : 'bg-slate-900 text-emerald-300'}`}>
                          {problem.solutionCode}
                        </pre>
                      )}
                    </div>
                  )}

                  {/* Additional Catalog Solutions */}
                  {(meta?.solutions || (!problem.solutionCode && !problem.solutionApproach ? [
                    {
                      title: 'Optimal Approach',
                      timeComplexity: 'O(n)',
                      spaceComplexity: 'O(1)',
                      description: 'Direct optimal solution evaluating state linearly.'
                    }
                  ] : [])).map((sol, idx) => (
                    <div key={idx} className={`p-4 rounded-xl border ${borderCol} ${bgSubPane} space-y-2`}>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-emerald-500 uppercase tracking-wider">{sol.title}</span>
                        <span className="text-[11px] font-mono text-emerald-400">Time: {sol.timeComplexity} | Space: {sol.spaceComplexity}</span>
                      </div>
                      <p className={`text-xs leading-relaxed ${textMuted}`}>
                        {sol.description}
                      </p>
                    </div>
                  ))}
                </div>
              )
            ) : leftTab === 'editorial' ? (
              /* Editorial Tab */
              isContestantInContest ? (
                <div className="py-16 text-center space-y-4 max-w-md mx-auto">
                  <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-500 flex items-center justify-center mx-auto shadow-inner">
                    <Lock className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className={`text-base font-bold ${textHead}`}>Editorial Locked During Contest</h3>
                    <p className={`text-xs ${textMuted} mt-1.5 leading-relaxed`}>
                      The problem editorial, algorithmic walkthrough, and hints are locked during active contest participation. Formulate your algorithm independently to maximize your contest score!
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-800/60 border border-slate-700/60 text-slate-300 text-xs font-mono">
                    <Shield className="w-3.5 h-3.5 text-amber-400" />
                    <span>Contest Arena Mode Active</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <h3 className={`text-lg font-bold ${textHead}`}>Editorial & Intuition</h3>
                  <div className={`p-4 rounded-xl border ${borderCol} ${bgSubPane} text-xs leading-relaxed space-y-3 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    <p className="whitespace-pre-line">
                      {problem.editorial || meta?.editorial || 'Comprehensive intuition and theoretical walkthrough for this challenge.'}
                    </p>
                  </div>
                </div>
              )
            ) : (
              /* Submissions Tab */
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-inherit">
                  <h3 className={`text-sm font-bold ${textHead}`}>Previous Submissions for Problem #{problem.displayNumber || problem.id}</h3>
                  <span className={`text-xs ${textMuted}`}>{problemSubmissions.length} recorded</span>
                </div>

                {loadingSubmissions ? (
                  <div className="py-12 flex items-center justify-center gap-2 text-slate-400">
                    <div className="w-4 h-4 border-2 border-[#2CBB5D] border-t-transparent rounded-full animate-spin"></div>
                    <span className="text-xs">Loading past submissions...</span>
                  </div>
                ) : problemSubmissions.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 space-y-1">
                    <Clock className="w-8 h-8 mx-auto text-slate-500 mb-2" />
                    <p className={`text-xs font-semibold ${textHead}`}>No submissions recorded yet</p>
                    <p className={`text-[11px] ${textMuted}`}>Submit your code using the "Submit" button to test and record your attempts.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className={`border-b ${borderCol} text-[11px] ${textMuted} font-bold uppercase tracking-wider`}>
                          <th className="pb-2">Problem #</th>
                          <th className="pb-2">Status</th>
                          <th className="pb-2">Language</th>
                          <th className="pb-2">Runtime</th>
                          <th className="pb-2">Date</th>
                          <th className="pb-2 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${borderCol} font-mono text-[11px]`}>
                        {problemSubmissions.map((sub) => {
                          const status = sub.submissionStatus || sub.status || 'EVALUATED';
                          const isAccepted = status === 'ACCEPTED';
                          return (
                            <tr key={sub.id} className={`hover:${bgSubPane} transition-colors`}>
                              <td className="py-2.5 text-slate-400 font-bold">#{sub.problemNumber || problem.displayNumber || sub.problemId || problem.id}</td>
                              <td className="py-2.5">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                  isAccepted
                                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                    : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                                }`}>
                                  {status}
                                </span>
                              </td>
                              <td className={`py-2.5 ${textHead}`}>{sub.programmingLanguage || sub.language}</td>
                              <td className={`py-2.5 ${textMuted}`}>{sub.executionTimeMs != null ? `${sub.executionTimeMs} ms` : '—'}</td>
                              <td className={`py-2.5 ${textMuted} font-sans`}>
                                {sub.submittedAt ? new Date(sub.submittedAt).toLocaleDateString() : '—'}
                              </td>
                              <td className="py-2.5 text-right font-sans space-x-1.5">
                                <button
                                  onClick={() => {
                                    const targetLang = sub.programmingLanguage || sub.language;
                                    if (targetLang && problem?.id) {
                                      lastTemplateKeyRef.current = `${problem.id}:${targetLang}`;
                                      setLanguage(targetLang);
                                    }
                                    setSourceCode(getCleanUserCode(sub.sourceCode));
                                  }}
                                  className="px-2.5 py-1 rounded bg-[#2CBB5D]/15 hover:bg-[#2CBB5D]/25 text-[#2CBB5D] border border-[#2CBB5D]/30 text-[11px] font-semibold transition-colors"
                                  title="Load this code into the editor"
                                >
                                  Restore
                                </button>
                                <button
                                  onClick={() => setSelectedSubmissionCode(sub)}
                                  className={`px-2.5 py-1 rounded border ${borderCol} hover:${bgSubPane} ${textHead} text-[11px] font-semibold transition-colors`}
                                >
                                  View Code
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Social / Status Footer */}
          <div className={`h-11 border-t ${borderCol} px-4 flex items-center justify-between text-xs ${textMuted} ${bgSubPane} shrink-0`}>
            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  setLiked(!liked);
                  setLikeCount(liked ? likeCount - 1 : likeCount + 1);
                }}
                className={`flex items-center gap-1 hover:${textHead} transition-colors ${liked ? 'text-emerald-500 font-bold' : ''}`}
                title="Like problem"
              >
                <ThumbsUp className="w-3.5 h-3.5" />
                <span>{likeCount}</span>
              </button>

              <button
                onClick={() => setDisliked(!disliked)}
                className={`hover:${textHead} transition-colors ${disliked ? 'text-rose-500' : ''}`}
                title="Dislike problem"
              >
                <ThumbsDown className="w-3.5 h-3.5" />
              </button>

              <div className="flex items-center gap-1.5 hover:${textHead} transition-colors" title="Your submission attempts">
                <MessageSquare className="w-3.5 h-3.5 text-blue-400" />
                <span>{problemSubmissions.length} attempts</span>
              </div>

              <button
                onClick={() => setStarred(!starred)}
                className={`hover:${textHead} transition-colors ${starred ? 'text-amber-400 fill-amber-400' : ''}`}
                title="Star problem"
              >
                <Star className="w-3.5 h-3.5" />
              </button>

              <button 
                onClick={() => {
                  navigator.clipboard.writeText(window.location.href);
                  alert('Problem link copied to clipboard!');
                }}
                className={`hover:${textHead} transition-colors`}
                title="Share link"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div 
              className="flex items-center gap-1.5 font-bold text-xs text-emerald-500 select-none cursor-default"
              title={`${usersTriedCount} users tried to solve this problem`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <Users className="w-3.5 h-3.5 text-emerald-500" />
              <span>{usersTriedCount}</span>
            </div>
          </div>
        </div>

        {/* RIGHT PANE (CODE EDITOR & TESTCASE DRAWER) */}
        {!isContestMonitorPreview && (
          <div className={`w-full lg:w-1/2 min-h-[480px] lg:min-h-0 flex flex-col rounded-xl overflow-hidden border ${borderCol} ${bgPane} shadow-sm`}>
          {/* Top Bar: </> Code */}
          <div className={`h-10 border-b ${borderCol} px-4 flex items-center justify-between shrink-0 ${bgSubPane}`}>
            <div className="flex items-center gap-2">
              <Code2 className="w-4 h-4 text-[#2CBB5D]" />
              <span className={`text-xs font-bold tracking-tight ${textHead}`}>Code</span>
            </div>

            {/* Language Selector & Controls */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1">
                <select
                  value={language}
                  onChange={(e) => handleLanguageChange(e.target.value)}
                  className={`bg-transparent ${textHead} text-xs font-semibold focus:outline-none cursor-pointer pr-1 py-1`}
                >
                  <option value="JAVA" className={isDark ? 'bg-[#262626]' : 'bg-white'}>Java</option>
                  <option value="PYTHON" className={isDark ? 'bg-[#262626]' : 'bg-white'}>Python</option>
                  <option value="CPP" className={isDark ? 'bg-[#262626]' : 'bg-white'}>C++</option>
                  <option value="JAVASCRIPT" className={isDark ? 'bg-[#262626]' : 'bg-white'}>JavaScript</option>
                </select>
                <span className={`text-[10px] ${textMuted}`}>🔒 Auto</span>
              </div>

              <div className={`flex items-center gap-1 pl-2 border-l ${borderCol}`}>
                <button
                  onClick={copyEditorCode}
                  title="Copy Code"
                  className={`p-1 rounded ${textMuted} hover:${textHead} transition-colors`}
                >
                  {copiedEditorCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={handleResetCode}
                  title="Reset to default template"
                  className={`p-1 rounded ${textMuted} hover:${textHead} transition-colors`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Editor Body with Syntax Highlighting */}
          <div className={`${consoleExpanded ? 'h-[32%]' : 'h-[46%]'} min-h-[190px] flex overflow-hidden shrink-0 transition-all duration-200 ${isDark ? 'bg-[#1E1E1E]' : 'bg-[#FAFBFC]'}`}>
            {/* Line Numbers Column */}
            <div className={`w-11 py-3 ${isDark ? 'bg-[#1E1E1E] text-[#666]' : 'bg-[#F1F3F5] text-slate-400 border-r border-[#E2E8F0]'} font-mono text-xs select-none text-right pr-2.5 shrink-0`}>
              {lines.map((_, i) => (
                <div key={i} className="leading-6">
                  {i + 1}
                </div>
              ))}
            </div>

            {/* Code Input with Synchronized Syntax Highlighting */}
            <div className="relative flex-1 h-full overflow-hidden">
              <pre
                ref={highlightRef}
                aria-hidden="true"
                className={`absolute inset-0 p-3 font-mono text-[13px] leading-6 overflow-hidden pointer-events-none select-none m-0 whitespace-pre ${
                  isDark ? 'text-[#E0E0E0]' : 'text-slate-800'
                }`}
                dangerouslySetInnerHTML={{ __html: highlightCode(sourceCode, language, isDark) + '\n' }}
              />

              <textarea
                ref={textareaRef}
                value={sourceCode}
                onChange={(e) => {
                  setSourceCode(e.target.value);
                  updateCursorPosition(e.target);
                }}
                onScroll={(e) => {
                  if (highlightRef.current) {
                    highlightRef.current.scrollTop = e.target.scrollTop;
                    highlightRef.current.scrollLeft = e.target.scrollLeft;
                  }
                }}
                onKeyDown={handleEditorKeyDown}
                onClick={(e) => updateCursorPosition(e.target)}
                onKeyUp={(e) => updateCursorPosition(e.target)}
                spellCheck="false"
                autoCapitalize="off"
                autoComplete="off"
                autoCorrect="off"
                className={`absolute inset-0 w-full h-full p-3 font-mono text-[13px] leading-6 resize-none focus:outline-none bg-transparent whitespace-pre overflow-auto ${
                  isDark ? 'text-transparent caret-white selection:bg-blue-600/30' : 'text-transparent caret-slate-900 selection:bg-blue-200/50'
                }`}
              />
            </div>
          </div>

          {/* Editor Status Bar (Saved, Ln 1, Col 1) */}
          <div className={`h-7 px-4 border-t ${borderCol} flex items-center justify-between text-[11px] ${textMuted} ${bgSubPane} shrink-0`}>
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              <span>Saved</span>
            </div>
            <span>Ln {cursorPos.ln}, Col {cursorPos.col}</span>
          </div>

          {/* Bottom Drawer: [Testcase] [>_ Test Result] */}
          <div className={`flex-1 border-t ${borderCol} flex flex-col overflow-hidden min-h-0 ${bgPane}`}>
            {/* Drawer Header Tabs & Action Buttons */}
            <div className={`h-10 border-b ${borderCol} px-3 flex items-center justify-between ${bgSubPane} shrink-0`}>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setActiveConsoleTab('testcase')}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    activeConsoleTab === 'testcase'
                      ? isDark ? 'bg-[#333333] text-white' : 'bg-slate-100 text-slate-900 font-bold'
                      : `${textMuted} hover:${textHead}`
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Testcase</span>
                </button>

                <button
                  onClick={() => setActiveConsoleTab('result')}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    activeConsoleTab === 'result'
                      ? isDark ? 'bg-[#333333] text-white' : 'bg-slate-100 text-slate-900 font-bold'
                      : `${textMuted} hover:${textHead}`
                  }`}
                >
                  <Terminal className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Test Result</span>
                  {(submitResult || runResult) && (
                    <span className={`w-1.5 h-1.5 rounded-full ${
                      (submitResult?.status === 'ACCEPTED' || runResult?.status === 'ACCEPTED' || runResult?.passed)
                        ? 'bg-emerald-500'
                        : 'bg-rose-500'
                    }`} />
                  )}
                </button>
              </div>

              {/* Action Buttons: Run & Submit */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setConsoleExpanded(!consoleExpanded)}
                  className={`p-1.5 rounded-lg border ${borderCol} ${textMuted} hover:${textHead} transition-colors`}
                  title={consoleExpanded ? "Standard Editor Height" : "Reduce Editor Height / Expand Console"}
                >
                  {consoleExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                </button>

                <button
                  onClick={handleRunCode}
                  disabled={running || submitting}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border ${borderCol} ${isDark ? 'bg-[#333] hover:bg-[#3E3E3E] text-white' : 'bg-slate-100 hover:bg-slate-200 text-slate-800'} text-xs font-semibold transition-colors`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Run</span>
                </button>

                {contestId && isAdmin ? (
                  <Link
                    to={`/admin/contests/${contestId}/monitor`}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold shadow-xs transition-transform active:scale-95"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Back to Monitor</span>
                  </Link>
                ) : (
                  <>
                    <button
                      onClick={handleSubmit}
                      disabled={running || submitting}
                      className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#2CBB5D] hover:bg-[#25A050] text-white text-xs font-bold shadow-xs transition-transform active:scale-95 disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Submit</span>
                    </button>

                    {contestId && contest && !contest.isFinishedByUser && (
                      isLastContestQuestion ? (
                        <button
                          onClick={() => handleSubmitAndExitContest(false)}
                          disabled={finishingContest}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                          title="Finish & Submit Entire Contest"
                        >
                          <Clock className="w-3.5 h-3.5 text-emerald-300" />
                          <span className="font-mono">
                            {String(contestTimeLeft.hours).padStart(2, '0')}:
                            {String(contestTimeLeft.minutes).padStart(2, '0')}:
                            {String(contestTimeLeft.seconds).padStart(2, '0')}
                          </span>
                          <span className="border-l border-emerald-400/40 pl-1.5">
                            {finishingContest ? 'Submitting...' : 'Submit Contest'}
                          </span>
                        </button>
                      ) : (
                        <span
                          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-mono text-xs font-bold ${borderCol} ${textMuted} shrink-0`}
                          title="Contest time remaining"
                        >
                          <Clock className="w-3.5 h-3.5 text-emerald-500" />
                          <span>
                            {String(contestTimeLeft.hours).padStart(2, '0')}:
                            {String(contestTimeLeft.minutes).padStart(2, '0')}:
                            {String(contestTimeLeft.seconds).padStart(2, '0')}
                          </span>
                        </span>
                      )
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Drawer Body Content */}
            <div className="flex-1 p-4 overflow-y-auto text-xs">
              {activeConsoleTab === 'testcase' ? (
                <div className="space-y-3">
                  {/* Testcase Pills: Case 1, Case 2, ..., + Custom Input */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {examplesList.map((ex, idx) => (
                      <button
                        key={ex.id || idx}
                        onClick={() => {
                          setSelectedTestCaseIdx(idx);
                          setCustomInput(ex.input || '');
                          setExpectedCustomOutput(ex.output || '');
                        }}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          selectedTestCaseIdx === idx
                            ? isDark ? 'bg-[#333] text-white shadow-xs' : 'bg-slate-200 text-slate-900 shadow-xs'
                            : `${textMuted} hover:${textHead}`
                        }`}
                      >
                        Case {idx + 1}
                      </button>
                    ))}

                    <button
                      onClick={() => {
                        setSelectedTestCaseIdx('custom');
                      }}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        selectedTestCaseIdx === 'custom'
                          ? 'bg-[#2CBB5D]/20 text-emerald-400 border border-[#2CBB5D]/40 font-bold'
                          : `${textMuted} hover:${textHead} border border-dashed ${borderCol}`
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Custom Input</span>
                    </button>
                  </div>

                  {selectedTestCaseIdx === 'custom' ? (
                    <div className="space-y-3 p-3.5 rounded-xl border border-[#2CBB5D]/30 bg-[#2CBB5D]/5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                          <Terminal className="w-3.5 h-3.5" />
                          <span>Custom Testcase Mode</span>
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (examplesList[0]) {
                                setCustomInput(examplesList[0].input);
                                setExpectedCustomOutput(examplesList[0].output || '');
                              } else if (problem?.sampleInput) {
                                setCustomInput(problem.sampleInput);
                                setExpectedCustomOutput(problem.sampleOutput || '');
                              }
                            }}
                            className={`text-[11px] ${textMuted} hover:${textHead} underline cursor-pointer`}
                          >
                            Load Sample
                          </button>
                          <span className={textMuted}>•</span>
                          <button
                            type="button"
                            onClick={() => {
                              setCustomInput('');
                              setExpectedCustomOutput('');
                            }}
                            className={`text-[11px] ${textMuted} hover:text-rose-400 underline cursor-pointer`}
                          >
                            Clear
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className={`block text-[11px] font-semibold ${textMuted}`}>
                          Custom Input (passed directly to your code stdin):
                        </label>
                        <textarea
                          rows={3}
                          value={customInput}
                          onChange={(e) => setCustomInput(e.target.value)}
                          placeholder="Enter your custom input here (e.g. nums = [2, 7, 11, 15], target = 9 or hello)..."
                          className={`w-full p-2.5 rounded-xl border ${borderCol} ${isDark ? 'bg-[#181818] text-white' : 'bg-white text-slate-900'} font-mono text-xs focus:outline-none focus:border-[#2CBB5D]`}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className={`block text-[11px] font-semibold ${textMuted}`}>
                          Expected Output (Optional — validates if your output matches):
                        </label>
                        <input
                          type="text"
                          value={expectedCustomOutput}
                          onChange={(e) => setExpectedCustomOutput(e.target.value)}
                          placeholder="Optional expected answer (e.g. [0, 1] or olleh)..."
                          className={`w-full p-2.5 rounded-xl border ${borderCol} ${isDark ? 'bg-[#181818] text-white' : 'bg-white text-slate-900'} font-mono text-xs focus:outline-none focus:border-[#2CBB5D]`}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <label className={`block text-[11px] font-semibold ${textMuted}`}>
                          Input (Case {(typeof selectedTestCaseIdx === 'number' ? selectedTestCaseIdx : 0) + 1}):
                        </label>
                        <button
                          type="button"
                          onClick={() => setSelectedTestCaseIdx('custom')}
                          className="text-[11px] text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer font-medium"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Switch to Custom Input</span>
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        value={customInput}
                        onChange={(e) => setCustomInput(e.target.value)}
                        placeholder="Enter test input..."
                        className={`w-full p-2.5 rounded-xl border ${borderCol} ${isDark ? 'bg-[#1E1E1E] text-white' : 'bg-white text-slate-900'} font-mono text-xs focus:outline-none focus:border-[#2CBB5D]`}
                      />

                      {expectedCustomOutput && (
                        <div className="space-y-1 pt-1">
                          <label className={`block text-[11px] font-semibold ${textMuted}`}>
                            Expected Output:
                          </label>
                          <div className={`p-2.5 rounded-xl border ${borderCol} ${bgSubPane} font-mono text-xs ${textHead}`}>
                            {expectedCustomOutput}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                /* Test Result Tab */
                <div className="h-full flex flex-col justify-center">
                  {!hasRun ? (
                    /* Initial State: Exact Text from User Screenshots ("You must run your code first") */
                    <div className="text-center py-8">
                      <p className={`text-sm ${textMuted} font-normal tracking-wide`}>
                        You must run your code first
                      </p>
                    </div>
                  ) : running || submitting ? (
                    <div className="py-8 flex items-center justify-center gap-2 text-slate-400">
                      <div className="w-4 h-4 border-2 border-[#2CBB5D] border-t-transparent rounded-full animate-spin"></div>
                      <span className="text-xs">Evaluating your solution against test cases...</span>
                    </div>
                  ) : submitResult ? (
                    <div className="space-y-4 animate-in fade-in-50">
                      {(() => {
                        const status = submitResult.submissionStatus || submitResult.status || 'FAILED';
                        const isAccepted = status === 'ACCEPTED';
                        const failedCase = submitResult.results?.find(r => r.status && r.status !== 'PASSED') || 
                                           submitResult.testCaseResults?.find(r => r.status && r.status !== 'PASSED') ||
                                           submitResult.results?.[0];

                        const statusTitle = isAccepted 
                          ? 'Solution Accepted!' 
                          : status === 'COMPILATION_ERROR' 
                          ? 'Submission Failed: Compilation Error' 
                          : status === 'TIME_LIMIT_EXCEEDED'
                          ? 'Submission Failed: Time Limit Exceeded'
                          : status === 'RUNTIME_ERROR'
                          ? 'Submission Failed: Runtime Error'
                          : 'Submission Failed: Wrong Answer';

                        const statusSubtitle = isAccepted
                          ? `All ${submitResult.totalTestCases || submitResult.passedTestCases || 3} test cases passed successfully.`
                          : status === 'COMPILATION_ERROR'
                          ? 'Your solution could not be compiled. Check the compiler error details below.'
                          : status === 'TIME_LIMIT_EXCEEDED'
                          ? 'Your code took too long to execute (> 5.0s time limit exceeded).'
                          : status === 'RUNTIME_ERROR'
                          ? 'An exception or crash occurred during runtime execution.'
                          : `Failed on test case ${failedCase?.testCaseOrder || 1} (${submitResult.passedTestCases || 0} of ${submitResult.totalTestCases || 3} passed).`;

                        return (
                          <>
                            {/* Submission Status Banner */}
                            <div className={`p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs border ${
                              isAccepted
                                ? 'bg-emerald-500/10 border-emerald-500/30'
                                : 'bg-rose-500/10 border-rose-500/30'
                            }`}>
                              <div className="flex items-center gap-3">
                                <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold shrink-0 text-white shadow-sm ${
                                  isAccepted ? 'bg-[#2CBB5D]' : 'bg-rose-600'
                                }`}>
                                  {isAccepted ? (
                                    <CheckCircle className="w-5 h-5" />
                                  ) : (
                                    <XCircle className="w-5 h-5" />
                                  )}
                                </div>
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-bold border border-slate-700">
                                      Problem #{problem.displayNumber || problem.id}
                                    </span>
                                    <h4 className={`font-bold text-sm ${
                                      isAccepted ? 'text-emerald-400' : 'text-rose-400'
                                    }`}>
                                      {statusTitle}
                                    </h4>
                                  </div>
                                  <p className={`text-xs ${textMuted} mt-0.5`}>
                                    {statusSubtitle}
                                  </p>
                                </div>
                              </div>

                              <span className={`px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider self-start sm:self-center ${
                                isAccepted 
                                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                                  : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                              }`}>
                                {status}
                              </span>
                            </div>

                            {/* ONLY SHOW Complexity & Performance Metrics WHEN SOLUTION IS ACCEPTED */}
                            {isAccepted ? (
                              (() => {
                                const { timeComplexity, spaceComplexity, explanation } = estimateComplexities(submitResult.sourceCode || sourceCode, meta);
                                const memMb = submitResult.memoryUsedMb 
                                  ? submitResult.memoryUsedMb.toFixed(1) 
                                  : submitResult.memoryUsedKb 
                                  ? (submitResult.memoryUsedKb / 1024).toFixed(1) 
                                  : '38.4';
                                const memKb = submitResult.memoryUsedKb || Math.round(parseFloat(memMb) * 1024);

                                return (
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    {/* Card 1: Time Complexity */}
                                    <div className={`p-3.5 rounded-2xl border ${borderCol} ${bgSubPane} space-y-1`}>
                                      <div className={`text-[11px] font-semibold ${textMuted} flex items-center gap-1.5`}>
                                        <Clock className="w-3.5 h-3.5 text-blue-400" />
                                        <span>Time Complexity</span>
                                      </div>
                                      <div className="text-base font-bold font-mono text-blue-400">
                                        {timeComplexity}
                                      </div>
                                      <div className={`text-[10px] ${textMuted} line-clamp-1`} title={explanation}>
                                        {explanation || 'Algorithmic time complexity'}
                                      </div>
                                    </div>

                                    {/* Card 2: Execution Time */}
                                    <div className={`p-3.5 rounded-2xl border ${borderCol} ${bgSubPane} space-y-1`}>
                                      <div className={`text-[11px] font-semibold ${textMuted} flex items-center gap-1.5`}>
                                        <Zap className="w-3.5 h-3.5 text-amber-400" />
                                        <span>Execution Time</span>
                                      </div>
                                      <div className="text-base font-bold font-mono text-amber-400">
                                        {submitResult.executionTimeMs || 0} ms
                                      </div>
                                      <div className={`text-[10px] ${textMuted}`}>
                                        Total runtime in execution
                                      </div>
                                    </div>

                                    {/* Card 3: Memory Size */}
                                    <div className={`p-3.5 rounded-2xl border ${borderCol} ${bgSubPane} space-y-1`}>
                                      <div className={`text-[11px] font-semibold ${textMuted} flex items-center gap-1.5`}>
                                        <Cpu className="w-3.5 h-3.5 text-emerald-400" />
                                        <span>Memory Size</span>
                                      </div>
                                      <div className="text-base font-bold font-mono text-emerald-400">
                                        {memMb} MB
                                      </div>
                                      <div className={`text-[10px] ${textMuted}`}>
                                        {memKb.toLocaleString()} KB used • Space {spaceComplexity}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })()
                            ) : (
                              /* FAILED SUBMISSION: SHOW ERROR & TEST CASE DETAILS INSTEAD OF COMPLEXITY */
                              <div className="space-y-3">
                                {/* Compiler Output or Error Stack Trace */}
                                {(submitResult.stderr || submitResult.errorMessage || failedCase?.stderr) && (
                                  <div className="space-y-1.5">
                                    <p className="text-[11px] font-semibold text-rose-400 flex items-center gap-1.5">
                                      <AlertTriangle className="w-3.5 h-3.5" />
                                      <span>Compiler / Error Details:</span>
                                    </p>
                                    <pre className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 font-mono text-xs overflow-x-auto whitespace-pre-wrap max-h-56 leading-relaxed">
                                      {submitResult.stderr || failedCase?.stderr || submitResult.errorMessage}
                                    </pre>
                                  </div>
                                )}

                                {/* Failed Test Case (Input, Your Output, Expected Output) */}
                                {status !== 'COMPILATION_ERROR' && failedCase && (
                                  <div className={`p-3.5 rounded-xl border ${borderCol} ${bgSubPane} space-y-2.5`}>
                                    <div className="flex items-center justify-between pb-1 border-b border-rose-500/20">
                                      <span className="font-bold text-xs text-rose-400 flex items-center gap-1.5">
                                        <XCircle className="w-3.5 h-3.5" />
                                        <span>Failed Test Case #{failedCase.testCaseOrder || 1}</span>
                                      </span>
                                      <span className="text-[10px] px-2 py-0.5 rounded bg-rose-500/10 text-rose-400 font-bold border border-rose-500/20">
                                        {failedCase.status || status}
                                      </span>
                                    </div>

                                    {failedCase.input && (
                                      <div className="space-y-1">
                                        <span className={`text-[10px] uppercase font-bold tracking-wider ${textMuted}`}>Input:</span>
                                        <pre className={`p-2 rounded-lg border ${borderCol} ${isDark ? 'bg-[#181818] text-slate-200' : 'bg-slate-100 text-slate-800'} font-mono text-xs overflow-x-auto`}>
                                          {failedCase.input}
                                        </pre>
                                      </div>
                                    )}

                                    {failedCase.actualOutput !== undefined && failedCase.actualOutput !== null && (
                                      <div className="space-y-1">
                                        <span className="text-[10px] uppercase font-bold tracking-wider text-rose-400">Your Output:</span>
                                        <pre className="p-2 rounded-lg border border-rose-500/20 bg-rose-500/10 text-rose-300 font-mono text-xs overflow-x-auto">
                                          {failedCase.actualOutput.trim() ? failedCase.actualOutput : '(No stdout output)'}
                                        </pre>
                                      </div>
                                    )}

                                    {failedCase.expectedOutput && (
                                      <div className="space-y-1">
                                        <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-400">Expected Output:</span>
                                        <pre className="p-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-300 font-mono text-xs overflow-x-auto">
                                          {failedCase.expectedOutput}
                                        </pre>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </>
                        );
                      })()}

                      {/* Clean Submitted Code View (Runtime only - no main function, no imports) */}
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
                          <span className="flex items-center gap-1.5">
                            <Code2 className="w-3.5 h-3.5 text-[#2CBB5D]" />
                            <span>Submitted Code ({language}):</span>
                          </span>
                          <span className="text-[10px] text-emerald-400 font-medium flex items-center gap-1">
                            ✓ Clean runtime code (main function &amp; imports excluded)
                          </span>
                        </div>
                        <pre className={`p-3.5 rounded-xl border ${borderCol} ${isDark ? 'bg-[#181818] text-slate-100' : 'bg-slate-900 text-slate-100'} font-mono text-xs overflow-x-auto max-h-48 leading-relaxed`}>
                          {getCleanUserCode(submitResult.sourceCode || sourceCode)}
                        </pre>
                      </div>
                    </div>
                  ) : runResult ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                            runResult.status === 'ACCEPTED' || runResult.passed
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                              : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                          }`}>
                            {runResult.status || (runResult.passed ? 'ACCEPTED' : 'WRONG ANSWER')}
                          </span>
                          {selectedTestCaseIdx === 'custom' && (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 font-semibold border border-blue-500/20">
                              Custom Input
                            </span>
                          )}
                        </div>
                        <span className={`text-xs ${textMuted}`}>
                          Runtime: <b className={`${textHead} font-mono`}>{runResult.executionTimeMs || 0} ms</b>
                          {runResult.memoryUsedKb > 0 && (
                            <span className="ml-2">• Memory: <b className={`${textHead} font-mono`}>{runResult.memoryUsedKb} KB</b></span>
                          )}
                        </span>
                      </div>

                      {/* Input Section */}
                      {(lastRunInput || customInput) && (
                        <div className="space-y-1">
                          <p className={`text-[11px] font-semibold ${textMuted}`}>Input:</p>
                          <pre className={`p-2.5 rounded-lg border ${borderCol} ${isDark ? 'bg-[#181818] text-slate-200' : 'bg-slate-50 text-slate-800'} font-mono text-xs overflow-x-auto`}>
                            {lastRunInput || customInput}
                          </pre>
                        </div>
                      )}

                      {/* Your Output Section */}
                      <div className="space-y-1">
                        <p className={`text-[11px] font-semibold ${textMuted}`}>Your Output:</p>
                        <pre className={`p-2.5 rounded-lg border ${borderCol} ${isDark ? 'bg-[#1E1E1E] text-emerald-400' : 'bg-slate-50 text-emerald-600'} font-mono text-xs overflow-x-auto`}>
                          {runResult.actualOutput !== undefined && runResult.actualOutput !== null && runResult.actualOutput.trim() !== ''
                            ? runResult.actualOutput
                            : '(No stdout output)'}
                        </pre>
                      </div>

                      {/* Expected Output Section */}
                      {(runResult.expectedOutput || lastRunExpected) && (
                        <div className="space-y-1">
                          <p className={`text-[11px] font-semibold ${textMuted}`}>Expected Output:</p>
                          <pre className={`p-2.5 rounded-lg border ${borderCol} ${isDark ? 'bg-[#181818] text-slate-300' : 'bg-slate-50 text-slate-700'} font-mono text-xs overflow-x-auto`}>
                            {runResult.expectedOutput || lastRunExpected}
                          </pre>
                        </div>
                      )}

                      {/* Error Output */}
                      {runResult.stderr && (
                        <div className="space-y-1">
                          <p className="text-[11px] font-semibold text-rose-400">Error / Compiler Output:</p>
                          <pre className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                            {runResult.stderr}
                          </pre>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-center py-8">
                      <p className={`text-sm ${textMuted}`}>You must run your code first</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      </div>
      )}

      {/* Code Viewer Modal for Submissions (Rendered at document.body for full-screen edge-to-edge blur) */}
      {selectedSubmissionCode && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
          <div className={`${bgPane} border ${borderCol} rounded-2xl shadow-2xl max-w-2xl w-full p-6 space-y-4`}>
            <div className={`flex items-center justify-between border-b ${borderCol} pb-3`}>
              <div className="flex items-center gap-3">
                <FileCode className="w-5 h-5 text-[#2CBB5D]" />
                <h3 className={`text-base font-bold ${textHead}`}>
                  Submission for Problem #{selectedSubmissionCode.problemId || problem.id} ({selectedSubmissionCode.programmingLanguage || selectedSubmissionCode.language || 'JAVA'})
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => copyModalCode(getCleanUserCode(selectedSubmissionCode.sourceCode || ''))}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border ${borderCol} text-xs font-semibold ${textHead} hover:${bgSubPane} transition-colors cursor-pointer`}
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? 'Copied!' : 'Copy'}</span>
                </button>
                <button
                  onClick={() => setSelectedSubmissionCode(null)}
                  className={`p-1 rounded-lg ${textMuted} hover:${textHead} cursor-pointer`}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] text-emerald-400 font-medium">
                ✓ Clean runtime code (driver main function and imports excluded)
              </span>
              <pre className={`p-4 ${isDark ? 'bg-[#181818]' : 'bg-slate-900 text-slate-100'} rounded-xl font-mono text-xs overflow-x-auto max-h-80 leading-relaxed border ${borderCol}`}>
                {getCleanUserCode(selectedSubmissionCode.sourceCode)}
              </pre>
            </div>

            <div className={`flex items-center justify-between text-xs ${textMuted} pt-2 border-t ${borderCol}`}>
              <span>
                Status:{' '}
                <b className={
                  (selectedSubmissionCode.submissionStatus || selectedSubmissionCode.status) === 'ACCEPTED' 
                    ? 'text-emerald-400 font-mono' 
                    : 'text-rose-400 font-mono'
                }>
                  {selectedSubmissionCode.submissionStatus || selectedSubmissionCode.status}
                </b>
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const targetLang = selectedSubmissionCode.programmingLanguage || selectedSubmissionCode.language;
                    if (targetLang && problem?.id) {
                      lastTemplateKeyRef.current = `${problem.id}:${targetLang}`;
                      setLanguage(targetLang);
                    }
                    setSourceCode(getCleanUserCode(selectedSubmissionCode.sourceCode));
                    setSelectedSubmissionCode(null);
                  }}
                  className="px-4 py-1.5 rounded-xl bg-[#2CBB5D] hover:bg-[#25A050] text-white font-semibold transition-colors cursor-pointer"
                >
                  Restore to Editor
                </button>
                <button
                  onClick={() => setSelectedSubmissionCode(null)}
                  className={`px-4 py-1.5 rounded-xl border ${borderCol} ${textHead} hover:${bgSubPane} font-semibold transition-colors cursor-pointer`}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
      {/* LIVE PROCTORING & ANTI-CHEAT FOR CONTESTANTS DURING CONTEST */}
      {contestId && !isAdmin && !contest?.isFinishedByUser && (
        <ContestProctoring 
          contestId={contestId}
          contestTitle={problem.title} 
          userId={user?.id}
          userName={user?.name}
        />
      )}
    </div>
  );
};
