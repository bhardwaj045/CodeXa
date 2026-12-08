package com.codehub.backend.service;

import com.codehub.backend.dto.CourseDto;
import com.codehub.backend.dto.DashboardDto;
import com.codehub.backend.model.*;
import com.codehub.backend.repository.*;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class CourseService {

    private final CourseRepository courseRepository;
    private final CourseModuleRepository moduleRepository;
    private final CourseLessonRepository lessonRepository;
    private final LessonContentBlockRepository contentBlockRepository;
    private final CourseResourceRepository resourceRepository;
    private final LessonProblemRepository lessonProblemRepository;
    private final CourseQuizRepository quizRepository;
    private final QuizAttemptRepository quizAttemptRepository;
    private final CourseAssignmentRepository assignmentRepository;
    private final AssignmentSubmissionRepository assignmentSubmissionRepository;
    private final CourseEnrollmentRepository enrollmentRepository;
    private final LessonProgressRepository lessonProgressRepository;
    private final UserLessonProgressRepository legacyProgressRepository;
    private final PaymentOrderRepository paymentOrderRepository;
    private final StoredCertificateRepository storedCertificateRepository;
    private final CourseActivityLogRepository activityLogRepository;
    private final SubmissionRepository submissionRepository;
    private final ProblemRepository problemRepository;
    private final ProblemService problemService;
    private final CourseAssessmentService assessmentService;
    private static final Logger log = LoggerFactory.getLogger(CourseService.class);
    private final ObjectMapper objectMapper = JsonMapper.builder()
            .findAndAddModules()
            .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .disable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES)
            .build();

    // =====================================================
    // STUDENT COURSE DISCOVERY & DETAILS
    // =====================================================

    @Transactional(readOnly = true)
    public List<CourseDto.CourseResponse> getAllCourses(User user) {
        boolean isAdmin = user != null && user.getUserRole() == UserRole.ADMIN;
        List<Course> courses = isAdmin
                ? courseRepository.findAllByOrderByCreatedAtDesc()
                : courseRepository.findByPublishedTrueAndArchivedFalseOrderByCreatedAtDesc();

        return courses.stream()
                .map(c -> buildCourseResponse(c, user, false, false))
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public CourseDto.CourseResponse getCourseById(Long courseId, User user) {
        Course course = courseRepository.findById(courseId)
                .orElseThrow(() -> new RuntimeException("Course not found with ID: " + courseId));
        return getCourseDetailInternal(course, user, false);
    }

    @Transactional(readOnly = true)
    public CourseDto.CourseResponse getAdminCourseById(Long courseId, User admin) {
        Course course = courseRepository.findById(courseId)
                .orElseThrow(() -> new RuntimeException("Course not found with ID: " + courseId));
        return getCourseDetailInternal(course, admin, true);
    }

    @Transactional(readOnly = true)
    public CourseDto.CourseResponse getCourseBySlugOrId(String slugOrId, User user) {
        Course course;
        if (slugOrId != null && slugOrId.matches("\\d+")) {
            course = courseRepository.findById(Long.parseLong(slugOrId))
                    .orElseThrow(() -> new RuntimeException("Course not found: " + slugOrId));
        } else {
            course = courseRepository.findBySlug(slugOrId)
                    .orElseThrow(() -> new RuntimeException("Course not found: " + slugOrId));
        }
        return getCourseDetailInternal(course, user, false);
    }

    private CourseDto.CourseResponse getCourseDetailInternal(Course course, User user, boolean adminBuilderView) {
        boolean isAdmin = user != null && user.getUserRole() == UserRole.ADMIN;
        if ((!course.isPublished() || course.isArchived() || course.getStatus() != CourseStatus.PUBLISHED) && !isAdmin) {
            throw new RuntimeException("Course is not published.");
        }
        boolean enrolled = isAdmin || (user != null && enrollmentRepository.existsByUserIdAndCourseIdAndStatus(user.getId(), course.getId(), "ACTIVE"));
        return buildCourseResponse(course, user, true, enrolled, adminBuilderView);
    }

    // =====================================================
    // FREE ENROLLMENT & STUDENT LEARNING CURRICULUM
    // =====================================================

    @Transactional
    public CourseDto.CourseResponse enrollFreeCourse(Long courseId, User user) {
        if (user == null) {
            throw new IllegalArgumentException("Please sign in to enroll in this course.");
        }
        Course course = courseRepository.findById(courseId)
                .orElseThrow(() -> new RuntimeException("Course not found with ID: " + courseId));

        if (!course.isPublished() || course.isArchived() || course.getStatus() != CourseStatus.PUBLISHED) {
            throw new IllegalArgumentException("This course is not currently open for enrollment.");
        }
        if (course.getCourseType() != CourseType.FREE) {
            throw new IllegalArgumentException("Paid courses require checkout before enrollment.");
        }

        Optional<CourseEnrollment> existingOpt = enrollmentRepository.findByUserIdAndCourseId(user.getId(), courseId);
        if (existingOpt.isPresent()) {
            CourseEnrollment existing = existingOpt.get();
            if ("ACTIVE".equals(existing.getStatus())) {
                return buildCourseResponse(course, user, true, true);
            }
            existing.setStatus("ACTIVE");
            enrollmentRepository.save(existing);
        } else {
            List<CourseLesson> lessons = lessonRepository.findByCourseIdOrderByLessonOrderAsc(courseId);
            Long firstLessonId = lessons.isEmpty() ? null : lessons.get(0).getId();
            enrollmentRepository.save(CourseEnrollment.builder()
                    .user(user)
                    .course(course)
                    .enrollmentType("FREE")
                    .status("ACTIVE")
                    .lastAccessedLessonId(firstLessonId)
                    .progressPercent(0)
                    .completed(false)
                    .build());
        }

        activityLogRepository.save(CourseActivityLog.builder()
                .user(user)
                .course(course)
                .actionType("FREE_ENROLLMENT")
                .details("Enrolled in free course " + course.getTitle())
                .build());

        return buildCourseResponse(course, user, true, true);
    }

    @Transactional(readOnly = true)
    public List<CourseDto.CourseResponse> getMyLearning(User user) {
        if (user == null) {
            throw new IllegalArgumentException("Please sign in.");
        }
        return enrollmentRepository.findByUserIdOrderByEnrolledAtDesc(user.getId()).stream()
                .filter(e -> "ACTIVE".equals(e.getStatus()))
                .map(e -> buildCourseResponse(e.getCourse(), user, false, true))
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public CourseDto.CourseResponse getMyLearningCourse(Long courseId, User user) {
        if (user == null) {
            throw new IllegalArgumentException("Please sign in.");
        }
        Course course = courseRepository.findById(courseId)
                .orElseThrow(() -> new RuntimeException("Course not found."));
        boolean isAdmin = user.getUserRole() == UserRole.ADMIN;
        boolean enrolled = isAdmin || enrollmentRepository.existsByUserIdAndCourseIdAndStatus(user.getId(), courseId, "ACTIVE");
        if (!enrolled) {
            throw new SecurityException("Access denied. You are not enrolled in this course.");
        }
        return buildCourseResponse(course, user, true, true);
    }

    @Transactional(readOnly = true)
    public CourseDto.LessonResponse getLessonForUser(Long lessonId, User user) {
        CourseLesson lesson = lessonRepository.findById(lessonId)
                .orElseThrow(() -> new RuntimeException("Lesson not found."));
        Course course = lesson.getCourse();
        boolean isAdmin = user != null && user.getUserRole() == UserRole.ADMIN;
        boolean enrolled = user != null && enrollmentRepository.existsByUserIdAndCourseIdAndStatus(user.getId(), course.getId(), "ACTIVE");

        if (!isAdmin && !enrolled) {
            if (!course.isPublished() || course.isArchived() || !lesson.isPreview()) {
                throw new SecurityException("Enroll or purchase this course to access this lesson.");
            }
        }

        Map<Long, LessonProgress> progressMap = new HashMap<>();
        if (user != null) {
            lessonProgressRepository.findByUserIdAndCourseId(user.getId(), course.getId())
                    .forEach(lp -> progressMap.put(lp.getLesson().getId(), lp));
        }

        if (user != null && !isAdmin) {
            CourseEnrollment enr = enrollmentRepository.findByUserIdAndCourseId(user.getId(), course.getId()).orElse(null);
            if (enr != null && enr.isCompleted() && enr.getCompletedSnapshotJson() != null) {
                CourseDto.CourseResponse courseSnap = parseCourseSnapshot(enr.getCompletedSnapshotJson());
                if (courseSnap != null) {
                    CourseDto.LessonResponse snapLesson = findLessonInCourseResponse(courseSnap, lessonId);
                    if (snapLesson != null) {
                        return snapLesson;
                    }
                }
            }
            LessonProgress existingProg = progressMap.get(lessonId);
            if (existingProg != null && existingProg.isCompleted() && existingProg.getCompletedSnapshotJson() != null) {
                CourseDto.LessonResponse topicSnap = parseLessonSnapshot(existingProg.getCompletedSnapshotJson());
                if (topicSnap != null) {
                    topicSnap.setCompleted(true);
                    topicSnap.setLocked(false);
                    topicSnap.setVideoCompleted(true);
                    topicSnap.setQuizUnlocked(true);
                    topicSnap.setQuizPassed(true);
                    return topicSnap;
                }
            }
        }

        Map<Long, TopicAccessState> topicStates = computeTopicStates(course, user, isAdmin, progressMap);
        TopicAccessState state = topicStates.get(lessonId);
        if (state != null && !state.unlocked()) {
            throw new SecurityException("Complete the previous topic and module to unlock this topic.");
        }

        LessonProgress prog = progressMap.get(lessonId);
        Set<Long> solvedProblemIds = user != null
                ? new HashSet<>(submissionRepository.findSolvedProblemIdsByUser(user.getId(), SubmissionStatus.ACCEPTED))
                : Set.of();

        return mapLessonResponse(lesson, user, isAdmin, true, prog, solvedProblemIds, state);
    }

    @Transactional(readOnly = true)
    public boolean isLessonLockedForUser(CourseLesson lesson, User user) {
        if (lesson == null) return false;
        if (user == null) return !lesson.isPreview();
        Map<Long, LessonProgress> progressMap = new HashMap<>();
        lessonProgressRepository.findByUserIdAndCourseId(user.getId(), lesson.getCourse().getId())
                .forEach(lp -> progressMap.put(lp.getLesson().getId(), lp));
        TopicAccessState state = computeTopicStates(lesson.getCourse(), user, false, progressMap).get(lesson.getId());
        return state != null && !state.unlocked();
    }

    // =====================================================
    // PROGRESS TRACKING & COMPLETION + CERTIFICATES
    // =====================================================

    @Transactional
    public CourseDto.CourseResponse updateLessonProgress(Long lessonId, CourseDto.LessonProgressRequest req, User user) {
        if (user == null) {
            throw new IllegalArgumentException("Please sign in to save lesson progress.");
        }
        CourseLesson lesson = lessonRepository.findById(lessonId)
                .orElseThrow(() -> new RuntimeException("Lesson not found."));
        Course course = lesson.getCourse();

        CourseEnrollment enrollment = requireOrCreateFreeEnrollment(course, user);
        boolean isAdmin = user.getUserRole() == UserRole.ADMIN;

        Map<Long, LessonProgress> progressMap = new HashMap<>();
        lessonProgressRepository.findByUserIdAndCourseId(user.getId(), course.getId())
                .forEach(lp -> progressMap.put(lp.getLesson().getId(), lp));
        Map<Long, TopicAccessState> topicStates = computeTopicStates(course, user, isAdmin, progressMap);
        TopicAccessState state = topicStates.get(lessonId);
        if (state != null && !state.unlocked()) {
            throw new SecurityException("Complete the previous topic and module before accessing this topic.");
        }

        LessonProgress progress = progressMap.getOrDefault(lessonId, LessonProgress.builder()
                .user(user)
                .course(course)
                .lesson(lesson)
                .build());

        List<LessonContentBlock> blocks = contentBlockRepository.findByLessonIdOrderByBlockOrderAsc(lessonId);
        LessonContentBlock primaryVideo = blocks.stream()
                .filter(b -> b.getBlockType() == ContentBlockType.VIDEO)
                .findFirst()
                .orElse(null);
        boolean hasVideo = primaryVideo != null;

        int blockDuration = (primaryVideo != null && primaryVideo.getVideoDurationSeconds() != null)
                ? primaryVideo.getVideoDurationSeconds()
                : 0;
        int reqDuration = req.getVideoDurationSeconds() != null ? req.getVideoDurationSeconds() : 0;
        int effectiveDuration = reqDuration > 0
                ? reqDuration
                : Math.max(progress.getVideoDurationSeconds(), blockDuration);
        if (effectiveDuration > 0) {
            progress.setVideoDurationSeconds(effectiveDuration);
        }

        LocalDateTime now = LocalDateTime.now();
        if (req.getLastVideoPositionSeconds() != null && req.getLastVideoPositionSeconds() >= 0) {
            int newPos = req.getLastVideoPositionSeconds();
            int prevPos = progress.getLastVideoPositionSeconds();
            long elapsedWallSec = progress.getLastPingAt() != null
                    ? Math.max(1L, java.time.Duration.between(progress.getLastPingAt(), now).getSeconds())
                    : 12L;
            int maxAllowedDelta = (int) Math.max(25L, Math.ceil(elapsedWallSec * 2.5) + 12L);

            int watchedAnchor = Math.max(prevPos, progress.getWatchedSeconds());
            boolean withinWatchedWindow = newPos <= progress.getWatchedSeconds();
            boolean smoothAdvance = (newPos - watchedAnchor) <= maxAllowedDelta
                    && newPos <= progress.getWatchedSeconds() + maxAllowedDelta;
            boolean acceptedPosition = withinWatchedWindow || smoothAdvance;
            if (acceptedPosition) {
                if (newPos > progress.getWatchedSeconds()) {
                    int nextWatched = newPos;
                    if (effectiveDuration > 0) {
                        nextWatched = Math.min(effectiveDuration, nextWatched);
                    }
                    progress.setWatchedSeconds(nextWatched);
                }
                progress.setLastVideoPositionSeconds(newPos);
                progress.setLastPingAt(now);
            }
        }

        if (hasVideo) {
            progress.setVideoCompleted(progress.isCompleted() || progress.isVideoCompleted() || isVideoUnlockReady(progress, blockDuration));
        } else if (Boolean.TRUE.equals(req.getVideoCompleted())) {
            progress.setVideoCompleted(true);
        }

        List<CourseQuiz> topicQuizzes = quizRepository.findByLessonIdOrderByIdAsc(lessonId).stream()
                .filter(CourseQuiz::isPublished)
                .toList();
        boolean hasQuiz = !topicQuizzes.isEmpty();
        boolean quizPassed = !hasQuiz || topicQuizzes.stream()
                .allMatch(q -> quizAttemptRepository.findByUserIdAndQuizIdOrderByAttemptNumberDesc(user.getId(), q.getId())
                        .stream().anyMatch(QuizAttempt::isPassed));
        boolean videoOk = !hasVideo || progress.isVideoCompleted();

        if (!progress.isCompleted()) {
            if (hasVideo || hasQuiz) {
                if ((videoOk && quizPassed) || (videoOk && Boolean.TRUE.equals(req.getCompleted()))) {
                    progress.setCompleted(true);
                    if (progress.getCompletedAt() == null) {
                        progress.setCompletedAt(now);
                    }
                    if (!legacyProgressRepository.existsByUserIdAndLessonId(user.getId(), lessonId)) {
                        legacyProgressRepository.save(UserLessonProgress.builder()
                                .user(user).course(course).lesson(lesson).build());
                    }
                }
            } else if (Boolean.TRUE.equals(req.getCompleted())) {
                progress.setCompleted(true);
                if (progress.getCompletedAt() == null) {
                    progress.setCompletedAt(now);
                }
                if (!legacyProgressRepository.existsByUserIdAndLessonId(user.getId(), lessonId)) {
                    legacyProgressRepository.save(UserLessonProgress.builder()
                            .user(user).course(course).lesson(lesson).build());
                }
            }
        }

        progress = lessonProgressRepository.save(progress);
        if (progress.isCompleted() && (!hasVideo || videoOk) && (!hasQuiz || quizPassed)) {
            captureTopicSnapshotIfNeeded(lesson, user, progress);
            lessonProgressRepository.save(progress);
        }
        enrollment.setLastAccessedLessonId(lessonId);
        recalculateAndVerifyCompletion(enrollment, user, course);

        return buildCourseResponse(course, user, true, true);
    }

    @Transactional
    public CourseDto.CourseResponse completeLesson(Long courseId, Long lessonId, User user) {
        if (user == null) {
            throw new IllegalArgumentException("Please sign in to save lesson progress.");
        }
        CourseLesson lesson = lessonRepository.findById(lessonId)
                .orElseThrow(() -> new RuntimeException("Lesson not found in course."));
        if (!lesson.getCourse().getId().equals(courseId)) {
            throw new IllegalArgumentException("Lesson does not belong to specified course.");
        }
        Course course = lesson.getCourse();
        boolean isAdmin = user.getUserRole() == UserRole.ADMIN;

        Map<Long, LessonProgress> progressMap = new HashMap<>();
        lessonProgressRepository.findByUserIdAndCourseId(user.getId(), courseId)
                .forEach(lp -> progressMap.put(lp.getLesson().getId(), lp));
        TopicAccessState state = computeTopicStates(course, user, isAdmin, progressMap).get(lessonId);

        if (state != null) {
            if (!state.unlocked()) {
                throw new SecurityException("Complete the previous topic and module before completing this topic.");
            }
            if (state.hasPrimaryVideo() && !state.videoCompleted()) {
                throw new IllegalStateException("Complete the topic video before completing this topic.");
            }
        }

        return updateLessonProgress(lessonId, CourseDto.LessonProgressRequest.builder().completed(true).build(), user);
    }

    @Transactional
    public CourseDto.CourseResponse completeAllLessons(Long courseId, User user) {
        if (user == null) {
            throw new IllegalArgumentException("Please sign in.");
        }
        Course course = courseRepository.findById(courseId)
                .orElseThrow(() -> new RuntimeException("Course not found with ID: " + courseId));

        CourseEnrollment enrollment = requireOrCreateFreeEnrollment(course, user);
        boolean isAdmin = user.getUserRole() == UserRole.ADMIN;
        List<CourseLesson> lessons = lessonRepository.findByCourseIdOrderByLessonOrderAsc(courseId);

        if (!isAdmin) {
            Map<Long, LessonProgress> progressMap = new HashMap<>();
            lessonProgressRepository.findByUserIdAndCourseId(user.getId(), courseId)
                    .forEach(lp -> progressMap.put(lp.getLesson().getId(), lp));
            Map<Long, TopicAccessState> states = computeTopicStates(course, user, false, progressMap);
            boolean hasStructuredContent = states.values().stream()
                    .anyMatch(s -> s.hasPrimaryVideo() || s.hasQuiz());
            if (hasStructuredContent) {
                recalculateAndVerifyCompletion(enrollment, user, course);
                if (!enrollment.isCompleted()) {
                    throw new IllegalStateException("Complete all topic videos and pass every topic quiz in sequence to complete this course.");
                }
                return buildCourseResponse(course, user, true, true);
            }
        }

        for (CourseLesson lesson : lessons) {
            LessonProgress lp = lessonProgressRepository.findByUserIdAndLessonId(user.getId(), lesson.getId())
                    .orElseGet(() -> LessonProgress.builder().user(user).course(course).lesson(lesson).build());
            lp.setCompleted(true);
            lp.setVideoCompleted(true);
            if (lp.getCompletedAt() == null) lp.setCompletedAt(LocalDateTime.now());
            lp = lessonProgressRepository.save(lp);
            captureTopicSnapshotIfNeeded(lesson, user, lp);
            lessonProgressRepository.save(lp);

            if (!legacyProgressRepository.existsByUserIdAndLessonId(user.getId(), lesson.getId())) {
                legacyProgressRepository.save(UserLessonProgress.builder()
                        .user(user).course(course).lesson(lesson).build());
            }
        }
        recalculateAndVerifyCompletion(enrollment, user, course);
        return buildCourseResponse(course, user, true, true);
    }

    @Transactional
    public CourseEnrollment recalculateAndVerifyCompletion(CourseEnrollment enrollment, User user, Course course) {
        if (enrollment.isCompleted()) {
            enrollment.setProgressPercent(100);
            issueCertificateIfAbsent(user, course);
            captureCourseSnapshotIfNeeded(enrollment, user, course);
            return enrollmentRepository.save(enrollment);
        }

        List<CourseLesson> allLessons = lessonRepository.findByCourseIdOrderByLessonOrderAsc(course.getId());
        List<CourseLesson> requiredLessons = allLessons.stream()
                .filter(l -> l.isPublished() && l.isRequired())
                .toList();
        if (requiredLessons.isEmpty()) {
            requiredLessons = allLessons.stream().filter(CourseLesson::isPublished).toList();
        }

        List<LessonProgress> userProgressRows = lessonProgressRepository.findByUserIdAndCourseId(user.getId(), course.getId());
        Set<Long> completedLessonIds = userProgressRows.stream()
                .filter(LessonProgress::isCompleted)
                .map(lp -> lp.getLesson().getId())
                .collect(Collectors.toSet());
        Set<Long> snapshottedCompletedLessonIds = userProgressRows.stream()
                .filter(lp -> lp.isCompleted() && lp.getCompletedSnapshotJson() != null && !lp.getCompletedSnapshotJson().isBlank())
                .map(lp -> lp.getLesson().getId())
                .collect(Collectors.toSet());

        int totalReq = requiredLessons.size();
        int doneReq = (int) requiredLessons.stream().filter(l -> completedLessonIds.contains(l.getId())).count();
        int pct = totalReq > 0 ? (int) Math.min(100, Math.round((doneReq * 100.0) / totalReq)) : 0;

        enrollment.setProgressPercent(pct);

        boolean lessonsOk = totalReq > 0 && doneReq >= totalReq;
        boolean quizzesOk = quizRepository.findByCourseIdOrderByIdAsc(course.getId()).stream()
                .filter(q -> q.isPublished() && q.isRequiredForCompletion())
                .allMatch(q -> (q.getLesson() != null && snapshottedCompletedLessonIds.contains(q.getLesson().getId()))
                        || quizAttemptRepository.findByUserIdAndQuizIdOrderByAttemptNumberDesc(user.getId(), q.getId())
                        .stream().anyMatch(QuizAttempt::isPassed));

        boolean assignmentsOk = assignmentRepository.findByCourseIdOrderByIdAsc(course.getId()).stream()
                .filter(a -> a.isPublished() && a.isRequiredForCompletion())
                .allMatch(a -> assignmentSubmissionRepository.findTopByUserIdAndAssignmentIdOrderBySubmittedAtDesc(user.getId(), a.getId()).isPresent());

        Set<Long> solvedProblemIds = new HashSet<>(submissionRepository.findSolvedProblemIdsByUser(user.getId(), SubmissionStatus.ACCEPTED));
        boolean problemsOk = allLessons.stream()
                .flatMap(l -> lessonProblemRepository.findByLessonIdOrderByDisplayOrderAsc(l.getId()).stream())
                .filter(LessonProblem::isRequiredForCompletion)
                .allMatch(lp -> solvedProblemIds.contains(lp.getProblem().getId()));

        boolean fullyCompleted = lessonsOk && quizzesOk && assignmentsOk && problemsOk;
        if (fullyCompleted) {
            enrollment.setCompleted(true);
            enrollment.setProgressPercent(100);
            if (enrollment.getCompletedAt() == null) {
                enrollment.setCompletedAt(LocalDateTime.now());
            }
            issueCertificateIfAbsent(user, course);
            enrollment = enrollmentRepository.save(enrollment);
            captureCourseSnapshotIfNeeded(enrollment, user, course);
        }

        return enrollmentRepository.save(enrollment);
    }

    @Transactional
    public void recheckAfterQuiz(User user, Long quizId) {
        if (user == null || quizId == null) return;
        quizRepository.findById(quizId).ifPresent(q -> {
            Course course = q.getCourse();
            if (q.getLesson() != null) {
                CourseLesson lesson = q.getLesson();
                boolean passed = quizAttemptRepository.findByUserIdAndQuizIdOrderByAttemptNumberDesc(user.getId(), quizId)
                        .stream().anyMatch(QuizAttempt::isPassed);
                if (passed) {
                    boolean hasVideo = contentBlockRepository.findByLessonIdOrderByBlockOrderAsc(lesson.getId()).stream()
                            .anyMatch(b -> b.getBlockType() == ContentBlockType.VIDEO);
                    LessonProgress lp = lessonProgressRepository.findByUserIdAndLessonId(user.getId(), lesson.getId())
                            .orElseGet(() -> LessonProgress.builder().user(user).course(course).lesson(lesson).build());
                    int configuredDuration = getConfiguredVideoDuration(lesson.getId());
                    if (!hasVideo || isVideoUnlockReady(lp, configuredDuration)) {
                        lp.setVideoCompleted(true);
                        lp.setCompleted(true);
                        if (lp.getCompletedAt() == null) lp.setCompletedAt(LocalDateTime.now());
                        lp = lessonProgressRepository.save(lp);
                        captureTopicSnapshotIfNeeded(lesson, user, lp);
                        lessonProgressRepository.save(lp);
                        if (!legacyProgressRepository.existsByUserIdAndLessonId(user.getId(), lesson.getId())) {
                            legacyProgressRepository.save(UserLessonProgress.builder()
                                    .user(user).course(course).lesson(lesson).build());
                        }
                    }
                }
            }
            enrollmentRepository.findByUserIdAndCourseId(user.getId(), course.getId())
                    .ifPresent(enr -> recalculateAndVerifyCompletion(enr, user, course));
        });
    }

    @Transactional
    public void recheckAfterAssignment(User user, Long assignmentId) {
        if (user == null || assignmentId == null) return;
        assignmentRepository.findById(assignmentId).ifPresent(a ->
                enrollmentRepository.findByUserIdAndCourseId(user.getId(), a.getCourse().getId())
                        .ifPresent(enr -> recalculateAndVerifyCompletion(enr, user, a.getCourse()))
        );
    }

    private StoredCertificate issueCertificateIfAbsent(User user, Course course) {
        return storedCertificateRepository.findByUserIdAndCourseId(user.getId(), course.getId())
                .orElseGet(() -> {
                    String suffix = UUID.randomUUID().toString().substring(0, 4).toUpperCase(Locale.ROOT);
                    String certNo = "CX-CERT-" + course.getId() + "-" + user.getId() + "-" + suffix;
                    StoredCertificate saved = storedCertificateRepository.save(StoredCertificate.builder()
                            .user(user)
                            .course(course)
                            .certificateNumber(certNo)
                            .badgeLabel((course.getCategory() != null ? course.getCategory() : "Course") + " Course")
                            .title(course.getTitle())
                            .description("Awarded for successfully completing all required modules and assessments in " + course.getTitle() + ".")
                            .issuedDate(LocalDate.now().toString())
                            .build());

                    activityLogRepository.save(CourseActivityLog.builder()
                            .user(user)
                            .course(course)
                            .actionType("CERTIFICATE_ISSUED")
                            .details("Issued course certificate " + certNo)
                            .build());
                    return saved;
                });
    }

    @Transactional(readOnly = true)
    public List<CourseDto.StoredCertificateResponse> getMyStoredCertificates(User user) {
        if (user == null) return List.of();
        return storedCertificateRepository.findByUserIdOrderByCreatedAtDesc(user.getId()).stream()
                .map(sc -> CourseDto.StoredCertificateResponse.builder()
                        .id(sc.getId())
                        .courseId(sc.getCourse().getId())
                        .certificateNumber(sc.getCertificateNumber())
                        .badgeLabel(sc.getBadgeLabel())
                        .title(sc.getTitle())
                        .description(sc.getDescription())
                        .issuedDate(sc.getIssuedDate())
                        .recipientName(user.getName())
                        .build())
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public StoredCertificate verifyCertificateNumber(String certNo) {
        return storedCertificateRepository.findByCertificateNumber(certNo)
                .orElseThrow(() -> new RuntimeException("Certificate not found: " + certNo));
    }

    // =====================================================
    // CERTIFICATES PAGE INTEGRATION (PART 1, PART 3 & PART 7)
    // =====================================================

    @Transactional(readOnly = true)
    public List<DashboardDto.CertificateItem> getCourseCertificatesForUser(User user) {
        List<Course> courses = courseRepository.findByPublishedTrueAndArchivedFalseOrderByCreatedAtDesc();

        Map<Long, CourseEnrollment> enrollmentMap = new HashMap<>();
        Map<Long, List<LessonProgress>> progressByCourse = new HashMap<>();
        Map<Long, StoredCertificate> certMap = new HashMap<>();
        Map<Long, PaymentOrder> latestOrderMap = new HashMap<>();

        if (user != null) {
            enrollmentRepository.findByUserIdOrderByEnrolledAtDesc(user.getId())
                    .forEach(e -> enrollmentMap.put(e.getCourse().getId(), e));
            lessonProgressRepository.findByUserId(user.getId()).stream()
                    .collect(Collectors.groupingBy(lp -> lp.getCourse().getId()))
                    .forEach(progressByCourse::put);
            storedCertificateRepository.findByUserIdOrderByCreatedAtDesc(user.getId())
                    .forEach(sc -> certMap.put(sc.getCourse().getId(), sc));
            for (PaymentOrder po : paymentOrderRepository.findByUserIdOrderByCreatedAtDesc(user.getId())) {
                latestOrderMap.putIfAbsent(po.getCourse().getId(), po);
            }
        }

        List<DashboardDto.CertificateItem> items = new ArrayList<>();
        for (Course c : courses) {
            List<CourseLesson> allLessons = lessonRepository.findByCourseIdOrderByLessonOrderAsc(c.getId());
            List<CourseLesson> reqLessons = allLessons.stream().filter(l -> l.isPublished() && l.isRequired()).toList();
            if (reqLessons.isEmpty()) reqLessons = allLessons.stream().filter(CourseLesson::isPublished).toList();
            int effectiveTotal = Math.max(1, reqLessons.size());

            List<LessonProgress> courseProg = progressByCourse.getOrDefault(c.getId(), List.of());
            Set<Long> completedIds = courseProg.stream().filter(LessonProgress::isCompleted)
                    .map(lp -> lp.getLesson().getId()).collect(Collectors.toSet());
            int completedCount = (int) reqLessons.stream().filter(l -> completedIds.contains(l.getId())).count();

            CourseEnrollment enr = enrollmentMap.get(c.getId());
            StoredCertificate storedCert = certMap.get(c.getId());
            PaymentOrder latestOrder = latestOrderMap.get(c.getId());

            boolean enrolled = enr != null && "ACTIVE".equals(enr.getStatus());
            boolean unlocked = storedCert != null || (enrolled && enr.isCompleted());
            int totalModules = moduleRepository.findByCourseIdOrderByModuleOrderAsc(c.getId()).size();
            if (unlocked && enr != null && enr.getCompletedSnapshotJson() != null) {
                CourseDto.CourseResponse snap = parseCourseSnapshot(enr.getCompletedSnapshotJson());
                if (snap != null) {
                    int snapLessons = Math.max(1, snap.getTotalLessons());
                    completedCount = snapLessons;
                    effectiveTotal = snapLessons;
                    totalModules = Math.max(totalModules, snap.getTotalModules());
                }
            } else if (unlocked) {
                completedCount = effectiveTotal;
            }
            String accessState;
            if (unlocked) {
                accessState = "COMPLETED";
            } else if (enrolled) {
                accessState = "ENROLLED";
            } else if (c.getCourseType() == CourseType.PAID && latestOrder != null && latestOrder.getStatus() == PaymentOrderStatus.PENDING) {
                accessState = "PAYMENT_PENDING";
            } else if (c.getCourseType() == CourseType.PAID) {
                accessState = "AVAILABLE_PAID";
            } else {
                accessState = "AVAILABLE_FREE";
            }

            long orig = c.getOriginalPricePaise() != null ? c.getOriginalPricePaise() : 0L;
            long disc = c.getDiscountedPricePaise() != null ? c.getDiscountedPricePaise() : 0L;
            long effective = RazorpayPaymentService.resolveEffectivePricePaise(c);

            items.add(DashboardDto.CertificateItem.builder()
                    .id(storedCert != null ? storedCert.getCertificateNumber() : ("CX-COURSE-" + c.getId() + "-" + (user != null ? user.getId() : 0)))
                    .courseId(c.getId())
                    .slug(c.getSlug())
                    .category("COURSE")
                    .badgeLabel((c.getCategory() != null ? c.getCategory() : "General") + " Course")
                    .title(c.getTitle())
                    .description(c.getShortDescription() != null && !c.getShortDescription().isBlank()
                            ? c.getShortDescription()
                            : (c.getDescription() != null ? c.getDescription() : ""))
                    .thumbnailUrl(c.getThumbnailUrl())
                    .difficulty(c.getLevel())
                    .durationLabel(c.getDurationLabel())
                    .courseType(c.getCourseType() != null ? c.getCourseType().name() : "FREE")
                    .originalPricePaise(orig)
                    .discountedPricePaise(disc)
                    .effectivePricePaise(effective)
                    .totalModules(totalModules)
                    .accessState(accessState)
                    .certificateNumber(storedCert != null ? storedCert.getCertificateNumber() : null)
                    .currentCount(completedCount)
                    .targetCount(effectiveTotal)
                    .unlocked(unlocked)
                    .unlockedDate(storedCert != null ? storedCert.getIssuedDate() : null)
                    .build());
        }
        return items;
    }

    // =====================================================
    // SHARED RESPONSE BUILDER
    // =====================================================

    public CourseDto.CourseResponse buildCourseResponse(Course course, User viewer, boolean includeHierarchy, boolean hasFullAccess) {
        return buildCourseResponse(course, viewer, includeHierarchy, hasFullAccess, false);
    }

    public CourseDto.CourseResponse buildCourseResponse(
            Course course,
            User viewer,
            boolean includeHierarchy,
            boolean hasFullAccess,
            boolean adminBuilderView
    ) {
        boolean isAdmin = viewer != null && viewer.getUserRole() == UserRole.ADMIN;
        CourseEnrollment enr = (viewer != null)
                ? enrollmentRepository.findByUserIdAndCourseId(viewer.getId(), course.getId()).orElse(null)
                : null;
        StoredCertificate cert = (viewer != null)
                ? storedCertificateRepository.findByUserIdAndCourseId(viewer.getId(), course.getId()).orElse(null)
                : null;
        boolean completed = cert != null || (enr != null && enr.isCompleted());
        if (!adminBuilderView && viewer != null && !isAdmin && completed && enr != null && enr.getCompletedSnapshotJson() != null) {
            CourseDto.CourseResponse snap = parseCourseSnapshot(enr.getCompletedSnapshotJson());
            if (snap != null) {
                snap.setEnrolled(true);
                snap.setCompleted(true);
                snap.setProgressPercent(100);
                snap.setAccessState("COMPLETED");
                if (cert != null) {
                    snap.setCertificateNumber(cert.getCertificateNumber());
                }
                if (!includeHierarchy) {
                    snap.setModules(null);
                    snap.setLessons(null);
                    snap.setCourseQuizzes(null);
                    snap.setCourseAssignments(null);
                }
                return snap;
            }
        }
        return buildCourseResponseLive(course, viewer, includeHierarchy, hasFullAccess, adminBuilderView, false);
    }

    private CourseDto.CourseResponse buildCourseResponseLive(
            Course course,
            User viewer,
            boolean includeHierarchy,
            boolean hasFullAccess,
            boolean adminBuilderView,
            boolean capturingSnapshot
    ) {
        boolean isAdmin = viewer != null && viewer.getUserRole() == UserRole.ADMIN;
        List<CourseModule> modules = moduleRepository.findByCourseIdOrderByModuleOrderAsc(course.getId());

        List<CourseLesson> allLessons = lessonRepository.findByCourseIdOrderByLessonOrderAsc(course.getId());

        List<CourseLesson> reqLessons = allLessons.stream().filter(l -> l.isPublished() && l.isRequired()).toList();
        if (reqLessons.isEmpty()) reqLessons = allLessons.stream().filter(CourseLesson::isPublished).toList();

        CourseEnrollment enr = (viewer != null)
                ? enrollmentRepository.findByUserIdAndCourseId(viewer.getId(), course.getId()).orElse(null)
                : null;
        boolean enrolled = isAdmin || (enr != null && "ACTIVE".equals(enr.getStatus()));
        StoredCertificate cert = (viewer != null)
                ? storedCertificateRepository.findByUserIdAndCourseId(viewer.getId(), course.getId()).orElse(null)
                : null;
        PaymentOrder latestOrder = (viewer != null)
                ? paymentOrderRepository.findTopByUserIdAndCourseIdOrderByCreatedAtDesc(viewer.getId(), course.getId()).orElse(null)
                : null;

        Map<Long, LessonProgress> progressMap = new HashMap<>();
        if (viewer != null) {
            lessonProgressRepository.findByUserIdAndCourseId(viewer.getId(), course.getId())
                    .forEach(lp -> progressMap.put(lp.getLesson().getId(), lp));
        }

        int totalLessonsCount = allLessons.size();
        int completedCount = (int) reqLessons.stream()
                .filter(l -> {
                    LessonProgress lp = progressMap.get(l.getId());
                    return lp != null && lp.isCompleted();
                }).count();
        int progressPct = !reqLessons.isEmpty()
                ? (int) Math.min(100, Math.round((completedCount * 100.0) / reqLessons.size()))
                : 0;

        boolean completed = cert != null || (enr != null && enr.isCompleted());
        String accessState;
        if (completed) {
            accessState = "COMPLETED";
        } else if (enrolled) {
            accessState = "ENROLLED";
        } else if (course.getCourseType() == CourseType.PAID && latestOrder != null && latestOrder.getStatus() == PaymentOrderStatus.PENDING) {
            accessState = "PAYMENT_PENDING";
        } else if (course.getCourseType() == CourseType.PAID) {
            accessState = "AVAILABLE_PAID";
        } else {
            accessState = "AVAILABLE_FREE";
        }

        List<CourseDto.ModuleResponse> moduleResponses = null;
        List<CourseDto.LessonResponse> flatLessonResponses = null;
        List<CourseDto.QuizResponse> courseQuizResponses = null;
        List<CourseDto.AssignmentResponse> courseAssignResponses = null;

        if (includeHierarchy) {
            Set<Long> solvedProblemIds = viewer != null
                    ? new HashSet<>(submissionRepository.findSolvedProblemIdsByUser(viewer.getId(), SubmissionStatus.ACCEPTED))
                    : Set.of();

            boolean revealAllContent = isAdmin || hasFullAccess || enrolled;
            Map<Long, TopicAccessState> topicStates = computeTopicStates(course, viewer, isAdmin, progressMap);

            List<CourseLesson> orderedLessons = new ArrayList<>();
            for (CourseModule mod : modules) {
                if (!isAdmin && !mod.isPublished()) continue;
                lessonRepository.findByModuleIdOrderByLessonOrderAsc(mod.getId()).stream()
                        .filter(l -> isAdmin || l.isPublished())
                        .forEach(orderedLessons::add);
            }
            allLessons.stream()
                    .filter(l -> l.getModule() == null && (isAdmin || l.isPublished()))
                    .forEach(orderedLessons::add);

            flatLessonResponses = orderedLessons.stream()
                    .map(l -> {
                        LessonProgress lp = progressMap.get(l.getId());
                        if (!adminBuilderView && !isAdmin && lp != null && lp.isCompleted() && lp.getCompletedSnapshotJson() != null) {
                            CourseDto.LessonResponse topicSnap = parseLessonSnapshot(lp.getCompletedSnapshotJson());
                            if (topicSnap != null) {
                                topicSnap.setCompleted(true);
                                topicSnap.setVideoCompleted(true);
                                topicSnap.setQuizUnlocked(true);
                                topicSnap.setQuizPassed(true);
                                topicSnap.setLocked(false);
                                return topicSnap;
                            }
                        }
                        TopicAccessState st = topicStates.get(l.getId());
                        boolean unlocked = capturingSnapshot || st == null || st.unlocked();
                        boolean showContent = capturingSnapshot || adminBuilderView || isAdmin || (revealAllContent && unlocked) || (l.isPreview() && unlocked);
                        return mapLessonResponse(l, viewer, isAdmin, showContent, lp, solvedProblemIds, st, adminBuilderView);
                    })
                    .collect(Collectors.toList());

            Map<Long, List<CourseDto.LessonResponse>> lessonsByModuleId = flatLessonResponses.stream()
                    .filter(lr -> lr.getModuleId() != null)
                    .collect(Collectors.groupingBy(CourseDto.LessonResponse::getModuleId));

            moduleResponses = modules.stream()
                    .filter(m -> isAdmin || m.isPublished())
                    .map(m -> {
                        List<CourseDto.LessonResponse> modLessons = lessonsByModuleId.getOrDefault(m.getId(), List.of());
                        boolean modLocked = !modLessons.isEmpty() && modLessons.stream().allMatch(CourseDto.LessonResponse::isLocked);
                        boolean modCompleted = !modLessons.isEmpty() && modLessons.stream().allMatch(CourseDto.LessonResponse::isCompleted);
                        return CourseDto.ModuleResponse.builder()
                                .id(m.getId())
                                .courseId(course.getId())
                                .moduleOrder(m.getModuleOrder())
                                .title(m.getTitle())
                                .description(m.getDescription())
                                .published(m.isPublished())
                                .locked(modLocked)
                                .completed(modCompleted)
                                .lessons(modLessons)
                                .quizzes(quizRepository.findByModuleIdOrderByIdAsc(m.getId()).stream()
                                        .filter(q -> q.getLesson() == null && (isAdmin || (revealAllContent && q.isPublished())))
                                        .map(q -> assessmentService.mapQuiz(q, viewer, isAdmin))
                                        .collect(Collectors.toList()))
                                .assignments(assignmentRepository.findByModuleIdOrderByIdAsc(m.getId()).stream()
                                        .filter(a -> a.getLesson() == null && (isAdmin || (revealAllContent && a.isPublished())))
                                        .map(a -> assessmentService.mapAssignment(a, viewer))
                                        .collect(Collectors.toList()))
                                .build();
                    })
                    .collect(Collectors.toList());

            courseQuizResponses = quizRepository.findByCourseIdOrderByIdAsc(course.getId()).stream()
                    .filter(q -> q.getModule() == null && q.getLesson() == null && (isAdmin || (revealAllContent && q.isPublished())))
                    .map(q -> assessmentService.mapQuiz(q, viewer, isAdmin))
                    .collect(Collectors.toList());

            courseAssignResponses = assignmentRepository.findByCourseIdOrderByIdAsc(course.getId()).stream()
                    .filter(a -> a.getModule() == null && a.getLesson() == null && (isAdmin || (revealAllContent && a.isPublished())))
                    .map(a -> assessmentService.mapAssignment(a, viewer))
                    .collect(Collectors.toList());
        }

        long enrolledCount = enrollmentRepository.countByCourseIdAndStatus(course.getId(), "ACTIVE");
        long orig = course.getOriginalPricePaise() != null ? course.getOriginalPricePaise() : 0L;
        long disc = course.getDiscountedPricePaise() != null ? course.getDiscountedPricePaise() : 0L;
        long effective = RazorpayPaymentService.resolveEffectivePricePaise(course);

        return CourseDto.CourseResponse.builder()
                .id(course.getId())
                .title(course.getTitle())
                .slug(course.getSlug())
                .shortDescription(course.getShortDescription())
                .description(course.getDescription())
                .thumbnailUrl(course.getThumbnailUrl())
                .categoryId(course.getCategoryEntity() != null ? course.getCategoryEntity().getId() : null)
                .category(course.getCategory())
                .level(course.getLevel())
                .courseLanguage(course.getCourseLanguage())
                .durationLabel(course.getDurationLabel())
                .courseType(course.getCourseType() != null ? course.getCourseType() : CourseType.FREE)
                .originalPricePaise(orig)
                .discountedPricePaise(disc)
                .effectivePricePaise(effective)
                .learningObjectives(course.getLearningObjectives())
                .prerequisites(course.getPrerequisites())
                .whatStudentsWillLearn(course.getWhatStudentsWillLearn())
                .status(course.getStatus() != null ? course.getStatus() : (course.isPublished() ? CourseStatus.PUBLISHED : CourseStatus.DRAFT))
                .archived(course.isArchived())
                .published(course.isPublished())
                .instructorName(course.getCreatedBy() != null ? course.getCreatedBy().getName() : "CodeXa Academy")
                .totalModules(modules.size())
                .totalLessons(totalLessonsCount)
                .completedLessons(completedCount)
                .progressPercent(progressPct)
                .enrolled(enr != null && "ACTIVE".equals(enr.getStatus()))
                .accessState(accessState)
                .lastAccessedLessonId(enr != null ? enr.getLastAccessedLessonId() : null)
                .enrolledCount(enrolledCount)
                .completed(completed)
                .completedDate(cert != null ? cert.getIssuedDate() : null)
                .certificateNumber(cert != null ? cert.getCertificateNumber() : null)
                .createdAt(course.getCreatedAt())
                .modules(moduleResponses)
                .lessons(flatLessonResponses)
                .courseQuizzes(courseQuizResponses)
                .courseAssignments(courseAssignResponses)
                .build();
    }

    private record TopicAccessState(
            boolean unlocked,
            boolean hasPrimaryVideo,
            boolean videoCompleted,
            boolean hasQuiz,
            boolean quizUnlocked,
            boolean quizPassed,
            boolean completed
    ) {}

    private Map<Long, TopicAccessState> computeTopicStates(
            Course course,
            User viewer,
            boolean isAdmin,
            Map<Long, LessonProgress> progressMap
    ) {
        Map<Long, TopicAccessState> result = new LinkedHashMap<>();
        List<CourseModule> modules = moduleRepository.findByCourseIdOrderByModuleOrderAsc(course.getId());

        // Check if this course uses structured video/quiz topics; pure legacy text-only courses preserve unrestricted navigation
        boolean enforceSequentialLock = false;
        for (CourseModule mod : modules) {
            if (!mod.isPublished()) continue;
            for (CourseLesson lesson : lessonRepository.findByModuleIdOrderByLessonOrderAsc(mod.getId())) {
                if (!lesson.isPublished()) continue;
                boolean hasVideo = contentBlockRepository.findByLessonIdOrderByBlockOrderAsc(lesson.getId()).stream()
                        .anyMatch(b -> b.getBlockType() == ContentBlockType.VIDEO);
                boolean hasQuiz = quizRepository.findByLessonIdOrderByIdAsc(lesson.getId()).stream()
                        .anyMatch(CourseQuiz::isPublished);
                if (hasVideo || hasQuiz) {
                    enforceSequentialLock = true;
                    break;
                }
            }
            if (enforceSequentialLock) break;
        }

        boolean courseAlreadyCompleted = (viewer != null && !isAdmin) && (
                storedCertificateRepository.findByUserIdAndCourseId(viewer.getId(), course.getId()).isPresent()
                        || enrollmentRepository.findByUserIdAndCourseId(viewer.getId(), course.getId())
                        .map(CourseEnrollment::isCompleted)
                        .orElse(false)
        );
        boolean prevModulesCompleted = true;

        for (CourseModule mod : modules) {
            if (!mod.isPublished()) continue;
            List<CourseLesson> modLessons = lessonRepository.findByModuleIdOrderByLessonOrderAsc(mod.getId());
            boolean prevTopicsInModuleCompleted = true;

            for (CourseLesson lesson : modLessons) {
                if (!lesson.isPublished()) continue;
                List<LessonContentBlock> blocks = contentBlockRepository.findByLessonIdOrderByBlockOrderAsc(lesson.getId());
                boolean hasVideo = blocks.stream().anyMatch(b -> b.getBlockType() == ContentBlockType.VIDEO);

                List<CourseQuiz> topicQuizzes = quizRepository.findByLessonIdOrderByIdAsc(lesson.getId()).stream()
                        .filter(CourseQuiz::isPublished)
                        .toList();
                boolean hasQuiz = !topicQuizzes.isEmpty();

                LessonProgress prog = progressMap.get(lesson.getId());
                int configuredDuration = getConfiguredVideoDuration(blocks);
                boolean liveVideoDone = !hasVideo || isVideoUnlockReady(prog, configuredDuration);
                boolean liveQuizPassed = !hasQuiz || (viewer != null && topicQuizzes.stream()
                        .allMatch(q -> quizAttemptRepository.findByUserIdAndQuizIdOrderByAttemptNumberDesc(viewer.getId(), q.getId())
                                .stream().anyMatch(QuizAttempt::isPassed)));
                boolean topicAlreadyCompleted = prog != null && prog.isCompleted()
                        && (!hasQuiz || prog.getCompletedSnapshotJson() != null || liveQuizPassed);
                boolean videoDone = courseAlreadyCompleted || topicAlreadyCompleted || liveVideoDone;
                boolean quizPassed = courseAlreadyCompleted || topicAlreadyCompleted || liveQuizPassed;

                boolean topicDone = courseAlreadyCompleted || topicAlreadyCompleted || (
                        (hasVideo || hasQuiz)
                                ? (videoDone && quizPassed)
                                : false
                );

                boolean unlocked = courseAlreadyCompleted || topicAlreadyCompleted
                        || !enforceSequentialLock || (prevModulesCompleted && prevTopicsInModuleCompleted);
                boolean quizUnlocked = courseAlreadyCompleted || topicAlreadyCompleted || (unlocked && videoDone);

                result.put(lesson.getId(), new TopicAccessState(
                        unlocked, hasVideo, videoDone, hasQuiz, quizUnlocked, quizPassed, topicDone
                ));

                if (lesson.isPublished()) {
                    prevTopicsInModuleCompleted = prevTopicsInModuleCompleted && topicDone;
                }
            }
            if (mod.isPublished()) {
                prevModulesCompleted = prevModulesCompleted && prevTopicsInModuleCompleted;
            }
        }
        return result;
    }

    private CourseDto.LessonResponse mapLessonResponse(
            CourseLesson lesson,
            User viewer,
            boolean isAdmin,
            boolean revealContent,
            LessonProgress prog,
            Set<Long> solvedProblemIds,
            TopicAccessState topicState
    ) {
        return mapLessonResponse(lesson, viewer, isAdmin, revealContent, prog, solvedProblemIds, topicState, false);
    }

    private CourseDto.LessonResponse mapLessonResponse(
            CourseLesson lesson,
            User viewer,
            boolean isAdmin,
            boolean revealContent,
            LessonProgress prog,
            Set<Long> solvedProblemIds,
            TopicAccessState topicState,
            boolean adminBuilderView
    ) {
        List<CourseDto.ContentBlockResponse> blocks = null;
        List<CourseDto.ResourceResponse> resources = null;
        List<CourseDto.LessonProblemResponse> problems = null;
        List<CourseDto.QuizResponse> quizzes = null;
        List<CourseDto.AssignmentResponse> assignments = null;

        Map<Long, Integer> displayNumMap = revealContent ? problemService.getDisplayNumberMap() : Map.of();
        List<LessonContentBlock> rawBlocks = contentBlockRepository.findByLessonIdOrderByBlockOrderAsc(lesson.getId());
        boolean hasPrimaryVideo = topicState != null
                ? topicState.hasPrimaryVideo()
                : rawBlocks.stream().anyMatch(b -> b.getBlockType() == ContentBlockType.VIDEO);
        List<CourseQuiz> rawQuizzes = quizRepository.findByLessonIdOrderByIdAsc(lesson.getId()).stream()
                .filter(q -> isAdmin || q.isPublished())
                .toList();
        boolean hasQuiz = topicState != null ? topicState.hasQuiz() : !rawQuizzes.isEmpty();
        boolean quizUnlocked = topicState != null
                ? topicState.quizUnlocked()
                : (!hasPrimaryVideo || isVideoUnlockReady(prog, getConfiguredVideoDuration(rawBlocks)));
        boolean quizPassed = topicState != null && topicState.quizPassed();
        boolean lessonCompleted = topicState != null ? topicState.completed() : (prog != null && prog.isCompleted());

        if (revealContent) {
            blocks = rawBlocks.stream().map(b -> {
                CourseResource res = b.getResourceId() != null ? resourceRepository.findById(b.getResourceId()).orElse(null) : null;
                Problem prob = b.getProblemId() != null ? problemRepository.findById(b.getProblemId()).orElse(null) : null;
                String videoAccessUrl = null;
                if (b.getBlockType() == ContentBlockType.VIDEO) {
                    if (res != null) {
                        videoAccessUrl = "/api/media/resources/" + res.getId();
                    } else if (b.getVideoUrl() != null && !b.getVideoUrl().isBlank()) {
                        videoAccessUrl = b.getVideoUrl();
                    }
                }
                return CourseDto.ContentBlockResponse.builder()
                        .id(b.getId())
                        .blockOrder(b.getBlockOrder())
                        .blockType(b.getBlockType())
                        .title(b.getTitle())
                        .contentText(b.getContentText())
                        .codeSnippet(b.getCodeSnippet())
                        .codeLanguage(b.getCodeLanguage())
                        .codeExplanation(b.getCodeExplanation())
                        .expectedOutput(b.getExpectedOutput())
                        .videoUrl(videoAccessUrl)
                        .videoDurationSeconds(b.getVideoDurationSeconds())
                        .videoThumbnailUrl(b.getVideoThumbnailUrl())
                        .subtitlesUrl(b.getSubtitlesUrl())
                        .resourceId(b.getResourceId())
                        .problemId(b.getProblemId())
                        .problemTitle(prob != null ? prob.getTitle() : null)
                        .problemDifficulty(prob != null && prob.getDifficulty() != null ? prob.getDifficulty().name() : null)
                        .problemSolved(prob != null ? solvedProblemIds.contains(prob.getId()) : null)
                        .resourceFileName(res != null ? res.getFileName() : null)
                        .resourceSizeBytes(res != null ? res.getFileSizeBytes() : null)
                        .resourceDownloadable(res != null ? res.isDownloadable() : null)
                        .build();
            }).collect(Collectors.toList());

            resources = resourceRepository.findByLessonIdOrderByCreatedAtAsc(lesson.getId()).stream()
                    .map(r -> CourseDto.ResourceResponse.builder()
                            .id(r.getId())
                            .courseId(r.getCourse().getId())
                            .lessonId(lesson.getId())
                            .title(r.getTitle())
                            .description(r.getDescription())
                            .resourceType(r.getResourceType())
                            .fileName(r.getFileName())
                            .mimeType(r.getMimeType())
                            .fileSizeBytes(r.getFileSizeBytes())
                            .downloadable(r.isDownloadable())
                            .accessUrl("/api/media/resources/" + r.getId())
                            .createdAt(r.getCreatedAt())
                            .build())
                    .collect(Collectors.toList());

            problems = lessonProblemRepository.findByLessonIdOrderByDisplayOrderAsc(lesson.getId()).stream()
                    .map(lp -> CourseDto.LessonProblemResponse.builder()
                            .id(lp.getId())
                            .problemId(lp.getProblem().getId())
                            .displayNumber(displayNumMap.getOrDefault(lp.getProblem().getId(), lp.getProblem().getId().intValue()))
                            .problemTitle(lp.getProblem().getTitle())
                            .difficulty(lp.getProblem().getDifficulty().name())
                            .topic(lp.getProblem().getTopic())
                            .displayOrder(lp.getDisplayOrder())
                            .requiredForCompletion(lp.isRequiredForCompletion())
                            .solvedByUser(solvedProblemIds.contains(lp.getProblem().getId()))
                            .build())
                    .collect(Collectors.toList());

            if (adminBuilderView || quizUnlocked) {
                quizzes = rawQuizzes.stream()
                        .map(q -> assessmentService.mapQuiz(q, viewer, isAdmin))
                        .collect(Collectors.toList());
            } else {
                quizzes = List.of();
            }

            assignments = assignmentRepository.findByLessonIdOrderByIdAsc(lesson.getId()).stream()
                    .filter(a -> isAdmin || a.isPublished())
                    .map(a -> assessmentService.mapAssignment(a, viewer))
                    .collect(Collectors.toList());
        }

        return CourseDto.LessonResponse.builder()
                .id(lesson.getId())
                .moduleId(lesson.getModule() != null ? lesson.getModule().getId() : null)
                .lessonOrder(lesson.getLessonOrder())
                .title(lesson.getTitle())
                .shortDescription(lesson.getShortDescription())
                .content(revealContent ? lesson.getContent() : null)
                .durationMinutes(lesson.getDurationMinutes())
                .isPreview(lesson.isPreview())
                .isRequired(lesson.isRequired())
                .published(lesson.isPublished())
                .completed(lessonCompleted)
                .lastVideoPositionSeconds(prog != null ? prog.getLastVideoPositionSeconds() : 0)
                .watchedSeconds(prog != null ? prog.getWatchedSeconds() : 0)
                .videoDurationSeconds(prog != null ? prog.getVideoDurationSeconds() : 0)
                .videoCompleted(topicState != null
                        ? topicState.videoCompleted()
                        : isVideoUnlockReady(prog, getConfiguredVideoDuration(rawBlocks)))
                .hasPrimaryVideo(hasPrimaryVideo)
                .hasQuiz(hasQuiz)
                .quizUnlocked(quizUnlocked)
                .quizPassed(quizPassed)
                .locked(topicState != null ? !topicState.unlocked() : !revealContent)
                .contentBlocks(blocks)
                .resources(resources)
                .problems(problems)
                .quizzes(quizzes)
                .assignments(assignments)
                .build();
    }

    private boolean isVideoUnlockReady(LessonProgress progress, int configuredDurationSeconds) {
        if (progress == null) {
            return false;
        }
        int durationSeconds = progress.getVideoDurationSeconds() > 0
                ? progress.getVideoDurationSeconds()
                : configuredDurationSeconds;
        return progress.hasReachedVideoUnlockPoint(durationSeconds);
    }

    private int getConfiguredVideoDuration(Long lessonId) {
        return getConfiguredVideoDuration(contentBlockRepository.findByLessonIdOrderByBlockOrderAsc(lessonId));
    }

    private int getConfiguredVideoDuration(List<LessonContentBlock> blocks) {
        return blocks.stream()
                .filter(block -> block.getBlockType() == ContentBlockType.VIDEO)
                .map(LessonContentBlock::getVideoDurationSeconds)
                .filter(Objects::nonNull)
                .mapToInt(Integer::intValue)
                .max()
                .orElse(0);
    }

    private CourseEnrollment requireOrCreateFreeEnrollment(Course course, User user) {
        Optional<CourseEnrollment> existing = enrollmentRepository.findByUserIdAndCourseId(user.getId(), course.getId());
        if (existing.isPresent()) {
            CourseEnrollment enr = existing.get();
            if (!"ACTIVE".equals(enr.getStatus())) {
                throw new SecurityException("Enrollment is not active.");
            }
            return enr;
        }
        if (course.getCourseType() == CourseType.FREE && course.isPublished() && !course.isArchived()) {
            return enrollmentRepository.save(CourseEnrollment.builder()
                    .user(user)
                    .course(course)
                    .enrollmentType("FREE")
                    .status("ACTIVE")
                    .progressPercent(0)
                    .completed(false)
                    .build());
        }
        throw new SecurityException("You must purchase or enroll in this course first.");
    }

    @Transactional
    public void preserveCompletedSnapshotsForCourse(Long courseId) {
        if (courseId == null) return;
        Course course = courseRepository.findById(courseId).orElse(null);
        if (course == null || !course.isPublished()) return;

        for (LessonProgress lp : lessonProgressRepository.findByCourseIdAndCompletedTrue(courseId)) {
            if (lp.getCompletedSnapshotJson() == null || lp.getCompletedSnapshotJson().isBlank()) {
                captureTopicSnapshotIfNeeded(lp.getLesson(), lp.getUser(), lp);
                lessonProgressRepository.save(lp);
            }
        }
        for (CourseEnrollment enr : enrollmentRepository.findByCourseIdAndCompletedTrue(courseId)) {
            if (enr.getCompletedSnapshotJson() == null || enr.getCompletedSnapshotJson().isBlank()) {
                captureCourseSnapshotIfNeeded(enr, enr.getUser(), course);
                enrollmentRepository.save(enr);
            }
        }
    }

    @Transactional
    public void preserveCompletedSnapshotsForModule(Long moduleId) {
        if (moduleId == null) return;
        moduleRepository.findById(moduleId)
                .ifPresent(m -> preserveCompletedSnapshotsForCourse(m.getCourse().getId()));
    }

    @Transactional
    public void preserveCompletedSnapshotsForLesson(Long lessonId) {
        if (lessonId == null) return;
        lessonRepository.findById(lessonId)
                .ifPresent(l -> preserveCompletedSnapshotsForCourse(l.getCourse().getId()));
    }

    @Transactional
    public void preserveCompletedSnapshotsForQuiz(Long quizId) {
        if (quizId == null) return;
        quizRepository.findById(quizId)
                .ifPresent(q -> preserveCompletedSnapshotsForCourse(q.getCourse().getId()));
    }

    private void captureTopicSnapshotIfNeeded(CourseLesson lesson, User user, LessonProgress progress) {
        if (lesson == null || user == null || progress == null || !progress.isCompleted()) {
            return;
        }
        if (progress.getCompletedSnapshotJson() != null && !progress.getCompletedSnapshotJson().isBlank()) {
            return;
        }
        try {
            List<LessonContentBlock> rawBlocks = contentBlockRepository.findByLessonIdOrderByBlockOrderAsc(lesson.getId());
            boolean hasPrimaryVideo = rawBlocks.stream().anyMatch(b -> b.getBlockType() == ContentBlockType.VIDEO);
            boolean hasQuiz = quizRepository.findByLessonIdOrderByIdAsc(lesson.getId()).stream()
                    .anyMatch(CourseQuiz::isPublished);
            Set<Long> solvedProblemIds = new HashSet<>(
                    submissionRepository.findSolvedProblemIdsByUser(user.getId(), SubmissionStatus.ACCEPTED));
            TopicAccessState completedState = new TopicAccessState(
                    true, hasPrimaryVideo, true, hasQuiz, true, true, true
            );
            CourseDto.LessonResponse snap = mapLessonResponse(
                    lesson, user, false, true, progress, solvedProblemIds, completedState, false
            );
            snap.setCompleted(true);
            snap.setVideoCompleted(true);
            snap.setQuizUnlocked(true);
            snap.setQuizPassed(true);
            snap.setLocked(false);
            progress.setCompletedSnapshotJson(objectMapper.writeValueAsString(snap));
        } catch (Exception e) {
            log.warn("Failed to capture topic completion snapshot for lesson {}", lesson.getId(), e);
        }
    }

    private void captureCourseSnapshotIfNeeded(CourseEnrollment enrollment, User user, Course course) {
        if (enrollment == null || user == null || course == null || !enrollment.isCompleted()) {
            return;
        }
        if (enrollment.getCompletedSnapshotJson() != null && !enrollment.getCompletedSnapshotJson().isBlank()) {
            return;
        }
        try {
            CourseDto.CourseResponse snap = buildCourseResponseLive(course, user, true, true, false, true);
            snap.setEnrolled(true);
            snap.setCompleted(true);
            snap.setProgressPercent(100);
            snap.setAccessState("COMPLETED");
            enrollment.setCompletedSnapshotJson(objectMapper.writeValueAsString(snap));
        } catch (Exception e) {
            log.warn("Failed to capture course completion snapshot for course {}", course.getId(), e);
        }
    }

    private CourseDto.CourseResponse parseCourseSnapshot(String json) {
        if (json == null || json.isBlank()) return null;
        try {
            return objectMapper.readValue(json, CourseDto.CourseResponse.class);
        } catch (Exception e) {
            log.warn("Failed to parse course completion snapshot", e);
            return null;
        }
    }

    private CourseDto.LessonResponse parseLessonSnapshot(String json) {
        if (json == null || json.isBlank()) return null;
        try {
            return objectMapper.readValue(json, CourseDto.LessonResponse.class);
        } catch (Exception e) {
            log.warn("Failed to parse lesson completion snapshot", e);
            return null;
        }
    }

    private CourseDto.LessonResponse findLessonInCourseResponse(CourseDto.CourseResponse courseResponse, Long lessonId) {
        if (courseResponse == null || lessonId == null) return null;
        if (courseResponse.getLessons() != null) {
            for (CourseDto.LessonResponse lr : courseResponse.getLessons()) {
                if (lessonId.equals(lr.getId())) return lr;
            }
        }
        if (courseResponse.getModules() != null) {
            for (CourseDto.ModuleResponse mr : courseResponse.getModules()) {
                if (mr.getLessons() != null) {
                    for (CourseDto.LessonResponse lr : mr.getLessons()) {
                        if (lessonId.equals(lr.getId())) return lr;
                    }
                }
            }
        }
        return null;
    }
}
