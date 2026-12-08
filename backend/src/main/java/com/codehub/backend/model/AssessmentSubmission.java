package com.codehub.backend.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "assessment_submissions", uniqueConstraints = {
        @UniqueConstraint(name = "uq_assessment_submission_user", columnNames = {"assessment_id", "user_id"})
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AssessmentSubmission {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "assessment_id", nullable = false)
    private Assessment assessment;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "quiz_score", nullable = false)
    @Builder.Default
    private int quizScore = 0;

    @Column(name = "quiz_total_points", nullable = false)
    @Builder.Default
    private int quizTotalPoints = 0;

    @Column(name = "ai_graded_score", nullable = false, columnDefinition = "INTEGER DEFAULT 0")
    @Builder.Default
    private int aiGradedScore = 0;

    @Column(name = "ai_total_points", nullable = false, columnDefinition = "INTEGER DEFAULT 0")
    @Builder.Default
    private int aiTotalPoints = 0;

    @Column(name = "total_score", nullable = false, columnDefinition = "INTEGER DEFAULT 0")
    @Builder.Default
    private int totalScore = 0;

    @Column(name = "total_possible_points", nullable = false, columnDefinition = "INTEGER DEFAULT 0")
    @Builder.Default
    private int totalPossiblePoints = 0;

    @Column(name = "proctor_warnings_count", nullable = false, columnDefinition = "INTEGER DEFAULT 0")
    @Builder.Default
    private int proctorWarningsCount = 0;

    @Column(name = "proctor_logs_json", columnDefinition = "LONGTEXT")
    private String proctorLogsJson;

    @Column(name = "started_at")
    private LocalDateTime startedAt;

    @Column(name = "auto_submitted", nullable = false, columnDefinition = "BOOLEAN DEFAULT FALSE")
    @Builder.Default
    private boolean autoSubmitted = false;

    @Column(name = "email_result_sent", nullable = false, columnDefinition = "BOOLEAN DEFAULT FALSE")
    @Builder.Default
    private boolean emailResultSent = false;

    @OneToMany(mappedBy = "submission", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private List<AssessmentAnswer> answers = new ArrayList<>();

    @CreationTimestamp
    @Column(name = "submitted_at", nullable = false, updatable = false)
    private LocalDateTime submittedAt;
}
