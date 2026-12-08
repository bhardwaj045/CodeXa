package com.codehub.backend.service;

import com.codehub.backend.dto.AssessmentDto;
import com.codehub.backend.dto.ProctoringDto;
import com.codehub.backend.exception.AssessmentAccessException;
import com.codehub.backend.model.*;
import com.codehub.backend.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AssessmentService {

    private static final Pattern EMAIL_PATTERN =
            Pattern.compile("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,63}$");
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm:ss");
    private static final DateTimeFormatter DATE_TIME_FMT = DateTimeFormatter.ofPattern("MMM dd, yyyy hh:mm a");
    private static final int MAX_RECIPIENTS = 100;
    private static final int MAX_SECTIONS = 20;
    private static final int MAX_QUESTIONS_PER_SECTION = 100;

    private final AssessmentRepository assessmentRepository;
    private final AssessmentAssignmentRepository assignmentRepository;
    private final AssessmentSubmissionRepository submissionRepository;
    private final AssessmentEmailLogRepository emailLogRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final AssessmentEmailService emailService;
    private final AssessmentAiGraderService aiGraderService;
    private final TestCaseRepository testCaseRepository;
    private final ProblemRepository problemRepository;
    private final JudgeEngine judgeEngine;
    private final ProblemService problemService;

    @Value("${app.frontend.base-url:http://localhost:5173}")
    private String frontendBaseUrl;

    private final ObjectMapper objectMapper = JsonMapper.builder()
            .findAndAddModules()
            .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .build();

    @Transactional
    public AssessmentDto.AssessmentResponse create(AssessmentDto.CreateRequest request, User creator) {
        if (creator == null) {
            throw new IllegalArgumentException("Please sign in to create an assessment.");
        }
        String title = requireText(request.getTitle(), "Assessment title is required.");
        if (title.length() > 200) {
            throw new IllegalArgumentException("Assessment title must be 200 characters or fewer.");
        }
        if (request.getDurationMinutes() != null && (request.getDurationMinutes() < 1 || request.getDurationMinutes() > 600)) {
            throw new IllegalArgumentException("Exam duration must be between 1 and 600 minutes.");
        }
        if (request.getMaxStartDelayMinutes() != null && (request.getMaxStartDelayMinutes() < 0 || request.getMaxStartDelayMinutes() > 1440)) {
            throw new IllegalArgumentException("Maximum delay to start exam must be between 0 and 1440 minutes.");
        }
        List<String> recipientEmails = normalizeEmails(request.getRecipientEmails());
        if (recipientEmails.isEmpty()) {
            throw new IllegalArgumentException("Add at least one recipient email.");
        }
        if (recipientEmails.size() > MAX_RECIPIENTS) {
            throw new IllegalArgumentException("An assessment can be assigned to at most 100 recipients.");
        }
        if (request.getSections() == null || request.getSections().isEmpty()) {
            throw new IllegalArgumentException("Add at least one assessment section.");
        }
        if (request.getSections().size() > MAX_SECTIONS) {
            throw new IllegalArgumentException("An assessment can contain at most 20 sections.");
        }

        List<User> recipients = new ArrayList<>();
        for (String email : recipientEmails) {
            User recipient = userRepository.findByEmailIgnoreCase(email)
                    .orElseThrow(() -> new IllegalArgumentException(
                            "No registered user was found for " + email + "."));
            if (recipient.getId().equals(creator.getId())) {
                throw new IllegalArgumentException("You cannot assign an assessment to yourself.");
            }
            recipients.add(recipient);
        }

        int maxWarnings = request.getMaxProctorWarnings() != null && request.getMaxProctorWarnings() > 0
                ? Math.min(20, request.getMaxProctorWarnings())
                : 5;

        List<String> orgList = normalizeOrganizations(request.getOrganizations());
        String orgsCsv = String.join(", ", orgList);
        if (orgsCsv.length() > 500) {
            orgsCsv = orgsCsv.substring(0, 500);
        }

        Assessment assessment = Assessment.builder()
                .creator(creator)
                .title(title)
                .organizations(orgsCsv.isBlank() ? null : orgsCsv)
                .description(request.getDescription() == null ? "" : request.getDescription().trim())
                .startTime(request.getStartTime())
                .durationMinutes(request.getDurationMinutes())
                .maxStartDelayMinutes(request.getMaxStartDelayMinutes())
                .proctored(request.getProctored() == null || request.getProctored())
                .maxProctorWarnings(maxWarnings)
                .build();

        for (int sectionIndex = 0; sectionIndex < request.getSections().size(); sectionIndex++) {
            AssessmentDto.SectionRequest sectionRequest = request.getSections().get(sectionIndex);
            if (sectionRequest.getType() == null) {
                throw new IllegalArgumentException("Choose a type for section " + (sectionIndex + 1) + ".");
            }
            String sectionTitle = requireText(sectionRequest.getTitle(),
                    "Section " + (sectionIndex + 1) + " needs a title.");
            if (sectionTitle.length() > 160) {
                throw new IllegalArgumentException("Section titles must be 160 characters or fewer.");
            }
            if (sectionRequest.getQuestions() == null || sectionRequest.getQuestions().isEmpty()) {
                throw new IllegalArgumentException("Add at least one question to section \"" + sectionTitle + "\".");
            }
            if (sectionRequest.getQuestions().size() > MAX_QUESTIONS_PER_SECTION) {
                throw new IllegalArgumentException("A section can contain at most 100 questions.");
            }

            AssessmentSection section = AssessmentSection.builder()
                    .assessment(assessment)
                    .title(sectionTitle)
                    .type(sectionRequest.getType())
                    .sectionOrder(sectionIndex + 1)
                    .build();
            for (int questionIndex = 0; questionIndex < sectionRequest.getQuestions().size(); questionIndex++) {
                AssessmentDto.QuestionRequest qReq = sectionRequest.getQuestions().get(questionIndex);
                AssessmentQuestion questionEntity = buildQuestion(section, qReq, sectionIndex + 1, questionIndex + 1);
                if (sectionRequest.getType() == AssessmentSectionType.CODING && questionEntity.getProblemId() == null) {
                    String rawPrompt = questionEntity.getPrompt();
                    String problemTitle = Arrays.stream(rawPrompt.split("\n"))
                            .map(String::trim)
                            .filter(s -> !s.isEmpty())
                            .findFirst()
                            .orElse("Assessment Coding Challenge");
                    if (problemTitle.length() > 180) {
                        problemTitle = problemTitle.substring(0, 180);
                    }
                    Difficulty parsedDifficulty = Difficulty.MEDIUM;
                    if (qReq.getDifficulty() != null && !qReq.getDifficulty().isBlank()) {
                        try {
                            parsedDifficulty = Difficulty.valueOf(qReq.getDifficulty().trim().toUpperCase(Locale.ROOT));
                        } catch (IllegalArgumentException ignored) {
                        }
                    }
                    com.codehub.backend.dto.ProblemRequest probReq = new com.codehub.backend.dto.ProblemRequest();
                    probReq.setTitle(problemTitle);
                    probReq.setDescription(rawPrompt);
                    probReq.setDifficulty(parsedDifficulty);
                    probReq.setTopic(qReq.getTopic() != null && !qReq.getTopic().isBlank() ? qReq.getTopic().trim() : "Assessment");
                    probReq.setProblemConstraints(qReq.getProblemConstraints() != null && !qReq.getProblemConstraints().isBlank()
                            ? qReq.getProblemConstraints().trim()
                            : "Standard constraints apply");
                    probReq.setSampleInput(qReq.getSampleInput());
                    probReq.setSampleOutput(qReq.getExpectedOutput());
                    probReq.setStarterCode(qReq.getStarterCode());
                    probReq.setCompanies(String.join(", ", normalizeOrganizations(request.getOrganizations()).stream().limit(7).toList()));

                    var createdProblem = problemService.createProblem(probReq, creator);
                    questionEntity.setProblemId(createdProblem.getId());
                    if ((qReq.getExpectedOutput() != null && !qReq.getExpectedOutput().isBlank())
                            || (qReq.getSampleInput() != null && !qReq.getSampleInput().isBlank())) {
                        problemRepository.findById(createdProblem.getId()).ifPresent(pEntity ->
                                testCaseRepository.save(TestCase.builder()
                                        .problem(pEntity)
                                        .inputData(qReq.getSampleInput() == null ? "" : qReq.getSampleInput())
                                        .expectedOutput(qReq.getExpectedOutput() == null ? "" : qReq.getExpectedOutput())
                                        .isHidden(false)
                                        .testCaseOrder(1)
                                        .build()));
                    }
                }
                section.getQuestions().add(questionEntity);
            }
            assessment.getSections().add(section);
        }

        for (User recipient : recipients) {
            assessment.getAssignments().add(AssessmentAssignment.builder()
                    .assessment(assessment)
                    .recipient(recipient)
                    .build());
        }

        Assessment saved = assessmentRepository.save(assessment);
        if (!orgList.isEmpty()) {
            for (AssessmentSection sec : saved.getSections()) {
                if (sec.getType() == AssessmentSectionType.CODING) {
                    for (AssessmentQuestion q : sec.getQuestions()) {
                        if (q.getProblemId() != null) {
                            problemService.recordAssessmentOrganizationsForProblem(
                                    q.getProblemId(), orgList, saved.getId(), saved.getTitle());
                        }
                    }
                }
            }
        }
        for (User recipient : recipients) {
            if (!recipient.getId().equals(creator.getId())) {
                notificationService.notifyAssessmentAssigned(saved, recipient);
                emailService.sendAssessmentInviteEmail(saved, recipient);
            }
        }
        return mapAssessment(saved, creator, null, null);
    }

    @Transactional(readOnly = true)
    public List<AssessmentDto.AssessmentResponse> listFor(User user) {
        Map<Long, Assessment> accessible = new LinkedHashMap<>();
        assessmentRepository.findByCreatorIdOrderByCreatedAtDesc(user.getId())
                .forEach(assessment -> accessible.put(assessment.getId(), assessment));

        Map<Long, AssessmentAssignment> assignmentsByAssessment = new HashMap<>();
        assignmentRepository.findByRecipientIdOrderByAssessmentCreatedAtDesc(user.getId())
                .forEach(assignment -> {
                    assignmentsByAssessment.put(assignment.getAssessment().getId(), assignment);
                    accessible.putIfAbsent(assignment.getAssessment().getId(), assignment.getAssessment());
                });

        Map<Long, AssessmentSubmission> submissionsByAssessment = accessible.isEmpty()
                ? Map.of()
                : submissionRepository.findByUserIdAndAssessmentIdIn(user.getId(), accessible.keySet())
                .stream()
                .collect(Collectors.toMap(s -> s.getAssessment().getId(), s -> s, (a, b) -> a));

        return accessible.values().stream()
                .map(assessment -> mapAssessment(
                        assessment,
                        user,
                        assignmentsByAssessment.get(assessment.getId()),
                        submissionsByAssessment.get(assessment.getId())))
                .toList();
    }

    @Transactional(readOnly = true)
    public AssessmentDto.AssessmentResponse get(Long assessmentId, User user) {
        Assessment assessment = findAccessible(assessmentId, user);
        AssessmentAssignment assignment = findAssignment(assessment, user);
        AssessmentSubmission submission = submissionRepository.findByAssessmentIdAndUserId(assessmentId, user.getId()).orElse(null);
        return mapAssessment(assessment, user, assignment, submission);
    }

    @Transactional
    public AssessmentDto.AssessmentResponse startAssessment(Long assessmentId, User user) {
        Assessment assessment = findAccessible(assessmentId, user);
        if (assessment.getCreator().getId().equals(user.getId())) {
            throw new IllegalArgumentException("Assessment creators cannot start their own assessment as a student.");
        }
        if (submissionRepository.findByAssessmentIdAndUserId(assessmentId, user.getId()).isPresent()) {
            throw new IllegalArgumentException("You have already submitted this assessment.");
        }
        AssessmentAssignment assignment = findAssignment(assessment, user);
        if (assignment == null) {
            throw new AssessmentAccessException("You are not assigned to this assessment.");
        }

        LocalDateTime now = LocalDateTime.now();
        if (assessment.getStartTime() != null && now.isBefore(assessment.getStartTime())) {
            throw new IllegalStateException("This exam has not started yet. Scheduled start: "
                    + assessment.getStartTime().format(DATE_TIME_FMT) + ".");
        }
        if (assignment.getStartedAt() == null) {
            if (assessment.getStartTime() != null && assessment.getMaxStartDelayMinutes() != null) {
                LocalDateTime latestStart = assessment.getStartTime().plusMinutes(assessment.getMaxStartDelayMinutes());
                if (now.isAfter(latestStart)) {
                    throw new IllegalStateException("Maximum start delay window ("
                            + assessment.getMaxStartDelayMinutes() + " min) has passed. Entry is closed.");
                }
            }
            assignment.setStartedAt(now);
            assignment = assignmentRepository.save(assignment);
        }
        return mapAssessment(assessment, user, assignment, null);
    }

    @Transactional
    public AssessmentDto.ProctorViolationResponse recordProctorViolation(
            Long assessmentId,
            ProctoringDto.ViolationRequest req,
            User user
    ) {
        Assessment assessment = findAccessible(assessmentId, user);
        if (assessment.getCreator().getId().equals(user.getId())) {
            throw new IllegalArgumentException("Creators do not log proctoring violations.");
        }
        AssessmentAssignment assignment = findAssignment(assessment, user);
        if (assignment == null) {
            throw new AssessmentAccessException("You are not assigned to this assessment.");
        }

        List<AssessmentDto.ProctorViolationItem> list = parseProctorLogs(assignment.getProctorLogsJson());
        long nowMs = System.currentTimeMillis();
        AssessmentDto.ProctorViolationItem item = AssessmentDto.ProctorViolationItem.builder()
                .id(nowMs)
                .timestamp(nowMs)
                .time(req != null && req.getTime() != null ? req.getTime() : LocalTime.now().format(TIME_FMT))
                .violationType(req != null && req.getViolationType() != null ? req.getViolationType() : "PROCTOR_VIOLATION")
                .reason(req != null && req.getReason() != null ? req.getReason() : "Proctoring security warning")
                .build();
        list.add(0, item);
        if (list.size() > 30) {
            list = list.subList(0, 30);
        }
        int nextCount = Math.max(assignment.getProctorWarningsCount() + 1, list.size());
        assignment.setProctorWarningsCount(nextCount);
        assignment.setProctorLogsJson(writeJson(list, "Could not save proctor logs."));
        assignmentRepository.save(assignment);

        int maxWarnings = Math.max(1, assessment.getMaxProctorWarnings());
        return AssessmentDto.ProctorViolationResponse.builder()
                .warningsCount(nextCount)
                .maxWarnings(maxWarnings)
                .autoSubmitRequired(nextCount >= maxWarnings)
                .warnings(list)
                .build();
    }

    @Transactional
    public AssessmentDto.SubmissionResponse submit(Long assessmentId, AssessmentDto.SubmitRequest request, User user) {
        Assessment assessment = findAccessible(assessmentId, user);
        if (assessment.getCreator().getId().equals(user.getId())) {
            throw new IllegalArgumentException("Assessment creators cannot submit their own assessment.");
        }
        if (submissionRepository.findByAssessmentIdAndUserId(assessmentId, user.getId()).isPresent()) {
            throw new IllegalArgumentException("You have already submitted this assessment.");
        }

        AssessmentAssignment assignment = findAssignment(assessment, user);
        LocalDateTime now = LocalDateTime.now();
        if (assessment.getStartTime() != null && now.isBefore(assessment.getStartTime())) {
            throw new IllegalStateException("Exam has not started yet.");
        }
        if (assignment != null && assignment.getStartedAt() == null
                && assessment.getStartTime() != null && assessment.getMaxStartDelayMinutes() != null) {
            LocalDateTime latestStart = assessment.getStartTime().plusMinutes(assessment.getMaxStartDelayMinutes());
            if (now.isAfter(latestStart)) {
                throw new IllegalStateException("Maximum delay to start exam has passed.");
            }
        }

        boolean autoSubmitted = Boolean.TRUE.equals(request != null ? request.getAutoSubmitted() : null);
        if (assignment != null && assignment.getStartedAt() != null
                && assessment.getDurationMinutes() != null && assessment.getDurationMinutes() > 0) {
            if (now.isAfter(assignment.getStartedAt().plusMinutes(assessment.getDurationMinutes()))) {
                autoSubmitted = true;
            }
        }

        List<AssessmentQuestion> questions = assessment.getSections().stream()
                .flatMap(section -> section.getQuestions().stream())
                .toList();
        List<AssessmentDto.AnswerRequest> answerRequests =
                request == null || request.getAnswers() == null ? List.of() : request.getAnswers();
        if (!autoSubmitted && answerRequests.size() != questions.size()) {
            throw new IllegalArgumentException("Answer every question before submitting.");
        }

        Map<Long, AssessmentDto.AnswerRequest> answersByQuestion = new HashMap<>();
        for (AssessmentDto.AnswerRequest answer : answerRequests) {
            if (answer.getQuestionId() == null
                    || answersByQuestion.put(answer.getQuestionId(), answer) != null) {
                throw new IllegalArgumentException("Each question must have exactly one answer.");
            }
        }

        List<AssessmentDto.ProctorViolationItem> serverLogs = assignment != null
                ? parseProctorLogs(assignment.getProctorLogsJson())
                : new ArrayList<>();
        List<AssessmentDto.ProctorViolationItem> clientLogs = request != null && request.getProctorWarnings() != null
                ? request.getProctorWarnings()
                : List.of();
        List<AssessmentDto.ProctorViolationItem> mergedLogs = serverLogs.size() >= clientLogs.size()
                ? serverLogs
                : new ArrayList<>(clientLogs.subList(0, Math.min(30, clientLogs.size())));
        int warningsCount = Math.max(
                assignment != null ? assignment.getProctorWarningsCount() : 0,
                Math.max(
                        request != null && request.getProctorWarningsCount() != null ? request.getProctorWarningsCount() : 0,
                        mergedLogs.size()
                )
        );

        AssessmentSubmission submission = AssessmentSubmission.builder()
                .assessment(assessment)
                .user(user)
                .startedAt(assignment != null && assignment.getStartedAt() != null ? assignment.getStartedAt() : now)
                .proctorWarningsCount(warningsCount)
                .proctorLogsJson(mergedLogs.isEmpty() ? null : writeJson(mergedLogs, "Could not save proctor logs."))
                .autoSubmitted(autoSubmitted)
                .build();

        for (AssessmentQuestion question : questions) {
            AssessmentDto.AnswerRequest answer = answersByQuestion.remove(question.getId());
            if (answer == null && !autoSubmitted) {
                throw new IllegalArgumentException("Answer every question before submitting.");
            }
            AssessmentSectionType type = question.getSection().getType();
            int qPoints = Math.max(1, question.getPoints());

            if (type == AssessmentSectionType.QUIZ) {
                List<String> options = parseOptions(question.getOptionsJson());
                List<Integer> selectedIndices;
                Integer selectedIndex = null;
                boolean correct = false;
                String selectedIndicesJson = null;

                if (answer != null) {
                    if (question.isAllowMultipleAnswers()) {
                        selectedIndices = answer.getSelectedOptionIndices() == null
                                ? List.of() : answer.getSelectedOptionIndices();
                        if (!autoSubmitted || !selectedIndices.isEmpty()) {
                            validateSelectedIndices(selectedIndices, options.size());
                            Set<Integer> selectedSet = new HashSet<>(selectedIndices);
                            Set<Integer> correctSet = new HashSet<>(getCorrectOptionIndices(question));
                            correct = selectedSet.equals(correctSet);
                            selectedIndicesJson = writeJson(selectedIndices, "Could not save quiz response.");
                        }
                    } else {
                        selectedIndex = answer.getSelectedOptionIndex();
                        if (selectedIndex == null || selectedIndex < 0 || selectedIndex >= options.size()) {
                            if (!autoSubmitted) {
                                throw new IllegalArgumentException("Choose an option for every quiz question.");
                            }
                            selectedIndex = null;
                        } else {
                            correct = selectedIndex.equals(question.getCorrectOptionIndex());
                        }
                    }
                }

                int awarded = correct ? qPoints : 0;
                submission.setQuizScore(submission.getQuizScore() + awarded);
                submission.setQuizTotalPoints(submission.getQuizTotalPoints() + qPoints);
                submission.setTotalScore(submission.getTotalScore() + awarded);
                submission.setTotalPossiblePoints(submission.getTotalPossiblePoints() + qPoints);

                submission.getAnswers().add(AssessmentAnswer.builder()
                        .submission(submission)
                        .question(question)
                        .selectedOptionIndex(selectedIndex)
                        .selectedOptionIndicesJson(selectedIndicesJson)
                        .correct(correct)
                        .awardedPoints(awarded)
                        .maxPoints(qPoints)
                        .aiVerdict(correct ? "RIGHT" : "WRONG")
                        .gradedByAi(false)
                        .build());
            } else if (type == AssessmentSectionType.LONG_ANSWER || type == AssessmentSectionType.SHORT_ANSWER) {
                String answerText = answer != null && answer.getAnswerText() != null
                        ? answer.getAnswerText().trim()
                        : "";
                if (answerText.isBlank() && !autoSubmitted) {
                    throw new IllegalArgumentException("Answer every question before submitting.");
                }
                AssessmentAiGraderService.AiGradeResult grade = aiGraderService.gradeWrittenAnswer(question, answerText);
                submission.setAiGradedScore(submission.getAiGradedScore() + grade.awardedPoints());
                submission.setAiTotalPoints(submission.getAiTotalPoints() + qPoints);
                submission.setTotalScore(submission.getTotalScore() + grade.awardedPoints());
                submission.setTotalPossiblePoints(submission.getTotalPossiblePoints() + qPoints);

                submission.getAnswers().add(AssessmentAnswer.builder()
                        .submission(submission)
                        .question(question)
                        .answerText(answerText)
                        .correct(grade.correct())
                        .awardedPoints(grade.awardedPoints())
                        .maxPoints(qPoints)
                        .aiVerdict(grade.verdict())
                        .aiFeedback(grade.feedback())
                        .gradedByAi(true)
                        .build());
            } else {
                // CODING section
                String codeText = answer != null && answer.getAnswerText() != null
                        ? answer.getAnswerText().trim()
                        : "";
                if (codeText.isBlank() && !autoSubmitted) {
                    throw new IllegalArgumentException("Answer every question before submitting.");
                }
                AssessmentAiGraderService.AiGradeResult grade = evaluateCodingAnswer(
                        question,
                        codeText,
                        answer != null ? answer.getLanguage() : null
                );
                submission.setTotalScore(submission.getTotalScore() + grade.awardedPoints());
                submission.setTotalPossiblePoints(submission.getTotalPossiblePoints() + qPoints);

                submission.getAnswers().add(AssessmentAnswer.builder()
                        .submission(submission)
                        .question(question)
                        .answerText(codeText)
                        .correct(grade.correct())
                        .awardedPoints(grade.awardedPoints())
                        .maxPoints(qPoints)
                        .aiVerdict(grade.verdict())
                        .aiFeedback(grade.feedback())
                        .gradedByAi(grade.feedback() != null && !grade.feedback().startsWith("Judge result:"))
                        .build());
            }
        }
        if (!answersByQuestion.isEmpty()) {
            throw new IllegalArgumentException("The submission contains a question that does not belong to this assessment.");
        }

        AssessmentSubmission saved = submissionRepository.save(submission);
        emailService.sendAssessmentMarksEmail(saved, assessment, user);
        saved.setEmailResultSent(true);
        saved = submissionRepository.save(saved);
        notificationService.notifyAssessmentGraded(saved, user);

        return toSubmissionResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<AssessmentDto.StudentHistoryItem> getMyHistory(User user) {
        if (user == null) {
            throw new IllegalArgumentException("Please sign in.");
        }
        return submissionRepository.findByUserIdOrderBySubmittedAtDesc(user.getId()).stream()
                .map(submission -> {
                    int total = submission.getTotalPossiblePoints();
                    int score = submission.getTotalScore();
                    int pct = total > 0 ? (int) Math.round((score * 100.0) / total) : 0;
                    return AssessmentDto.StudentHistoryItem.builder()
                            .submissionId(submission.getId())
                            .assessmentId(submission.getAssessment().getId())
                            .assessmentTitle(submission.getAssessment().getTitle())
                            .creatorName(submission.getAssessment().getCreator().getName())
                            .creatorEmail(submission.getAssessment().getCreator().getEmail())
                            .startedAt(submission.getStartedAt())
                            .submittedAt(submission.getSubmittedAt())
                            .quizScore(submission.getQuizScore())
                            .quizTotalPoints(submission.getQuizTotalPoints())
                            .aiGradedScore(submission.getAiGradedScore())
                            .aiTotalPoints(submission.getAiTotalPoints())
                            .totalScore(score)
                            .totalPossiblePoints(total)
                            .percentage(pct)
                            .proctorWarningsCount(submission.getProctorWarningsCount())
                            .proctorWarnings(parseProctorLogs(submission.getProctorLogsJson()))
                            .autoSubmitted(submission.isAutoSubmitted())
                            .emailResultSent(submission.isEmailResultSent())
                            .answers(mapReviewedAnswers(submission))
                            .build();
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AssessmentDto.SubmissionReview> getSubmissions(Long assessmentId, User user) {
        Assessment assessment = assessmentRepository.findById(assessmentId)
                .orElseThrow(() -> new IllegalArgumentException("Assessment not found."));
        if (!assessment.getCreator().getId().equals(user.getId())) {
            throw new AssessmentAccessException("Only the assessment creator can review submissions.");
        }
        return submissionRepository.findByAssessmentIdOrderBySubmittedAtDesc(assessmentId).stream()
                .map(submission -> {
                    int total = submission.getTotalPossiblePoints();
                    int score = submission.getTotalScore();
                    int pct = total > 0 ? (int) Math.round((score * 100.0) / total) : 0;
                    return AssessmentDto.SubmissionReview.builder()
                            .id(submission.getId())
                            .userName(submission.getUser().getName())
                            .userEmail(submission.getUser().getEmail())
                            .startedAt(submission.getStartedAt())
                            .submittedAt(submission.getSubmittedAt())
                            .quizScore(submission.getQuizScore())
                            .quizTotalPoints(submission.getQuizTotalPoints())
                            .aiGradedScore(submission.getAiGradedScore())
                            .aiTotalPoints(submission.getAiTotalPoints())
                            .totalScore(score)
                            .totalPossiblePoints(total)
                            .percentage(pct)
                            .proctorWarningsCount(submission.getProctorWarningsCount())
                            .proctorWarnings(parseProctorLogs(submission.getProctorLogsJson()))
                            .autoSubmitted(submission.isAutoSubmitted())
                            .emailResultSent(submission.isEmailResultSent())
                            .answers(mapReviewedAnswers(submission))
                            .build();
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public AssessmentDto.CreatorAssessmentReport getCreatorReport(Long assessmentId, User user) {
        Assessment assessment = assessmentRepository.findById(assessmentId)
                .orElseThrow(() -> new IllegalArgumentException("Assessment not found."));
        if (!assessment.getCreator().getId().equals(user.getId())) {
            throw new AssessmentAccessException("Only the assessment creator can view this report.");
        }

        List<AssessmentAssignment> assignments = assignmentRepository.findByAssessmentIdOrderByRecipientEmailAsc(assessmentId);
        Map<Long, AssessmentSubmission> subsByUserId = submissionRepository.findByAssessmentIdOrderBySubmittedAtDesc(assessmentId)
                .stream()
                .collect(Collectors.toMap(s -> s.getUser().getId(), s -> s, (a, b) -> a));

        LocalDateTime now = LocalDateTime.now();
        int totalWarnings = 0;
        int submittedCount = 0;
        List<AssessmentDto.RecipientReportItem> studentRows = new ArrayList<>();

        for (AssessmentAssignment a : assignments) {
            User stu = a.getRecipient();
            AssessmentSubmission sub = subsByUserId.get(stu.getId());
            if (sub != null) {
                submittedCount++;
                totalWarnings += sub.getProctorWarningsCount();
                int total = sub.getTotalPossiblePoints();
                int score = sub.getTotalScore();
                int pct = total > 0 ? (int) Math.round((score * 100.0) / total) : 0;
                studentRows.add(AssessmentDto.RecipientReportItem.builder()
                        .userId(stu.getId())
                        .userName(stu.getName())
                        .userEmail(stu.getEmail())
                        .status("SUBMITTED")
                        .startedAt(sub.getStartedAt())
                        .submittedAt(sub.getSubmittedAt())
                        .totalScore(score)
                        .totalPossiblePoints(total)
                        .percentage(pct)
                        .quizScore(sub.getQuizScore())
                        .quizTotalPoints(sub.getQuizTotalPoints())
                        .aiGradedScore(sub.getAiGradedScore())
                        .aiTotalPoints(sub.getAiTotalPoints())
                        .proctorWarningsCount(sub.getProctorWarningsCount())
                        .proctorWarnings(parseProctorLogs(sub.getProctorLogsJson()))
                        .autoSubmitted(sub.isAutoSubmitted())
                        .emailResultSent(sub.isEmailResultSent())
                        .answers(mapReviewedAnswers(sub))
                        .build());
            } else {
                totalWarnings += a.getProctorWarningsCount();
                String status;
                if (a.getStartedAt() != null) {
                    status = "IN_PROGRESS";
                } else if (assessment.getStartTime() != null && assessment.getMaxStartDelayMinutes() != null
                        && now.isAfter(assessment.getStartTime().plusMinutes(assessment.getMaxStartDelayMinutes()))) {
                    status = "MISSED_DELAY";
                } else {
                    status = "NOT_STARTED";
                }
                studentRows.add(AssessmentDto.RecipientReportItem.builder()
                        .userId(stu.getId())
                        .userName(stu.getName())
                        .userEmail(stu.getEmail())
                        .status(status)
                        .startedAt(a.getStartedAt())
                        .proctorWarningsCount(a.getProctorWarningsCount())
                        .proctorWarnings(parseProctorLogs(a.getProctorLogsJson()))
                        .build());
            }
        }

        List<AssessmentDto.EmailDispatchItem> emailItems = emailLogRepository.findByAssessmentIdOrderBySentAtDesc(assessmentId)
                .stream()
                .map(e -> AssessmentDto.EmailDispatchItem.builder()
                        .recipientEmail(e.getRecipientEmail())
                        .emailType(e.getEmailType())
                        .subject(e.getSubject())
                        .examUrl(e.getExamUrl())
                        .deliveredViaSmtp(e.isDeliveredViaSmtp())
                        .sentAt(e.getSentAt())
                        .build())
                .toList();

        return AssessmentDto.CreatorAssessmentReport.builder()
                .assessmentId(assessment.getId())
                .title(assessment.getTitle())
                .startTime(assessment.getStartTime())
                .durationMinutes(assessment.getDurationMinutes())
                .maxStartDelayMinutes(assessment.getMaxStartDelayMinutes())
                .proctored(assessment.isProctored())
                .totalInvited(assignments.size())
                .submittedCount(submittedCount)
                .totalWarnings(totalWarnings)
                .students(studentRows)
                .emailLogs(emailItems)
                .build();
    }

    private AssessmentDto.SubmissionResponse toSubmissionResponse(AssessmentSubmission saved) {
        int total = saved.getTotalPossiblePoints();
        int score = saved.getTotalScore();
        int pct = total > 0 ? (int) Math.round((score * 100.0) / total) : 0;
        return AssessmentDto.SubmissionResponse.builder()
                .id(saved.getId())
                .assessmentId(saved.getAssessment().getId())
                .assessmentTitle(saved.getAssessment().getTitle())
                .quizScore(saved.getQuizScore())
                .quizTotalPoints(saved.getQuizTotalPoints())
                .aiGradedScore(saved.getAiGradedScore())
                .aiTotalPoints(saved.getAiTotalPoints())
                .totalScore(score)
                .totalPossiblePoints(total)
                .percentage(pct)
                .proctorWarningsCount(saved.getProctorWarningsCount())
                .proctorWarnings(parseProctorLogs(saved.getProctorLogsJson()))
                .autoSubmitted(saved.isAutoSubmitted())
                .emailResultSent(saved.isEmailResultSent())
                .startedAt(saved.getStartedAt())
                .submittedAt(saved.getSubmittedAt())
                .answers(mapReviewedAnswers(saved))
                .build();
    }

    private List<AssessmentDto.ReviewedAnswer> mapReviewedAnswers(AssessmentSubmission submission) {
        return submission.getAnswers().stream()
                .map(answer -> AssessmentDto.ReviewedAnswer.builder()
                        .questionId(answer.getQuestion().getId())
                        .sectionType(answer.getQuestion().getSection().getType())
                        .prompt(answer.getQuestion().getPrompt())
                        .options(parseOptions(answer.getQuestion().getOptionsJson()))
                        .answerText(answer.getAnswerText())
                        .expectedAnswer(answer.getQuestion().getExpectedAnswer())
                        .selectedOptionIndex(answer.getSelectedOptionIndex())
                        .selectedOptionIndices(parseSelectedOptionIndices(answer))
                        .correctOptionIndex(answer.getQuestion().getCorrectOptionIndex())
                        .correctOptionIndices(getCorrectOptionIndices(answer.getQuestion()))
                        .correct(answer.isCorrect())
                        .awardedPoints(answer.getAwardedPoints())
                        .maxPoints(answer.getMaxPoints() > 0 ? answer.getMaxPoints() : answer.getQuestion().getPoints())
                        .aiVerdict(answer.getAiVerdict())
                        .aiFeedback(answer.getAiFeedback())
                        .gradedByAi(answer.isGradedByAi())
                        .build())
                .toList();
    }

    private AssessmentAssignment findAssignment(Assessment assessment, User user) {
        if (assessment == null || user == null) return null;
        return assessment.getAssignments().stream()
                .filter(a -> a.getRecipient().getId().equals(user.getId()))
                .findFirst()
                .orElse(null);
    }

    private Assessment findAccessible(Long assessmentId, User user) {
        Assessment assessment = assessmentRepository.findById(assessmentId)
                .orElseThrow(() -> new IllegalArgumentException("Assessment not found."));
        boolean isCreator = assessment.getCreator().getId().equals(user.getId());
        if (!isCreator && !assignmentRepository.existsByAssessmentIdAndRecipientId(assessmentId, user.getId())) {
            throw new AssessmentAccessException("You do not have access to this assessment.");
        }
        return assessment;
    }

    private AssessmentQuestion buildQuestion(AssessmentSection section, AssessmentDto.QuestionRequest request,
                                             int sectionNumber, int questionNumber) {
        String prompt = requireText(request.getPrompt(),
                "Enter the question in section " + sectionNumber + ", question " + questionNumber + ".");
        int points = request.getPoints() == null ? 1 : request.getPoints();
        if (points < 1 || points > 1000) {
            throw new IllegalArgumentException("Question points must be between 1 and 1000.");
        }

        List<String> options = null;
        Integer correctOptionIndex = null;
        List<Integer> correctOptionIndices = List.of();
        if (section.getType() == AssessmentSectionType.QUIZ) {
            options = request.getOptions() == null ? List.of() : request.getOptions().stream()
                    .map(option -> option == null ? "" : option.trim())
                    .toList();
            if (options.size() < 2 || options.stream().anyMatch(String::isBlank)) {
                throw new IllegalArgumentException("Quiz questions need at least two non-empty options.");
            }
            if (Boolean.TRUE.equals(request.getAllowMultipleAnswers())) {
                correctOptionIndices = request.getCorrectOptionIndices() == null
                        ? List.of() : request.getCorrectOptionIndices();
                validateSelectedIndices(correctOptionIndices, options.size());
                correctOptionIndex = null;
            } else {
                correctOptionIndex = request.getCorrectOptionIndex();
                if (correctOptionIndex == null && request.getCorrectOptionIndices() != null
                        && !request.getCorrectOptionIndices().isEmpty()) {
                    correctOptionIndex = request.getCorrectOptionIndices().get(0);
                }
                if (correctOptionIndex == null || correctOptionIndex < 0 || correctOptionIndex >= options.size()) {
                    throw new IllegalArgumentException("Select the correct answer for every quiz question.");
                }
                correctOptionIndices = List.of(correctOptionIndex);
            }
        }

        String optionsJson = options == null ? null : writeJson(options, "Could not save quiz options.");
        String correctOptionIndicesJson = section.getType() == AssessmentSectionType.QUIZ
                ? writeJson(correctOptionIndices, "Could not save correct quiz answers.")
                : null;
        String expectedAnswer = (section.getType() == AssessmentSectionType.LONG_ANSWER
                || section.getType() == AssessmentSectionType.SHORT_ANSWER)
                && request.getExpectedAnswer() != null && !request.getExpectedAnswer().isBlank()
                ? request.getExpectedAnswer().trim()
                : null;

        return AssessmentQuestion.builder()
                .section(section)
                .questionOrder(questionNumber)
                .prompt(prompt)
                .optionsJson(optionsJson)
                .correctOptionIndex(correctOptionIndex)
                .correctOptionIndicesJson(correctOptionIndicesJson)
                .allowMultipleAnswers(section.getType() == AssessmentSectionType.QUIZ
                        && Boolean.TRUE.equals(request.getAllowMultipleAnswers()))
                .starterCode(section.getType() == AssessmentSectionType.CODING ? request.getStarterCode() : null)
                .language(section.getType() == AssessmentSectionType.CODING
                        ? (request.getLanguage() == null || request.getLanguage().isBlank()
                        ? "JAVA" : request.getLanguage().trim())
                        : null)
                .problemId(section.getType() == AssessmentSectionType.CODING ? request.getProblemId() : null)
                .expectedAnswer(expectedAnswer)
                .points(points)
                .build();
    }

    private AssessmentDto.AssessmentResponse mapAssessment(
            Assessment assessment,
            User viewer,
            AssessmentAssignment assignment,
            AssessmentSubmission submission
    ) {
        boolean creator = assessment.getCreator().getId().equals(viewer.getId());
        boolean submitted = submission != null;
        List<String> recipientEmails = creator
                ? assessment.getAssignments().stream()
                .map(a -> a.getRecipient().getEmail())
                .sorted(String.CASE_INSENSITIVE_ORDER)
                .toList()
                : List.of();

        LocalDateTime now = LocalDateTime.now();
        String accessStatus;
        String accessMessage = null;
        Long remainingSeconds = null;

        if (creator) {
            accessStatus = "CREATOR";
        } else if (submitted) {
            accessStatus = "SUBMITTED";
        } else if (assessment.getStartTime() != null && now.isBefore(assessment.getStartTime())) {
            accessStatus = "UPCOMING";
            accessMessage = "Exam starts on " + assessment.getStartTime().format(DATE_TIME_FMT) + ".";
        } else if (assignment != null && assignment.getStartedAt() != null) {
            accessStatus = "STARTED";
            if (assessment.getDurationMinutes() != null && assessment.getDurationMinutes() > 0) {
                long secs = Duration.between(now, assignment.getStartedAt().plusMinutes(assessment.getDurationMinutes())).getSeconds();
                remainingSeconds = Math.max(0L, secs);
            }
        } else if (assessment.getStartTime() != null && assessment.getMaxStartDelayMinutes() != null
                && now.isAfter(assessment.getStartTime().plusMinutes(assessment.getMaxStartDelayMinutes()))) {
            accessStatus = "MISSED_DELAY";
            accessMessage = "Maximum start delay window (" + assessment.getMaxStartDelayMinutes() + " min) expired.";
        } else {
            accessStatus = "OPEN";
            if (assessment.getDurationMinutes() != null && assessment.getDurationMinutes() > 0) {
                remainingSeconds = assessment.getDurationMinutes() * 60L;
            }
        }

        List<AssessmentDto.SectionResponse> sections = assessment.getSections().stream()
                .map(section -> AssessmentDto.SectionResponse.builder()
                        .id(section.getId())
                        .title(section.getTitle())
                        .type(section.getType())
                        .sectionOrder(section.getSectionOrder())
                        .questions(section.getQuestions().stream()
                                .map(question -> AssessmentDto.QuestionResponse.builder()
                                        .id(question.getId())
                                        .prompt(question.getPrompt())
                                        .options(parseOptions(question.getOptionsJson()))
                                        .correctOptionIndex(creator ? question.getCorrectOptionIndex() : null)
                                        .correctOptionIndices(creator ? getCorrectOptionIndices(question) : List.of())
                                        .allowMultipleAnswers(question.isAllowMultipleAnswers())
                                        .starterCode(question.getStarterCode())
                                        .language(question.getLanguage())
                                        .problemId(question.getProblemId())
                                        .expectedAnswer(creator ? question.getExpectedAnswer() : null)
                                        .points(question.getPoints())
                                        .questionOrder(question.getQuestionOrder())
                                        .build())
                                .toList())
                        .build())
                .toList();

        String base = frontendBaseUrl.endsWith("/") ? frontendBaseUrl.substring(0, frontendBaseUrl.length() - 1) : frontendBaseUrl;
        String examLink = base + "/assessments/" + assessment.getId();

        Integer totalScore = submission != null ? submission.getTotalScore() : null;
        Integer totalPossible = submission != null ? submission.getTotalPossiblePoints() : null;
        Integer pct = (totalScore != null && totalPossible != null && totalPossible > 0)
                ? (int) Math.round((totalScore * 100.0) / totalPossible)
                : null;

        int warningsCount = submission != null
                ? submission.getProctorWarningsCount()
                : (assignment != null ? assignment.getProctorWarningsCount() : 0);
        List<AssessmentDto.ProctorViolationItem> warnings = submission != null
                ? parseProctorLogs(submission.getProctorLogsJson())
                : (assignment != null ? parseProctorLogs(assignment.getProctorLogsJson()) : List.of());

        return AssessmentDto.AssessmentResponse.builder()
                .id(assessment.getId())
                .title(assessment.getTitle())
                .organizations(parseOrganizations(assessment.getOrganizations()))
                .description(assessment.getDescription())
                .creatorName(assessment.getCreator().getName())
                .creatorEmail(assessment.getCreator().getEmail())
                .createdAt(assessment.getCreatedAt())
                .startTime(assessment.getStartTime())
                .durationMinutes(assessment.getDurationMinutes())
                .maxStartDelayMinutes(assessment.getMaxStartDelayMinutes())
                .proctored(assessment.isProctored())
                .maxProctorWarnings(assessment.getMaxProctorWarnings())
                .startedAt(assignment != null ? assignment.getStartedAt() : null)
                .remainingSeconds(remainingSeconds)
                .accessStatus(accessStatus)
                .accessMessage(accessMessage)
                .proctorWarningsCount(warningsCount)
                .proctorWarnings(warnings)
                .examLink(examLink)
                .creator(creator)
                .submitted(submitted)
                .totalScore(totalScore)
                .totalPossiblePoints(totalPossible)
                .percentage(pct)
                .recipientEmails(recipientEmails)
                .sections(sections)
                .build();
    }

    private List<String> normalizeOrganizations(List<String> raw) {
        if (raw == null || raw.isEmpty()) {
            return List.of();
        }
        Map<String, String> unique = new LinkedHashMap<>();
        for (String item : raw) {
            if (item == null) continue;
            for (String part : item.split("[,;\n]+")) {
                String clean = part.trim();
                if (!clean.isEmpty()) {
                    unique.putIfAbsent(clean.toLowerCase(Locale.ROOT), clean);
                }
            }
        }
        return new ArrayList<>(unique.values());
    }

    private List<String> parseOrganizations(String csv) {
        if (csv == null || csv.isBlank()) {
            return List.of();
        }
        return normalizeOrganizations(List.of(csv));
    }

    private AssessmentAiGraderService.AiGradeResult evaluateCodingAnswer(
            AssessmentQuestion question, String codeText, String requestedLanguage) {
        if (codeText == null || codeText.isBlank()) {
            return new AssessmentAiGraderService.AiGradeResult(false, 0, "WRONG", "No code submitted.");
        }
        if (question.getProblemId() != null) {
            List<TestCase> cases = testCaseRepository.findByProblemIdOrderByTestCaseOrderAsc(question.getProblemId());
            if (!cases.isEmpty()) {
                ProgrammingLanguage lang = resolveProgrammingLanguage(
                        requestedLanguage != null && !requestedLanguage.isBlank()
                                ? requestedLanguage
                                : question.getLanguage()
                );
                int passed = 0;
                String compileErr = null;
                for (TestCase tc : cases) {
                    JudgeEngine.ExecutionResult exec = judgeEngine.execute(lang, codeText, tc.getInputData());
                    if (exec.getStatus() == ResultStatus.COMPILATION_ERROR) {
                        compileErr = exec.getStderr();
                        break;
                    }
                    if (exec.getStatus() == ResultStatus.PASSED && judgeEngine.compareOutputs(exec.getStdout(), tc.getExpectedOutput())) {
                        passed++;
                    }
                }
                int maxPts = question.getPoints();
                if (compileErr != null) {
                    return new AssessmentAiGraderService.AiGradeResult(false, 0, "WRONG",
                            "Judge result: Compilation error — " + (compileErr.length() > 180 ? compileErr.substring(0, 180) : compileErr));
                }
                if (passed == cases.size()) {
                    return new AssessmentAiGraderService.AiGradeResult(true, maxPts, "RIGHT",
                            "Judge result: Passed all " + passed + "/" + cases.size() + " test cases.");
                }
                if (passed > 0) {
                    int partial = Math.max(1, (int) Math.round((maxPts * (double) passed) / cases.size()));
                    return new AssessmentAiGraderService.AiGradeResult(false, partial, "PARTIAL",
                            "Judge result: Passed " + passed + "/" + cases.size() + " test cases.");
                }
                return new AssessmentAiGraderService.AiGradeResult(false, 0, "WRONG",
                        "Judge result: Passed 0/" + cases.size() + " test cases.");
            }
        }
        return aiGraderService.gradeWrittenAnswer(question, codeText);
    }

    private ProgrammingLanguage resolveProgrammingLanguage(String rawLang) {
        if (rawLang != null) {
            String upper = rawLang.trim().toUpperCase(Locale.ROOT);
            if ("C++".equals(upper) || "CPP".equals(upper)) return ProgrammingLanguage.CPP;
            if ("PYTHON".equals(upper) || "PY".equals(upper)) return ProgrammingLanguage.PYTHON;
            if ("JAVASCRIPT".equals(upper) || "JS".equals(upper)) return ProgrammingLanguage.JAVASCRIPT;
        }
        return ProgrammingLanguage.JAVA;
    }

    private List<Integer> getCorrectOptionIndices(AssessmentQuestion question) {
        if (question.getCorrectOptionIndicesJson() == null || question.getCorrectOptionIndicesJson().isBlank()) {
            return question.getCorrectOptionIndex() == null
                    ? List.of() : List.of(question.getCorrectOptionIndex());
        }
        try {
            return objectMapper.readValue(question.getCorrectOptionIndicesJson(), new TypeReference<>() {});
        } catch (JacksonException ex) {
            throw new IllegalStateException("Could not read saved correct quiz answers.", ex);
        }
    }

    private List<Integer> parseSelectedOptionIndices(AssessmentAnswer answer) {
        if (answer.getSelectedOptionIndicesJson() == null || answer.getSelectedOptionIndicesJson().isBlank()) {
            return answer.getSelectedOptionIndex() == null
                    ? List.of() : List.of(answer.getSelectedOptionIndex());
        }
        try {
            return objectMapper.readValue(answer.getSelectedOptionIndicesJson(), new TypeReference<>() {});
        } catch (JacksonException ex) {
            throw new IllegalStateException("Could not read saved quiz response.", ex);
        }
    }

    private List<AssessmentDto.ProctorViolationItem> parseProctorLogs(String json) {
        if (json == null || json.isBlank()) {
            return new ArrayList<>();
        }
        try {
            return new ArrayList<>(objectMapper.readValue(json, new TypeReference<List<AssessmentDto.ProctorViolationItem>>() {}));
        } catch (JacksonException ex) {
            return new ArrayList<>();
        }
    }

    private void validateSelectedIndices(List<Integer> indices, int optionsCount) {
        if (indices == null || indices.isEmpty()) {
            throw new IllegalArgumentException("Select at least one answer for every quiz question.");
        }
        Set<Integer> uniqueIndices = new HashSet<>();
        for (Integer index : indices) {
            if (index == null || index < 0 || index >= optionsCount || !uniqueIndices.add(index)) {
                throw new IllegalArgumentException("Quiz answers contain an invalid or repeated option.");
            }
        }
    }

    private String writeJson(Object value, String message) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JacksonException ex) {
            throw new IllegalStateException(message, ex);
        }
    }

    private List<String> parseOptions(String optionsJson) {
        if (optionsJson == null || optionsJson.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(optionsJson, new TypeReference<>() {});
        } catch (JacksonException ex) {
            throw new IllegalStateException("Could not read saved quiz options.", ex);
        }
    }

    private List<String> normalizeEmails(List<String> suppliedEmails) {
        if (suppliedEmails == null) {
            return List.of();
        }
        Set<String> normalized = new LinkedHashSet<>();
        for (String suppliedEmail : suppliedEmails) {
            if (suppliedEmail == null || suppliedEmail.isBlank()) {
                continue;
            }
            String email = suppliedEmail.trim().toLowerCase(Locale.ROOT);
            if (!EMAIL_PATTERN.matcher(email).matches()) {
                throw new IllegalArgumentException("Invalid recipient email: " + suppliedEmail);
            }
            normalized.add(email);
        }
        return new ArrayList<>(normalized);
    }

    private String requireText(String value, String message) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(message);
        }
        return value.trim();
    }
}
