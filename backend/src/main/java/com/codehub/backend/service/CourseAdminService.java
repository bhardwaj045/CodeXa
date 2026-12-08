package com.codehub.backend.service;

import com.codehub.backend.dto.CourseDto;
import com.codehub.backend.model.*;
import com.codehub.backend.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class CourseAdminService {

    private final CourseRepository courseRepository;
    private final CourseCategoryRepository categoryRepository;
    private final CourseModuleRepository moduleRepository;
    private final CourseLessonRepository lessonRepository;
    private final LessonContentBlockRepository contentBlockRepository;
    private final CourseResourceRepository resourceRepository;
    private final LessonProblemRepository lessonProblemRepository;
    private final ProblemRepository problemRepository;
    private final CourseEnrollmentRepository enrollmentRepository;
    private final PaymentOrderRepository paymentOrderRepository;
    private final PaymentRepository paymentRepository;
    private final CourseQuizRepository quizRepository;
    private final QuizAttemptRepository quizAttemptRepository;
    private final LessonProgressRepository lessonProgressRepository;
    private final UserLessonProgressRepository legacyProgressRepository;
    private final StoredCertificateRepository storedCertificateRepository;
    private final CourseService courseService;
    private final CourseStorageService storageService;

    // =====================================================
    // ADMIN DASHBOARD OVERVIEW & COURSE CRUD
    // =====================================================

    @Transactional(readOnly = true)
    public CourseDto.AdminDashboardSummary getAdminCoursesDashboard(User admin) {
        List<Course> all = courseRepository.findAllByOrderByCreatedAtDesc();
        List<Payment> capturedPayments = paymentRepository.findByStatusOrderByCapturedAtDesc("CAPTURED");
        Map<Long, Long> revenueByCourse = capturedPayments.stream()
                .collect(Collectors.groupingBy(p -> p.getCourse().getId(), Collectors.summingLong(Payment::getAmountPaise)));

        List<CourseDto.CourseResponse> courseDtos = all.stream().map(c -> {
            CourseDto.CourseResponse dto = courseService.buildCourseResponse(c, admin, false, true);
            dto.setRevenuePaise(revenueByCourse.getOrDefault(c.getId(), 0L));
            return dto;
        }).collect(Collectors.toList());

        long totalRevenuePaise = capturedPayments.stream().mapToLong(Payment::getAmountPaise).sum();
        long publishedCount = all.stream().filter(c -> c.getStatus() == CourseStatus.PUBLISHED && !c.isArchived()).count();
        long draftCount = all.stream().filter(c -> c.getStatus() == CourseStatus.DRAFT).count();
        long freeCount = all.stream().filter(c -> c.getCourseType() == null || c.getCourseType() == CourseType.FREE).count();
        long paidCount = all.stream().filter(c -> c.getCourseType() == CourseType.PAID).count();
        long totalEnrollments = enrollmentRepository.countByStatus("ACTIVE");

        return CourseDto.AdminDashboardSummary.builder()
                .totalCourses(all.size())
                .publishedCourses(publishedCount)
                .draftCourses(draftCount)
                .freeCourses(freeCount)
                .paidCourses(paidCount)
                .totalEnrollments(totalEnrollments)
                .totalRevenuePaise(totalRevenuePaise)
                .courses(courseDtos)
                .build();
    }

    @Transactional
    public CourseDto.CourseResponse createCourse(CourseDto.CreateCourseRequest req, User admin) {
        validateAndNormalizePricing(req);

        CourseCategory categoryEntity = resolveCategory(req.getCategoryId(), req.getCategory());
        String catName = categoryEntity != null
                ? categoryEntity.getName()
                : (req.getCategory() != null && !req.getCategory().isBlank() ? req.getCategory().trim() : "General");

        CourseStatus status = req.getStatus() != null
                ? req.getStatus()
                : (Boolean.FALSE.equals(req.getPublished()) ? CourseStatus.DRAFT : CourseStatus.PUBLISHED);
        boolean published = status == CourseStatus.PUBLISHED && !Boolean.TRUE.equals(req.getArchived());
        String slug = generateUniqueSlug(req.getSlug() != null && !req.getSlug().isBlank() ? req.getSlug() : req.getTitle(), null);

        Course course = Course.builder()
                .title(req.getTitle().trim())
                .slug(slug)
                .shortDescription(req.getShortDescription() != null ? req.getShortDescription().trim() : "")
                .description(req.getDescription() != null ? req.getDescription().trim() : "")
                .thumbnailUrl(req.getThumbnailUrl())
                .categoryEntity(categoryEntity)
                .category(catName)
                .level(req.getLevel() != null && !req.getLevel().isBlank() ? req.getLevel().trim() : "Beginner")
                .courseLanguage(req.getCourseLanguage() != null && !req.getCourseLanguage().isBlank() ? req.getCourseLanguage().trim() : "English")
                .durationLabel(req.getDurationLabel() != null && !req.getDurationLabel().isBlank() ? req.getDurationLabel().trim() : "Self-Paced")
                .courseType(req.getCourseType() != null ? req.getCourseType() : CourseType.FREE)
                .originalPricePaise(req.getOriginalPricePaise() != null ? req.getOriginalPricePaise() : 0L)
                .discountedPricePaise(req.getDiscountedPricePaise() != null ? req.getDiscountedPricePaise() : 0L)
                .learningObjectives(req.getLearningObjectives())
                .prerequisites(req.getPrerequisites())
                .whatStudentsWillLearn(req.getWhatStudentsWillLearn())
                .status(status)
                .archived(Boolean.TRUE.equals(req.getArchived()))
                .published(published)
                .createdBy(admin)
                .build();

        Course saved = courseRepository.save(course);

        if (req.getLessons() != null && !req.getLessons().isEmpty()) {
            CourseModule defaultModule = moduleRepository.save(CourseModule.builder()
                    .course(saved)
                    .moduleOrder(1)
                    .title("Module 1: Core Curriculum")
                    .published(true)
                    .build());
            int order = 1;
            for (CourseDto.LessonRequest lr : req.getLessons()) {
                if (lr.getTitle() == null || lr.getTitle().isBlank()) continue;
                CourseLesson lesson = lessonRepository.save(CourseLesson.builder()
                        .course(saved)
                        .module(defaultModule)
                        .lessonOrder(order)
                        .title(lr.getTitle().trim())
                        .shortDescription(lr.getShortDescription())
                        .content(lr.getContent())
                        .durationMinutes(lr.getDurationMinutes() != null && lr.getDurationMinutes() > 0 ? lr.getDurationMinutes() : 20)
                        .isPreview(lr.getIsPreview() != null ? lr.getIsPreview() : (order == 1))
                        .isRequired(lr.getIsRequired() == null || lr.getIsRequired())
                        .published(lr.getPublished() == null || lr.getPublished())
                        .build());
                if (lr.getContent() != null && !lr.getContent().isBlank()) {
                    contentBlockRepository.save(LessonContentBlock.builder()
                            .lesson(lesson)
                            .blockOrder(1)
                            .blockType(ContentBlockType.TEXT)
                            .title("Lesson Overview")
                            .contentText(lr.getContent())
                            .build());
                }
                order++;
            }
        }

        return courseService.buildCourseResponse(saved, admin, true, true);
    }

    @Transactional
    public CourseDto.CourseResponse updateCourse(Long id, CourseDto.CreateCourseRequest req, User admin) {
        Course course = courseRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Course not found with ID: " + id));

        validateAndNormalizePricing(req);
        CourseCategory categoryEntity = resolveCategory(req.getCategoryId(), req.getCategory());
        String catName = categoryEntity != null
                ? categoryEntity.getName()
                : (req.getCategory() != null && !req.getCategory().isBlank() ? req.getCategory().trim() : course.getCategory());

        String slugSource = (req.getSlug() != null && !req.getSlug().isBlank()) ? req.getSlug() : req.getTitle();
        course.setTitle(req.getTitle().trim());
        course.setSlug(generateUniqueSlug(slugSource, id));
        course.setShortDescription(req.getShortDescription() != null ? req.getShortDescription().trim() : "");
        course.setDescription(req.getDescription() != null ? req.getDescription().trim() : "");
        if (req.getThumbnailUrl() != null) course.setThumbnailUrl(req.getThumbnailUrl());
        course.setCategoryEntity(categoryEntity);
        course.setCategory(catName);
        if (req.getLevel() != null && !req.getLevel().isBlank()) course.setLevel(req.getLevel().trim());
        if (req.getCourseLanguage() != null && !req.getCourseLanguage().isBlank()) course.setCourseLanguage(req.getCourseLanguage().trim());
        if (req.getDurationLabel() != null && !req.getDurationLabel().isBlank()) course.setDurationLabel(req.getDurationLabel().trim());
        if (req.getCourseType() != null) course.setCourseType(req.getCourseType());
        course.setOriginalPricePaise(req.getOriginalPricePaise() != null ? req.getOriginalPricePaise() : 0L);
        course.setDiscountedPricePaise(req.getDiscountedPricePaise() != null ? req.getDiscountedPricePaise() : 0L);
        course.setLearningObjectives(req.getLearningObjectives());
        course.setPrerequisites(req.getPrerequisites());
        course.setWhatStudentsWillLearn(req.getWhatStudentsWillLearn());

        if (req.getStatus() != null) {
            course.setStatus(req.getStatus());
            course.setArchived(req.getStatus() == CourseStatus.ARCHIVED);
            course.setPublished(req.getStatus() == CourseStatus.PUBLISHED);
        } else if (req.getPublished() != null) {
            course.setPublished(req.getPublished());
            course.setStatus(req.getPublished() ? CourseStatus.PUBLISHED : CourseStatus.DRAFT);
        }

        Course saved = courseRepository.save(course);
        return courseService.buildCourseResponse(saved, admin, true, true);
    }

    @Transactional
    public CourseDto.CourseResponse publishCourse(Long id, boolean publish, User admin) {
        Course course = courseRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Course not found."));
        if (publish) {
            List<CourseLesson> lessons = lessonRepository.findByCourseIdOrderByLessonOrderAsc(id);
            if (lessons.isEmpty()) {
                throw new IllegalArgumentException("Add at least one lesson before publishing this course.");
            }
            course.setArchived(false);
            course.setPublished(true);
            course.setStatus(CourseStatus.PUBLISHED);
        } else {
            course.setPublished(false);
            course.setStatus(CourseStatus.DRAFT);
        }
        return courseService.buildCourseResponse(courseRepository.save(course), admin, true, true);
    }

    @Transactional
    public CourseDto.CourseResponse archiveCourse(Long id, User admin) {
        Course course = courseRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Course not found."));
        course.setArchived(true);
        course.setPublished(false);
        course.setStatus(CourseStatus.ARCHIVED);
        return courseService.buildCourseResponse(courseRepository.save(course), admin, true, true);
    }

    @Transactional
    public void deleteCourseSafely(Long id) {
        if (!courseRepository.existsById(id)) {
            throw new RuntimeException("Course not found with ID: " + id);
        }
        long activeEnrollments = enrollmentRepository.countByCourseIdAndStatus(id, "ACTIVE");
        long orders = paymentOrderRepository.countByCourseId(id);
        if (activeEnrollments > 0 || orders > 0) {
            throw new IllegalArgumentException("Cannot delete course with active enrollments (" + activeEnrollments + ") or payment orders (" + orders + "). Archive the course instead.");
        }
        legacyProgressRepository.deleteByCourseId(id);
        lessonProgressRepository.deleteByCourseId(id);
        storedCertificateRepository.deleteByCourseId(id);
        enrollmentRepository.deleteByCourseId(id);
        courseRepository.deleteById(id);
    }

    // =====================================================
    // CATEGORIES MANAGEMENT
    // =====================================================

    @Transactional(readOnly = true)
    public List<CourseDto.CategoryResponse> getAllCategories() {
        List<Course> courses = courseRepository.findAll();
        return categoryRepository.findAllByOrderByDisplayOrderAscNameAsc().stream()
                .map(cat -> CourseDto.CategoryResponse.builder()
                        .id(cat.getId())
                        .name(cat.getName())
                        .slug(cat.getSlug())
                        .description(cat.getDescription())
                        .displayOrder(cat.getDisplayOrder())
                        .active(cat.isActive())
                        .courseCount(courses.stream().filter(c ->
                                (c.getCategoryEntity() != null && c.getCategoryEntity().getId().equals(cat.getId())) ||
                                        (c.getCategory() != null && c.getCategory().equalsIgnoreCase(cat.getName()))
                        ).count())
                        .build())
                .collect(Collectors.toList());
    }

    @Transactional
    public CourseDto.CategoryResponse createCategory(CourseDto.CategoryRequest req) {
        String name = req.getName().trim();
        if (categoryRepository.findByNameIgnoreCase(name).isPresent()) {
            throw new IllegalArgumentException("Category \"" + name + "\" already exists.");
        }
        String slug = (req.getSlug() != null && !req.getSlug().isBlank() ? req.getSlug() : name)
                .toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
        CourseCategory saved = categoryRepository.save(CourseCategory.builder()
                .name(name)
                .slug(slug)
                .description(req.getDescription())
                .displayOrder(req.getDisplayOrder() != null ? req.getDisplayOrder() : 0)
                .active(req.getActive() == null || req.getActive())
                .build());
        return CourseDto.CategoryResponse.builder()
                .id(saved.getId()).name(saved.getName()).slug(saved.getSlug())
                .description(saved.getDescription()).displayOrder(saved.getDisplayOrder())
                .active(saved.isActive()).courseCount(0).build();
    }

    @Transactional
    public CourseDto.CategoryResponse updateCategory(Long id, CourseDto.CategoryRequest req) {
        CourseCategory cat = categoryRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Category not found."));
        cat.setName(req.getName().trim());
        if (req.getDescription() != null) cat.setDescription(req.getDescription());
        if (req.getDisplayOrder() != null) cat.setDisplayOrder(req.getDisplayOrder());
        if (req.getActive() != null) cat.setActive(req.getActive());
        CourseCategory saved = categoryRepository.save(cat);
        return CourseDto.CategoryResponse.builder()
                .id(saved.getId()).name(saved.getName()).slug(saved.getSlug())
                .description(saved.getDescription()).displayOrder(saved.getDisplayOrder())
                .active(saved.isActive()).build();
    }

    @Transactional
    public void deleteCategory(Long id) {
        categoryRepository.deleteById(id);
    }

    // =====================================================
    // DYNAMIC COURSE BUILDER: MODULES, LESSONS, BLOCKS, RESOURCES, PROBLEMS
    // =====================================================

    @Transactional
    public CourseDto.ModuleResponse createModule(Long courseId, CourseDto.ModuleRequest req) {
        Course course = courseRepository.findById(courseId)
                .orElseThrow(() -> new RuntimeException("Course not found."));
        courseService.preserveCompletedSnapshotsForCourse(courseId);
        List<CourseModule> existing = moduleRepository.findByCourseIdOrderByModuleOrderAsc(courseId);
        int nextOrder = req.getModuleOrder() != null ? req.getModuleOrder() : (existing.size() + 1);
        CourseModule saved = moduleRepository.save(CourseModule.builder()
                .course(course)
                .moduleOrder(nextOrder)
                .title(req.getTitle().trim())
                .description(req.getDescription())
                .published(req.getPublished() == null || req.getPublished())
                .build());
        return CourseDto.ModuleResponse.builder()
                .id(saved.getId()).courseId(courseId).moduleOrder(saved.getModuleOrder())
                .title(saved.getTitle()).description(saved.getDescription())
                .published(saved.isPublished()).lessons(List.of()).build();
    }

    @Transactional
    public CourseDto.ModuleResponse updateModule(Long moduleId, CourseDto.ModuleRequest req) {
        CourseModule m = moduleRepository.findById(moduleId)
                .orElseThrow(() -> new RuntimeException("Module not found."));
        courseService.preserveCompletedSnapshotsForModule(moduleId);
        m.setTitle(req.getTitle().trim());
        if (req.getDescription() != null) m.setDescription(req.getDescription());
        if (req.getModuleOrder() != null) m.setModuleOrder(req.getModuleOrder());
        if (req.getPublished() != null) m.setPublished(req.getPublished());
        CourseModule saved = moduleRepository.save(m);
        return CourseDto.ModuleResponse.builder()
                .id(saved.getId()).courseId(saved.getCourse().getId()).moduleOrder(saved.getModuleOrder())
                .title(saved.getTitle()).description(saved.getDescription())
                .published(saved.isPublished()).build();
    }

    @Transactional
    public void deleteModule(Long moduleId) {
        courseService.preserveCompletedSnapshotsForModule(moduleId);
        moduleRepository.deleteById(moduleId);
    }

    @Transactional
    public void reorderModules(Long courseId, List<Long> orderedIds) {
        if (orderedIds == null) return;
        List<CourseModule> modules = moduleRepository.findByCourseIdOrderByModuleOrderAsc(courseId);
        Map<Long, CourseModule> byId = modules.stream().collect(Collectors.toMap(CourseModule::getId, m -> m));
        int order = 1;
        for (Long id : orderedIds) {
            CourseModule m = byId.get(id);
            if (m != null) {
                m.setModuleOrder(order++);
                moduleRepository.save(m);
            }
        }
    }

    @Transactional
    public CourseDto.LessonResponse createLesson(Long moduleId, CourseDto.LessonRequest req) {
        CourseModule module = moduleRepository.findById(moduleId)
                .orElseThrow(() -> new RuntimeException("Module not found."));
        courseService.preserveCompletedSnapshotsForModule(moduleId);
        Course course = module.getCourse();
        List<CourseLesson> moduleLessons = lessonRepository.findByModuleIdOrderByLessonOrderAsc(moduleId);
        int nextOrder = req.getLessonOrder() != null && req.getLessonOrder() > 0
                ? req.getLessonOrder()
                : (moduleLessons.size() + 1);

        CourseLesson saved = lessonRepository.save(CourseLesson.builder()
                .course(course)
                .module(module)
                .lessonOrder(nextOrder)
                .title(req.getTitle().trim())
                .shortDescription(req.getShortDescription())
                .content(req.getContent())
                .durationMinutes(req.getDurationMinutes() != null && req.getDurationMinutes() > 0 ? req.getDurationMinutes() : 15)
                .isPreview(Boolean.TRUE.equals(req.getIsPreview()))
                .isRequired(req.getIsRequired() == null || req.getIsRequired())
                .published(req.getPublished() == null || req.getPublished())
                .build());
        return CourseDto.LessonResponse.builder()
                .id(saved.getId()).moduleId(moduleId).lessonOrder(saved.getLessonOrder())
                .title(saved.getTitle()).shortDescription(saved.getShortDescription())
                .content(saved.getContent()).durationMinutes(saved.getDurationMinutes())
                .isPreview(saved.isPreview()).isRequired(saved.isRequired())
                .published(saved.isPublished()).contentBlocks(List.of()).resources(List.of())
                .problems(List.of()).quizzes(List.of()).assignments(List.of()).build();
    }

    @Transactional
    public CourseDto.LessonResponse updateLesson(Long lessonId, CourseDto.LessonRequest req) {
        CourseLesson lesson = lessonRepository.findById(lessonId)
                .orElseThrow(() -> new RuntimeException("Lesson not found."));
        courseService.preserveCompletedSnapshotsForLesson(lessonId);
        lesson.setTitle(req.getTitle().trim());
        if (req.getShortDescription() != null) lesson.setShortDescription(req.getShortDescription());
        if (req.getContent() != null) lesson.setContent(req.getContent());
        if (req.getDurationMinutes() != null && req.getDurationMinutes() > 0) lesson.setDurationMinutes(req.getDurationMinutes());
        if (req.getLessonOrder() != null && req.getLessonOrder() > 0) lesson.setLessonOrder(req.getLessonOrder());
        if (req.getIsPreview() != null) lesson.setPreview(req.getIsPreview());
        if (req.getIsRequired() != null) lesson.setRequired(req.getIsRequired());
        if (req.getPublished() != null) lesson.setPublished(req.getPublished());
        CourseLesson saved = lessonRepository.save(lesson);
        return CourseDto.LessonResponse.builder()
                .id(saved.getId())
                .moduleId(saved.getModule() != null ? saved.getModule().getId() : null)
                .lessonOrder(saved.getLessonOrder())
                .title(saved.getTitle())
                .shortDescription(saved.getShortDescription())
                .content(saved.getContent())
                .durationMinutes(saved.getDurationMinutes())
                .isPreview(saved.isPreview())
                .isRequired(saved.isRequired())
                .published(saved.isPublished())
                .build();
    }

    @Transactional
    public void deleteLesson(Long lessonId) {
        courseService.preserveCompletedSnapshotsForLesson(lessonId);
        legacyProgressRepository.deleteByLessonId(lessonId);
        lessonProgressRepository.deleteByLessonId(lessonId);
        lessonRepository.deleteById(lessonId);
    }

    @Transactional
    public void reorderLessons(Long moduleId, List<Long> orderedIds) {
        if (orderedIds == null) return;
        List<CourseLesson> lessons = lessonRepository.findByModuleIdOrderByLessonOrderAsc(moduleId);
        Map<Long, CourseLesson> byId = lessons.stream().collect(Collectors.toMap(CourseLesson::getId, l -> l));
        int order = 1;
        for (Long id : orderedIds) {
            CourseLesson l = byId.get(id);
            if (l != null) {
                l.setLessonOrder(order++);
                lessonRepository.save(l);
            }
        }
    }

    @Transactional
    public CourseDto.ContentBlockResponse addOrUpdateContentBlock(Long lessonId, Long blockId, CourseDto.ContentBlockRequest req) {
        CourseLesson lesson = lessonRepository.findById(lessonId)
                .orElseThrow(() -> new RuntimeException("Lesson not found."));
        courseService.preserveCompletedSnapshotsForLesson(lessonId);
        List<LessonContentBlock> existing = contentBlockRepository.findByLessonIdOrderByBlockOrderAsc(lessonId);
        LessonContentBlock block = (blockId != null)
                ? contentBlockRepository.findById(blockId).orElseThrow(() -> new RuntimeException("Content block not found."))
                : new LessonContentBlock();

        block.setLesson(lesson);
        block.setBlockOrder(req.getBlockOrder() != null ? req.getBlockOrder() : (block.getId() != null ? block.getBlockOrder() : existing.size() + 1));
        if (req.getBlockType() != null) block.setBlockType(req.getBlockType());
        block.setTitle(req.getTitle());
        block.setContentText(req.getContentText());
        block.setCodeSnippet(req.getCodeSnippet());
        block.setCodeLanguage(req.getCodeLanguage());
        block.setCodeExplanation(req.getCodeExplanation());
        block.setExpectedOutput(req.getExpectedOutput());
        block.setVideoUrl(req.getVideoUrl());
        block.setVideoDurationSeconds(req.getVideoDurationSeconds() != null ? req.getVideoDurationSeconds() : 0);
        block.setVideoThumbnailUrl(req.getVideoThumbnailUrl());
        block.setSubtitlesUrl(req.getSubtitlesUrl());
        block.setResourceId(req.getResourceId());
        block.setProblemId(req.getProblemId());

        LessonContentBlock saved = contentBlockRepository.save(block);
        return CourseDto.ContentBlockResponse.builder()
                .id(saved.getId()).blockOrder(saved.getBlockOrder()).blockType(saved.getBlockType())
                .title(saved.getTitle()).contentText(saved.getContentText())
                .codeSnippet(saved.getCodeSnippet()).codeLanguage(saved.getCodeLanguage())
                .codeExplanation(saved.getCodeExplanation()).expectedOutput(saved.getExpectedOutput())
                .videoUrl(saved.getVideoUrl()).videoDurationSeconds(saved.getVideoDurationSeconds())
                .videoThumbnailUrl(saved.getVideoThumbnailUrl()).subtitlesUrl(saved.getSubtitlesUrl())
                .resourceId(saved.getResourceId()).problemId(saved.getProblemId())
                .build();
    }

    @Transactional
    public CourseDto.ContentBlockResponse upsertPrimaryVideo(Long lessonId, CourseDto.PrimaryVideoRequest req) {
        CourseLesson lesson = lessonRepository.findById(lessonId)
                .orElseThrow(() -> new RuntimeException("Topic/lesson not found."));
        courseService.preserveCompletedSnapshotsForLesson(lessonId);
        boolean hasUrl = req.getVideoUrl() != null && !req.getVideoUrl().isBlank();
        boolean hasResource = req.getResourceId() != null;
        if (!hasUrl && !hasResource) {
            throw new IllegalArgumentException("Provide a video URL or upload a video file.");
        }

        List<LessonContentBlock> blocks = contentBlockRepository.findByLessonIdOrderByBlockOrderAsc(lessonId);
        List<LessonContentBlock> videoBlocks = blocks.stream()
                .filter(b -> b.getBlockType() == ContentBlockType.VIDEO)
                .toList();

        LessonContentBlock primary;
        if (videoBlocks.isEmpty()) {
            primary = LessonContentBlock.builder()
                    .lesson(lesson)
                    .blockOrder(1)
                    .blockType(ContentBlockType.VIDEO)
                    .build();
        } else {
            primary = videoBlocks.get(0);
            // Enforce one primary video per topic by removing any duplicate VIDEO blocks
            for (int i = 1; i < videoBlocks.size(); i++) {
                contentBlockRepository.delete(videoBlocks.get(i));
            }
        }

        primary.setTitle(req.getTitle() != null && !req.getTitle().isBlank() ? req.getTitle().trim() : lesson.getTitle());
        primary.setContentText(req.getDescription());
        primary.setVideoUrl(hasUrl ? req.getVideoUrl().trim() : null);
        primary.setVideoDurationSeconds(req.getVideoDurationSeconds() != null && req.getVideoDurationSeconds() > 0 ? req.getVideoDurationSeconds() : 0);
        primary.setVideoThumbnailUrl(req.getVideoThumbnailUrl());
        primary.setSubtitlesUrl(req.getSubtitlesUrl());
        primary.setResourceId(req.getResourceId());

        LessonContentBlock saved = contentBlockRepository.save(primary);
        String resolvedUrl = saved.getResourceId() != null
                ? "/api/media/resources/" + saved.getResourceId()
                : saved.getVideoUrl();

        return CourseDto.ContentBlockResponse.builder()
                .id(saved.getId()).blockOrder(saved.getBlockOrder()).blockType(saved.getBlockType())
                .title(saved.getTitle()).contentText(saved.getContentText())
                .videoUrl(resolvedUrl).videoDurationSeconds(saved.getVideoDurationSeconds())
                .videoThumbnailUrl(saved.getVideoThumbnailUrl()).subtitlesUrl(saved.getSubtitlesUrl())
                .resourceId(saved.getResourceId())
                .build();
    }

    @Transactional
    public void deleteContentBlock(Long blockId) {
        contentBlockRepository.findById(blockId)
                .ifPresent(b -> courseService.preserveCompletedSnapshotsForLesson(b.getLesson().getId()));
        contentBlockRepository.deleteById(blockId);
    }

    @Transactional
    public void reorderBlocks(Long lessonId, List<Long> orderedIds) {
        if (orderedIds == null) return;
        List<LessonContentBlock> blocks = contentBlockRepository.findByLessonIdOrderByBlockOrderAsc(lessonId);
        Map<Long, LessonContentBlock> byId = blocks.stream().collect(Collectors.toMap(LessonContentBlock::getId, b -> b));
        int order = 1;
        for (Long id : orderedIds) {
            LessonContentBlock b = byId.get(id);
            if (b != null) {
                b.setBlockOrder(order++);
                contentBlockRepository.save(b);
            }
        }
    }

    @Transactional
    public CourseDto.ResourceResponse uploadLessonResource(
            Long lessonId,
            MultipartFile file,
            String title,
            String description,
            String resourceType,
            boolean downloadable
    ) {
        CourseLesson lesson = lessonRepository.findById(lessonId)
                .orElseThrow(() -> new RuntimeException("Lesson not found."));
        String rType = (resourceType != null && !resourceType.isBlank()) ? resourceType.toUpperCase(Locale.ROOT) : "PDF";
        String subDir = "VIDEO".equals(rType) ? "videos" : ("PDF".equals(rType) ? "pdfs" : ("SUBTITLE".equals(rType) ? "subtitles" : "attachments"));

        CourseStorageService.StoredFileResult stored = storageService.storeFile(file, subDir);
        CourseResource resource = resourceRepository.save(CourseResource.builder()
                .course(lesson.getCourse())
                .lesson(lesson)
                .title(title != null && !title.isBlank() ? title.trim() : stored.originalFileName())
                .description(description)
                .resourceType(rType)
                .fileName(stored.originalFileName())
                .storagePath(stored.relativePath())
                .mimeType(stored.mimeType())
                .fileSizeBytes(stored.sizeBytes())
                .downloadable(downloadable)
                .build());

        return CourseDto.ResourceResponse.builder()
                .id(resource.getId())
                .courseId(lesson.getCourse().getId())
                .lessonId(lessonId)
                .title(resource.getTitle())
                .description(resource.getDescription())
                .resourceType(resource.getResourceType())
                .fileName(resource.getFileName())
                .mimeType(resource.getMimeType())
                .fileSizeBytes(resource.getFileSizeBytes())
                .downloadable(resource.isDownloadable())
                .accessUrl("/api/media/resources/" + resource.getId())
                .createdAt(resource.getCreatedAt())
                .build();
    }

    @Transactional
    public void deleteResource(Long resourceId) {
        resourceRepository.deleteById(resourceId);
    }

    @Transactional
    public CourseDto.LessonProblemResponse linkProblemToLesson(Long lessonId, CourseDto.LinkProblemRequest req) {
        CourseLesson lesson = lessonRepository.findById(lessonId)
                .orElseThrow(() -> new RuntimeException("Lesson not found."));
        Problem problem = problemRepository.findById(req.getProblemId())
                .orElseThrow(() -> new RuntimeException("Problem not found with ID: " + req.getProblemId()));

        Optional<LessonProblem> existing = lessonProblemRepository.findByLessonIdAndProblemId(lessonId, problem.getId());
        LessonProblem lp = existing.orElseGet(() -> LessonProblem.builder().lesson(lesson).problem(problem).build());
        lp.setDisplayOrder(req.getDisplayOrder() != null ? req.getDisplayOrder() : (lessonProblemRepository.findByLessonIdOrderByDisplayOrderAsc(lessonId).size() + 1));
        lp.setRequiredForCompletion(Boolean.TRUE.equals(req.getRequiredForCompletion()));

        LessonProblem saved = lessonProblemRepository.save(lp);
        return CourseDto.LessonProblemResponse.builder()
                .id(saved.getId())
                .problemId(problem.getId())
                .problemTitle(problem.getTitle())
                .difficulty(problem.getDifficulty().name())
                .topic(problem.getTopic())
                .displayOrder(saved.getDisplayOrder())
                .requiredForCompletion(saved.isRequiredForCompletion())
                .build();
    }

    @Transactional
    public void unlinkProblemFromLesson(Long lessonProblemId) {
        lessonProblemRepository.deleteById(lessonProblemId);
    }

    // =====================================================
    // ADMIN ENROLLMENTS, ORDERS/PAYMENTS & ANALYTICS
    // =====================================================

    @Transactional(readOnly = true)
    public List<CourseDto.AdminEnrollmentResponse> getAllEnrollments(Long courseId) {
        List<CourseEnrollment> list = courseId != null
                ? enrollmentRepository.findByCourseIdOrderByEnrolledAtDesc(courseId)
                : enrollmentRepository.findAllByOrderByEnrolledAtDesc();
        return list.stream().map(e -> CourseDto.AdminEnrollmentResponse.builder()
                .id(e.getId())
                .userId(e.getUser().getId())
                .studentName(e.getUser().getName())
                .studentEmail(e.getUser().getEmail())
                .courseId(e.getCourse().getId())
                .courseTitle(e.getCourse().getTitle())
                .enrollmentType(e.getEnrollmentType())
                .status(e.getStatus())
                .progressPercent(e.getProgressPercent())
                .completed(e.isCompleted())
                .enrolledAt(e.getEnrolledAt())
                .completedAt(e.getCompletedAt())
                .build()).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<CourseDto.AdminPaymentResponse> getAllPayments() {
        List<PaymentOrder> orders = paymentOrderRepository.findAllByOrderByCreatedAtDesc();
        Map<Long, Payment> capturedByOrder = paymentRepository.findByStatusOrderByCapturedAtDesc("CAPTURED").stream()
                .collect(Collectors.toMap(p -> p.getPaymentOrder().getId(), p -> p, (a, b) -> a));
        return orders.stream().map(o -> {
            Payment p = capturedByOrder.get(o.getId());
            return CourseDto.AdminPaymentResponse.builder()
                    .id(p != null ? p.getId() : null)
                    .orderId(o.getId())
                    .razorpayOrderId(o.getRazorpayOrderId())
                    .razorpayPaymentId(p != null ? p.getRazorpayPaymentId() : null)
                    .userId(o.getUser().getId())
                    .studentName(o.getUser().getName())
                    .studentEmail(o.getUser().getEmail())
                    .courseId(o.getCourse().getId())
                    .courseTitle(o.getCourse().getTitle())
                    .amountPaise(o.getAmountPaise())
                    .currency(o.getCurrency())
                    .status(p != null ? p.getStatus() : o.getStatus().name())
                    .timestamp(p != null ? p.getCapturedAt() : o.getCreatedAt())
                    .build();
        }).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public CourseDto.CourseAnalyticsResponse getCourseAnalytics() {
        List<Course> allCourses = courseRepository.findAll();
        List<Course> published = allCourses.stream()
                .filter(c -> c.getStatus() == CourseStatus.PUBLISHED && !c.isArchived())
                .toList();

        long freeCourses = published.stream().filter(c -> c.getCourseType() == null || c.getCourseType() == CourseType.FREE).count();
        long paidCourses = published.stream().filter(c -> c.getCourseType() == CourseType.PAID).count();

        List<CourseEnrollment> activeEnrollments = enrollmentRepository.findAllByOrderByEnrolledAtDesc().stream()
                .filter(e -> "ACTIVE".equals(e.getStatus()))
                .toList();

        long distinctStudents = activeEnrollments.stream().map(e -> e.getUser().getId()).distinct().count();
        double avgCompletionRate = activeEnrollments.isEmpty() ? 0.0
                : Math.round((activeEnrollments.stream().filter(CourseEnrollment::isCompleted).count() * 10000.0) / activeEnrollments.size()) / 100.0;

        // Only CAPTURED payments count towards successful revenue (never failed or refunded!)
        List<Payment> captured = paymentRepository.findByStatusOrderByCapturedAtDesc("CAPTURED");
        long totalRevenuePaise = captured.stream().mapToLong(Payment::getAmountPaise).sum();
        Map<Long, Long> revByCourse = captured.stream()
                .collect(Collectors.groupingBy(p -> p.getCourse().getId(), Collectors.summingLong(Payment::getAmountPaise)));

        List<CourseDto.CoursePopularityItem> popular = allCourses.stream().map(c -> {
            List<CourseEnrollment> enrs = activeEnrollments.stream().filter(e -> e.getCourse().getId().equals(c.getId())).toList();
            double cRate = enrs.isEmpty() ? 0.0 : Math.round((enrs.stream().filter(CourseEnrollment::isCompleted).count() * 10000.0) / enrs.size()) / 100.0;
            return CourseDto.CoursePopularityItem.builder()
                    .courseId(c.getId())
                    .title(c.getTitle())
                    .courseType(c.getCourseType() != null ? c.getCourseType().name() : "FREE")
                    .enrollments(enrs.size())
                    .completionRate(cRate)
                    .revenuePaise(revByCourse.getOrDefault(c.getId(), 0L))
                    .build();
        }).sorted(Comparator.comparingLong(CourseDto.CoursePopularityItem::getEnrollments).reversed())
                .collect(Collectors.toList());

        List<CourseDto.AdminPaymentResponse> recentPurchases = captured.stream().limit(20).map(p -> CourseDto.AdminPaymentResponse.builder()
                .id(p.getId())
                .orderId(p.getPaymentOrder().getId())
                .razorpayOrderId(p.getRazorpayOrderId())
                .razorpayPaymentId(p.getRazorpayPaymentId())
                .userId(p.getUser().getId())
                .studentName(p.getUser().getName())
                .studentEmail(p.getUser().getEmail())
                .courseId(p.getCourse().getId())
                .courseTitle(p.getCourse().getTitle())
                .amountPaise(p.getAmountPaise())
                .currency(p.getCurrency())
                .status(p.getStatus())
                .timestamp(p.getCapturedAt())
                .build()).collect(Collectors.toList());

        List<CourseDto.AdminEnrollmentResponse> studentPerf = activeEnrollments.stream().limit(30).map(e -> CourseDto.AdminEnrollmentResponse.builder()
                .id(e.getId())
                .userId(e.getUser().getId())
                .studentName(e.getUser().getName())
                .studentEmail(e.getUser().getEmail())
                .courseId(e.getCourse().getId())
                .courseTitle(e.getCourse().getTitle())
                .enrollmentType(e.getEnrollmentType())
                .status(e.getStatus())
                .progressPercent(e.getProgressPercent())
                .completed(e.isCompleted())
                .enrolledAt(e.getEnrolledAt())
                .completedAt(e.getCompletedAt())
                .build()).collect(Collectors.toList());

        List<CourseDto.QuizPerformanceItem> quizPerf = quizRepository.findAll().stream().map(q -> {
            List<QuizAttempt> attempts = quizAttemptRepository.findByQuizIdOrderBySubmittedAtDesc(q.getId());
            long passes = attempts.stream().filter(QuizAttempt::isPassed).count();
            double avg = attempts.isEmpty() ? 0.0 : Math.round(attempts.stream().mapToDouble(QuizAttempt::getPercentage).average().orElse(0.0) * 100.0) / 100.0;
            return CourseDto.QuizPerformanceItem.builder()
                    .quizId(q.getId())
                    .quizTitle(q.getTitle())
                    .courseTitle(q.getCourse().getTitle())
                    .totalAttempts(attempts.size())
                    .passCount(passes)
                    .averagePercentage(avg)
                    .build();
        }).collect(Collectors.toList());

        return CourseDto.CourseAnalyticsResponse.builder()
                .totalPublishedCourses(published.size())
                .freeCourses(freeCourses)
                .paidCourses(paidCourses)
                .totalEnrolledStudents(distinctStudents)
                .averageCompletionRate(avgCompletionRate)
                .totalRevenuePaise(totalRevenuePaise)
                .popularCourses(popular)
                .recentPurchases(recentPurchases)
                .studentPerformance(studentPerf)
                .quizPerformance(quizPerf)
                .build();
    }

    // =====================================================
    // VALIDATION & HELPERS
    // =====================================================

    private void validateAndNormalizePricing(CourseDto.CreateCourseRequest req) {
        CourseType type = req.getCourseType() != null ? req.getCourseType() : CourseType.FREE;
        if (type == CourseType.FREE) {
            req.setOriginalPricePaise(0L);
            req.setDiscountedPricePaise(0L);
        } else {
            long orig = req.getOriginalPricePaise() != null ? req.getOriginalPricePaise() : 0L;
            long disc = req.getDiscountedPricePaise() != null ? req.getDiscountedPricePaise() : 0L;
            if (orig <= 0) {
                throw new IllegalArgumentException("Paid courses must have a positive Original Price in INR.");
            }
            if (disc < 0 || disc > orig) {
                throw new IllegalArgumentException("Discounted price must be between 0 and Original Price.");
            }
            req.setOriginalPricePaise(orig);
            req.setDiscountedPricePaise(disc);
        }
    }

    private CourseCategory resolveCategory(Long categoryId, String categoryName) {
        if (categoryId != null) {
            return categoryRepository.findById(categoryId).orElse(null);
        }
        if (categoryName != null && !categoryName.isBlank()) {
            return categoryRepository.findByNameIgnoreCase(categoryName.trim()).orElse(null);
        }
        return null;
    }

    private String generateUniqueSlug(String raw, Long excludeCourseId) {
        String base = (raw == null ? "course" : raw.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", ""));
        if (base.isBlank()) base = "course";
        String candidate = base;
        int suffix = 1;
        while (true) {
            Optional<Course> found = courseRepository.findBySlug(candidate);
            if (found.isEmpty() || found.get().getId().equals(excludeCourseId)) {
                return candidate;
            }
            candidate = base + "-" + (++suffix);
        }
    }
}
