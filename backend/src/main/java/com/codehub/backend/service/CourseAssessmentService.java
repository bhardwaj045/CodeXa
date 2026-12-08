package com.codehub.backend.service;

import com.codehub.backend.dto.CourseDto;
import com.codehub.backend.model.*;
import com.codehub.backend.repository.*;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class CourseAssessmentService {

    private final CourseRepository courseRepository;
    private final CourseModuleRepository moduleRepository;
    private final CourseLessonRepository lessonRepository;
    private final CourseQuizRepository quizRepository;
    private final QuizQuestionRepository questionRepository;
    private final QuizAttemptRepository attemptRepository;
    private final QuizResponseRepository responseRepository;
    private final CourseAssignmentRepository assignmentRepository;
    private final AssignmentSubmissionRepository assignmentSubmissionRepository;
    private final CourseEnrollmentRepository enrollmentRepository;
    private final LessonContentBlockRepository contentBlockRepository;
    private final LessonProgressRepository lessonProgressRepository;
    private final CourseActivityLogRepository activityLogRepository;
    private final CourseStorageService storageService;

    private final ObjectMapper objectMapper = JsonMapper.builder().build();

    // =====================================================
    // ADMIN QUIZ MANAGEMENT
    // =====================================================

    @Transactional
    public CourseDto.QuizResponse createOrUpdateQuiz(Long courseId, Long quizId, CourseDto.QuizRequest req) {
        if (req.getTitle() == null || req.getTitle().isBlank()) {
            throw new IllegalArgumentException("Quiz title is required.");
        }

        CourseQuiz quiz;
        if (quizId != null) {
            quiz = quizRepository.findById(quizId).orElseThrow(() -> new RuntimeException("Quiz not found."));
        } else if (req.getLessonId() != null) {
            // Enforce one individual quiz per topic: update existing topic quiz if already created
            List<CourseQuiz> existingTopicQuizzes = quizRepository.findByLessonIdOrderByIdAsc(req.getLessonId());
            quiz = existingTopicQuizzes.isEmpty() ? new CourseQuiz() : existingTopicQuizzes.get(0);
        } else {
            quiz = new CourseQuiz();
        }

        Course course = (courseId != null)
                ? courseRepository.findById(courseId).orElseThrow(() -> new RuntimeException("Course not found."))
                : quiz.getCourse();
        if (course == null) {
            throw new RuntimeException("Course not found.");
        }

        CourseLesson lesson = req.getLessonId() != null ? lessonRepository.findById(req.getLessonId()).orElse(null) : null;
        CourseModule module = req.getModuleId() != null
                ? moduleRepository.findById(req.getModuleId()).orElse(null)
                : (lesson != null ? lesson.getModule() : null);

        quiz.setCourse(course);
        quiz.setModule(module);
        quiz.setLesson(lesson);
        quiz.setTitle(req.getTitle().trim());
        quiz.setDescription(req.getDescription());
        quiz.setPassingPercentage(req.getPassingPercentage() != null ? Math.max(0, Math.min(100, req.getPassingPercentage())) : 60);
        quiz.setTimeLimitMinutes(req.getTimeLimitMinutes() != null ? Math.max(0, req.getTimeLimitMinutes()) : 0);
        quiz.setMaxAttempts(req.getMaxAttempts() != null ? Math.max(0, req.getMaxAttempts()) : 0);
        quiz.setRequiredForCompletion(req.getRequiredForCompletion() != null ? req.getRequiredForCompletion() : (lesson != null));
        quiz.setPublished(req.getPublished() == null || req.getPublished());

        List<QuizQuestion> currentQuestions = quiz.getId() == null
                ? List.of()
                : questionRepository.findByQuizIdOrderByQuestionOrderAsc(quiz.getId());
        boolean questionsChanged = req.getQuestions() != null
                && hasQuestionChanges(currentQuestions, req.getQuestions());

        if (questionsChanged) {
            if (quiz.getId() != null) {
                clearQuizAttempts(quiz.getId());
            }
            quiz.getQuestions().clear();
            int order = 1;
            for (CourseDto.QuizQuestionRequest qr : req.getQuestions()) {
                if (qr.getQuestionText() == null || qr.getQuestionText().isBlank()) continue;
                List<String> opts = qr.getOptions() != null ? qr.getOptions() : List.of();
                long nonEmptyOpts = opts.stream().filter(o -> o != null && !o.isBlank()).count();
                if (nonEmptyOpts < 2) {
                    throw new IllegalArgumentException("Question " + order + " must have at least 2 non-empty options.");
                }
                if (qr.getCorrectOptionIndex() < 0 || qr.getCorrectOptionIndex() >= opts.size()) {
                    throw new IllegalArgumentException("Question " + order + " has an invalid correct answer selection.");
                }
                String optionsJson;
                try {
                    optionsJson = objectMapper.writeValueAsString(opts);
                } catch (Exception e) {
                    optionsJson = "[]";
                }
                quiz.getQuestions().add(QuizQuestion.builder()
                        .quiz(quiz)
                        .questionOrder(qr.getQuestionOrder() != null ? qr.getQuestionOrder() : order)
                        .questionText(qr.getQuestionText().trim())
                        .optionsJson(optionsJson)
                        .correctOptionIndex(qr.getCorrectOptionIndex())
                        .explanation(qr.getExplanation())
                        .marks(qr.getMarks() != null && qr.getMarks() > 0 ? qr.getMarks() : 1)
                        .build());
                order++;
            }
        }

        CourseQuiz saved = quizRepository.save(quiz);
        return mapQuiz(saved, null, true);
    }

    @Transactional
    public void deleteQuiz(Long quizId) {
        if (!quizRepository.existsById(quizId)) {
            throw new RuntimeException("Quiz not found.");
        }
        clearQuizAttempts(quizId);
        quizRepository.deleteById(quizId);
    }

    private void clearQuizAttempts(Long quizId) {
        responseRepository.deleteForQuizId(quizId);
        attemptRepository.deleteForQuizId(quizId);
    }

    private boolean hasQuestionChanges(
            List<QuizQuestion> existingQuestions,
            List<CourseDto.QuizQuestionRequest> requestedQuestions
    ) {
        List<CourseDto.QuizQuestionRequest> validRequests = requestedQuestions.stream()
                .filter(question -> question.getQuestionText() != null && !question.getQuestionText().isBlank())
                .toList();
        if (existingQuestions.size() != validRequests.size()) {
            return true;
        }

        for (int i = 0; i < validRequests.size(); i++) {
            QuizQuestion existing = existingQuestions.get(i);
            CourseDto.QuizQuestionRequest requested = validRequests.get(i);
            List<String> options = requested.getOptions() != null ? requested.getOptions() : List.of();
            int questionOrder = requested.getQuestionOrder() != null ? requested.getQuestionOrder() : i + 1;
            int marks = requested.getMarks() != null && requested.getMarks() > 0 ? requested.getMarks() : 1;

            if (!Objects.equals(existing.getId(), requested.getId())
                    || !Objects.equals(existing.getQuestionText(), requested.getQuestionText().trim())
                    || !parseOptions(existing.getOptionsJson()).equals(options)
                    || existing.getCorrectOptionIndex() != requested.getCorrectOptionIndex()
                    || !Objects.equals(existing.getExplanation(), requested.getExplanation())
                    || existing.getMarks() != marks
                    || existing.getQuestionOrder() != questionOrder) {
                return true;
            }
        }
        return false;
    }

    // =====================================================
    // STUDENT QUIZ ATTEMPT (BACKEND AUTO-GRADING ONLY)
    // =====================================================

    @Transactional
    public CourseDto.QuizAttemptResultResponse submitQuizAttempt(Long quizId, CourseDto.QuizAttemptRequest req, User user) {
        if (user == null) {
            throw new IllegalArgumentException("Please sign in to attempt quizzes.");
        }
        CourseQuiz quiz = quizRepository.findById(quizId)
                .orElseThrow(() -> new RuntimeException("Quiz not found."));

        if (!quiz.isPublished() && user.getUserRole() != UserRole.ADMIN) {
            throw new IllegalArgumentException("This quiz is not published yet.");
        }

        if (user.getUserRole() != UserRole.ADMIN) {
            boolean enrolled = enrollmentRepository.existsByUserIdAndCourseIdAndStatus(user.getId(), quiz.getCourse().getId(), "ACTIVE");
            if (!enrolled) {
                throw new SecurityException("Enroll in the course before attempting this quiz.");
            }
        }
        if (quiz.getLesson() != null) {
            enforceTopicUnlockedForQuiz(quiz.getLesson(), user);
        }

        List<QuizAttempt> priorAttempts = attemptRepository.findByUserIdAndQuizIdOrderByAttemptNumberDesc(user.getId(), quizId);
        long usedAttempts = priorAttempts.size();
        boolean alreadyPassed = priorAttempts.stream().anyMatch(QuizAttempt::isPassed);
        if (alreadyPassed) {
            throw new IllegalArgumentException("This quiz is already passed. No more attempts are required.");
        }
        boolean isTopicQuiz = quiz.getLesson() != null;
        if (!isTopicQuiz && quiz.getMaxAttempts() > 0 && usedAttempts >= quiz.getMaxAttempts()) {
            throw new IllegalArgumentException("Maximum attempt limit (" + quiz.getMaxAttempts() + ") reached for this quiz.");
        }

        // Preserve any questions already answered correctly in prior attempts + latest selection for unanswered ones
        Map<Long, Integer> everCorrectOptionMap = new HashMap<>();
        Map<Long, Integer> latestSelectionMap = new HashMap<>();
        for (int i = priorAttempts.size() - 1; i >= 0; i--) {
            List<QuizResponse> resps = responseRepository.findByAttemptId(priorAttempts.get(i).getId());
            for (QuizResponse r : resps) {
                Long qId = r.getQuestion().getId();
                if (r.getSelectedOptionIndex() >= 0) {
                    latestSelectionMap.put(qId, r.getSelectedOptionIndex());
                }
                if (r.isCorrect()) {
                    everCorrectOptionMap.put(qId, r.getSelectedOptionIndex());
                }
            }
        }

        List<QuizQuestion> questions = questionRepository.findByQuizIdOrderByQuestionOrderAsc(quizId);
        Map<Long, Integer> answersMap = new HashMap<>();
        if (req.getAnswers() != null) {
            for (CourseDto.QuizAnswerItem a : req.getAnswers()) {
                if (a.getQuestionId() != null) {
                    answersMap.put(a.getQuestionId(), a.getSelectedOptionIndex());
                }
            }
        }

        int totalMarks = 0;
        int scoreMarks = 0;
        QuizAttempt attempt = QuizAttempt.builder()
                .quiz(quiz)
                .user(user)
                .attemptNumber((int) usedAttempts + 1)
                .submittedAt(LocalDateTime.now())
                .build();

        List<CourseDto.QuizQuestionFeedback> feedbackList = new ArrayList<>();
        for (QuizQuestion q : questions) {
            int maxM = Math.max(1, q.getMarks());
            totalMarks += maxM;

            int chosen;
            boolean correct;
            String qStatus;
            if (isTopicQuiz && everCorrectOptionMap.containsKey(q.getId())) {
                // Once answered correctly, keep question marked Correct across attempts
                chosen = everCorrectOptionMap.get(q.getId());
                correct = true;
                qStatus = "CORRECT";
            } else {
                Integer submittedChoice = answersMap.get(q.getId());
                if (submittedChoice != null && submittedChoice >= 0) {
                    chosen = submittedChoice;
                } else if (isTopicQuiz && latestSelectionMap.containsKey(q.getId())) {
                    chosen = latestSelectionMap.get(q.getId());
                } else {
                    chosen = -1;
                }
                correct = chosen >= 0 && chosen == q.getCorrectOptionIndex();
                qStatus = chosen < 0 ? "NOT_ATTENDED" : (correct ? "CORRECT" : "WRONG");
            }

            int awarded = correct ? maxM : 0;
            scoreMarks += awarded;

            attempt.getResponses().add(QuizResponse.builder()
                    .attempt(attempt)
                    .question(q)
                    .selectedOptionIndex(chosen)
                    .correct(correct)
                    .marksAwarded(awarded)
                    .build());

            feedbackList.add(CourseDto.QuizQuestionFeedback.builder()
                    .questionId(q.getId())
                    .questionText(q.getQuestionText())
                    .options(parseOptions(q.getOptionsJson()))
                    .selectedOptionIndex(chosen)
                    .correctOptionIndex(correct ? q.getCorrectOptionIndex() : -1)
                    .correct(correct)
                    .status(qStatus)
                    .marksAwarded(awarded)
                    .maxMarks(maxM)
                    .explanation(correct ? q.getExplanation() : null)
                    .build());
        }

        double pct = totalMarks > 0 ? Math.round((scoreMarks * 10000.0) / totalMarks) / 100.0 : 0.0;
        boolean passed = isTopicQuiz
                ? (totalMarks > 0 && scoreMarks == totalMarks)
                : (pct >= quiz.getPassingPercentage());
        attempt.setTotalMarks(totalMarks);
        attempt.setScoreMarks(scoreMarks);
        attempt.setPercentage(pct);
        attempt.setPassed(passed);

        QuizAttempt saved = attemptRepository.save(attempt);
        activityLogRepository.save(CourseActivityLog.builder()
                .user(user)
                .course(quiz.getCourse())
                .lessonId(quiz.getLesson() != null ? quiz.getLesson().getId() : null)
                .actionType("QUIZ_SUBMITTED")
                .details("Quiz \"" + quiz.getTitle() + "\" scored " + scoreMarks + "/" + totalMarks + " (" + pct + "%)")
                .build());

        return CourseDto.QuizAttemptResultResponse.builder()
                .attemptId(saved.getId())
                .quizId(quiz.getId())
                .attemptNumber(saved.getAttemptNumber())
                .scoreMarks(scoreMarks)
                .totalMarks(totalMarks)
                .percentage(pct)
                .passed(passed)
                .submittedAt(saved.getSubmittedAt())
                .questionFeedback(feedbackList)
                .build();
    }

    private void enforceTopicUnlockedForQuiz(CourseLesson lesson, User user) {
        // 1. Ensure prior published modules and topics are completed
        List<CourseModule> modules = moduleRepository.findByCourseIdOrderByModuleOrderAsc(lesson.getCourse().getId());
        for (CourseModule mod : modules) {
            if (!mod.isPublished()) continue;
            List<CourseLesson> topics = lessonRepository.findByModuleIdOrderByLessonOrderAsc(mod.getId());
            for (CourseLesson topic : topics) {
                if (!topic.isPublished()) continue;
                if (topic.getId().equals(lesson.getId())) {
                    // Reached current topic cleanly; verify full video completion before unlock
                    boolean hasVideo = contentBlockRepository.findByLessonIdOrderByBlockOrderAsc(lesson.getId()).stream()
                            .anyMatch(b -> b.getBlockType() == ContentBlockType.VIDEO);
                    if (hasVideo) {
                        LessonProgress lp = lessonProgressRepository.findByUserIdAndLessonId(user.getId(), lesson.getId()).orElse(null);
                        boolean alreadyCompleted = lp != null && (lp.isCompleted() || lp.isVideoCompleted());
                        if (!alreadyCompleted && !isVideoUnlockReady(lesson, lp)) {
                            throw new SecurityException("Complete the topic video before attempting its quiz.");
                        }
                    }
                    return;
                }
                LessonProgress prevProg = lessonProgressRepository.findByUserIdAndLessonId(user.getId(), topic.getId()).orElse(null);
                boolean prevAlreadyCompleted = prevProg != null && prevProg.isCompleted();
                if (!prevAlreadyCompleted) {
                    boolean prevHasVideo = contentBlockRepository.findByLessonIdOrderByBlockOrderAsc(topic.getId()).stream()
                            .anyMatch(b -> b.getBlockType() == ContentBlockType.VIDEO);
                    List<CourseQuiz> prevQuizzes = quizRepository.findByLessonIdOrderByIdAsc(topic.getId()).stream()
                            .filter(CourseQuiz::isPublished)
                            .toList();
                    boolean prevVideoDone = !prevHasVideo || isVideoUnlockReady(topic, prevProg);
                    boolean prevQuizDone = prevQuizzes.isEmpty() || prevQuizzes.stream()
                            .allMatch(pq -> attemptRepository.findByUserIdAndQuizIdOrderByAttemptNumberDesc(user.getId(), pq.getId())
                                    .stream().anyMatch(QuizAttempt::isPassed));
                    boolean prevCompleted = (prevHasVideo || !prevQuizzes.isEmpty()) && (prevVideoDone && prevQuizDone);
                    if (!prevCompleted) {
                        throw new SecurityException("Complete the previous topic and module before attempting this quiz.");
                    }
                }
            }
        }
    }

    private boolean isVideoUnlockReady(CourseLesson lesson, LessonProgress progress) {
        if (progress == null) {
            return false;
        }
        int configuredDuration = contentBlockRepository.findByLessonIdOrderByBlockOrderAsc(lesson.getId()).stream()
                .filter(block -> block.getBlockType() == ContentBlockType.VIDEO)
                .map(LessonContentBlock::getVideoDurationSeconds)
                .filter(Objects::nonNull)
                .mapToInt(Integer::intValue)
                .max()
                .orElse(0);
        int durationSeconds = progress.getVideoDurationSeconds() > 0
                ? progress.getVideoDurationSeconds()
                : configuredDuration;
        return progress.hasReachedVideoUnlockPoint(durationSeconds);
    }

    // =====================================================
    // ADMIN & STUDENT ASSIGNMENT MANAGEMENT
    // =====================================================

    @Transactional
    public CourseDto.AssignmentResponse createOrUpdateAssignment(Long courseId, Long assignmentId, CourseDto.AssignmentRequest req) {
        CourseAssignment assign = (assignmentId != null)
                ? assignmentRepository.findById(assignmentId).orElseThrow(() -> new RuntimeException("Assignment not found."))
                : new CourseAssignment();

        Course course = (courseId != null)
                ? courseRepository.findById(courseId).orElseThrow(() -> new RuntimeException("Course not found."))
                : assign.getCourse();
        if (course == null) {
            throw new RuntimeException("Course not found.");
        }

        assign.setCourse(course);
        assign.setModule(req.getModuleId() != null ? moduleRepository.findById(req.getModuleId()).orElse(null) : null);
        assign.setLesson(req.getLessonId() != null ? lessonRepository.findById(req.getLessonId()).orElse(null) : null);
        assign.setTitle(req.getTitle().trim());
        assign.setDescription(req.getDescription());
        assign.setInstructions(req.getInstructions());
        assign.setStarterCode(req.getStarterCode());
        assign.setExpectedOutput(req.getExpectedOutput());
        assign.setSubmissionType(req.getSubmissionType() != null ? req.getSubmissionType() : AssignmentSubmissionType.CODE);
        assign.setMaxMarks(req.getMaxMarks() != null && req.getMaxMarks() > 0 ? req.getMaxMarks() : 100);
        assign.setDueDate(req.getDueDate());
        assign.setEvaluationCriteria(req.getEvaluationCriteria());
        assign.setRequiredForCompletion(Boolean.TRUE.equals(req.getRequiredForCompletion()));
        assign.setPublished(req.getPublished() == null || req.getPublished());

        CourseAssignment saved = assignmentRepository.save(assign);
        return mapAssignment(saved, null);
    }

    @Transactional
    public void deleteAssignment(Long assignmentId) {
        if (!assignmentRepository.existsById(assignmentId)) {
            throw new RuntimeException("Assignment not found.");
        }
        assignmentRepository.deleteById(assignmentId);
    }

    @Transactional
    public CourseDto.AssignmentSubmissionResponse submitAssignment(
            Long assignmentId,
            String submittedCode,
            String programmingLanguage,
            String notes,
            MultipartFile file,
            User user
    ) {
        if (user == null) {
            throw new IllegalArgumentException("Please sign in to submit assignments.");
        }
        CourseAssignment assign = assignmentRepository.findById(assignmentId)
                .orElseThrow(() -> new RuntimeException("Assignment not found."));

        if (user.getUserRole() != UserRole.ADMIN) {
            boolean enrolled = enrollmentRepository.existsByUserIdAndCourseIdAndStatus(user.getId(), assign.getCourse().getId(), "ACTIVE");
            if (!enrolled) {
                throw new SecurityException("Enroll in this course to submit assignments.");
            }
        }

        String fileName = null;
        String filePath = null;
        if (file != null && !file.isEmpty()) {
            CourseStorageService.StoredFileResult stored = storageService.storeFile(file, "assignments");
            fileName = stored.originalFileName();
            filePath = stored.relativePath();
        }

        if ((submittedCode == null || submittedCode.isBlank()) && filePath == null) {
            throw new IllegalArgumentException("Please provide code or attach a submission file.");
        }

        AssignmentSubmission submission = assignmentSubmissionRepository.save(AssignmentSubmission.builder()
                .assignment(assign)
                .user(user)
                .submittedCode(submittedCode)
                .programmingLanguage(programmingLanguage)
                .fileName(fileName)
                .fileStoragePath(filePath)
                .notes(notes)
                .status("SUBMITTED")
                .build());

        activityLogRepository.save(CourseActivityLog.builder()
                .user(user)
                .course(assign.getCourse())
                .lessonId(assign.getLesson() != null ? assign.getLesson().getId() : null)
                .actionType("ASSIGNMENT_SUBMITTED")
                .details("Submitted assignment \"" + assign.getTitle() + "\"")
                .build());

        return mapAssignmentSubmission(submission);
    }

    @Transactional
    public CourseDto.AssignmentSubmissionResponse gradeAssignmentSubmission(Long submissionId, CourseDto.AssignmentGradeRequest req) {
        AssignmentSubmission sub = assignmentSubmissionRepository.findById(submissionId)
                .orElseThrow(() -> new RuntimeException("Assignment submission not found."));

        if (req.getMarksObtained() != null) {
            sub.setMarksObtained(Math.max(0, Math.min(sub.getAssignment().getMaxMarks(), req.getMarksObtained())));
        }
        if (req.getFeedback() != null) {
            sub.setFeedback(req.getFeedback());
        }
        sub.setStatus(req.getStatus() != null && !req.getStatus().isBlank() ? req.getStatus() : "GRADED");
        sub.setGradedAt(LocalDateTime.now());
        return mapAssignmentSubmission(assignmentSubmissionRepository.save(sub));
    }

    @Transactional(readOnly = true)
    public List<CourseDto.AssignmentSubmissionResponse> getSubmissionsForAssignment(Long assignmentId) {
        return assignmentSubmissionRepository.findByAssignmentIdOrderBySubmittedAtDesc(assignmentId).stream()
                .map(this::mapAssignmentSubmission)
                .collect(Collectors.toList());
    }

    // =====================================================
    // MAPPERS
    // =====================================================

    public CourseDto.QuizResponse mapQuiz(CourseQuiz quiz, User viewer, boolean includeAnswers) {
        List<QuizQuestion> questions = questionRepository.findByQuizIdOrderByQuestionOrderAsc(quiz.getId());
        int totalMarks = questions.stream().mapToInt(q -> Math.max(1, q.getMarks())).sum();

        List<QuizAttempt> userAttempts = viewer != null
                ? attemptRepository.findByUserIdAndQuizIdOrderByAttemptNumberDesc(viewer.getId(), quiz.getId())
                : List.of();
        boolean passed = userAttempts.stream().anyMatch(QuizAttempt::isPassed);
        Integer bestScore = userAttempts.stream().map(QuizAttempt::getScoreMarks).max(Integer::compareTo).orElse(null);
        Double bestPct = userAttempts.stream().map(QuizAttempt::getPercentage).max(Double::compareTo).orElse(null);

        List<CourseDto.QuizQuestionResponse> qDtos = questions.stream().map(q -> CourseDto.QuizQuestionResponse.builder()
                .id(q.getId())
                .questionOrder(q.getQuestionOrder())
                .questionText(q.getQuestionText())
                .options(parseOptions(q.getOptionsJson()))
                // STRICT SECURITY: NEVER expose correctOptionIndex or explanation unless Admin!
                .correctOptionIndex(includeAnswers ? q.getCorrectOptionIndex() : null)
                .explanation(includeAnswers ? q.getExplanation() : null)
                .marks(q.getMarks())
                .build()).collect(Collectors.toList());

        boolean isTopicQuiz = quiz.getLesson() != null;
        List<CourseDto.QuizQuestionStatus> statusList = new ArrayList<>();
        if (viewer != null) {
            Map<Long, Integer> everCorrectOpt = new HashMap<>();
            Map<Long, Integer> latestSelOpt = new HashMap<>();
            for (int i = userAttempts.size() - 1; i >= 0; i--) {
                List<QuizResponse> resps = responseRepository.findByAttemptId(userAttempts.get(i).getId());
                for (QuizResponse r : resps) {
                    Long qId = r.getQuestion().getId();
                    if (r.getSelectedOptionIndex() >= 0) {
                        latestSelOpt.put(qId, r.getSelectedOptionIndex());
                    }
                    if (r.isCorrect()) {
                        everCorrectOpt.put(qId, r.getSelectedOptionIndex());
                    }
                }
            }
            for (QuizQuestion q : questions) {
                if (everCorrectOpt.containsKey(q.getId())) {
                    statusList.add(CourseDto.QuizQuestionStatus.builder()
                            .questionId(q.getId())
                            .status("CORRECT")
                            .selectedOptionIndex(everCorrectOpt.get(q.getId()))
                            .explanation(q.getExplanation())
                            .build());
                } else if (latestSelOpt.containsKey(q.getId())) {
                    statusList.add(CourseDto.QuizQuestionStatus.builder()
                            .questionId(q.getId())
                            .status("WRONG")
                            .selectedOptionIndex(latestSelOpt.get(q.getId()))
                            .explanation(null)
                            .build());
                } else {
                    statusList.add(CourseDto.QuizQuestionStatus.builder()
                            .questionId(q.getId())
                            .status("NOT_ATTENDED")
                            .selectedOptionIndex(-1)
                            .explanation(null)
                            .build());
                }
            }
        }

        return CourseDto.QuizResponse.builder()
                .id(quiz.getId())
                .courseId(quiz.getCourse().getId())
                .moduleId(quiz.getModule() != null ? quiz.getModule().getId() : null)
                .lessonId(quiz.getLesson() != null ? quiz.getLesson().getId() : null)
                .title(quiz.getTitle())
                .description(quiz.getDescription())
                .passingPercentage(isTopicQuiz ? 100 : quiz.getPassingPercentage())
                .timeLimitMinutes(isTopicQuiz ? 0 : quiz.getTimeLimitMinutes())
                .maxAttempts(isTopicQuiz ? 0 : quiz.getMaxAttempts())
                .requiredForCompletion(quiz.isRequiredForCompletion())
                .published(quiz.isPublished())
                .totalMarks(totalMarks)
                .attemptsUsed(userAttempts.size())
                .passedByUser(passed)
                .bestScoreMarks(bestScore)
                .bestPercentage(bestPct)
                .questions(qDtos)
                .questionStatuses(statusList)
                .build();
    }

    public CourseDto.AssignmentResponse mapAssignment(CourseAssignment assign, User viewer) {
        CourseDto.AssignmentSubmissionResponse mySub = null;
        if (viewer != null) {
            mySub = assignmentSubmissionRepository.findTopByUserIdAndAssignmentIdOrderBySubmittedAtDesc(viewer.getId(), assign.getId())
                    .map(this::mapAssignmentSubmission)
                    .orElse(null);
        }
        return CourseDto.AssignmentResponse.builder()
                .id(assign.getId())
                .courseId(assign.getCourse().getId())
                .moduleId(assign.getModule() != null ? assign.getModule().getId() : null)
                .lessonId(assign.getLesson() != null ? assign.getLesson().getId() : null)
                .title(assign.getTitle())
                .description(assign.getDescription())
                .instructions(assign.getInstructions())
                .starterCode(assign.getStarterCode())
                .expectedOutput(assign.getExpectedOutput())
                .submissionType(assign.getSubmissionType())
                .maxMarks(assign.getMaxMarks())
                .dueDate(assign.getDueDate())
                .evaluationCriteria(assign.getEvaluationCriteria())
                .requiredForCompletion(assign.isRequiredForCompletion())
                .published(assign.isPublished())
                .mySubmission(mySub)
                .build();
    }

    public CourseDto.AssignmentSubmissionResponse mapAssignmentSubmission(AssignmentSubmission s) {
        return CourseDto.AssignmentSubmissionResponse.builder()
                .id(s.getId())
                .assignmentId(s.getAssignment().getId())
                .assignmentTitle(s.getAssignment().getTitle())
                .userId(s.getUser().getId())
                .userName(s.getUser().getName())
                .userEmail(s.getUser().getEmail())
                .submittedCode(s.getSubmittedCode())
                .programmingLanguage(s.getProgrammingLanguage())
                .fileName(s.getFileName())
                .downloadUrl(s.getFileStoragePath() != null ? "/api/media/assignment-submissions/" + s.getId() : null)
                .notes(s.getNotes())
                .marksObtained(s.getMarksObtained())
                .feedback(s.getFeedback())
                .status(s.getStatus())
                .submittedAt(s.getSubmittedAt())
                .gradedAt(s.getGradedAt())
                .build();
    }

    private List<String> parseOptions(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception e) {
            return List.of();
        }
    }
}
