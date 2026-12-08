import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { courseApi, mediaUrlWithToken } from '../api/courseApi';
import { parseVideoSource } from '../utils/videoUrl';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Edit3,
  GripVertical,
  Video,
  FileText,
  HelpCircle,
  Eye,
  Globe,
  Save,
  Upload,
  CheckCircle2,
  Circle,
  AlertCircle,
  X,
  ChevronDown,
  ChevronUp,
  PlayCircle,
  Sparkles,
  BookOpen,
  Layers,
  Clock,
  RefreshCw
} from 'lucide-react';

const readVideoDurationSeconds = (file) => new Promise((resolve, reject) => {
  const sourceUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  const cleanup = () => {
    video.onloadedmetadata = null;
    video.onerror = null;
    URL.revokeObjectURL(sourceUrl);
  };

  video.preload = 'metadata';
  video.onloadedmetadata = () => {
    const duration = Math.floor(video.duration);
    cleanup();
    if (Number.isFinite(duration) && duration > 0) {
      resolve(duration);
    } else {
      reject(new Error('Could not read the uploaded video duration.'));
    }
  };
  video.onerror = () => {
    cleanup();
    reject(new Error('Could not read the uploaded video duration.'));
  };
  video.src = sourceUrl;
});

const createEmptyQuestion = () => ({
  questionText: '',
  options: ['', '', '', ''],
  correctOptionIndex: 0,
  explanation: '',
  marks: 1,
});

const normalizeFourOptions = (opts) => {
  const arr = Array.isArray(opts) ? [...opts] : [];
  while (arr.length < 4) arr.push('');
  return arr.slice(0, 4);
};

const buildTopicUpdatePayload = (topic, published) => ({
  title: topic.title,
  shortDescription: topic.shortDescription || '',
  durationMinutes: topic.durationMinutes || 15,
  lessonOrder: topic.lessonOrder,
  isPreview: Boolean(topic.preview ?? topic.isPreview),
  isRequired: (topic.required ?? topic.isRequired) !== false,
  published,
});

const publishTopicIfNeeded = async (topic) => {
  if (topic.published) return false;
  await courseApi.updateLesson(topic.id, buildTopicUpdatePayload(topic, true));
  return true;
};

const publishModuleIfNeeded = async (module) => {
  if (!module || module.published) return false;
  await courseApi.updateModule(module.id, {
    title: module.title,
    description: module.description || '',
    moduleOrder: module.moduleOrder,
    published: true,
  });
  return true;
};

const publishTopicAndModuleIfNeeded = async (topic, module) => ({
  modulePublished: await publishModuleIfNeeded(module),
  topicPublished: await publishTopicIfNeeded(topic),
});

export const AdminCourseBuilderPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  // Table of Contents & Active Tabs
  const [expandedModules, setExpandedModules] = useState({});
  const [selectedModuleId, setSelectedModuleId] = useState(null);
  const [selectedTopicId, setSelectedTopicId] = useState(null);
  const [activeTab, setActiveTab] = useState('ACTIVITY'); // ACTIVITY | SUMMARY | NOTES

  // Drag & Drop
  const [dragModuleId, setDragModuleId] = useState(null);
  const [dragTopic, setDragTopic] = useState(null);

  // Modals
  const [moduleModal, setModuleModal] = useState(null);
  const [topicModal, setTopicModal] = useState(null);

  // Primary Video Draft (1 per Topic)
  const [videoDraft, setVideoDraft] = useState({
    title: '',
    description: '',
    videoUrl: '',
    videoDurationSeconds: 0,
    videoThumbnailUrl: '',
    subtitlesUrl: '',
    resourceId: null,
  });
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);

  // Quick Notes Draft (Notes tab)
  const [quickNoteText, setQuickNoteText] = useState('');
  const [quickNoteBlockId, setQuickNoteBlockId] = useState(null);

  // Topic Quiz Draft & Preview (1 per Topic)
  const [quizDraft, setQuizDraft] = useState(null);
  const [quizPreviewMode, setQuizPreviewMode] = useState(false);
  const [previewAnswers, setPreviewAnswers] = useState({});
  const [previewSubmitted, setPreviewSubmitted] = useState(false);

  const showNotice = (type, text) => {
    setNotice({ type, text });
    setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  };

  const loadAll = async (preserveTopicId = selectedTopicId, preserveModuleId = selectedModuleId) => {
    try {
      setLoading(true);
      const cRes = await courseApi.getAdminCourseDetail(id);
      const data = cRes.data;
      setCourse(data);

      const mods = data.modules || [];
      setExpandedModules((prev) => {
        const next = { ...prev };
        mods.forEach((m) => {
          if (next[m.id] === undefined) next[m.id] = true;
        });
        return next;
      });

      const allTopics = mods.flatMap((m) => m.lessons || []);
      if (preserveTopicId && allTopics.some((l) => l.id === preserveTopicId)) {
        setSelectedTopicId(preserveTopicId);
        const ownerMod = mods.find((m) => (m.lessons || []).some((l) => l.id === preserveTopicId));
        if (ownerMod) setSelectedModuleId(ownerMod.id);
      } else if (preserveModuleId && mods.some((m) => m.id === preserveModuleId)) {
        setSelectedModuleId(preserveModuleId);
        const mod = mods.find((m) => m.id === preserveModuleId);
        setSelectedTopicId(mod?.lessons?.[0]?.id || null);
      } else if (allTopics.length > 0) {
        setSelectedTopicId(allTopics[0].id);
        setSelectedModuleId(allTopics[0].moduleId || mods[0]?.id || null);
      } else {
        setSelectedTopicId(null);
        setSelectedModuleId(mods[0]?.id || null);
      }
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Failed to load course content');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll(null, null);
  }, [id]);

  const currentModule = useMemo(() => {
    const mods = course?.modules || [];
    if (selectedTopicId) {
      const byTopic = mods.find((m) => (m.lessons || []).some((l) => l.id === selectedTopicId));
      if (byTopic) return byTopic;
    }
    return mods.find((m) => m.id === selectedModuleId) || null;
  }, [course, selectedModuleId, selectedTopicId]);

  const currentTopic = useMemo(() => {
    return (course?.modules || [])
      .flatMap((m) => m.lessons || [])
      .find((l) => l.id === selectedTopicId) || null;
  }, [course, selectedTopicId]);

  const currentPrimaryVideo = useMemo(() => {
    if (!currentTopic) return null;
    return (currentTopic.contentBlocks || []).find((b) => b.blockType === 'VIDEO') || null;
  }, [currentTopic]);

  const currentTopicQuiz = useMemo(() => {
    if (!currentTopic) return null;
    return (currentTopic.quizzes || [])[0] || null;
  }, [currentTopic]);

  const supplementalBlocks = useMemo(() => {
    if (!currentTopic) return [];
    return (currentTopic.contentBlocks || []).filter((b) => b.blockType !== 'VIDEO');
  }, [currentTopic]);

  // Sync Video, Notes, and Quiz drafts when selected topic changes
  useEffect(() => {
    if (!currentTopic) {
      setQuizDraft(null);
      setQuickNoteText('');
      setQuickNoteBlockId(null);
      return;
    }
    const vid = (currentTopic.contentBlocks || []).find((b) => b.blockType === 'VIDEO');
    setVideoDraft({
      title: vid?.title || currentTopic.title || '',
      description: vid?.contentText || '',
      videoUrl: vid?.videoUrl || '',
      videoDurationSeconds: vid?.videoDurationSeconds || 0,
      videoThumbnailUrl: vid?.videoThumbnailUrl || '',
      subtitlesUrl: vid?.subtitlesUrl || '',
      resourceId: vid?.resourceId || null,
    });

    const textBlock = (currentTopic.contentBlocks || []).find((b) => b.blockType === 'TEXT');
    setQuickNoteBlockId(textBlock?.id || null);
    setQuickNoteText(textBlock?.contentText || '');

    const q = (currentTopic.quizzes || [])[0];
    if (q) {
      setQuizDraft({
        id: q.id,
        lessonId: currentTopic.id,
        moduleId: currentTopic.moduleId,
        title: q.title || `${currentTopic.title} Quiz`,
        description: q.description || '',
        passingPercentage: q.passingPercentage ?? 60,
        timeLimitMinutes: q.timeLimitMinutes ?? 0,
        maxAttempts: q.maxAttempts ?? 0,
        requiredForCompletion: q.requiredForCompletion !== false,
        published: q.published !== false,
        questions: (q.questions || []).length > 0
          ? q.questions.map((qn) => ({
              id: qn.id,
              questionText: qn.questionText || '',
              options: normalizeFourOptions(qn.options),
              correctOptionIndex: qn.correctOptionIndex ?? 0,
              explanation: qn.explanation || '',
              marks: qn.marks || 1,
            }))
          : [createEmptyQuestion()],
      });
    } else {
      setQuizDraft({
        lessonId: currentTopic.id,
        moduleId: currentTopic.moduleId,
        title: `${currentTopic.title} Quiz`,
        description: '',
        passingPercentage: 100,
        timeLimitMinutes: 0,
        maxAttempts: 0,
        requiredForCompletion: true,
        published: true,
        questions: [createEmptyQuestion()],
      });
    }
    setQuizPreviewMode(false);
    setPreviewAnswers({});
    setPreviewSubmitted(false);
  }, [currentTopic]);

  // ---------- COURSE PUBLISH ACTIONS ----------
  const handlePublishStatus = async (publish) => {
    try {
      setBusy(true);
      await courseApi.publishCourse(course.id, publish);
      showNotice('success', publish ? 'Course published to catalog.' : 'Course saved as draft.');
      await loadAll();
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Status update failed');
    } finally {
      setBusy(false);
    }
  };

  // ---------- MODULE ACTIONS ----------
  const handleSaveModule = async (e) => {
    e.preventDefault();
    try {
      setBusy(true);
      let saved;
      const payload = {
        title: moduleModal.title,
        description: moduleModal.description,
        moduleOrder: Number(moduleModal.moduleOrder) || undefined,
        published: moduleModal.published !== false,
      };
      if (moduleModal.id) {
        saved = await courseApi.updateModule(moduleModal.id, payload);
        showNotice('success', 'Module updated.');
      } else {
        saved = await courseApi.createModule(course.id, payload);
        showNotice('success', 'Module created.');
      }
      const savedId = saved.data?.id || moduleModal.id;
      setModuleModal(null);
      if (savedId) {
        setExpandedModules((p) => ({ ...p, [savedId]: true }));
      }
      await loadAll(selectedTopicId, savedId);
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Failed to save module');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteModule = async (modId, e) => {
    e.stopPropagation();
    if (!window.confirm('Delete this module and all its topics, videos, and quizzes?')) return;
    try {
      setBusy(true);
      await courseApi.deleteModule(modId);
      showNotice('success', 'Module deleted.');
      await loadAll(null, null);
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Failed to delete module');
    } finally {
      setBusy(false);
    }
  };

  const handleModuleDrop = async (targetModuleId) => {
    if (!dragModuleId || dragModuleId === targetModuleId) return;
    const mods = [...(course.modules || [])];
    const fromIdx = mods.findIndex((m) => m.id === dragModuleId);
    const toIdx = mods.findIndex((m) => m.id === targetModuleId);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = mods.splice(fromIdx, 1);
    mods.splice(toIdx, 0, moved);
    setDragModuleId(null);
    await courseApi.reorderModules(course.id, mods.map((m) => m.id));
    await loadAll();
  };

  // ---------- TOPIC ACTIONS ----------
  const handleSaveTopic = async (e) => {
    e.preventDefault();
    try {
      setBusy(true);
      const payload = {
        title: topicModal.title,
        shortDescription: topicModal.shortDescription,
        durationMinutes: Number(topicModal.durationMinutes) || 15,
        lessonOrder: Number(topicModal.lessonOrder) || undefined,
        isPreview: Boolean(topicModal.isPreview),
        isRequired: topicModal.isRequired !== false,
        published: topicModal.published !== false,
      };
      let saved;
      if (topicModal.id) {
        saved = await courseApi.updateLesson(topicModal.id, payload);
        showNotice('success', 'Topic updated.');
      } else {
        saved = await courseApi.createLesson(topicModal.moduleId, payload);
        showNotice('success', 'Topic added. Configure its video and quiz below.');
      }
      const savedId = saved.data?.id || topicModal.id;
      const modId = topicModal.moduleId;
      setTopicModal(null);
      setExpandedModules((p) => ({ ...p, [modId]: true }));
      await loadAll(savedId, modId);
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Failed to save topic');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTopic = async (topicId, e) => {
    e.stopPropagation();
    if (!window.confirm('Delete this topic, its video, and its quiz?')) return;
    try {
      setBusy(true);
      await courseApi.deleteLesson(topicId);
      showNotice('success', 'Topic deleted.');
      await loadAll(selectedTopicId === topicId ? null : selectedTopicId, selectedModuleId);
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Failed to delete topic');
    } finally {
      setBusy(false);
    }
  };

  const handleTopicDrop = async (moduleId, targetTopicId) => {
    if (!dragTopic || dragTopic.moduleId !== moduleId || dragTopic.topicId === targetTopicId) return;
    const mod = (course.modules || []).find((m) => m.id === moduleId);
    if (!mod) return;
    const list = [...(mod.lessons || [])];
    const fromIdx = list.findIndex((l) => l.id === dragTopic.topicId);
    const toIdx = list.findIndex((l) => l.id === targetTopicId);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    setDragTopic(null);
    await courseApi.reorderLessons(moduleId, list.map((l) => l.id));
    await loadAll(selectedTopicId, moduleId);
  };

  // ---------- PRIMARY VIDEO MANAGEMENT ----------
  const handleUploadPrimaryVideo = async (file) => {
    if (!file || !currentTopic) return;
    let videoSaved = false;
    try {
      setUploadingVideo(true);
      const videoDurationSeconds = await readVideoDurationSeconds(file);
      const res = await courseApi.uploadLessonResource(currentTopic.id, file, {
        title: videoDraft.title || file.name,
        description: videoDraft.description || '',
        resourceType: 'VIDEO',
        downloadable: false,
      });
      const r = res.data;
      const nextDraft = {
        ...videoDraft,
        resourceId: r.id,
        videoUrl: r.accessUrl,
        videoDurationSeconds,
        title: videoDraft.title || r.title || file.name,
      };
      setVideoDraft(nextDraft);
      // Persist immediately as the primary video so preview & status update right away
      await courseApi.upsertPrimaryVideo(currentTopic.id, {
        title: nextDraft.title?.trim() || currentTopic.title,
        description: nextDraft.description || '',
        videoUrl: nextDraft.videoUrl,
        videoDurationSeconds: Number(nextDraft.videoDurationSeconds) || 0,
        videoThumbnailUrl: nextDraft.videoThumbnailUrl?.trim() || '',
        subtitlesUrl: nextDraft.subtitlesUrl?.trim() || '',
        resourceId: r.id,
      });
      videoSaved = true;
      const parentModule = (course?.modules || []).find((module) => module.id === currentTopic.moduleId);
      const { modulePublished, topicPublished } = await publishTopicAndModuleIfNeeded(currentTopic, parentModule);
      const newlyPublished = [
        modulePublished && 'module',
        topicPublished && 'topic',
      ].filter(Boolean).join(' and ');
      showNotice(
        'success',
        `Uploaded & saved primary video "${r.fileName}".${newlyPublished ? ` Published ${newlyPublished}.` : ''}`,
      );
      await loadAll(currentTopic.id, currentTopic.moduleId);
    } catch (err) {
      const message = err.response?.data?.message || err.message || 'Video upload failed';
      showNotice(
        'error',
        videoSaved ? `Video saved, but the topic/module could not be fully published: ${message}` : message,
      );
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleUploadPdfNote = async (file) => {
    if (!file || !currentTopic) return;
    try {
      setUploadingPdf(true);
      const res = await courseApi.uploadLessonResource(currentTopic.id, file, {
        title: file.name,
        resourceType: 'PDF',
        downloadable: true,
      });
      await courseApi.createContentBlock(currentTopic.id, {
        blockType: 'PDF',
        title: file.name,
        resourceId: res.data.id,
        downloadable: true,
      });
      showNotice('success', `Attached PDF "${file.name}".`);
      await loadAll(currentTopic.id, currentTopic.moduleId);
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message || 'PDF upload failed');
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleSavePrimaryVideo = async (e) => {
    e.preventDefault();
    if (!currentTopic) return;
    if (!videoDraft.title?.trim()) {
      showNotice('error', 'Please enter a video title.');
      return;
    }
    if (!videoDraft.videoUrl?.trim() && !videoDraft.resourceId) {
      showNotice('error', 'Please upload a video file or enter a valid video URL.');
      return;
    }
    let videoSaved = false;
    try {
      setBusy(true);
      await courseApi.upsertPrimaryVideo(currentTopic.id, {
        title: videoDraft.title?.trim() || currentTopic.title,
        description: videoDraft.description || '',
        videoUrl: videoDraft.videoUrl?.trim() || '',
        videoDurationSeconds: Number(videoDraft.videoDurationSeconds) || 0,
        videoThumbnailUrl: videoDraft.videoThumbnailUrl?.trim() || '',
        subtitlesUrl: videoDraft.subtitlesUrl?.trim() || '',
        resourceId: videoDraft.resourceId || null,
      });
      videoSaved = true;
      const parentModule = (course?.modules || []).find((module) => module.id === currentTopic.moduleId);
      const { modulePublished, topicPublished } = await publishTopicAndModuleIfNeeded(currentTopic, parentModule);
      const newlyPublished = [
        modulePublished && 'module',
        topicPublished && 'topic',
      ].filter(Boolean).join(' and ');
      showNotice(
        'success',
        `Primary topic video & summary saved.${newlyPublished ? ` Published ${newlyPublished}.` : ''}`,
      );
      await loadAll(currentTopic.id, currentTopic.moduleId);
    } catch (err) {
      const message = err.response?.data?.message || err.message || 'Failed to save primary video';
      showNotice(
        'error',
        videoSaved ? `Video & summary saved, but the topic/module could not be fully published: ${message}` : message,
      );
    } finally {
      setBusy(false);
    }
  };

  // ---------- QUICK NOTES SAVE ----------
  const handleSaveQuickNotes = async (e) => {
    e.preventDefault();
    if (!currentTopic) return;
    try {
      setBusy(true);
      const payload = {
        blockType: 'TEXT',
        title: `${currentTopic.title} Notes`,
        contentText: quickNoteText,
      };
      if (quickNoteBlockId) {
        await courseApi.updateContentBlock(quickNoteBlockId, payload, currentTopic.id);
      } else {
        await courseApi.createContentBlock(currentTopic.id, payload);
      }
      showNotice('success', 'Topic notes saved.');
      await loadAll(currentTopic.id, currentTopic.moduleId);
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Failed to save notes');
    } finally {
      setBusy(false);
    }
  };

  // ---------- TOPIC QUIZ MANAGEMENT ----------
  const handleSaveTopicQuiz = async (e) => {
    e.preventDefault();
    if (!currentTopic || !quizDraft) return;
    const validQuestions = (quizDraft.questions || []).filter((q) => q.questionText?.trim());
    if (validQuestions.length === 0) {
      showNotice('error', 'Add at least one MCQ question to save the topic quiz.');
      return;
    }
    for (let i = 0; i < validQuestions.length; i++) {
      const q = validQuestions[i];
      const opts = normalizeFourOptions(q.options);
      if (opts.some((o) => !o.trim())) {
        showNotice('error', `Question ${i + 1} must have all 4 options filled in.`);
        return;
      }
      if (q.correctOptionIndex < 0 || q.correctOptionIndex > 3) {
        showNotice('error', `Select the correct answer for Question ${i + 1}.`);
        return;
      }
    }

    try {
      setBusy(true);
      const payload = {
        ...quizDraft,
        lessonId: currentTopic.id,
        moduleId: currentTopic.moduleId,
        requiredForCompletion: true,
        questions: validQuestions.map((q, idx) => ({
          ...q,
          questionOrder: idx + 1,
          options: normalizeFourOptions(q.options),
          marks: Number(q.marks) > 0 ? Number(q.marks) : 1,
        })),
      };
      if (quizDraft.id) {
        await courseApi.updateQuiz(quizDraft.id, payload);
      } else {
        await courseApi.createQuiz(course.id, payload);
      }
      showNotice('success', 'Topic quiz saved.');
      await loadAll(currentTopic.id, currentTopic.moduleId);
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Failed to save topic quiz');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTopicQuiz = async () => {
    if (!quizDraft?.id) return;
    if (!window.confirm('Delete this topic quiz?')) return;
    try {
      setBusy(true);
      await courseApi.deleteQuiz(quizDraft.id);
      showNotice('success', 'Topic quiz deleted.');
      await loadAll(currentTopic.id, currentTopic.moduleId);
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Failed to delete quiz');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteBlock = async (blockId) => {
    if (!window.confirm('Delete this content block?')) return;
    await courseApi.deleteContentBlock(blockId);
    await loadAll();
  };

  const previewResult = useMemo(() => {
    if (!previewSubmitted || !quizDraft) return null;
    const qs = (quizDraft.questions || []).filter((q) => q.questionText?.trim());
    let totalMarks = 0;
    let earnedMarks = 0;
    qs.forEach((q, idx) => {
      const m = Number(q.marks) > 0 ? Number(q.marks) : 1;
      totalMarks += m;
      if (previewAnswers[idx] === q.correctOptionIndex) earnedMarks += m;
    });
    const pct = totalMarks > 0 ? Math.round((earnedMarks * 10000) / totalMarks) / 100 : 0;
    return {
      earnedMarks,
      totalMarks,
      pct,
      passed: pct >= (quizDraft.passingPercentage ?? 60),
    };
  }, [previewSubmitted, quizDraft, previewAnswers]);

  if (loading && !course) {
    return (
      <AppLayout title="Course Content Studio">
        <div className="py-20 text-center text-xs text-slate-500">Loading Course Content Studio...</div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title={`Course Studio: ${course?.title || ''}`}>
      <div className="max-w-7xl mx-auto space-y-5 pb-12">
        {/* TOP COURSE HEADER */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <Link
                to="/admin/courses"
                className="p-2 rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-50 shrink-0"
                title="Back to All Courses"
              >
                <ArrowLeft className="w-4 h-4" />
              </Link>
              {course?.thumbnailUrl ? (
                <img
                  src={mediaUrlWithToken(course.thumbnailUrl)}
                  alt={course.title}
                  className="w-14 h-10 rounded-lg object-cover border border-slate-200 shrink-0 hidden sm:block"
                />
              ) : (
                <div className="w-10 h-10 rounded-lg bg-[#EBF7F2] border border-emerald-200 text-[#0D684D] hidden sm:flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">{course?.title}</h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      course?.status === 'PUBLISHED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : course?.status === 'ARCHIVED'
                          ? 'bg-slate-200 text-slate-700'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {course?.status}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                to={`/admin/courses/edit/${course?.id}`}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Course Info</span>
              </Link>
              <button
                type="button"
                onClick={() => navigate(`/courses/${course.slug || course.id}`)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handlePublishStatus(true)}
                className="px-4 py-2 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Publish Course</span>
              </button>
            </div>
          </div>
        </div>

        {notice && (
          <div
            className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
              notice.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {notice.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>{notice.text}</span>
            </div>
            <button type="button" onClick={() => setNotice(null)} className="p-0.5 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* GUVI-INSPIRED 2-COLUMN WORKSPACE: VIDEO + TABS ON LEFT (8 COLS), TABLE OF CONTENTS ON RIGHT (4 COLS) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT COLUMN: VIDEO PLAYER STAGE + UNDERLINE TABS (ACTIVITY / SUMMARY / NOTES) */}
          <div className="lg:col-span-8 space-y-4">
            {!currentTopic ? (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm py-20 px-6 text-center space-y-3">
                <PlayCircle className="w-12 h-12 text-slate-300 mx-auto" />
                <h3 className="text-base font-bold text-slate-800">Select or Create a Topic from Table of Contents</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Use the Table of Contents panel on the right to add Modules and Topics, then upload the primary video, write notes, and configure the topic quiz here.
                </p>
              </div>
            ) : (
              <>
                {/* VIDEO PLAYER THEATER CARD (SCREENSHOT 2 INSPIRATION) */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="px-5 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#0D684D] truncate">
                        {currentModule?.title || 'Module'} › Topic {currentTopic.lessonOrder}
                      </p>
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                        {currentTopic.title}
                      </h3>
                    </div>
                  </div>

                  {/* DARK VIDEO PLAYER CONTAINER */}
                  <div className="bg-slate-950 relative">
                    {(() => {
                      const primaryVideoUrl = videoDraft.resourceId
                        ? `/api/media/resources/${videoDraft.resourceId}`
                        : videoDraft.videoUrl;
                      const parsed = parseVideoSource(primaryVideoUrl, mediaUrlWithToken);
                      if (parsed.kind === 'NONE') {
                        return (
                          <div className="h-64 sm:h-72 flex flex-col items-center justify-center text-center px-6 space-y-3 bg-gradient-to-br from-slate-900 to-slate-950">
                            <div className="w-14 h-14 rounded-full bg-[#0D684D] text-white flex items-center justify-center shadow-lg">
                              <PlayCircle className="w-7 h-7" />
                            </div>
                            <div className="space-y-1">
                              <p className="text-sm font-bold text-white">No Primary Video Added Yet</p>
                              <p className="text-xs text-slate-400">
                                Switch to the <strong className="text-emerald-400">Summary &amp; Video</strong> tab to upload a video or paste a YouTube, Vimeo, Google Drive, or MP4 link.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveTab('SUMMARY')}
                              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer border border-white/15"
                            >
                              Configure Video URL &amp; Details
                            </button>
                          </div>
                        );
                      }
                      return (
                        <div>
                          {parsed.kind === 'YOUTUBE' || parsed.kind === 'IFRAME' ? (
                            <iframe
                              title={videoDraft.title || currentTopic.title}
                              src={parsed.embedUrl}
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                              allowFullScreen
                              className="w-full h-[360px] bg-black border-0"
                            />
                          ) : (
                            <video
                              key={parsed.src}
                              controls
                              preload="metadata"
                              poster={videoDraft.videoThumbnailUrl ? mediaUrlWithToken(videoDraft.videoThumbnailUrl) : undefined}
                              src={parsed.src}
                              onError={() => showNotice('error', 'The video could not be loaded. Check the URL or upload a supported video file.')}
                              onLoadedMetadata={(e) => {
                                const dur = Math.floor(e.currentTarget.duration || 0);
                                if (dur > 0) {
                                  setVideoDraft((p) => ({ ...p, videoDurationSeconds: dur }));
                                }
                              }}
                              className="w-full max-h-[380px] bg-black"
                            />
                          )}
                          <div className="px-4 py-2 bg-slate-900 text-slate-300 text-[11px] flex flex-wrap items-center justify-between gap-2">
                            <span className="truncate font-medium">
                              {videoDraft.title || currentTopic.title}
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* UNDERLINE TABBED WORKSPACE (MATCHING SCREENSHOT 3: Activity | Summary | Notes | Extras) */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="flex items-center gap-6 px-6 border-b border-slate-200 overflow-x-auto">
                    {[
                      { id: 'ACTIVITY', label: 'Activity (Quiz)', badge: currentTopicQuiz ? `${currentTopicQuiz.questions?.length || 0} Qs` : 'Pending', ready: Boolean(currentTopicQuiz) },
                      { id: 'SUMMARY', label: 'Summary & Video', badge: currentPrimaryVideo ? 'Ready' : 'No Video', ready: Boolean(currentPrimaryVideo) },
                      { id: 'NOTES', label: 'Notes', badge: quickNoteText?.trim() ? 'Saved' : null, ready: Boolean(quickNoteText?.trim()) },
                    ].map((tab) => {
                      const isActive = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActiveTab(tab.id)}
                          className={`py-3.5 text-xs font-bold whitespace-nowrap border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
                            isActive
                              ? 'border-[#0D684D] text-slate-900'
                              : 'border-transparent text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          <span>{tab.label}</span>
                          {tab.badge && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                tab.ready ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {tab.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="p-6">
                    {/* TAB 1: ACTIVITY (TOPIC QUIZ MANAGEMENT & PREVIEW) */}
                    {activeTab === 'ACTIVITY' && quizDraft && (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setQuizPreviewMode((v) => !v);
                                setPreviewAnswers({});
                                setPreviewSubmitted(false);
                              }}
                              className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                                quizPreviewMode
                                  ? 'bg-[#EBF7F2] border-[#0D684D] text-[#0D684D]'
                                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{quizPreviewMode ? 'Edit Quiz' : 'Preview Quiz'}</span>
                            </button>
                            {quizDraft.id && (
                              <button
                                type="button"
                                onClick={handleDeleteTopicQuiz}
                                className="px-3 py-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete Quiz</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {quizPreviewMode ? (
                          <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                              <div>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold mb-1">
                                  <Sparkles className="w-3 h-3" />
                                  ADMIN QUIZ PREVIEW
                                </span>
                                <h5 className="text-base font-bold text-slate-900">{quizDraft.title || 'Untitled Quiz'}</h5>
                                {quizDraft.description && <p className="text-xs text-slate-500">{quizDraft.description}</p>}
                              </div>
                              <div className="text-[11px] font-semibold text-slate-600 text-right">
                                <p>Pass Score: <strong>{quizDraft.passingPercentage}%</strong></p>
                                <p>Duration: <strong>{quizDraft.timeLimitMinutes ? `${quizDraft.timeLimitMinutes} min` : 'Untimed'}</strong> • Attempts: <strong>{quizDraft.maxAttempts || 'Unlimited'}</strong></p>
                              </div>
                            </div>

                            {(quizDraft.questions || []).filter((q) => q.questionText?.trim()).length === 0 ? (
                              <p className="text-xs text-slate-500 py-6 text-center">Add at least one question to preview this quiz.</p>
                            ) : (
                              <>
                                {(quizDraft.questions || [])
                                  .filter((q) => q.questionText?.trim())
                                  .map((q, qi) => (
                                    <div key={qi} className="p-4 rounded-xl bg-white border border-slate-200 space-y-2 text-xs">
                                      <p className="font-bold text-slate-900">
                                        {qi + 1}. {q.questionText}{' '}
                                        <span className="text-slate-400 font-normal">({q.marks || 1} pts)</span>
                                      </p>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {normalizeFourOptions(q.options).map((opt, oi) => {
                                          const picked = previewAnswers[qi] === oi;
                                          const isCorrect = q.correctOptionIndex === oi;
                                          return (
                                            <label
                                              key={oi}
                                              className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer ${
                                                previewSubmitted
                                                  ? isCorrect
                                                    ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold'
                                                    : picked
                                                      ? 'bg-rose-50 border-rose-300 text-rose-800'
                                                      : 'border-slate-200'
                                                  : picked
                                                    ? 'bg-[#EBF7F2] border-[#0D684D] font-semibold'
                                                    : 'border-slate-200 hover:bg-slate-50'
                                              }`}
                                            >
                                              <input
                                                type="radio"
                                                name={`preview-q-${qi}`}
                                                checked={picked}
                                                onChange={() => {
                                                  setPreviewSubmitted(false);
                                                  setPreviewAnswers((p) => ({ ...p, [qi]: oi }));
                                                }}
                                              />
                                              <span>{opt || `Option ${oi + 1}`}</span>
                                            </label>
                                          );
                                        })}
                                      </div>
                                      {previewSubmitted && q.explanation && (
                                        <p className="text-[11px] text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-200">
                                          <strong>Explanation:</strong> {q.explanation}
                                        </p>
                                      )}
                                    </div>
                                  ))}

                                <div className="flex items-center justify-between pt-2">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewSubmitted(true)}
                                    className="px-4 py-2 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold cursor-pointer"
                                  >
                                    Test Submit Preview
                                  </button>
                                  {previewResult && (
                                    <span
                                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                                        previewResult.passed
                                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                          : 'bg-rose-50 border-rose-200 text-rose-700'
                                      }`}
                                    >
                                      Score: {previewResult.earnedMarks}/{previewResult.totalMarks} ({previewResult.pct}%) —{' '}
                                      {previewResult.passed ? 'PASSED' : 'FAILED'}
                                    </span>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        ) : (
                          <form onSubmit={handleSaveTopicQuiz} className="space-y-4">
                            <div className="space-y-3">
                              <div className="flex items-center justify-between">
                                <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                                  MCQ Questions ({(quizDraft.questions || []).length})
                                </h5>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setQuizDraft((p) => ({
                                      ...p,
                                      questions: [...(p.questions || []), createEmptyQuestion()],
                                    }))
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-[#EBF7F2] hover:bg-emerald-100 border border-emerald-200 text-[#0D684D] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add Question</span>
                                </button>
                              </div>

                              {(quizDraft.questions || []).map((q, qIdx) => (
                                <div key={qIdx} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                                  <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-2.5">
                                    <span className="px-2 py-0.5 rounded bg-[#EBF7F2] text-[#0D684D] text-xs font-bold">
                                      Q{qIdx + 1}
                                    </span>
                                    <div className="flex min-w-0 items-center gap-2">
                                      <input
                                        type="text"
                                        required
                                        value={q.questionText}
                                        onChange={(e) => {
                                          const next = [...quizDraft.questions];
                                          next[qIdx] = { ...next[qIdx], questionText: e.target.value };
                                          setQuizDraft((p) => ({ ...p, questions: next }));
                                        }}
                                        placeholder="Question text"
                                        className="min-w-0 flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                                      />
                                      {(quizDraft.questions || []).length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const next = quizDraft.questions.filter((_, idx) => idx !== qIdx);
                                            setQuizDraft((p) => ({ ...p, questions: next }));
                                          }}
                                          className="p-1.5 rounded-lg hover:bg-rose-100 text-rose-600 cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>

                                    <div className="col-start-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      {normalizeFourOptions(q.options).map((opt, oIdx) => (
                                        <div
                                          key={oIdx}
                                          className={`flex items-center gap-2 p-1.5 rounded-lg border bg-white ${
                                            q.correctOptionIndex === oIdx ? 'border-emerald-400 ring-1 ring-emerald-200' : 'border-slate-200'
                                          }`}
                                        >
                                          <input
                                            type="radio"
                                            name={`correct-opt-${qIdx}`}
                                            checked={q.correctOptionIndex === oIdx}
                                            onChange={() => {
                                              const next = [...quizDraft.questions];
                                              next[qIdx] = { ...next[qIdx], correctOptionIndex: oIdx };
                                              setQuizDraft((p) => ({ ...p, questions: next }));
                                            }}
                                            title="Mark as correct answer"
                                            className="cursor-pointer"
                                          />
                                          <input
                                            type="text"
                                            required
                                            value={opt}
                                            onChange={(e) => {
                                              const next = [...quizDraft.questions];
                                              const opts = normalizeFourOptions(next[qIdx].options);
                                              opts[oIdx] = e.target.value;
                                              next[qIdx] = { ...next[qIdx], options: opts };
                                              setQuizDraft((p) => ({ ...p, questions: next }));
                                            }}
                                            placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                                            className="flex-1 px-2 py-1 text-xs outline-none"
                                          />
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>

                            <div className="flex justify-end">
                              <button
                                type="submit"
                                disabled={busy}
                                className="px-5 py-2.5 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>{quizDraft.id ? 'Update Topic Quiz' : 'Save Topic Quiz'}</span>
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    )}

                    {/* TAB 2: SUMMARY & PRIMARY VIDEO CONFIGURATION */}
                    {activeTab === 'SUMMARY' && (
                      <form onSubmit={handleSavePrimaryVideo} className="space-y-4">
                        <div>
                          <label className="space-y-1 text-[11px] font-semibold text-slate-700">
                            <span>Video Title *</span>
                            <input
                              type="text"
                              value={videoDraft.title}
                              onChange={(e) => setVideoDraft((p) => ({ ...p, title: e.target.value }))}
                              placeholder="Video lesson title"
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                            />
                          </label>
                        </div>

                        <label className="block space-y-1 text-[11px] font-semibold text-slate-700">
                          <span>Video URL / Uploaded Path *</span>
                          <input
                            type="text"
                            value={videoDraft.videoUrl}
                            onChange={(e) =>
                              setVideoDraft((p) => ({
                                ...p,
                                videoUrl: e.target.value,
                                resourceId: e.target.value.startsWith('/api/media/resources/') ? p.resourceId : null,
                              }))
                            }
                            placeholder="https://... or /api/media/resources/..."
                            className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300"
                          />
                        </label>

                        <label className="block space-y-1 text-[11px] font-semibold text-slate-700">
                          <span>Video Summary / Description</span>
                          <textarea
                            rows={3}
                            value={videoDraft.description}
                            onChange={(e) => setVideoDraft((p) => ({ ...p, description: e.target.value }))}
                            placeholder="Summarize what this video lesson covers..."
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                          />
                        </label>

                        <div>
                          <label className="space-y-1 text-[11px] font-semibold text-slate-700">
                            <span>Cover Image URL / Upload (optional)</span>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={videoDraft.videoThumbnailUrl}
                                onChange={(e) => setVideoDraft((p) => ({ ...p, videoThumbnailUrl: e.target.value }))}
                                placeholder="https://... or uploaded image path"
                                className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300"
                              />
                              <label className="px-3 py-2 rounded-xl border border-emerald-200 bg-[#EBF7F2] text-[#0D684D] text-xs font-bold cursor-pointer shrink-0">
                                Upload
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    try {
                                      const res = await courseApi.uploadThumbnail(file);
                                      setVideoDraft((p) => ({ ...p, videoThumbnailUrl: res.data.url }));
                                      showNotice('success', 'Cover image uploaded.');
                                    } catch (err) {
                                      showNotice('error', err.response?.data?.message || 'Cover image upload failed');
                                    }
                                  }}
                                />
                              </label>
                            </div>
                          </label>
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold cursor-pointer">
                            {currentPrimaryVideo ? <RefreshCw className="w-3.5 h-3.5" /> : <Upload className="w-3.5 h-3.5" />}
                            <span>{uploadingVideo ? 'Uploading...' : currentPrimaryVideo ? 'Replace Video' : 'Upload Video'}</span>
                            <input
                              type="file"
                              accept="video/*"
                              className="hidden"
                              disabled={uploadingVideo}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                handleUploadPrimaryVideo(file);
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={handleSavePrimaryVideo}
                            disabled={busy || uploadingVideo}
                            className="px-5 py-2.5 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>
                              {busy ? 'Saving...' : currentPrimaryVideo ? 'Update Video & Summary' : 'Save Primary Video'}
                            </span>
                          </button>
                        </div>
                      </form>
                    )}

                    {/* TAB 3: NOTES (SCREENSHOT 3 INSPIRATION: CLEAN NOTES EDITOR + SUBMIT + PDF NOTES) */}
                    {activeTab === 'NOTES' && (
                      <div className="space-y-5">
                        <form onSubmit={handleSaveQuickNotes} className="space-y-3">
                          <textarea
                            rows={6}
                            value={quickNoteText}
                            onChange={(e) => setQuickNoteText(e.target.value)}
                            placeholder="Add your topic notes ..."
                            className="w-full p-4 text-xs sm:text-sm rounded-xl border border-slate-300 focus:border-[#0D684D] focus:ring-2 focus:ring-[#0D684D]/15 outline-none"
                          />
                          <div className="flex items-center justify-between gap-3">
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D684D] hover:bg-[#0A543E] text-white text-[11px] font-bold cursor-pointer">
                              <Upload className="w-3.5 h-3.5" />
                              <span>{uploadingPdf ? 'Uploading PDF...' : 'Attach PDF'}</span>
                              <input
                                type="file"
                                accept="application/pdf,.pdf"
                                className="hidden"
                                disabled={uploadingPdf}
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  handleUploadPdfNote(file);
                                }}
                              />
                            </label>
                            <button
                              type="submit"
                              disabled={busy}
                              className="px-6 py-2.5 rounded-lg bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold cursor-pointer shadow-sm"
                            >
                              Save Notes
                            </button>
                          </div>
                        </form>

                        <div className="pt-4 border-t border-slate-200 space-y-3">
                          {supplementalBlocks.filter((b) => b.blockType === 'PDF').map((b) => (
                            <div key={b.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
                              <div>
                                <p className="font-bold text-slate-900">{b.title || 'PDF Notes'}</p>
                                <p className="text-[11px] text-slate-500 font-mono">{b.resourceFileName || 'Uploaded PDF'}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDeleteBlock(b.id)}
                                className="p-1.5 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                  </div>
                </div>
              </>
            )}
          </div>

          {/* RIGHT COLUMN: TABLE OF CONTENTS (MATCHING SCREENSHOTS 3 & 4) */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-slate-900">Table of contents</h3>
              <button
                type="button"
                onClick={() =>
                  setModuleModal({
                    title: '',
                    description: '',
                    moduleOrder: (course?.modules?.length || 0) + 1,
                    published: true,
                  })
                }
                className="px-2.5 py-1.5 rounded-lg bg-[#0D684D] hover:bg-[#0A543E] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Module</span>
              </button>
            </div>

            {(course?.modules || []).length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <Layers className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-xs font-bold text-slate-700">No modules yet</p>
                <p className="text-[11px] text-slate-500">Click "+ Add Module" to start building your Table of contents.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 max-h-[78vh] overflow-y-auto">
                {(course?.modules || []).map((mod, mIdx) => {
                  const isExpanded = expandedModules[mod.id] !== false;
                  const topics = mod.lessons || [];
                  const readyCount = topics.filter((t) => {
                    const hasVid = t.hasPrimaryVideo || (t.contentBlocks || []).some((b) => b.blockType === 'VIDEO' && b.videoUrl);
                    const hasQz = t.hasQuiz || (t.quizzes || []).length > 0;
                    return hasVid && hasQz;
                  }).length;
                  const modPct = topics.length > 0 ? Math.round((readyCount * 100) / topics.length) : 0;

                  return (
                    <div
                      key={mod.id}
                      draggable
                      onDragStart={() => setDragModuleId(mod.id)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleModuleDrop(mod.id)}
                      className="bg-white"
                    >
                      {/* MODULE ACCORDION HEADER */}
                      <div
                        onClick={() => {
                          setSelectedModuleId(mod.id);
                          setExpandedModules((p) => ({ ...p, [mod.id]: !isExpanded }));
                        }}
                        className="px-5 py-4 hover:bg-slate-50/70 cursor-pointer space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-[#0D684D]">
                                Module {mIdx + 1}
                              </span>
                            </div>
                            <h4 className="text-sm font-bold text-slate-900 leading-snug">{mod.title}</h4>
                            {mod.description && (
                              <p className="text-[11px] text-slate-500 line-clamp-1">{mod.description}</p>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0 pt-0.5">
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-slate-500" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-slate-500" />
                            )}
                          </div>
                        </div>

                        {/* MODULE PROGRESS BAR (MATCHING SCREENSHOTS 3 & 4) */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-400 font-medium">
                              {readyCount}/{topics.length} topics ready
                            </span>
                            <span className="font-bold text-slate-700">{modPct}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-400 rounded-full transition-all"
                              style={{ width: `${modPct}%` }}
                            />
                          </div>
                        </div>

                        {/* MODULE ACTION TOOLBAR */}
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center justify-between pt-0.5"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setTopicModal({
                                moduleId: mod.id,
                                title: '',
                                shortDescription: '',
                                durationMinutes: 15,
                                lessonOrder: topics.length + 1,
                                isPreview: mIdx === 0 && topics.length === 0,
                                isRequired: true,
                                published: true,
                              })
                            }
                            className="px-2 py-1 rounded-lg bg-[#EBF7F2] hover:bg-emerald-100 text-[#0D684D] text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add Topic</span>
                          </button>

                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={(e) => handleDeleteModule(mod.id, e)}
                              className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                              title="Delete module"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* TIMELINE TOPIC LIST INSIDE EXPANDED MODULE (MATCHING SCREENSHOTS 3 & 4) */}
                      {isExpanded && (
                        <div className="px-5 pb-4">
                          {topics.length === 0 ? (
                            <p className="text-[11px] text-slate-400 py-3 text-center border border-dashed border-slate-200 rounded-lg">
                              No topics in this module yet.
                            </p>
                          ) : (
                            <div className="divide-y divide-slate-100">
                              {topics.map((topic, tIdx) => {
                                const isSel = selectedTopicId === topic.id;
                                const hasVid = topic.hasPrimaryVideo || (topic.contentBlocks || []).some((b) => b.blockType === 'VIDEO' && b.videoUrl);
                                const quizObj = (topic.quizzes || [])[0];
                                const hasQz = Boolean(quizObj) || topic.hasQuiz;
                                const bothReady = hasVid && hasQz;
                                const isLast = tIdx === topics.length - 1;

                                return (
                                  <div
                                    key={topic.id}
                                    draggable
                                    onDragStart={(e) => {
                                      e.stopPropagation();
                                      setDragTopic({ moduleId: mod.id, topicId: topic.id });
                                    }}
                                    onDragOver={(e) => e.preventDefault()}
                                    onDrop={(e) => {
                                      e.stopPropagation();
                                      handleTopicDrop(mod.id, topic.id);
                                    }}
                                    onClick={() => {
                                      setSelectedModuleId(mod.id);
                                      setSelectedTopicId(topic.id);
                                    }}
                                    className={`py-3 flex items-start gap-3 cursor-pointer group transition-colors ${
                                      isSel ? 'bg-[#EBF7F2]/50 -mx-2 px-2 rounded-xl' : 'hover:bg-slate-50/70'
                                    }`}
                                  >
                                    {/* VERTICAL TIMELINE STATUS NODE */}
                                    <div className="flex flex-col items-center shrink-0 pt-0.5">
                                      {bothReady ? (
                                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                      ) : (
                                        <Circle className={`w-4 h-4 ${isSel ? 'text-[#0D684D]' : 'text-slate-300'}`} />
                                      )}
                                      {!isLast && <div className="w-px h-6 bg-slate-200 mt-1" />}
                                    </div>

                                    {/* TOPIC TITLE & STATUS */}
                                    <div className="min-w-0 flex-1 space-y-1">
                                      <p
                                        className={`text-xs font-bold leading-snug ${
                                          isSel ? 'text-[#0D684D]' : 'text-slate-800 group-hover:text-slate-950'
                                        }`}
                                      >
                                        {topic.title}
                                      </p>
                                    </div>

                                    {/* TOPIC CONTROLS */}
                                    <div
                                      onClick={(e) => e.stopPropagation()}
                                      className="flex items-center gap-0.5 shrink-0 opacity-80 group-hover:opacity-100"
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setTopicModal({
                                            id: topic.id,
                                            moduleId: mod.id,
                                            title: topic.title,
                                            shortDescription: topic.shortDescription || '',
                                            durationMinutes: topic.durationMinutes || 15,
                                            lessonOrder: topic.lessonOrder || tIdx + 1,
                                            isPreview: Boolean(topic.preview ?? topic.isPreview),
                                            isRequired: (topic.required ?? topic.isRequired) !== false,
                                            published: topic.published !== false,
                                          })
                                        }
                                        className="p-0.5 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
                                        title="Edit topic"
                                      >
                                        <Edit3 className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) => handleDeleteTopic(topic.id, e)}
                                        className="p-0.5 rounded hover:bg-rose-100 text-rose-500 cursor-pointer"
                                        title="Delete topic"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MODULE MODAL */}
      {moduleModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleSaveModule} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {moduleModal.id ? 'Edit Module' : 'Create New Module'}
              </h3>
              <button type="button" onClick={() => setModuleModal(null)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block space-y-1 text-[11px] font-semibold text-slate-700">
              <span>Module Name *</span>
              <input
                type="text"
                required
                value={moduleModal.title}
                onChange={(e) => setModuleModal((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Build a Strong Foundation in DSA"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
              />
            </label>
            <div className="grid grid-cols-2 gap-3 items-center">
              <label className="block space-y-1 text-[11px] font-semibold text-slate-700">
                <span>Sequence Order</span>
                <input
                  type="number"
                  min={1}
                  value={moduleModal.moduleOrder || 1}
                  onChange={(e) => setModuleModal((p) => ({ ...p, moduleOrder: Number(e.target.value) }))}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-4">
                <input
                  type="checkbox"
                  checked={moduleModal.published !== false}
                  onChange={(e) => setModuleModal((p) => ({ ...p, published: e.target.checked }))}
                />
                <span>Published</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setModuleModal(null)} className="px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-[#0D684D] text-white text-xs font-bold cursor-pointer">
                Save Module
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TOPIC MODAL */}
      {topicModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleSaveTopic} className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {topicModal.id ? 'Edit Topic' : 'Add Topic to Module'}
              </h3>
              <button type="button" onClick={() => setTopicModal(null)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block space-y-1 text-[11px] font-semibold text-slate-700">
              <span>Topic Title *</span>
              <input
                type="text"
                required
                value={topicModal.title}
                onChange={(e) => setTopicModal((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Introduction to Data Structures & Algorithms using C"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
              />
            </label>
            <label className="block space-y-1 text-[11px] font-semibold text-slate-700">
              <span>Topic Sequence</span>
              <input
                type="number"
                min={1}
                value={topicModal.lessonOrder || 1}
                onChange={(e) => setTopicModal((p) => ({ ...p, lessonOrder: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTopicModal(null)} className="px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-[#0D684D] text-white text-xs font-bold cursor-pointer">
                Save Topic
              </button>
            </div>
          </form>
        </div>
      )}

    </AppLayout>
  );
};
