import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { courseApi, mediaUrlWithToken } from '../api/courseApi';
import { parseVideoSource } from '../utils/videoUrl';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Lock,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  FileText,
  Download,
  HelpCircle,
  Award,
  BookOpen,
  ChevronDown,
  ChevronUp,
  AlertCircle
} from 'lucide-react';

// Clean Markdown-light text block renderer supporting headings, bold, lists, links, and tables
const RichTextRenderer = ({ content }) => {
  if (!content) return null;
  const lines = content.split('\n');
  const elements = [];
  let i = 0;

  const renderInline = (text) => {
    const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g);
    return parts.map((p, idx) => {
      if (p.startsWith('**') && p.endsWith('**')) {
        return <strong key={idx} className="font-bold text-slate-900">{p.slice(2, -2)}</strong>;
      }
      const linkMatch = p.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        return (
          <a key={idx} href={linkMatch[2]} target="_blank" rel="noreferrer" className="text-[#0D684D] underline font-semibold">
            {linkMatch[1]}
          </a>
        );
      }
      return p;
    });
  };

  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith('|')) {
      const tableLines = [];
      while (i < lines.length && lines[i].startsWith('|')) {
        tableLines.push(lines[i]);
        i++;
      }
      const rows = tableLines
        .filter((r) => !/^\|[\s-|]+\|$/.test(r.trim()))
        .map((r) => r.split('|').slice(1, -1).map((c) => c.trim()));
      if (rows.length > 0) {
        elements.push(
          <div key={`tbl-${i}`} className="overflow-x-auto my-3">
            <table className="w-full text-xs border border-slate-200 rounded-lg overflow-hidden">
              <thead className="bg-slate-100 font-bold text-slate-800">
                <tr>
                  {rows[0].map((h, hi) => <th key={hi} className="p-2 border-b border-slate-200 text-left">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.slice(1).map((row, ri) => (
                  <tr key={ri} className="border-b border-slate-100">
                    {row.map((cell, ci) => <td key={ci} className="p-2 text-slate-700">{renderInline(cell)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      continue;
    }

    if (line.startsWith('### ')) {
      elements.push(<h4 key={i} className="text-sm font-bold text-slate-900 mt-3">{renderInline(line.slice(4))}</h4>);
    } else if (line.startsWith('## ')) {
      elements.push(<h3 key={i} className="text-base font-bold text-slate-900 mt-4">{renderInline(line.slice(3))}</h3>);
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      elements.push(
        <div key={i} className="flex items-start gap-2 pl-2 text-sm text-slate-700">
          <span className="text-[#0D684D] font-bold">•</span>
          <span>{renderInline(line.slice(2))}</span>
        </div>
      );
    } else if (/^\d+\.\s/.test(line)) {
      elements.push(<p key={i} className="text-sm text-slate-700 pl-2">{renderInline(line)}</p>);
    } else if (line.trim()) {
      elements.push(<p key={i} className="text-sm text-slate-700 leading-relaxed">{renderInline(line)}</p>);
    }
    i++;
  }

  return <div className="space-y-1.5">{elements}</div>;
};

let ytApiPromise = null;
const loadYouTubeIframeApi = () => {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') prevReady();
      resolve(window.YT);
    };
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(tag);
    }
  });
  return ytApiPromise;
};

const QUIZ_UNLOCK_LEAD_SECONDS = 30;
const hasReachedQuizUnlockPoint = (position, duration) =>
  duration > 0 && position >= 0 && duration - position <= QUIZ_UNLOCK_LEAD_SECONDS;

// Unified Video Player supporting HTML5/Uploaded Videos, YouTube (via YT IFrame API), and Vimeo/Google Drive embeds
const CourseVideoPlayer = ({
  lessonId,
  rawVideoUrl,
  poster,
  subtitlesUrl,
  initialPosition = 0,
  initialWatchedSeconds = 0,
  configuredDurationSeconds = 0,
  fallbackDurationMinutes = 1,
  onProgressSave,
}) => {
  const parsed = useMemo(() => parseVideoSource(rawVideoUrl, mediaUrlWithToken), [rawVideoUrl]);
  const videoRef = useRef(null);
  const containerRef = useRef(null);
  const ytHostRef = useRef(null);
  const ytPlayerRef = useRef(null);
  const onProgressRef = useRef(onProgressSave);
  onProgressRef.current = onProgressSave;

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialPosition || 0);
  const [duration, setDuration] = useState(configuredDurationSeconds || 0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [skipWarning, setSkipWarning] = useState('');
  const restoredRef = useRef(false);
  const maxWatchedRef = useRef(Math.max(initialWatchedSeconds || 0, initialPosition || 0));
  const unlockEmittedRef = useRef(false);

  useEffect(() => {
    restoredRef.current = false;
    unlockEmittedRef.current = false;
    maxWatchedRef.current = Math.max(initialWatchedSeconds || 0, initialPosition || 0);
    setSkipWarning('');
    setCurrentTime(initialPosition || 0);
    setDuration(configuredDurationSeconds || 0);
    setPlaying(false);
  }, [lessonId, rawVideoUrl]);

  useEffect(() => {
    if ((initialWatchedSeconds || 0) > maxWatchedRef.current) {
      maxWatchedRef.current = initialWatchedSeconds;
    }
  }, [initialWatchedSeconds]);

  // HTML5 Video progress emission
  const emitHtml5Progress = useCallback((completedFlag = false) => {
    const v = videoRef.current;
    if (!v || !onProgressRef.current) return;
    const pos = Math.floor(v.currentTime || 0);
    const dur = Math.floor(v.duration || configuredDurationSeconds || 0);
    if (!completedFlag && pos > maxWatchedRef.current + 12) {
      const clamped = maxWatchedRef.current;
      v.currentTime = clamped;
      setCurrentTime(clamped);
      setSkipWarning('Skipping ahead is disabled. Watch continuously — Activity unlocks 30s before the video ends.');
      return;
    }
    if (pos > maxWatchedRef.current) {
      maxWatchedRef.current = pos;
    }
    setSkipWarning('');
    const reachedUnlock = completedFlag || hasReachedQuizUnlockPoint(pos, dur);
    if (reachedUnlock) {
      unlockEmittedRef.current = true;
    }
    onProgressRef.current(pos, dur, reachedUnlock);
  }, [configuredDurationSeconds]);

  useEffect(() => {
    if (parsed.kind !== 'HTML5') return;
    const timer = setInterval(() => {
      if (videoRef.current && !videoRef.current.paused) {
        emitHtml5Progress(false);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [lessonId, parsed.kind, emitHtml5Progress]);

  // YouTube IFrame API player + continuous watch polling
  useEffect(() => {
    if (parsed.kind !== 'YOUTUBE' || !parsed.videoId) return;
    let cancelled = false;
    let pollTimer = null;

    loadYouTubeIframeApi().then((YT) => {
      if (cancelled || !ytHostRef.current) return;
      ytHostRef.current.innerHTML = '';
      const playerDiv = document.createElement('div');
      ytHostRef.current.appendChild(playerDiv);

      const player = new YT.Player(playerDiv, {
        videoId: parsed.videoId,
        width: '100%',
        height: '420',
        playerVars: {
          rel: 0,
          modestbranding: 1,
          start: initialPosition > 2 ? Math.floor(initialPosition) : 0,
        },
        events: {
          onReady: (ev) => {
            if (cancelled) return;
            const d = Math.floor(ev.target.getDuration?.() || configuredDurationSeconds || 0);
            if (d > 0) setDuration(d);
          },
          onStateChange: (ev) => {
            if (cancelled) return;
            const d = Math.floor(ev.target.getDuration?.() || configuredDurationSeconds || 0);
            const p = Math.floor(ev.target.getCurrentTime?.() || 0);
            if (d > 0) setDuration(d);
            setCurrentTime(p);

              if (ev.data === YT.PlayerState.PLAYING) {
                setPlaying(true);
                if (p > maxWatchedRef.current + 12) {
                  ev.target.seekTo(maxWatchedRef.current, true);
                  setCurrentTime(maxWatchedRef.current);
                  setSkipWarning('Skipping ahead is disabled. Watch continuously — Activity unlocks 30s before the video ends.');
                  return;
                }
                if (p > maxWatchedRef.current) maxWatchedRef.current = p;
                setSkipWarning('');
                const reachedUnlock = hasReachedQuizUnlockPoint(p, d);
                if (reachedUnlock) unlockEmittedRef.current = true;
                if (onProgressRef.current) {
                  onProgressRef.current(p, d, reachedUnlock);
                }
              } else if (ev.data === YT.PlayerState.PAUSED) {
                setPlaying(false);
                if (p <= maxWatchedRef.current + 12 && onProgressRef.current) {
                  if (p > maxWatchedRef.current) maxWatchedRef.current = p;
                  const reachedUnlock = hasReachedQuizUnlockPoint(p, d);
                  if (reachedUnlock) unlockEmittedRef.current = true;
                  onProgressRef.current(p, d, reachedUnlock);
                }
              } else if (ev.data === YT.PlayerState.ENDED) {
                setPlaying(false);
                const endPos = d || p;
                if (endPos <= maxWatchedRef.current + 12) {
                  maxWatchedRef.current = Math.max(maxWatchedRef.current, endPos);
                  unlockEmittedRef.current = true;
                  if (onProgressRef.current) onProgressRef.current(endPos, d, true);
                } else {
                  ev.target.seekTo(maxWatchedRef.current, true);
                  setCurrentTime(maxWatchedRef.current);
                  setSkipWarning('Skipping ahead is disabled. Watch continuously — Activity unlocks 30s before the video ends.');
                }
              }
            },
          },
        });
      ytPlayerRef.current = player;

      let tickCount = 0;
      pollTimer = setInterval(() => {
        const pl = ytPlayerRef.current;
        if (!pl || typeof pl.getPlayerState !== 'function') return;
        if (pl.getPlayerState() === YT.PlayerState.PLAYING) {
          const p = Math.floor(pl.getCurrentTime() || 0);
          const d = Math.floor(pl.getDuration() || configuredDurationSeconds || 0);
          if (p > maxWatchedRef.current + 12) {
            pl.seekTo(maxWatchedRef.current, true);
            setCurrentTime(maxWatchedRef.current);
            setSkipWarning('Skipping ahead is disabled. Watch continuously — Activity unlocks 30s before the video ends.');
            return;
          }
          if (p > maxWatchedRef.current) {
            maxWatchedRef.current = p;
          }
          setSkipWarning('');
          if (d > 0) setDuration(d);
          setCurrentTime(p);
          tickCount += 1;
          const reachedUnlock = hasReachedQuizUnlockPoint(p, d);
          if (tickCount % 5 === 0 || (reachedUnlock && !unlockEmittedRef.current)) {
            if (reachedUnlock) unlockEmittedRef.current = true;
            if (onProgressRef.current) {
              onProgressRef.current(p, d, reachedUnlock);
            }
          }
        }
      }, 1000);
    });

    return () => {
      cancelled = true;
      if (pollTimer) clearInterval(pollTimer);
      try {
        ytPlayerRef.current?.destroy?.();
      } catch {}
      ytPlayerRef.current = null;
    };
  }, [lessonId, parsed.kind, parsed.videoId]);

  // Non-YT Iframe (Google Drive / Vimeo) continuous watch timer
  useEffect(() => {
    if (parsed.kind !== 'IFRAME') return;
    const effectiveDur = configuredDurationSeconds > 0
      ? configuredDurationSeconds
      : Math.max(60, (fallbackDurationMinutes || 1) * 60);
    setDuration(effectiveDur);
    let pos = Math.min(effectiveDur, initialWatchedSeconds || initialPosition || 0);
    let tickCount = 0;
    if (hasReachedQuizUnlockPoint(pos, effectiveDur) && !unlockEmittedRef.current) {
      unlockEmittedRef.current = true;
      onProgressRef.current?.(pos, effectiveDur, true);
    }
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      pos = Math.min(effectiveDur, pos + 1);
      maxWatchedRef.current = Math.max(maxWatchedRef.current, pos);
      setCurrentTime(pos);
      tickCount += 1;
      const reachedUnlock = hasReachedQuizUnlockPoint(pos, effectiveDur);
      if (tickCount % 5 === 0 || (reachedUnlock && !unlockEmittedRef.current)) {
        if (reachedUnlock) unlockEmittedRef.current = true;
        if (onProgressRef.current) {
          onProgressRef.current(pos, effectiveDur, reachedUnlock);
        }
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [lessonId, parsed.kind, configuredDurationSeconds, fallbackDurationMinutes]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play();
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
      emitHtml5Progress(false);
    }
  };

  const formatTime = (sec) => {
    const s = Math.floor(sec || 0);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  };
  const completionPercent = duration > 0
    ? Math.min(100, Math.floor((currentTime / duration) * 100))
    : 0;
  const remainingSeconds = Math.max(0, Math.ceil(duration - currentTime));

  return (
    <div ref={containerRef} className="rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 shadow-lg">
      {parsed.kind === 'YOUTUBE' ? (
        <div ref={ytHostRef} className="w-full aspect-video bg-black" />
      ) : parsed.kind === 'IFRAME' ? (
        <iframe
          title="Course Video"
          src={parsed.embedUrl}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="w-full h-[420px] bg-black border-0"
        />
      ) : (
        <>
          <video
            ref={videoRef}
            src={parsed.src}
            poster={poster ? mediaUrlWithToken(poster) : undefined}
            onClick={togglePlay}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              const d = v.duration || configuredDurationSeconds || 0;
              setDuration(d);
              if (!restoredRef.current && initialPosition > 1 && initialPosition < (v.duration || 999999) - 2) {
                v.currentTime = initialPosition;
                setCurrentTime(initialPosition);
              }
              restoredRef.current = true;
            }}
            onPlay={() => {
              setPlaying(true);
              emitHtml5Progress(false);
            }}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              const pos = Math.floor(v.currentTime || 0);
              const dur = Math.floor(v.duration || configuredDurationSeconds || 0);
              if (pos > maxWatchedRef.current + 12) {
                const clamped = maxWatchedRef.current;
                v.currentTime = clamped;
                setCurrentTime(clamped);
                setSkipWarning('Skipping ahead is disabled. Watch continuously — Activity unlocks 30s before the video ends.');
                return;
              }
              if (pos > maxWatchedRef.current) {
                maxWatchedRef.current = pos;
              }
              setSkipWarning('');
              setCurrentTime(v.currentTime);
              if (hasReachedQuizUnlockPoint(pos, dur) && !unlockEmittedRef.current) {
                unlockEmittedRef.current = true;
                emitHtml5Progress(true);
              }
            }}
            onEnded={() => {
              setPlaying(false);
              emitHtml5Progress(true);
            }}
            className="w-full max-h-[440px] bg-black cursor-pointer"
          >
            {subtitlesUrl && <track kind="subtitles" src={subtitlesUrl} default />}
          </video>

          <div className="px-4 py-2.5 bg-slate-900 text-slate-200 flex flex-wrap items-center gap-3 text-xs">
            <button type="button" onClick={togglePlay} className="p-1.5 rounded-lg bg-[#0D684D] hover:bg-[#0A543E] text-white cursor-pointer">
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>

            <span className="font-mono text-[11px] w-24">{formatTime(currentTime)} / {formatTime(duration)}</span>

            <input
              type="range"
              min={0}
              max={duration || 100}
              value={currentTime}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (val > maxWatchedRef.current + 5) {
                  const clamped = Math.min(duration || val, maxWatchedRef.current);
                  if (videoRef.current) videoRef.current.currentTime = clamped;
                  setCurrentTime(clamped);
                  setSkipWarning('Skipping ahead is disabled. Watch continuously — Activity unlocks 30s before the video ends.');
                  return;
                }
                setSkipWarning('');
                if (videoRef.current) videoRef.current.currentTime = val;
                setCurrentTime(val);
              }}
              className="flex-1 accent-emerald-500 cursor-pointer"
            />

            <select
              value={playbackRate}
              onChange={(e) => {
                const r = Number(e.target.value);
                setPlaybackRate(r);
                if (videoRef.current) videoRef.current.playbackRate = r;
              }}
              className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-[11px] font-mono cursor-pointer"
            >
              {[0.75, 1, 1.25, 1.5, 2].map((r) => (
                <option key={r} value={r}>{r}x</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                if (videoRef.current) {
                  videoRef.current.muted = !muted;
                  setMuted(!muted);
                }
              }}
              className="p-1 hover:text-white cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.1}
              value={muted ? 0 : volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                if (videoRef.current) {
                  videoRef.current.volume = v;
                  videoRef.current.muted = v === 0;
                  setMuted(v === 0);
                }
              }}
              className="w-16 accent-emerald-500 cursor-pointer"
            />

            <button
              type="button"
              onClick={() => {
                if (containerRef.current?.requestFullscreen) {
                  containerRef.current.requestFullscreen();
                }
              }}
              className="p-1 hover:text-white cursor-pointer"
            >
              <Maximize className="w-4 h-4" />
            </button>
          </div>
        </>
      )}

      {skipWarning && (
        <div className="px-4 py-2 bg-slate-900/95 border-t border-slate-800 text-[11px] text-amber-400 font-semibold">
          {skipWarning}
        </div>
      )}
    </div>
  );
};

// GUVI-style Activity Quiz Component (100% required, unlimited time/retries, View All Questions + Correct/Wrong filters)
const TopicQuizRunner = ({ quiz, onQuizPassed }) => {
  const questions = quiz?.questions || [];
  const [viewMode, setViewMode] = useState('SINGLE'); // SINGLE | OVERVIEW
  const [overviewFilter, setOverviewFilter] = useState('ALL'); // ALL | UNANSWERED | CORRECT | WRONG
  const [activeIdx, setActiveIdx] = useState(0);
  const [draftAnswers, setDraftAnswers] = useState({});
  const [questionStatusMap, setQuestionStatusMap] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState(null);

  // Sync status map from backend QuizResponse.questionStatuses
  useEffect(() => {
    const nextMap = {};
    const nextDraft = {};
    (quiz?.questionStatuses || []).forEach((st) => {
      nextMap[st.questionId] = {
        status: st.status, // NOT_ATTENDED | CORRECT | WRONG
        selectedOptionIndex: st.selectedOptionIndex ?? -1,
        explanation: st.explanation || null,
      };
      if (st.selectedOptionIndex != null && st.selectedOptionIndex >= 0) {
        nextDraft[st.questionId] = st.selectedOptionIndex;
      }
    });
    setQuestionStatusMap(nextMap);
    setDraftAnswers((prev) => ({ ...nextDraft, ...prev }));

    // Auto-focus first non-correct question if any
    const firstPending = questions.findIndex((q) => nextMap[q.id]?.status !== 'CORRECT');
    setActiveIdx(firstPending >= 0 ? firstPending : 0);
    setViewMode('SINGLE');
    setFeedbackBanner(null);
  }, [quiz?.id]);

  const counts = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    let unanswered = 0;
    questions.forEach((q) => {
      const st = questionStatusMap[q.id]?.status || 'NOT_ATTENDED';
      if (st === 'CORRECT') correct++;
      else if (st === 'WRONG') wrong++;
      else unanswered++;
    });
    return { total: questions.length, correct, wrong, unanswered };
  }, [questions, questionStatusMap]);

  const currentQuestion = questions[activeIdx] || null;
  const currentStatus = currentQuestion ? (questionStatusMap[currentQuestion.id]?.status || 'NOT_ATTENDED') : 'NOT_ATTENDED';
  const currentExplanation = currentQuestion ? questionStatusMap[currentQuestion.id]?.explanation : null;
  const isLastQuestion = questions.length > 0 && activeIdx === questions.length - 1;
  const allQuestionsPassed = questions.length > 0 && counts.correct === questions.length;

  const filteredQuestions = useMemo(() => {
    return questions
      .map((q, idx) => ({
        q,
        idx,
        status: questionStatusMap[q.id]?.status || 'NOT_ATTENDED',
      }))
      .filter((item) => {
        if (overviewFilter === 'UNANSWERED') return item.status === 'NOT_ATTENDED';
        if (overviewFilter === 'CORRECT') return item.status === 'CORRECT';
        if (overviewFilter === 'WRONG') return item.status === 'WRONG';
        return true;
      });
  }, [questions, questionStatusMap, overviewFilter]);

  const handleSubmitCurrent = async () => {
    if (!currentQuestion) return;

    // Ensure every non-passed question has a selected option before grading the full quiz
    const firstUnansweredIdx = questions.findIndex((q) => {
      const st = questionStatusMap[q.id];
      if (st?.status === 'CORRECT') return false;
      const sel = draftAnswers[q.id] ?? st?.selectedOptionIndex;
      return sel == null || sel < 0;
    });
    if (firstUnansweredIdx >= 0) {
      setActiveIdx(firstUnansweredIdx);
      setFeedbackBanner({
        type: 'error',
        text: `Please select an option for Question ${firstUnansweredIdx + 1} before submitting.`,
      });
      return;
    }

    // Build payload merging all previously-correct answers + current/draft selections
    const payloadAnswers = questions.map((q) => {
      const st = questionStatusMap[q.id];
      if (st?.status === 'CORRECT') {
        return { questionId: q.id, selectedOptionIndex: st.selectedOptionIndex };
      }
      const existing = draftAnswers[q.id] ?? st?.selectedOptionIndex ?? -1;
      return { questionId: q.id, selectedOptionIndex: existing };
    });

    try {
      setSubmitting(true);
      setFeedbackBanner(null);
      const res = await courseApi.submitQuizAttempt(quiz.id, payloadAnswers);
      const data = res.data;

      const updatedMap = { ...questionStatusMap };
      let correctCount = 0;
      (data.questionFeedback || []).forEach((fb) => {
        const st = fb.status || (fb.correct ? 'CORRECT' : (fb.selectedOptionIndex >= 0 ? 'WRONG' : 'NOT_ATTENDED'));
        if (st === 'CORRECT') correctCount++;
        updatedMap[fb.questionId] = {
          status: st,
          selectedOptionIndex: fb.selectedOptionIndex,
          explanation: fb.explanation || null,
        };
      });
      setQuestionStatusMap(updatedMap);

      if (data.passed) {
        setFeedbackBanner(null);
        if (onQuizPassed) await onQuizPassed();
      } else {
        setFeedbackBanner({
          type: 'error',
          text: `${correctCount} / ${questions.length} correct. Use Previous or "View All Questions" to fix wrong answers, then submit on the last question.`,
        });
      }
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err.response?.data?.message || 'Failed to submit quiz',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const goNextQuestion = () => {
    setFeedbackBanner(null);
    if (activeIdx < questions.length - 1) {
      setActiveIdx(activeIdx + 1);
    }
  };

  if (questions.length === 0) {
    return (
      <p className="text-xs text-slate-500 py-6 text-center">
        No questions added to this quiz yet.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {viewMode === 'OVERVIEW' ? (
        /* VIEW ALL QUESTIONS SCREEN (MATCHING SCREENSHOT 2) */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200">
            <div className="flex items-center gap-6 overflow-x-auto text-xs font-bold">
              {[
                { key: 'ALL', label: `All Questions (${counts.total})`, dot: null },
                { key: 'UNANSWERED', label: `Unanswered (${counts.unanswered})`, dot: null },
                { key: 'CORRECT', label: `Correct Answers (${counts.correct})`, dot: 'bg-emerald-500' },
                { key: 'WRONG', label: `Wrong Answers (${counts.wrong})`, dot: 'bg-rose-500' },
              ].map((t) => {
                const active = overviewFilter === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setOverviewFilter(t.key)}
                    className={`py-3 border-b-2 whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition-colors ${
                      active ? 'border-emerald-500 text-slate-900' : 'border-transparent text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    <span>{t.label}</span>
                    {t.dot && <span className={`w-2 h-2 rounded-full ${t.dot}`} />}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setViewMode('SINGLE')}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer mb-1"
            >
              Back to Question
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {filteredQuestions.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No questions in this category.</p>
            ) : (
              filteredQuestions.map(({ q, idx, status }) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    setActiveIdx(idx);
                    setViewMode('SINGLE');
                    setFeedbackBanner(null);
                  }}
                  className="w-full py-3.5 px-2 flex items-center justify-between gap-3 text-left hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 ${
                        status === 'CORRECT'
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-700'
                          : status === 'WRONG'
                            ? 'bg-rose-50 border-rose-400 text-rose-700'
                            : 'bg-white border-slate-300 text-slate-500'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`text-xs font-bold ${
                          status === 'CORRECT'
                            ? 'text-emerald-700'
                            : status === 'WRONG'
                              ? 'text-rose-600'
                              : 'text-slate-700'
                        }`}
                      >
                        {status === 'CORRECT' ? 'Correct' : status === 'WRONG' ? 'Wrong Answer — Click to Fix' : 'Not Attended'}
                      </p>
                      <p className="text-xs text-slate-500 truncate">{q.questionText}</p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))
            )}
          </div>
        </div>
      ) : (
        /* SINGLE QUESTION SCREEN (MATCHING SCREENSHOT 1) */
        currentQuestion && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-slate-500">
                {currentStatus === 'WRONG'
                  ? 'Wrong Answer — Choose the correct answer'
                  : 'Choose the correct answer'}
              </span>

              <button
                type="button"
                onClick={() => setViewMode('OVERVIEW')}
                className="px-3.5 py-1.5 rounded-lg border border-emerald-300 text-xs font-semibold text-slate-600 hover:bg-[#EBF7F2] hover:text-[#0D684D] cursor-pointer shrink-0"
              >
                View All Questions
              </button>
            </div>

            <div className="flex items-start gap-3">
              <span
                className={`w-7 h-7 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 ${
                  currentStatus === 'CORRECT'
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-700'
                    : currentStatus === 'WRONG'
                      ? 'bg-rose-50 border-rose-400 text-rose-700'
                      : 'border-slate-300 text-slate-500'
                }`}
              >
                {activeIdx + 1}
              </span>
              <p className="text-sm font-medium text-slate-900 leading-relaxed pt-0.5">
                {currentQuestion.questionText}
              </p>
            </div>

            <div className="sm:pl-10 space-y-5">
              <div className="space-y-2.5">
                <p className="text-xs font-bold text-slate-800">Options</p>
                <div className="space-y-2.5">
                  {(currentQuestion.options || []).map((opt, oi) => {
                    const isLockedCorrect = currentStatus === 'CORRECT';
                    const selectedOpt = isLockedCorrect
                      ? questionStatusMap[currentQuestion.id]?.selectedOptionIndex
                      : draftAnswers[currentQuestion.id];
                    const isPicked = selectedOpt === oi;

                    return (
                      <button
                        key={oi}
                        type="button"
                        disabled={isLockedCorrect || submitting}
                        onClick={() => {
                          setFeedbackBanner(null);
                          setDraftAnswers((p) => ({ ...p, [currentQuestion.id]: oi }));
                        }}
                        className={`w-full sm:w-auto sm:min-w-[280px] block text-left px-4 py-2 rounded-lg text-xs transition-all border ${
                          isLockedCorrect && isPicked
                            ? 'bg-emerald-50 text-emerald-900 border-emerald-500 font-semibold'
                            : isPicked
                              ? currentStatus === 'WRONG'
                                ? 'bg-rose-50 text-rose-900 border-rose-400 font-semibold'
                                : 'bg-[#EBF7F2] text-[#0D684D] border-[#0D684D] font-semibold'
                              : 'bg-slate-100/90 hover:bg-slate-200/80 text-slate-700 border-transparent font-medium'
                        } ${isLockedCorrect ? 'cursor-default' : 'cursor-pointer'}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {currentExplanation && currentStatus === 'CORRECT' && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                  <strong>Explanation:</strong> {currentExplanation}
                </div>
              )}

              {feedbackBanner && (
                <div
                  className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                    feedbackBanner.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {feedbackBanner.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                  <span>{feedbackBanner.text}</span>
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                {activeIdx > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setFeedbackBanner(null);
                      setActiveIdx((i) => Math.max(0, i - 1));
                    }}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Previous
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  {!isLastQuestion ? (
                    <button
                      type="button"
                      onClick={goNextQuestion}
                      className="px-6 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Next
                    </button>
                  ) : (
                    !allQuestionsPassed && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleSubmitCurrent}
                        className="px-6 py-2 rounded-lg bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold cursor-pointer shadow-sm disabled:opacity-50"
                      >
                        {submitting ? 'Submitting...' : 'Submit Quiz'}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
};

export const CourseLearningPage = () => {
  const { courseId } = useParams();

  const [course, setCourse] = useState(null);
  const [activeLessonId, setActiveLessonId] = useState(null);
  const [lessonDetail, setLessonDetail] = useState(null);
  const [openModules, setOpenModules] = useState({});
  const [activeTab, setActiveTab] = useState('SUMMARY'); // ACTIVITY | SUMMARY | NOTES
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const flatLessons = useMemo(
    () => (course?.modules || []).flatMap((m) => m.lessons || []),
    [course]
  );

  const loadWorkspace = async (selectId = activeLessonId) => {
    try {
      setLoading(true);
      const res = await courseApi.getMyLearningCourse(courseId);
      const data = res.data;
      setCourse(data);
      const modMap = {};
      (data.modules || []).forEach((m) => { modMap[m.id] = true; });
      setOpenModules(modMap);

      const all = (data.modules || []).flatMap((m) => m.lessons || []);
      const unlockedList = all.filter((l) => !l.locked);
      const targetId =
        (selectId && all.some((l) => l.id === selectId && !l.locked) && selectId) ||
        (data.lastAccessedLessonId && all.some((l) => l.id === data.lastAccessedLessonId && !l.locked) && data.lastAccessedLessonId) ||
        unlockedList[0]?.id ||
        all[0]?.id ||
        null;

      setActiveLessonId(targetId);
      if (targetId) {
        const lesRes = await courseApi.getLessonDetail(targetId);
        setLessonDetail(lesRes.data);
        setActiveTab(
          lesRes.data.quizUnlocked && (lesRes.data.quizzes || []).length > 0
            ? 'ACTIVITY'
            : 'SUMMARY',
        );
      } else {
        setLessonDetail(null);
        setActiveTab('SUMMARY');
      }
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Access denied. Please enroll or purchase this course first.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadWorkspace(null); }, [courseId]);

  const selectLesson = async (lid, isLocked = false) => {
    if (isLocked) return;
    setActiveLessonId(lid);
    setActiveTab('SUMMARY');
    try {
      const lesRes = await courseApi.getLessonDetail(lid);
      setLessonDetail(lesRes.data);
      if (lesRes.data.quizUnlocked && (lesRes.data.quizzes || []).length > 0) {
        setActiveTab('ACTIVITY');
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to load lesson');
    }
  };

  const handleVideoProgressSave = async (posSeconds, durSeconds) => {
    if (!activeLessonId) return;
    const reachedUnlockPoint = hasReachedQuizUnlockPoint(posSeconds, durSeconds);
    try {
      const res = await courseApi.updateLessonProgress(activeLessonId, {
        lastVideoPositionSeconds: posSeconds,
        videoDurationSeconds: durSeconds,
        videoCompleted: reachedUnlockPoint,
        completed: reachedUnlockPoint ? true : undefined,
      });
      if (res?.data) {
        setCourse(res.data);
        const updatedLes = (res.data.modules || [])
          .flatMap((m) => m.lessons || [])
          .find((l) => l.id === activeLessonId);
        if (updatedLes) {
          setLessonDetail((prev) => prev ? {
              ...prev,
              lastVideoPositionSeconds: updatedLes.lastVideoPositionSeconds,
              watchedSeconds: updatedLes.watchedSeconds,
              videoDurationSeconds: updatedLes.videoDurationSeconds,
              videoCompleted: updatedLes.videoCompleted,
              quizUnlocked: updatedLes.quizUnlocked,
              completed: updatedLes.completed,
          } : prev);
        }
        const wasUnlocked = Boolean(lessonDetail?.quizUnlocked);
        const missingQuizzes = Boolean(updatedLes?.hasQuiz) && (lessonDetail?.quizzes || []).length === 0;
        if ((reachedUnlockPoint || updatedLes?.videoCompleted || updatedLes?.quizUnlocked) &&
            (!wasUnlocked || missingQuizzes)) {
          const detailRes = await courseApi.getLessonDetail(activeLessonId);
          setLessonDetail(detailRes.data);
          if (detailRes.data.quizUnlocked && !wasUnlocked && (detailRes.data.quizzes || []).length > 0) {
            setActiveTab('ACTIVITY');
          }
        }
      }
    } catch (error) {
      console.error('Failed to sync video progress and quiz availability.', error);
    }
  };

  const currentIdx = flatLessons.findIndex((l) => l.id === activeLessonId);
  const prevLesson = currentIdx > 0 ? flatLessons[currentIdx - 1] : null;
  const nextLesson = currentIdx >= 0 && currentIdx < flatLessons.length - 1 ? flatLessons[currentIdx + 1] : null;

  const primaryVideoBlock = useMemo(
    () => (lessonDetail?.contentBlocks || []).find((b) => b.blockType === 'VIDEO' && b.videoUrl) || null,
    [lessonDetail]
  );
  const activityUnlocked = Boolean(
    lessonDetail && (
      !lessonDetail.hasPrimaryVideo
      || lessonDetail.quizUnlocked
    )
  );
  const noteBlocks = useMemo(
    () => (lessonDetail?.contentBlocks || []).filter((b) => b.blockType === 'TEXT' || b.blockType === 'PDF'),
    [lessonDetail]
  );
  const topicQuizzes = useMemo(() => {
    if (!lessonDetail) return [];
    const fromLesson = lessonDetail.quizzes || [];
    const courseLevel = currentIdx === flatLessons.length - 1
      ? (course?.courseQuizzes || []).filter((cq) => !cq.lessonId)
      : [];
    return [...fromLesson, ...courseLevel];
  }, [lessonDetail, course, currentIdx, flatLessons.length]);

  if (loading && !course) {
    return (
      <div className="min-h-screen bg-[#F0F2F5] flex items-center justify-center text-xs text-slate-500">
        Loading your learning workspace...
      </div>
    );
  }

  if (error || !course) {
    return (
      <div className="min-h-screen bg-[#F0F2F5] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <p className="text-sm font-bold text-rose-700">{error || 'Course unavailable'}</p>
        <Link to="/certificates" className="px-4 py-2 rounded-xl bg-[#0D684D] text-white text-xs font-bold">
          Back to Courses &amp; Certificates
        </Link>
      </div>
    );
  }

  return (
    <div className="h-screen max-h-screen w-full flex flex-col bg-[#F0F2F5] text-slate-900 overflow-hidden font-sans">
      {/* TOP COMPACT BAR */}
      <header className="bg-white border-b border-slate-200 px-5 py-2.5 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/certificates"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D684D] hover:underline shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Courses</span>
          </Link>
          <span className="text-slate-300">|</span>
          <h1 className="text-sm font-extrabold text-slate-900 truncate">{course.title}</h1>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium">Progress</span>
            <div className="w-28 h-2 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
              <div className="h-full bg-[#0D684D] rounded-full transition-all" style={{ width: `${course.progressPercent}%` }} />
            </div>
            <span className="font-mono font-bold text-[#0D684D]">{course.progressPercent}%</span>
          </div>
          {course.completed && (
            <Link
              to="/certificates"
              className="flex items-center gap-1.5 py-1.5 px-3 rounded-xl bg-[#EBF7F2] border border-emerald-300 text-[#0D684D] text-xs font-bold"
            >
              <Award className="w-3.5 h-3.5" />
              <span>Certificate</span>
            </Link>
          )}
        </div>
      </header>

      {/* MAIN SPLIT WORKSPACE: VIDEO + TABS LEFT (8 COLS), TABLE OF CONTENTS RIGHT (4 COLS) */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* LEFT CONTENT + FOOTER */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <main className="flex-1 overflow-y-auto p-5 sm:p-6">
            <div className="max-w-4xl mx-auto space-y-5 pb-6">
              {lessonDetail ? (
                <>
                  {/* TOPIC VIDEO PLAYER */}
                  {primaryVideoBlock && (
                    <CourseVideoPlayer
                      lessonId={lessonDetail.id}
                      rawVideoUrl={primaryVideoBlock.videoUrl}
                      poster={primaryVideoBlock.videoThumbnailUrl}
                      subtitlesUrl={primaryVideoBlock.subtitlesUrl}
                      initialPosition={Math.min(
                        lessonDetail.lastVideoPositionSeconds || 0,
                        lessonDetail.watchedSeconds || 0
                      )}
                      initialWatchedSeconds={lessonDetail.watchedSeconds || 0}
                      configuredDurationSeconds={primaryVideoBlock.videoDurationSeconds || lessonDetail.videoDurationSeconds || 0}
                      fallbackDurationMinutes={lessonDetail.durationMinutes || 1}
                      onProgressSave={handleVideoProgressSave}
                    />
                  )}

                  {/* UNDERLINE TABBED WORKSPACE (MATCHING SCREENSHOT 1) */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="flex items-center gap-7 px-6 border-b border-slate-200 overflow-x-auto">
                      {[
                        { id: 'ACTIVITY', label: 'Activity' },
                        { id: 'SUMMARY', label: 'Summary' },
                        { id: 'NOTES', label: 'Notes' },
                      ].map((tab) => {
                        const active = activeTab === tab.id;
                        const activityLocked =
                          tab.id === 'ACTIVITY' && lessonDetail.hasPrimaryVideo && !activityUnlocked;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id)}
                            className={`py-3.5 text-xs font-bold whitespace-nowrap border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
                              active
                                ? 'border-emerald-500 text-slate-900'
                                : activityLocked
                                  ? 'border-transparent text-slate-400 hover:text-slate-600'
                                  : 'border-transparent text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            {activityLocked && <Lock className="w-3 h-3 text-slate-400" />}
                            <span>{tab.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="p-6">
                      {/* TAB 1: ACTIVITY (TOPIC QUIZ) */}
                      {activeTab === 'ACTIVITY' && (
                        !activityUnlocked && lessonDetail.hasPrimaryVideo ? (
                          <div className="py-8 text-center space-y-2">
                            <Lock className="w-7 h-7 text-slate-300 mx-auto" />
                            <p className="text-xs font-bold text-slate-700">
                              Activity unlocks 30 seconds before the video finishes
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Keep watching the topic video without skipping. Once 30 seconds or less remain, the quiz will open here automatically.
                            </p>
                          </div>
                        ) : !lessonDetail.quizUnlocked && lessonDetail.hasQuiz ? (
                          <p className="py-8 text-center text-xs font-semibold text-slate-500">
                            Unlocking activity from your video progress...
                          </p>
                        ) : topicQuizzes.length === 0 ? (
                          <div className="py-8 text-center space-y-2">
                            <HelpCircle className="w-8 h-8 text-slate-300 mx-auto" />
                            <p className="text-xs font-semibold text-slate-600">No quiz attached to this topic.</p>
                          </div>
                        ) : (
                          <div className="space-y-6">
                            {topicQuizzes.map((quiz) => (
                              <TopicQuizRunner
                                key={quiz.id}
                                quiz={quiz}
                                onQuizPassed={() => loadWorkspace(activeLessonId)}
                              />
                            ))}
                          </div>
                        )
                      )}

                      {/* TAB 2: SUMMARY */}
                      {activeTab === 'SUMMARY' && (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-lg font-extrabold text-slate-900">{lessonDetail.title}</h2>
                            {lessonDetail.completed && (
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                                <CheckCircle2 className="w-4 h-4" /> Completed
                              </span>
                            )}
                          </div>
                          {lessonDetail.shortDescription && (
                            <p className="text-xs sm:text-sm text-slate-600">{lessonDetail.shortDescription}</p>
                          )}
                          {primaryVideoBlock?.contentText && (
                            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700">
                              {primaryVideoBlock.contentText}
                            </div>
                          )}
                        </div>
                      )}

                      {/* TAB 3: NOTES (TEXT & PDF) */}
                      {activeTab === 'NOTES' && (
                        <div className="space-y-4">
                          {noteBlocks.length === 0 && !lessonDetail.content ? (
                            <p className="text-xs text-slate-500 py-6 text-center">No notes available for this topic.</p>
                          ) : (
                            <>
                              {noteBlocks.map((block) => (
                                <div key={block.id} className="space-y-2 border-b border-slate-100 pb-4 last:border-b-0">
                                  {block.title && <h3 className="text-sm font-bold text-slate-900">{block.title}</h3>}
                                  {block.blockType === 'TEXT' && <RichTextRenderer content={block.contentText} />}
                                  {block.blockType === 'PDF' && block.resourceId && (
                                    <div className="space-y-3">
                                      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                                        <div className="flex items-center gap-2">
                                          <FileText className="w-4 h-4 text-[#0D684D]" />
                                          <span className="font-bold text-slate-800">{block.resourceFileName || 'PDF Notes'}</span>
                                        </div>
                                        {block.resourceDownloadable !== false && (
                                          <a
                                            href={mediaUrlWithToken(`/api/media/resources/${block.resourceId}?download=true`)}
                                            className="px-3 py-1.5 rounded-lg bg-[#0D684D] text-white font-bold flex items-center gap-1"
                                          >
                                            <Download className="w-3.5 h-3.5" />
                                            <span>Download PDF</span>
                                          </a>
                                        )}
                                      </div>
                                      <iframe
                                        title={block.title || 'PDF Notes'}
                                        src={mediaUrlWithToken(`/api/media/resources/${block.resourceId}`)}
                                        className="w-full h-[460px] rounded-xl border border-slate-200"
                                      />
                                    </div>
                                  )}
                                </div>
                              ))}
                              {noteBlocks.length === 0 && lessonDetail.content && (
                                <RichTextRenderer content={lessonDetail.content} />
                              )}
                            </>
                          )}
                        </div>
                      )}

                    </div>
                  </div>
                </>
              ) : (
                <div className="bg-white rounded-2xl p-12 text-center border border-slate-200">
                  <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-800">No topics published in this course yet.</p>
                </div>
              )}
            </div>
          </main>

          {/* BOTTOM NAVIGATION FOOTER */}
          <footer className="bg-white border-t border-slate-200 px-6 py-3 flex items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              disabled={!prevLesson}
              onClick={() => prevLesson && selectLesson(prevLesson.id, prevLesson.locked)}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Previous Topic</span>
            </button>

            <button
              type="button"
              disabled={!nextLesson || nextLesson.locked}
              onClick={() => nextLesson && selectLesson(nextLesson.id, nextLesson.locked)}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <span>{nextLesson?.locked ? 'Next Topic (Locked)' : 'Next Topic'}</span>
              {nextLesson?.locked ? <Lock className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </footer>
        </div>

        {/* RIGHT SIDEBAR: TABLE OF CONTENTS */}
        <aside className="w-full lg:w-[22rem] bg-white border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col shrink-0 lg:h-full max-h-72 lg:max-h-full">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-extrabold text-slate-900">Table of contents</h2>
          </div>

          <nav className="flex-1 overflow-y-auto divide-y divide-slate-200">
            {(course.modules || []).map((mod, mIdx) => {
              const isOpen = openModules[mod.id] !== false;
              const modLessons = mod.lessons || [];

              return (
                <div key={mod.id} className="bg-white">
                  <button
                    type="button"
                    onClick={() => setOpenModules((p) => ({ ...p, [mod.id]: !isOpen }))}
                    className="w-full px-5 py-4 text-left hover:bg-slate-50 cursor-pointer space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 leading-snug">
                        {mod.title || `Module ${mIdx + 1}`}
                      </span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-5 pb-3 divide-y divide-slate-100">
                      {modLessons.map((les, tIdx) => {
                        const active = les.id === activeLessonId;
                        const isLast = tIdx === modLessons.length - 1;
                        return (
                          <button
                            key={les.id}
                            type="button"
                            onClick={() => selectLesson(les.id, les.locked)}
                            className={`w-full py-3 flex items-start gap-3 text-left text-xs transition-colors ${
                              les.locked
                                ? 'opacity-60 cursor-not-allowed'
                                : active
                                  ? 'bg-[#EBF7F2]/60 -mx-2 px-2 rounded-xl text-[#0D684D] font-bold cursor-pointer'
                                  : 'hover:bg-slate-50 text-slate-700 cursor-pointer'
                            }`}
                          >
                            <div className="flex flex-col items-center shrink-0 pt-0.5">
                              {les.completed ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                              ) : les.locked ? (
                                <Lock className="w-4 h-4 text-slate-400" />
                              ) : (
                                <Circle className={`w-4 h-4 ${active ? 'text-[#0D684D]' : 'text-slate-300'}`} />
                              )}
                              {!isLast && <div className="w-px h-5 bg-slate-200 mt-1" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="leading-snug">{les.title}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </aside>
      </div>
    </div>
  );
};
