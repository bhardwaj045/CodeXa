import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { courseApi, mediaUrlWithToken } from '../api/courseApi';
import { problemApi } from '../api/problemApi';
import { parseVideoSource } from '../utils/videoUrl';
import {
  ArrowLeft,
  Save,
  Upload,
  Image as ImageIcon,
  IndianRupee,
  Layers,
  AlertCircle,
  Plus,
  Trash2,
  Video,
  FileText,
  AlignLeft,
  Code2,
  Terminal,
  HelpCircle,
  ClipboardCheck,
  X,
  ArrowUp,
  ArrowDown,
  Edit3
} from 'lucide-react';

const slugify = (text) =>
  (text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const BLOCK_TYPES = [
  { type: 'VIDEO', label: 'Video Lecture', icon: Video },
  { type: 'PDF', label: 'PDF Notes', icon: FileText },
  { type: 'TEXT', label: 'Rich Text', icon: AlignLeft },
  { type: 'CODE', label: 'Code Example', icon: Code2 },
  { type: 'CODING_PROBLEM', label: 'Coding Problem', icon: Terminal },
];

const createTempId = () => `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export const AdminCourseFormPage = () => {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [problems, setProblems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState('');
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    title: '',
    slug: '',
    description: '',
    thumbnailUrl: '',
    category: 'Programming',
    categoryId: '',
    level: 'Beginner',
    courseLanguage: 'Java',
    durationLabel: '6 Hours',
    courseType: 'FREE',
    originalPriceInr: '0',
    discountedPriceInr: '',
    learningObjectivesText: '',
    prerequisitesText: '',
    whatStudentsWillLearnText: '',
    status: 'PUBLISHED',
    badgeLabel: '',
  });

  // Inline Curriculum Builder State (for Add New Course & Edit Course)
  const [modules, setModules] = useState([]);
  const [selectedLessonKey, setSelectedLessonKey] = useState(null);

  // Modals for adding Lesson, Content Block, Quiz, Assignment inline
  const [moduleModal, setModuleModal] = useState(null);
  const [lessonModal, setLessonModal] = useState(null);
  const [blockModal, setBlockModal] = useState(null);
  const [quizModal, setQuizModal] = useState(null);
  const [assignModal, setAssignModal] = useState(null);

  useEffect(() => {
    const init = async () => {
      try {
        const [catRes, probRes] = await Promise.all([
          courseApi.getAdminCategories(),
          problemApi.getAllProblems(),
        ]);
        setCategories(catRes.data || []);
        const pList = Array.isArray(probRes.data) ? probRes.data : (probRes.data?.content || []);
        setProblems(pList);

        if (isEdit) {
          const courseRes = await courseApi.getAdminCourseDetail(id);
          const c = courseRes.data;
          setForm({
            title: c.title || '',
            slug: c.slug || '',
            description: c.description || '',
            thumbnailUrl: c.thumbnailUrl || '',
            category: c.category || 'Programming',
            categoryId: c.categoryId ? String(c.categoryId) : '',
            level: c.level || 'Beginner',
            courseLanguage: c.courseLanguage || 'Java',
            durationLabel: c.durationLabel || '6 Hours',
            courseType: c.courseType || 'FREE',
            originalPriceInr: c.originalPricePaise ? String(c.originalPricePaise / 100) : '0',
            discountedPriceInr: c.discountedPricePaise ? String(c.discountedPricePaise / 100) : '',
            learningObjectivesText: Array.isArray(c.learningObjectives) ? c.learningObjectives.join('\n') : (c.learningObjectives || ''),
            prerequisitesText: Array.isArray(c.prerequisites) ? c.prerequisites.join('\n') : (c.prerequisites || ''),
            whatStudentsWillLearnText: Array.isArray(c.whatStudentsWillLearn) ? c.whatStudentsWillLearn.join('\n') : (c.whatStudentsWillLearn || ''),
            status: c.status || (c.published ? 'PUBLISHED' : 'DRAFT'),
            badgeLabel: c.badgeLabel || '',
          });

          const loadedMods = (c.modules || []).map((m) => ({
            id: m.id,
            tempId: `mod-${m.id}`,
            title: m.title,
            description: m.description || '',
            lessons: (m.lessons || []).map((l) => ({
              id: l.id,
              tempId: `les-${l.id}`,
              title: l.title,
              shortDescription: l.shortDescription || '',
              durationMinutes: l.durationMinutes || 15,
              isPreview: Boolean(l.preview ?? l.isPreview),
              isRequired: (l.required ?? l.isRequired) !== false,
              published: l.published !== false,
              contentBlocks: l.contentBlocks || [],
              quizzes: l.quizzes || [],
              assignments: l.assignments || [],
            })),
          }));
          if (loadedMods.length > 0) {
            setModules(loadedMods);
            const firstLes = loadedMods[0].lessons?.[0];
            if (firstLes) setSelectedLessonKey(firstLes.tempId);
          }
        } else {
          setSelectedLessonKey((prev) => prev || modules[0]?.lessons[0]?.tempId || null);
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load course details');
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [id, isEdit]);

  const currentLesson = modules.flatMap((m) => m.lessons || []).find((l) => l.tempId === selectedLessonKey) || null;
  const currentModuleOfLesson = modules.find((m) => (m.lessons || []).some((l) => l.tempId === selectedLessonKey)) || null;

  const handleTitleChange = (value) => {
    setForm((prev) => ({
      ...prev,
      title: value,
      slug: slugify(value),
    }));
  };

  const handleThumbnailUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingThumb(true);
      const res = await courseApi.uploadThumbnail(file);
      setForm((prev) => ({ ...prev, thumbnailUrl: res.data.url }));
    } catch (err) {
      alert(err.response?.data?.message || 'Thumbnail upload failed');
    } finally {
      setUploadingThumb(false);
    }
  };

  // ---------- INLINE MODULE / LESSON / BLOCK / QUIZ / ASSIGNMENT STATE ----------
  const handleSaveModuleInline = async (e) => {
    e.preventDefault();
    if (!moduleModal.title.trim()) return;
    if (isEdit) {
      const saved = moduleModal.id
        ? await courseApi.updateModule(moduleModal.id, moduleModal)
        : await courseApi.createModule(id, moduleModal);
      const mData = saved.data;
      if (moduleModal.id) {
        setModules((prev) => prev.map((m) => (m.id === mData.id ? { ...m, title: mData.title, description: mData.description } : m)));
      } else {
        const newMod = { id: mData.id, tempId: `mod-${mData.id}`, title: mData.title, description: mData.description || '', lessons: [] };
        setModules((prev) => [...prev, newMod]);
      }
    } else if (moduleModal.tempId) {
      setModules((prev) => prev.map((m) => (m.tempId === moduleModal.tempId ? { ...m, title: moduleModal.title, description: moduleModal.description } : m)));
    } else {
      const firstLessonKey = createTempId();
      const newMod = {
        tempId: createTempId(),
        title: moduleModal.title.trim(),
        description: moduleModal.description || '',
        lessons: [
          {
            tempId: firstLessonKey,
            title: 'Lesson 1',
            shortDescription: '',
            durationMinutes: 15,
            isPreview: false,
            isRequired: true,
            published: true,
            contentBlocks: [],
            quizzes: [],
            assignments: [],
          }
        ],
      };
      setModules((prev) => [...prev, newMod]);
      setSelectedLessonKey(firstLessonKey);
    }
    setModuleModal(null);
  };

  const handleDeleteModuleInline = async (mod) => {
    if (!window.confirm(`Remove module "${mod.title}"?`)) return;
    if (isEdit && mod.id) {
      await courseApi.deleteModule(mod.id);
    }
    setModules((prev) => prev.filter((m) => m.tempId !== mod.tempId));
  };

  const handleSaveLessonInline = async (e) => {
    e.preventDefault();
    if (!lessonModal.title.trim()) return;

    if (isEdit) {
      const targetMod = modules.find((m) => m.tempId === lessonModal.moduleTempId);
      if (targetMod?.id) {
        const saved = lessonModal.id
          ? await courseApi.updateLesson(lessonModal.id, lessonModal)
          : await courseApi.createLesson(targetMod.id, lessonModal);
        const lData = saved.data;
        const nextKey = `les-${lData.id}`;
        setModules((prev) => prev.map((m) => {
          if (m.tempId !== targetMod.tempId) return m;
          const exists = (m.lessons || []).some((l) => l.id === lData.id);
          const updatedLes = {
            id: lData.id,
            tempId: nextKey,
            title: lData.title,
            shortDescription: lData.shortDescription || '',
            durationMinutes: lData.durationMinutes || 15,
            isPreview: Boolean(lData.preview ?? lData.isPreview),
            isRequired: (lData.required ?? lData.isRequired) !== false,
            published: lData.published !== false,
            contentBlocks: lData.contentBlocks || [],
            quizzes: lData.quizzes || [],
            assignments: lData.assignments || [],
          };
          return {
            ...m,
            lessons: exists
              ? m.lessons.map((l) => (l.id === lData.id ? { ...l, ...updatedLes, contentBlocks: l.contentBlocks, quizzes: l.quizzes, assignments: l.assignments } : l))
              : [...(m.lessons || []), updatedLes],
          };
        }));
        setSelectedLessonKey(nextKey);
        setLessonModal(null);
        return;
      }
    }

    if (lessonModal.tempId) {
      setModules((prev) => prev.map((m) => ({
        ...m,
        lessons: (m.lessons || []).map((l) => (l.tempId === lessonModal.tempId ? { ...l, ...lessonModal } : l)),
      })));
    } else {
      const newKey = createTempId();
      const newLes = {
        tempId: newKey,
        title: lessonModal.title.trim(),
        shortDescription: lessonModal.shortDescription || '',
        durationMinutes: Number(lessonModal.durationMinutes) || 15,
        isPreview: Boolean(lessonModal.isPreview),
        isRequired: lessonModal.isRequired !== false,
        published: lessonModal.published !== false,
        contentBlocks: [],
        quizzes: [],
        assignments: [],
      };
      setModules((prev) => prev.map((m) => (
        m.tempId === lessonModal.moduleTempId
          ? { ...m, lessons: [...(m.lessons || []), newLes] }
          : m
      )));
      setSelectedLessonKey(newKey);
    }
    setLessonModal(null);
  };

  const handleDeleteLessonInline = async (modTempId, les) => {
    if (!window.confirm(`Delete lesson "${les.title}"?`)) return;
    if (isEdit && les.id) {
      await courseApi.deleteLesson(les.id);
    }
    setModules((prev) => prev.map((m) => (
      m.tempId === modTempId
        ? { ...m, lessons: (m.lessons || []).filter((l) => l.tempId !== les.tempId) }
        : m
    )));
    if (selectedLessonKey === les.tempId) {
      setSelectedLessonKey(null);
    }
  };

  const handleSaveBlockInline = async (e) => {
    e.preventDefault();
    if (!currentLesson) return;

    if (isEdit && currentLesson.id) {
      let resourceId = blockModal.resourceId;
      let videoUrl = blockModal.videoUrl;
      if (blockModal.pendingFile) {
        const up = await courseApi.uploadLessonResource(currentLesson.id, blockModal.pendingFile, {
          title: blockModal.title || blockModal.pendingFile.name,
          description: blockModal.contentText || '',
          resourceType: blockModal.blockType,
          downloadable: blockModal.downloadable !== false,
        });
        resourceId = up.data.id;
        if (blockModal.blockType === 'VIDEO') {
          videoUrl = up.data.accessUrl;
        }
      }
      const req = { ...blockModal, resourceId, videoUrl };
      const saved = blockModal.id
        ? await courseApi.updateContentBlock(blockModal.id, req, currentLesson.id)
        : await courseApi.createContentBlock(currentLesson.id, req);
      if (blockModal.blockType === 'CODING_PROBLEM' && blockModal.problemId && blockModal.alsoLinkRequired) {
        await courseApi.linkProblemToLesson(currentLesson.id, {
          problemId: Number(blockModal.problemId),
          requiredForCompletion: true,
        });
      }
      const bData = saved.data;
      setModules((prev) => prev.map((m) => ({
        ...m,
        lessons: (m.lessons || []).map((l) => {
          if (l.tempId !== currentLesson.tempId) return l;
          const exists = (l.contentBlocks || []).some((b) => b.id === bData.id);
          return {
            ...l,
            contentBlocks: exists
              ? l.contentBlocks.map((b) => (b.id === bData.id ? bData : b))
              : [...(l.contentBlocks || []), bData],
          };
        }),
      })));
      setBlockModal(null);
      return;
    }

    const selectedProb = blockModal.blockType === 'CODING_PROBLEM'
      ? problems.find((p) => String(p.id) === String(blockModal.problemId))
      : null;

    const newBlock = {
      ...blockModal,
      tempKey: blockModal.tempKey || createTempId(),
      resourceFileName: blockModal.pendingFile ? blockModal.pendingFile.name : blockModal.resourceFileName,
      resourceDownloadable: blockModal.downloadable !== false,
      problemTitle: selectedProb?.title,
      problemDifficulty: selectedProb?.difficulty,
    };

    setModules((prev) => prev.map((m) => ({
      ...m,
      lessons: (m.lessons || []).map((l) => {
        if (l.tempId !== currentLesson.tempId) return l;
        const exists = (l.contentBlocks || []).some((b) => (b.tempKey || b.id) === newBlock.tempKey);
        return {
          ...l,
          contentBlocks: exists
            ? l.contentBlocks.map((b) => ((b.tempKey || b.id) === newBlock.tempKey ? newBlock : b))
            : [...(l.contentBlocks || []), newBlock],
        };
      }),
    })));
    setBlockModal(null);
  };

  const handleDeleteBlockInline = async (block) => {
    if (!currentLesson) return;
    if (isEdit && block.id) {
      await courseApi.deleteContentBlock(block.id);
    }
    const targetKey = block.tempKey || block.id;
    setModules((prev) => prev.map((m) => ({
      ...m,
      lessons: (m.lessons || []).map((l) => (
        l.tempId === currentLesson.tempId
          ? { ...l, contentBlocks: (l.contentBlocks || []).filter((b) => (b.tempKey || b.id) !== targetKey) }
          : l
      )),
    })));
  };

  const moveBlockInline = async (idx, dir) => {
    if (!currentLesson) return;
    const list = [...(currentLesson.contentBlocks || [])];
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    const [moved] = list.splice(idx, 1);
    list.splice(target, 0, moved);
    setModules((prev) => prev.map((m) => ({
      ...m,
      lessons: (m.lessons || []).map((l) => (l.tempId === currentLesson.tempId ? { ...l, contentBlocks: list } : l)),
    })));
    if (isEdit && currentLesson.id && list.every((b) => b.id)) {
      await courseApi.reorderBlocks(currentLesson.id, list.map((b) => b.id));
    }
  };

  const handleSaveQuizInline = async (e) => {
    e.preventDefault();
    if (!currentLesson) return;
    if (isEdit && currentLesson.id) {
      const payload = { ...quizModal, lessonId: currentLesson.id };
      const saved = quizModal.id
        ? await courseApi.updateQuiz(quizModal.id, payload)
        : await courseApi.createQuiz(id, payload);
      const qData = saved.data;
      setModules((prev) => prev.map((m) => ({
        ...m,
        lessons: (m.lessons || []).map((l) => {
          if (l.tempId !== currentLesson.tempId) return l;
          const exists = (l.quizzes || []).some((q) => q.id === qData.id);
          return {
            ...l,
            quizzes: exists ? l.quizzes.map((q) => (q.id === qData.id ? qData : q)) : [...(l.quizzes || []), qData],
          };
        }),
      })));
      setQuizModal(null);
      return;
    }

    const qEntry = { ...quizModal, tempKey: quizModal.tempKey || createTempId() };
    setModules((prev) => prev.map((m) => ({
      ...m,
      lessons: (m.lessons || []).map((l) => {
        if (l.tempId !== currentLesson.tempId) return l;
        const exists = (l.quizzes || []).some((q) => q.tempKey === qEntry.tempKey);
        return {
          ...l,
          quizzes: exists ? l.quizzes.map((q) => (q.tempKey === qEntry.tempKey ? qEntry : q)) : [...(l.quizzes || []), qEntry],
        };
      }),
    })));
    setQuizModal(null);
  };

  const handleSaveAssignmentInline = async (e) => {
    e.preventDefault();
    if (!currentLesson) return;
    if (isEdit && currentLesson.id) {
      const payload = { ...assignModal, lessonId: currentLesson.id, dueDate: assignModal.dueDate || null };
      const saved = assignModal.id
        ? await courseApi.updateAssignment(assignModal.id, payload)
        : await courseApi.createAssignment(id, payload);
      const aData = saved.data;
      setModules((prev) => prev.map((m) => ({
        ...m,
        lessons: (m.lessons || []).map((l) => {
          if (l.tempId !== currentLesson.tempId) return l;
          const exists = (l.assignments || []).some((a) => a.id === aData.id);
          return {
            ...l,
            assignments: exists ? l.assignments.map((a) => (a.id === aData.id ? aData : a)) : [...(l.assignments || []), aData],
          };
        }),
      })));
      setAssignModal(null);
      return;
    }

    const aEntry = { ...assignModal, tempKey: assignModal.tempKey || createTempId() };
    setModules((prev) => prev.map((m) => ({
      ...m,
      lessons: (m.lessons || []).map((l) => {
        if (l.tempId !== currentLesson.tempId) return l;
        const exists = (l.assignments || []).some((a) => a.tempKey === aEntry.tempKey);
        return {
          ...l,
          assignments: exists ? l.assignments.map((a) => (a.tempKey === aEntry.tempKey ? aEntry : a)) : [...(l.assignments || []), aEntry],
        };
      }),
    })));
    setAssignModal(null);
  };

  // ---------- SUBMIT COURSE & CURRICULUM ----------
  const handleSubmit = async (e, openBuilderAfter = false) => {
    e.preventDefault();
    setError('');

    if (!form.title.trim()) {
      setError('Course Title is required.');
      return;
    }

    let originalPricePaise = 0;
    let discountedPricePaise = 0;

    if (form.courseType === 'PAID') {
      const origNum = Number(form.originalPriceInr);
      if (Number.isNaN(origNum) || origNum <= 0) {
        setError('Paid courses must have a positive Original Price in INR.');
        return;
      }
      originalPricePaise = Math.round(origNum * 100);
      if (form.discountedPriceInr !== '' && form.discountedPriceInr !== null) {
        const discNum = Number(form.discountedPriceInr);
        if (Number.isNaN(discNum) || discNum < 0) {
          setError('Discounted price cannot be negative.');
          return;
        }
        discountedPricePaise = Math.round(discNum * 100);
        if (discountedPricePaise > originalPricePaise) {
          setError('Discounted price must not exceed original price.');
          return;
        }
      }
    }

    const selectedCat = categories.find((cat) => String(cat.id) === String(form.categoryId));

    const payload = {
      title: form.title.trim(),
      slug: slugify(form.title).trim(),
      shortDescription: form.description.trim().slice(0, 220),
      description: form.description.trim(),
      thumbnailUrl: form.thumbnailUrl.trim(),
      category: selectedCat ? selectedCat.name : form.category.trim(),
      categoryId: form.categoryId ? Number(form.categoryId) : null,
      level: form.level,
      courseLanguage: form.courseLanguage.trim(),
      durationLabel: form.durationLabel.trim() || 'Self-Paced',
      courseType: form.courseType,
      originalPricePaise,
      discountedPricePaise,
      learningObjectives: form.learningObjectivesText,
      prerequisites: form.prerequisitesText,
      whatStudentsWillLearn: form.whatStudentsWillLearnText,
      status: form.status,
      published: form.status === 'PUBLISHED',
      badgeLabel: form.badgeLabel.trim() || null,
    };

    try {
      setSaving(true);
      setSaveStatus(isEdit ? 'Saving course changes...' : 'Creating course...');
      const res = isEdit
        ? await courseApi.updateCourse(id, payload)
        : await courseApi.createCourse(payload);
      const savedId = res.data?.id || id;

      // Persist any unsaved modules/lessons/blocks/quizzes/assignments cleanly (works for both New and Edit!)
      if (savedId) {
        for (const mod of modules) {
          if (isEdit && mod.id) {
            // Existing module: only persist any unsaved child lessons inside it
            for (const les of mod.lessons || []) {
              if (les.id) continue;
              setSaveStatus(`Saving lesson: ${les.title}...`);
              const lRes = await courseApi.createLesson(mod.id, {
                title: les.title,
                shortDescription: les.shortDescription,
                durationMinutes: Number(les.durationMinutes) || 15,
                isPreview: Boolean(les.isPreview),
                isRequired: les.isRequired !== false,
                published: les.published !== false,
              });
              const lessonId = lRes.data.id;
              for (const blk of les.contentBlocks || []) {
                let resourceId = blk.resourceId || null;
                let videoUrl = blk.videoUrl || '';
                if (blk.pendingFile) {
                  const upRes = await courseApi.uploadLessonResource(lessonId, blk.pendingFile, {
                    title: blk.title || blk.pendingFile.name,
                    description: blk.contentText || '',
                    resourceType: blk.blockType,
                    downloadable: blk.downloadable !== false,
                  });
                  resourceId = upRes.data.id;
                  if (blk.blockType === 'VIDEO') videoUrl = upRes.data.accessUrl;
                }
                await courseApi.createContentBlock(lessonId, {
                  blockType: blk.blockType,
                  title: blk.title,
                  contentText: blk.contentText,
                  codeSnippet: blk.codeSnippet,
                  codeLanguage: blk.codeLanguage,
                  codeExplanation: blk.codeExplanation,
                  expectedOutput: blk.expectedOutput,
                  videoUrl,
                  videoDurationSeconds: blk.videoDurationSeconds || 0,
                  videoThumbnailUrl: blk.videoThumbnailUrl,
                  subtitlesUrl: blk.subtitlesUrl,
                  resourceId,
                  problemId: blk.problemId ? Number(blk.problemId) : null,
                });
                if (blk.blockType === 'CODING_PROBLEM' && blk.problemId && blk.alsoLinkRequired) {
                  await courseApi.linkProblemToLesson(lessonId, {
                    problemId: Number(blk.problemId),
                    requiredForCompletion: true,
                  });
                }
              }
              for (const qz of les.quizzes || []) {
                await courseApi.createQuiz(savedId, { ...qz, lessonId });
              }
              for (const asg of les.assignments || []) {
                await courseApi.createAssignment(savedId, {
                  ...asg,
                  lessonId,
                  dueDate: asg.dueDate || null,
                });
              }
            }
            continue;
          }

          setSaveStatus(`Creating module: ${mod.title}...`);
          const mRes = await courseApi.createModule(savedId, {
            title: mod.title,
            description: mod.description,
          });
          const modId = mRes.data.id;

          for (const les of mod.lessons || []) {
            setSaveStatus(`Saving lesson: ${les.title}...`);
            const lRes = await courseApi.createLesson(modId, {
              title: les.title,
              shortDescription: les.shortDescription,
              durationMinutes: Number(les.durationMinutes) || 15,
              isPreview: Boolean(les.isPreview),
              isRequired: les.isRequired !== false,
              published: les.published !== false,
            });
            const lessonId = lRes.data.id;

            for (const blk of les.contentBlocks || []) {
              let resourceId = blk.resourceId || null;
              let videoUrl = blk.videoUrl || '';
              if (blk.pendingFile) {
                setSaveStatus(`Uploading ${blk.pendingFile.name}...`);
                const upRes = await courseApi.uploadLessonResource(lessonId, blk.pendingFile, {
                  title: blk.title || blk.pendingFile.name,
                  description: blk.contentText || '',
                  resourceType: blk.blockType,
                  downloadable: blk.downloadable !== false,
                });
                resourceId = upRes.data.id;
                if (blk.blockType === 'VIDEO') {
                  videoUrl = upRes.data.accessUrl;
                }
              }

              await courseApi.createContentBlock(lessonId, {
                blockType: blk.blockType,
                title: blk.title,
                contentText: blk.contentText,
                codeSnippet: blk.codeSnippet,
                codeLanguage: blk.codeLanguage,
                codeExplanation: blk.codeExplanation,
                expectedOutput: blk.expectedOutput,
                videoUrl,
                videoDurationSeconds: blk.videoDurationSeconds || 0,
                videoThumbnailUrl: blk.videoThumbnailUrl,
                subtitlesUrl: blk.subtitlesUrl,
                resourceId,
                problemId: blk.problemId ? Number(blk.problemId) : null,
              });

              if (blk.blockType === 'CODING_PROBLEM' && blk.problemId && blk.alsoLinkRequired) {
                await courseApi.linkProblemToLesson(lessonId, {
                  problemId: Number(blk.problemId),
                  requiredForCompletion: true,
                });
              }
            }

            for (const qz of les.quizzes || []) {
              await courseApi.createQuiz(savedId, { ...qz, lessonId });
            }
            for (const asg of les.assignments || []) {
              await courseApi.createAssignment(savedId, {
                ...asg,
                lessonId,
                dueDate: asg.dueDate || null,
              });
            }
          }
        }
      }

      if (openBuilderAfter && savedId) {
        navigate(`/admin/courses/${savedId}/builder`);
      } else {
        navigate('/admin/courses');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save course');
    } finally {
      setSaving(false);
      setSaveStatus('');
    }
  };

  if (loading) {
    return (
      <AppLayout title={isEdit ? 'Edit Course' : 'Add New Course'}>
        <div className="py-20 text-center text-xs text-slate-500">Loading course editor...</div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title={isEdit ? 'Edit Course' : 'Add New Course'}>
      <div className="max-w-6xl mx-auto space-y-6 pb-12">
        <div className="flex items-center justify-between">
          <Link
            to="/admin/courses"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to All Courses</span>
          </Link>
          {isEdit && (
            <Link
              to={`/admin/courses/${id}/builder`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EBF7F2] border border-emerald-200 text-xs font-bold text-[#0D684D] hover:bg-emerald-100"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Open Full Builder</span>
            </Link>
          )}
        </div>

        <form onSubmit={(e) => handleSubmit(e, true)} className="space-y-6">
          {error && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* BASIC DETAILS */}
          <div className="bg-white rounded-2xl p-6 border border-slate-300 shadow-sm space-y-5">
            <h3 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-3">
              Course Information
            </h3>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Course Title *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="e.g. Complete Java & DSA Mastery"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0D684D]/30 focus:border-[#0D684D]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Detailed Description</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Comprehensive course overview, pedagogy, target audience..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0D684D]/30 focus:border-[#0D684D]"
              />
            </div>

            {/* THUMBNAIL UPLOAD OR URL */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center pt-2">
              <div className="md:col-span-2 space-y-2">
                <label className="text-xs font-semibold text-slate-700">Course Thumbnail (Upload or URL)</label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={form.thumbnailUrl}
                    onChange={(e) => setForm((p) => ({ ...p, thumbnailUrl: e.target.value }))}
                    placeholder="https://... or upload an image file"
                    className="flex-1 min-w-[200px] px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0D684D]/30"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingThumb ? 'Uploading...' : 'Upload Image'}</span>
                    <input type="file" accept="image/*" className="hidden" onChange={handleThumbnailUpload} />
                  </label>
                </div>
              </div>
              <div className="h-24 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden">
                {form.thumbnailUrl ? (
                  <img src={mediaUrlWithToken(form.thumbnailUrl)} alt="Preview" className="w-full h-full object-cover" />
                ) : (
                  <div className="flex flex-col items-center gap-1 text-slate-400">
                    <ImageIcon className="w-5 h-5" />
                    <span className="text-[10px]">No thumbnail</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* CLASSIFICATION & PRICING */}
          <div className="bg-white rounded-2xl p-6 border border-slate-300 shadow-sm space-y-5">
            <h3 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-3">
              Category &amp; Pricing (INR)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Category</label>
                {categories.length > 0 ? (
                  <select
                    value={form.categoryId}
                    onChange={(e) => {
                      const cid = e.target.value;
                      const found = categories.find((c) => String(c.id) === cid);
                      setForm((p) => ({
                        ...p,
                        categoryId: cid,
                        category: found ? found.name : p.category,
                      }));
                    }}
                    className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#0D684D]/30"
                  >
                    <option value="">{form.category || 'Select category'}</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                    className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300"
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Estimated Duration</label>
                <input
                  type="text"
                  value={form.durationLabel}
                  onChange={(e) => setForm((p) => ({ ...p, durationLabel: e.target.value }))}
                  placeholder="e.g. 6 Hours"
                  className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Course Type *</label>
                <select
                  value={form.courseType}
                  onChange={(e) => {
                    const nextType = e.target.value;
                    setForm((p) => ({
                      ...p,
                      courseType: nextType,
                      originalPriceInr: nextType === 'FREE' ? '0' : p.originalPriceInr === '0' ? '499' : p.originalPriceInr,
                      discountedPriceInr: nextType === 'FREE' ? '' : p.discountedPriceInr,
                    }));
                  }}
                  className="w-full px-3 py-2.5 text-xs font-bold rounded-xl border border-slate-300 bg-white"
                >
                  <option value="FREE">FREE (₹0)</option>
                  <option value="PAID">PAID (INR / Razorpay)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Original Price (₹ INR)</label>
                <div className="relative">
                  <IndianRupee className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    min="0"
                    step="1"
                    disabled={form.courseType === 'FREE'}
                    value={form.courseType === 'FREE' ? '0' : form.originalPriceInr}
                    onChange={(e) => setForm((p) => ({ ...p, originalPriceInr: e.target.value }))}
                    className="w-full pl-8 pr-3 py-2.5 text-xs rounded-xl border border-slate-300 disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Discounted Price (₹ INR)</label>
                <div className="relative">
                  <IndianRupee className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    min="0"
                    step="1"
                    disabled={form.courseType === 'FREE'}
                    value={form.courseType === 'FREE' ? '' : form.discountedPriceInr}
                    onChange={(e) => setForm((p) => ({ ...p, discountedPriceInr: e.target.value }))}
                    placeholder="Optional offer price"
                    className="w-full pl-8 pr-3 py-2.5 text-xs rounded-xl border border-slate-300 disabled:bg-slate-100"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Course content is managed in the full builder. */}

          {/* SUBMIT BAR */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-semibold text-[#0D684D]">{saveStatus}</span>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/admin/courses"
                className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-[#0D684D] hover:bg-[#0A543E] text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving Course...' : 'Save & Open Full Builder'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* MODULE MODAL */}
      {moduleModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleSaveModuleInline} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">{moduleModal.tempId ? 'Edit Module' : 'Add Module'}</h3>
            <input
              type="text" required
              value={moduleModal.title}
              onChange={(e) => setModuleModal((p) => ({ ...p, title: e.target.value }))}
              placeholder="Module Title"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
            />
            <textarea
              rows={3}
              value={moduleModal.description}
              onChange={(e) => setModuleModal((p) => ({ ...p, description: e.target.value }))}
              placeholder="Module Description"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModuleModal(null)} className="px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0D684D] text-white text-xs font-bold cursor-pointer">Save Module</button>
            </div>
          </form>
        </div>
      )}

      {/* LESSON MODAL */}
      {lessonModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleSaveLessonInline} className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">{lessonModal.tempId ? 'Edit Lesson' : 'Add Lesson'}</h3>
            <input
              type="text" required
              value={lessonModal.title}
              onChange={(e) => setLessonModal((p) => ({ ...p, title: e.target.value }))}
              placeholder="Lesson Title"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
            />
            <textarea
              rows={2}
              value={lessonModal.shortDescription}
              onChange={(e) => setLessonModal((p) => ({ ...p, shortDescription: e.target.value }))}
              placeholder="Short summary for students"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number" min={1}
                value={lessonModal.durationMinutes}
                onChange={(e) => setLessonModal((p) => ({ ...p, durationMinutes: Number(e.target.value) }))}
                placeholder="Duration (minutes)"
                className="px-3 py-2 text-xs rounded-xl border border-slate-300"
              />
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={lessonModal.isPreview}
                  onChange={(e) => setLessonModal((p) => ({ ...p, isPreview: e.target.checked }))}
                />
                <span>Free Preview Lesson</span>
              </label>
            </div>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={lessonModal.isRequired}
                  onChange={(e) => setLessonModal((p) => ({ ...p, isRequired: e.target.checked }))}
                />
                <span>Required for Completion</span>
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={lessonModal.published}
                  onChange={(e) => setLessonModal((p) => ({ ...p, published: e.target.checked }))}
                />
                <span>Published</span>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setLessonModal(null)} className="px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0D684D] text-white text-xs font-bold cursor-pointer">Save Lesson</button>
            </div>
          </form>
        </div>
      )}

      {/* CONTENT BLOCK MODAL */}
      {blockModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleSaveBlockInline} className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {blockModal.tempKey || blockModal.id ? 'Edit' : 'Add'} {blockModal.blockType} Block
              </h3>
              <button type="button" onClick={() => setBlockModal(null)} className="p-1 text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>

            <input
              type="text" required
              value={blockModal.title || ''}
              onChange={(e) => setBlockModal((p) => ({ ...p, title: e.target.value }))}
              placeholder="Block Title"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
            />

            {blockModal.blockType === 'VIDEO' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#EBF7F2] border border-emerald-200 text-xs font-bold text-[#0D684D] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{blockModal.pendingFile ? blockModal.pendingFile.name : 'Choose Video File (.mp4/.webm)'}</span>
                    <input type="file" accept="video/*" className="hidden" onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) setBlockModal((p) => ({ ...p, pendingFile: file, title: p.title || file.name }));
                    }} />
                  </label>
                  <span className="text-[11px] text-slate-400">or paste video URL below</span>
                </div>
                <input
                  type="text"
                  value={blockModal.videoUrl || ''}
                  onChange={(e) => setBlockModal((p) => ({ ...p, videoUrl: e.target.value }))}
                  placeholder="YouTube, Vimeo, Google Drive, or direct MP4 URL"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
                {blockModal.videoUrl && (() => {
                  const parsed = parseVideoSource(blockModal.videoUrl, mediaUrlWithToken);
                  if (parsed.kind === 'YOUTUBE' || parsed.kind === 'IFRAME') {
                    return <iframe title="Video preview" src={parsed.embedUrl} allowFullScreen className="w-full h-48 rounded-xl bg-black border-0" />;
                  }
                  if (parsed.kind === 'HTML5') {
                    return <video controls className="w-full max-h-48 rounded-xl bg-black" src={parsed.src} />;
                  }
                  return null;
                })()}
                <div className="grid grid-cols-3 gap-2">
                  <input type="number" min={0} value={blockModal.videoDurationSeconds || 0} onChange={(e) => setBlockModal((p) => ({ ...p, videoDurationSeconds: Number(e.target.value) }))} placeholder="Duration (sec)" className="px-3 py-2 text-xs rounded-xl border border-slate-300" />
                  <input type="text" value={blockModal.videoThumbnailUrl || ''} onChange={(e) => setBlockModal((p) => ({ ...p, videoThumbnailUrl: e.target.value }))} placeholder="Thumbnail URL" className="px-3 py-2 text-xs rounded-xl border border-slate-300" />
                  <input type="text" value={blockModal.subtitlesUrl || ''} onChange={(e) => setBlockModal((p) => ({ ...p, subtitlesUrl: e.target.value }))} placeholder="Subtitles .vtt URL" className="px-3 py-2 text-xs rounded-xl border border-slate-300" />
                </div>
                <textarea rows={2} value={blockModal.contentText || ''} onChange={(e) => setBlockModal((p) => ({ ...p, contentText: e.target.value }))} placeholder="Video description" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300" />
              </div>
            )}

            {blockModal.blockType === 'PDF' && (
              <div className="space-y-3">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#EBF7F2] border border-emerald-200 text-xs font-bold text-[#0D684D] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{blockModal.pendingFile ? blockModal.pendingFile.name : 'Choose PDF File'}</span>
                  <input type="file" accept="application/pdf" className="hidden" onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) setBlockModal((p) => ({ ...p, pendingFile: file, title: p.title || file.name }));
                  }} />
                </label>
                <textarea rows={3} value={blockModal.contentText || ''} onChange={(e) => setBlockModal((p) => ({ ...p, contentText: e.target.value }))} placeholder="PDF Notes Description" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300" />
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input type="checkbox" checked={blockModal.downloadable !== false} onChange={(e) => setBlockModal((p) => ({ ...p, downloadable: e.target.checked }))} />
                  <span>Allow students to download this PDF</span>
                </label>
              </div>
            )}

            {blockModal.blockType === 'TEXT' && (
              <textarea rows={7} value={blockModal.contentText || ''} onChange={(e) => setBlockModal((p) => ({ ...p, contentText: e.target.value }))} placeholder="Write lesson notes (supports Markdown headings, lists, links, tables)..." className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300" />
            )}

            {blockModal.blockType === 'CODE' && (
              <div className="space-y-3">
                <select value={blockModal.codeLanguage || 'java'} onChange={(e) => setBlockModal((p) => ({ ...p, codeLanguage: e.target.value }))} className="px-3 py-2 text-xs font-bold rounded-xl border border-slate-300 bg-white">
                  <option value="java">Java</option>
                  <option value="python">Python</option>
                  <option value="cpp">C++</option>
                  <option value="javascript">JavaScript</option>
                  <option value="sql">SQL</option>
                </select>
                <textarea rows={6} value={blockModal.codeSnippet || ''} onChange={(e) => setBlockModal((p) => ({ ...p, codeSnippet: e.target.value }))} placeholder="Code example" className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 bg-slate-900 text-emerald-300" />
                <textarea rows={2} value={blockModal.codeExplanation || ''} onChange={(e) => setBlockModal((p) => ({ ...p, codeExplanation: e.target.value }))} placeholder="Code explanation" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300" />
                <input type="text" value={blockModal.expectedOutput || ''} onChange={(e) => setBlockModal((p) => ({ ...p, expectedOutput: e.target.value }))} placeholder="Expected Output" className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300" />
              </div>
            )}

            {blockModal.blockType === 'CODING_PROBLEM' && (
              <div className="space-y-3">
                <select value={blockModal.problemId || ''} onChange={(e) => setBlockModal((p) => ({ ...p, problemId: Number(e.target.value) }))} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white">
                  {problems.map((pr) => (
                    <option key={pr.id} value={pr.id}>#{pr.displayNumber || pr.id} — {pr.title} ({pr.difficulty})</option>
                  ))}
                </select>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input type="checkbox" checked={Boolean(blockModal.alsoLinkRequired)} onChange={(e) => setBlockModal((p) => ({ ...p, alsoLinkRequired: e.target.checked }))} />
                  <span>Track problem completion in lesson checklist</span>
                </label>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setBlockModal(null)} className="px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0D684D] text-white text-xs font-bold cursor-pointer">Add to Lesson</button>
            </div>
          </form>
        </div>
      )}

      {/* QUIZ MODAL */}
      {quizModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleSaveQuizInline} className="bg-white rounded-2xl max-w-3xl w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Configure Lesson Quiz</h3>
              <button type="button" onClick={() => setQuizModal(null)} className="p-1 text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input type="text" required value={quizModal.title} onChange={(e) => setQuizModal((p) => ({ ...p, title: e.target.value }))} placeholder="Quiz Title" className="px-3 py-2 text-xs rounded-xl border border-slate-300" />
              <input type="text" value={quizModal.description || ''} onChange={(e) => setQuizModal((p) => ({ ...p, description: e.target.value }))} placeholder="Instructions" className="px-3 py-2 text-xs rounded-xl border border-slate-300" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-[11px] font-semibold text-slate-600">
                <span>Passing %</span>
                <input type="number" min={0} max={100} value={quizModal.passingPercentage} onChange={(e) => setQuizModal((p) => ({ ...p, passingPercentage: Number(e.target.value) }))} className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300" />
              </label>
              <div className="flex items-center px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-[11px] font-bold text-emerald-800">
                Untimed • retry only after failure
              </div>
            </div>
            <div className="space-y-3 border-t border-slate-200 pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">MCQ Questions</span>
                <button
                  type="button"
                  onClick={() => setQuizModal((p) => ({
                    ...p,
                    questions: [...p.questions, { questionText: '', options: ['', '', '', ''], correctOptionIndex: 0, explanation: '', marks: 1 }],
                  }))}
                  className="px-2.5 py-1 rounded-lg bg-[#EBF7F2] text-[#0D684D] text-[11px] font-bold cursor-pointer"
                >
                  + Add Question
                </button>
              </div>
              {(quizModal.questions || []).map((q, qIdx) => (
                <div key={qIdx} className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#0D684D]">Q{qIdx + 1}</span>
                    <input type="text" required value={q.questionText} onChange={(e) => {
                      const next = [...quizModal.questions];
                      next[qIdx] = { ...next[qIdx], questionText: e.target.value };
                      setQuizModal((p) => ({ ...p, questions: next }));
                    }} placeholder="Question text" className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white" />
                    <input type="number" min={1} value={q.marks || 1} onChange={(e) => {
                      const next = [...quizModal.questions];
                      next[qIdx] = { ...next[qIdx], marks: Number(e.target.value) };
                      setQuizModal((p) => ({ ...p, questions: next }));
                    }} className="w-16 px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white" />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(q.options || []).map((opt, oIdx) => (
                      <div key={oIdx} className="flex items-center gap-1.5">
                        <input type="radio" name={`inline-q-${qIdx}`} checked={q.correctOptionIndex === oIdx} onChange={() => {
                          const next = [...quizModal.questions];
                          next[qIdx] = { ...next[qIdx], correctOptionIndex: oIdx };
                          setQuizModal((p) => ({ ...p, questions: next }));
                        }} />
                        <input type="text" required value={opt} onChange={(e) => {
                          const next = [...quizModal.questions];
                          const opts = [...next[qIdx].options];
                          opts[oIdx] = e.target.value;
                          next[qIdx] = { ...next[qIdx], options: opts };
                          setQuizModal((p) => ({ ...p, questions: next }));
                        }} placeholder={`Option ${oIdx + 1}`} className="flex-1 px-2.5 py-1 text-xs rounded-lg border border-slate-300 bg-white" />
                      </div>
                    ))}
                  </div>
                  <input type="text" value={q.explanation || ''} onChange={(e) => {
                    const next = [...quizModal.questions];
                    next[qIdx] = { ...next[qIdx], explanation: e.target.value };
                    setQuizModal((p) => ({ ...p, questions: next }));
                  }} placeholder="Explanation shown after submission" className="w-full px-2.5 py-1 text-xs rounded-lg border border-slate-300 bg-white" />
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setQuizModal(null)} className="px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0D684D] text-white text-xs font-bold cursor-pointer">Save Quiz</button>
            </div>
          </form>
        </div>
      )}

      {/* ASSIGNMENT MODAL */}
      {assignModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleSaveAssignmentInline} className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-3 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900">Configure Lesson Assignment</h3>
            <input type="text" required value={assignModal.title} onChange={(e) => setAssignModal((p) => ({ ...p, title: e.target.value }))} placeholder="Assignment Title" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300" />
            <textarea rows={2} value={assignModal.description || ''} onChange={(e) => setAssignModal((p) => ({ ...p, description: e.target.value }))} placeholder="Description" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300" />
            <textarea rows={2} value={assignModal.instructions || ''} onChange={(e) => setAssignModal((p) => ({ ...p, instructions: e.target.value }))} placeholder="Instructions" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300" />
            <textarea rows={4} value={assignModal.starterCode || ''} onChange={(e) => setAssignModal((p) => ({ ...p, starterCode: e.target.value }))} placeholder="Starter code (optional)" className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 bg-slate-900 text-emerald-300" />
            <div className="grid grid-cols-3 gap-2">
              <select value={assignModal.submissionType} onChange={(e) => setAssignModal((p) => ({ ...p, submissionType: e.target.value }))} className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white">
                <option value="CODE">Code Submission</option>
                <option value="FILE">File Upload</option>
                <option value="BOTH">Both Code &amp; File</option>
              </select>
              <input type="number" min={1} value={assignModal.maxMarks} onChange={(e) => setAssignModal((p) => ({ ...p, maxMarks: Number(e.target.value) }))} placeholder="Max Marks" className="px-3 py-2 text-xs rounded-xl border border-slate-300" />
              <input type="date" value={assignModal.dueDate || ''} onChange={(e) => setAssignModal((p) => ({ ...p, dueDate: e.target.value }))} className="px-3 py-2 text-xs rounded-xl border border-slate-300" />
            </div>
            <input type="text" value={assignModal.expectedOutput || ''} onChange={(e) => setAssignModal((p) => ({ ...p, expectedOutput: e.target.value }))} placeholder="Expected Output" className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAssignModal(null)} className="px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0D684D] text-white text-xs font-bold cursor-pointer">Save Assignment</button>
            </div>
          </form>
        </div>
      )}
    </AppLayout>
  );
};
