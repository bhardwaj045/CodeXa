package com.codehub.backend.dto;

import com.codehub.backend.model.AssessmentSectionType;
import lombok.*;

import java.time.LocalDateTime;
import java.util.List;

public class AssessmentDto {

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CreateRequest {
        private String title;
        private List<String> organizations;
        private String description;
        private LocalDateTime startTime;
        private Integer durationMinutes;
        private Integer maxStartDelayMinutes;
        private Boolean proctored;
        private Integer maxProctorWarnings;
        private List<String> recipientEmails;
        private List<SectionRequest> sections;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class SectionRequest {
        private String title;
        private AssessmentSectionType type;
        private List<QuestionRequest> questions;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class QuestionRequest {
        private String prompt;
        private List<String> options;
        private Integer correctOptionIndex;
        private List<Integer> correctOptionIndices;
        private Boolean allowMultipleAnswers;
        private String starterCode;
        private String language;
        private String difficulty;
        private String topic;
        private String problemConstraints;
        private String sampleInput;
        private String expectedOutput;
        private Long problemId;
        private String expectedAnswer;
        private Integer points;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class AssessmentResponse {
        private Long id;
        private String title;
        private List<String> organizations;
        private String description;
        private String creatorName;
        private String creatorEmail;
        private LocalDateTime createdAt;
        private LocalDateTime startTime;
        private Integer durationMinutes;
        private Integer maxStartDelayMinutes;
        private boolean proctored;
        private int maxProctorWarnings;
        private LocalDateTime startedAt;
        private Long remainingSeconds;
        private String accessStatus; // UPCOMING | OPEN | STARTED | MISSED_DELAY | SUBMITTED | CREATOR
        private String accessMessage;
        private int proctorWarningsCount;
        private List<ProctorViolationItem> proctorWarnings;
        private String examLink;
        private boolean creator;
        private boolean submitted;
        private Integer totalScore;
        private Integer totalPossiblePoints;
        private Integer percentage;
        private List<String> recipientEmails;
        private List<SectionResponse> sections;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class SectionResponse {
        private Long id;
        private String title;
        private AssessmentSectionType type;
        private int sectionOrder;
        private List<QuestionResponse> questions;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class QuestionResponse {
        private Long id;
        private String prompt;
        private List<String> options;
        private Integer correctOptionIndex;
        private List<Integer> correctOptionIndices;
        private boolean allowMultipleAnswers;
        private String starterCode;
        private String language;
        private Long problemId;
        private String expectedAnswer;
        private int points;
        private int questionOrder;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class SubmitRequest {
        private List<AnswerRequest> answers;
        private Integer proctorWarningsCount;
        private List<ProctorViolationItem> proctorWarnings;
        private Boolean autoSubmitted;

        public SubmitRequest(List<AnswerRequest> answers) {
            this.answers = answers;
        }
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class AnswerRequest {
        private Long questionId;
        private String answerText;
        private String language;
        private Integer selectedOptionIndex;
        private List<Integer> selectedOptionIndices;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ProctorViolationItem {
        private Long id;
        private String time;
        private Long timestamp;
        private String violationType;
        private String reason;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ProctorViolationResponse {
        private int warningsCount;
        private int maxWarnings;
        private boolean autoSubmitRequired;
        private List<ProctorViolationItem> warnings;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class SubmissionResponse {
        private Long id;
        private Long assessmentId;
        private String assessmentTitle;
        private int quizScore;
        private int quizTotalPoints;
        private int aiGradedScore;
        private int aiTotalPoints;
        private int totalScore;
        private int totalPossiblePoints;
        private int percentage;
        private int proctorWarningsCount;
        private List<ProctorViolationItem> proctorWarnings;
        private boolean autoSubmitted;
        private boolean emailResultSent;
        private LocalDateTime startedAt;
        private LocalDateTime submittedAt;
        private List<ReviewedAnswer> answers;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class SubmissionReview {
        private Long id;
        private String userName;
        private String userEmail;
        private LocalDateTime startedAt;
        private LocalDateTime submittedAt;
        private int quizScore;
        private int quizTotalPoints;
        private int aiGradedScore;
        private int aiTotalPoints;
        private int totalScore;
        private int totalPossiblePoints;
        private int percentage;
        private int proctorWarningsCount;
        private List<ProctorViolationItem> proctorWarnings;
        private boolean autoSubmitted;
        private boolean emailResultSent;
        private List<ReviewedAnswer> answers;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class StudentHistoryItem {
        private Long submissionId;
        private Long assessmentId;
        private String assessmentTitle;
        private String creatorName;
        private String creatorEmail;
        private LocalDateTime startedAt;
        private LocalDateTime submittedAt;
        private int quizScore;
        private int quizTotalPoints;
        private int aiGradedScore;
        private int aiTotalPoints;
        private int totalScore;
        private int totalPossiblePoints;
        private int percentage;
        private int proctorWarningsCount;
        private List<ProctorViolationItem> proctorWarnings;
        private boolean autoSubmitted;
        private boolean emailResultSent;
        private List<ReviewedAnswer> answers;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class RecipientReportItem {
        private Long userId;
        private String userName;
        private String userEmail;
        private String status; // SUBMITTED | IN_PROGRESS | MISSED_DELAY | NOT_STARTED
        private LocalDateTime startedAt;
        private LocalDateTime submittedAt;
        private Integer totalScore;
        private Integer totalPossiblePoints;
        private Integer percentage;
        private Integer quizScore;
        private Integer quizTotalPoints;
        private Integer aiGradedScore;
        private Integer aiTotalPoints;
        private int proctorWarningsCount;
        private List<ProctorViolationItem> proctorWarnings;
        private boolean autoSubmitted;
        private boolean emailResultSent;
        private List<ReviewedAnswer> answers;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class EmailDispatchItem {
        private String recipientEmail;
        private String emailType;
        private String subject;
        private String examUrl;
        private boolean deliveredViaSmtp;
        private LocalDateTime sentAt;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CreatorAssessmentReport {
        private Long assessmentId;
        private String title;
        private LocalDateTime startTime;
        private Integer durationMinutes;
        private Integer maxStartDelayMinutes;
        private boolean proctored;
        private int totalInvited;
        private int submittedCount;
        private int totalWarnings;
        private List<RecipientReportItem> students;
        private List<EmailDispatchItem> emailLogs;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ReviewedAnswer {
        private Long questionId;
        private AssessmentSectionType sectionType;
        private String prompt;
        private List<String> options;
        private String answerText;
        private String expectedAnswer;
        private Integer selectedOptionIndex;
        private List<Integer> selectedOptionIndices;
        private Integer correctOptionIndex;
        private List<Integer> correctOptionIndices;
        private boolean correct;
        private int awardedPoints;
        private int maxPoints;
        private String aiVerdict;
        private String aiFeedback;
        private boolean gradedByAi;
    }
}
