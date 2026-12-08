package com.codehub.backend.dto;

import com.codehub.backend.model.AssignmentSubmissionType;
import com.codehub.backend.model.ContentBlockType;
import com.codehub.backend.model.CourseStatus;
import com.codehub.backend.model.CourseType;
import jakarta.validation.constraints.NotBlank;
import lombok.*;

import java.time.LocalDateTime;
import java.util.List;

public class CourseDto {

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class LessonRequest {
        private Long id;
        @NotBlank(message = "Lesson title is required")
        private String title;
        private String shortDescription;
        private String content;
        private Integer durationMinutes;
        private Integer lessonOrder;
        private Boolean isPreview;
        private Boolean isRequired;
        private Boolean published;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class PrimaryVideoRequest {
        @NotBlank(message = "Video title is required")
        private String title;
        private String description;
        private String videoUrl;
        private Integer videoDurationSeconds;
        private String videoThumbnailUrl;
        private String subtitlesUrl;
        private Long resourceId;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CreateCourseRequest {
        @NotBlank(message = "Course title is required")
        private String title;
        private String slug;
        private String shortDescription;
        private String description;
        private String thumbnailUrl;
        private Long categoryId;
        private String category;
        private String level;
        private String courseLanguage;
        private String durationLabel;
        private CourseType courseType;
        private Long originalPricePaise;
        private Long discountedPricePaise;
        private String learningObjectives;
        private String prerequisites;
        private String whatStudentsWillLearn;
        private CourseStatus status;
        private Boolean published;
        private Boolean archived;
        private List<LessonRequest> lessons;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CategoryRequest {
        @NotBlank(message = "Category name is required")
        private String name;
        private String slug;
        private String description;
        private Integer displayOrder;
        private Boolean active;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CategoryResponse {
        private Long id;
        private String name;
        private String slug;
        private String description;
        private int displayOrder;
        private boolean active;
        private long courseCount;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ModuleRequest {
        @NotBlank(message = "Module title is required")
        private String title;
        private String description;
        private Integer moduleOrder;
        private Boolean published;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ReorderRequest {
        private List<Long> orderedIds;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ContentBlockRequest {
        private ContentBlockType blockType;
        private String title;
        private String contentText;
        private String codeSnippet;
        private String codeLanguage;
        private String codeExplanation;
        private String expectedOutput;
        private String videoUrl;
        private Integer videoDurationSeconds;
        private String videoThumbnailUrl;
        private String subtitlesUrl;
        private Long resourceId;
        private Long problemId;
        private Integer blockOrder;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ContentBlockResponse {
        private Long id;
        private int blockOrder;
        private ContentBlockType blockType;
        private String title;
        private String contentText;
        private String codeSnippet;
        private String codeLanguage;
        private String codeExplanation;
        private String expectedOutput;
        private String videoUrl;
        private Integer videoDurationSeconds;
        private String videoThumbnailUrl;
        private String subtitlesUrl;
        private Long resourceId;
        private Long problemId;
        private String problemTitle;
        private String problemDifficulty;
        private Boolean problemSolved;
        private String resourceFileName;
        private Long resourceSizeBytes;
        private Boolean resourceDownloadable;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ResourceResponse {
        private Long id;
        private Long courseId;
        private Long lessonId;
        private String title;
        private String description;
        private String resourceType;
        private String fileName;
        private String mimeType;
        private long fileSizeBytes;
        private boolean downloadable;
        private String accessUrl;
        private LocalDateTime createdAt;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class LinkProblemRequest {
        private Long problemId;
        private Integer displayOrder;
        private Boolean requiredForCompletion;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class LessonProblemResponse {
        private Long id;
        private Long problemId;
        private int displayNumber;
        private String problemTitle;
        private String difficulty;
        private String topic;
        private int displayOrder;
        private boolean requiredForCompletion;
        private boolean solvedByUser;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class QuizQuestionRequest {
        private Long id;
        @NotBlank(message = "Question text is required")
        private String questionText;
        private List<String> options;
        private int correctOptionIndex;
        private String explanation;
        private Integer marks;
        private Integer questionOrder;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class QuizRequest {
        @NotBlank(message = "Quiz title is required")
        private String title;
        private String description;
        private Long moduleId;
        private Long lessonId;
        private Integer passingPercentage;
        private Integer timeLimitMinutes;
        private Integer maxAttempts;
        private Boolean requiredForCompletion;
        private Boolean published;
        private List<QuizQuestionRequest> questions;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class QuizQuestionResponse {
        private Long id;
        private int questionOrder;
        private String questionText;
        private List<String> options;
        private Integer correctOptionIndex; // Null for students before submit!
        private String explanation;         // Null for students before submit!
        private int marks;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class QuizQuestionStatus {
        private Long questionId;
        private String status; // NOT_ATTENDED | CORRECT | WRONG
        private Integer selectedOptionIndex;
        private String explanation; // Only populated when CORRECT
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class QuizResponse {
        private Long id;
        private Long courseId;
        private Long moduleId;
        private Long lessonId;
        private String title;
        private String description;
        private int passingPercentage;
        private int timeLimitMinutes;
        private int maxAttempts;
        private boolean requiredForCompletion;
        private boolean published;
        private int totalMarks;
        private int attemptsUsed;
        private boolean passedByUser;
        private Integer bestScoreMarks;
        private Double bestPercentage;
        private List<QuizQuestionResponse> questions;
        private List<QuizQuestionStatus> questionStatuses;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class QuizAnswerItem {
        private Long questionId;
        private int selectedOptionIndex;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class QuizAttemptRequest {
        private List<QuizAnswerItem> answers;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class QuizQuestionFeedback {
        private Long questionId;
        private String questionText;
        private List<String> options;
        private int selectedOptionIndex;
        private int correctOptionIndex;
        private boolean correct;
        private String status; // NOT_ATTENDED | CORRECT | WRONG
        private int marksAwarded;
        private int maxMarks;
        private String explanation;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class QuizAttemptResultResponse {
        private Long attemptId;
        private Long quizId;
        private int attemptNumber;
        private int scoreMarks;
        private int totalMarks;
        private double percentage;
        private boolean passed;
        private LocalDateTime submittedAt;
        private List<QuizQuestionFeedback> questionFeedback;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class AssignmentRequest {
        @NotBlank(message = "Assignment title is required")
        private String title;
        private String description;
        private String instructions;
        private String starterCode;
        private String expectedOutput;
        private AssignmentSubmissionType submissionType;
        private Integer maxMarks;
        private LocalDateTime dueDate;
        private String evaluationCriteria;
        private Long moduleId;
        private Long lessonId;
        private Boolean requiredForCompletion;
        private Boolean published;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class AssignmentResponse {
        private Long id;
        private Long courseId;
        private Long moduleId;
        private Long lessonId;
        private String title;
        private String description;
        private String instructions;
        private String starterCode;
        private String expectedOutput;
        private AssignmentSubmissionType submissionType;
        private int maxMarks;
        private LocalDateTime dueDate;
        private String evaluationCriteria;
        private boolean requiredForCompletion;
        private boolean published;
        private AssignmentSubmissionResponse mySubmission;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class AssignmentSubmitRequest {
        private String submittedCode;
        private String programmingLanguage;
        private String notes;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class AssignmentGradeRequest {
        private Integer marksObtained;
        private String feedback;
        private String status;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class AssignmentSubmissionResponse {
        private Long id;
        private Long assignmentId;
        private String assignmentTitle;
        private Long userId;
        private String userName;
        private String userEmail;
        private String submittedCode;
        private String programmingLanguage;
        private String fileName;
        private String downloadUrl;
        private String notes;
        private Integer marksObtained;
        private String feedback;
        private String status;
        private LocalDateTime submittedAt;
        private LocalDateTime gradedAt;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class LessonProgressRequest {
        private Integer lastVideoPositionSeconds;
        private Integer videoDurationSeconds;
        private Boolean videoCompleted;
        private Boolean completed;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class LessonResponse {
        private Long id;
        private Long moduleId;
        private int lessonOrder;
        private String title;
        private String shortDescription;
        private String content;
        private int durationMinutes;
        private boolean isPreview;
        private boolean isRequired;
        private boolean published;
        private boolean completed;
        private int lastVideoPositionSeconds;
        private int watchedSeconds;
        private int videoDurationSeconds;
        private boolean videoCompleted;
        private boolean hasPrimaryVideo;
        private boolean hasQuiz;
        private boolean quizUnlocked;
        private boolean quizPassed;
        private boolean locked;
        private List<ContentBlockResponse> contentBlocks;
        private List<ResourceResponse> resources;
        private List<LessonProblemResponse> problems;
        private List<QuizResponse> quizzes;
        private List<AssignmentResponse> assignments;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ModuleResponse {
        private Long id;
        private Long courseId;
        private int moduleOrder;
        private String title;
        private String description;
        private boolean published;
        private boolean locked;
        private boolean completed;
        private List<LessonResponse> lessons;
        private List<QuizResponse> quizzes;
        private List<AssignmentResponse> assignments;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CourseResponse {
        private Long id;
        private String title;
        private String slug;
        private String shortDescription;
        private String description;
        private String thumbnailUrl;
        private Long categoryId;
        private String category;
        private String level;
        private String courseLanguage;
        private String durationLabel;
        private CourseType courseType;
        private long originalPricePaise;
        private long discountedPricePaise;
        private long effectivePricePaise;
        private String learningObjectives;
        private String prerequisites;
        private String whatStudentsWillLearn;
        private CourseStatus status;
        private boolean archived;
        private boolean published;
        private String instructorName;
        private int totalModules;
        private int totalLessons;
        private int completedLessons;
        private int progressPercent;
        private boolean enrolled;
        private String accessState; // ENROLLED, COMPLETED, PAYMENT_PENDING, AVAILABLE_FREE, AVAILABLE_PAID
        private Long lastAccessedLessonId;
        private long enrolledCount;
        private long revenuePaise;
        private boolean completed;
        private String completedDate;
        private String certificateNumber;
        private LocalDateTime createdAt;
        private List<ModuleResponse> modules;
        private List<LessonResponse> lessons;
        private List<QuizResponse> courseQuizzes;
        private List<AssignmentResponse> courseAssignments;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class AdminDashboardSummary {
        private long totalCourses;
        private long publishedCourses;
        private long draftCourses;
        private long freeCourses;
        private long paidCourses;
        private long totalEnrollments;
        private long totalRevenuePaise;
        private List<CourseResponse> courses;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CheckoutOrderResponse {
        private Long orderId;
        private String razorpayOrderId;
        private String keyId;
        private long amountPaise;
        private String currency;
        private String courseTitle;
        private String studentName;
        private String studentEmail;
        private String receiptNumber;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class PaymentVerifyRequest {
        private String razorpayOrderId;
        private String razorpayPaymentId;
        private String razorpaySignature;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class AdminEnrollmentResponse {
        private Long id;
        private Long userId;
        private String studentName;
        private String studentEmail;
        private Long courseId;
        private String courseTitle;
        private String enrollmentType;
        private String status;
        private int progressPercent;
        private boolean completed;
        private LocalDateTime enrolledAt;
        private LocalDateTime completedAt;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class AdminPaymentResponse {
        private Long id;
        private Long orderId;
        private String razorpayOrderId;
        private String razorpayPaymentId;
        private Long userId;
        private String studentName;
        private String studentEmail;
        private Long courseId;
        private String courseTitle;
        private long amountPaise;
        private String currency;
        private String status;
        private LocalDateTime timestamp;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CoursePopularityItem {
        private Long courseId;
        private String title;
        private String courseType;
        private long enrollments;
        private double completionRate;
        private long revenuePaise;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class QuizPerformanceItem {
        private Long quizId;
        private String quizTitle;
        private String courseTitle;
        private long totalAttempts;
        private long passCount;
        private double averagePercentage;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CourseAnalyticsResponse {
        private long totalPublishedCourses;
        private long freeCourses;
        private long paidCourses;
        private long totalEnrolledStudents;
        private double averageCompletionRate;
        private long totalRevenuePaise;
        private List<CoursePopularityItem> popularCourses;
        private List<AdminPaymentResponse> recentPurchases;
        private List<AdminEnrollmentResponse> studentPerformance;
        private List<QuizPerformanceItem> quizPerformance;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class StoredCertificateResponse {
        private Long id;
        private Long courseId;
        private String certificateNumber;
        private String badgeLabel;
        private String title;
        private String description;
        private String issuedDate;
        private String recipientName;
    }
}
