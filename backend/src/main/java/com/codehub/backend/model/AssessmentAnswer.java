package com.codehub.backend.model;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "assessment_answers", uniqueConstraints = {
        @UniqueConstraint(name = "uq_assessment_answer_question", columnNames = {"submission_id", "question_id"})
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AssessmentAnswer {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "submission_id", nullable = false)
    private AssessmentSubmission submission;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "question_id", nullable = false)
    private AssessmentQuestion question;

    @Column(name = "answer_text", columnDefinition = "LONGTEXT")
    private String answerText;

    @Column(name = "selected_option_index")
    private Integer selectedOptionIndex;

    @Column(name = "selected_option_indices_json", columnDefinition = "LONGTEXT")
    private String selectedOptionIndicesJson;

    @Column(nullable = false)
    @Builder.Default
    private boolean correct = false;

    @Column(name = "awarded_points", nullable = false, columnDefinition = "INTEGER DEFAULT 0")
    @Builder.Default
    private int awardedPoints = 0;

    @Column(name = "max_points", nullable = false, columnDefinition = "INTEGER DEFAULT 0")
    @Builder.Default
    private int maxPoints = 0;

    @Column(name = "ai_verdict", length = 20)
    private String aiVerdict; // RIGHT | PARTIAL | WRONG | AUTO

    @Column(name = "ai_feedback", columnDefinition = "TEXT")
    private String aiFeedback;

    @Column(name = "graded_by_ai", nullable = false, columnDefinition = "BOOLEAN DEFAULT FALSE")
    @Builder.Default
    private boolean gradedByAi = false;
}
