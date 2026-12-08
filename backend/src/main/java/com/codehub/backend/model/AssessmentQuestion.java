package com.codehub.backend.model;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "assessment_questions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AssessmentQuestion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "section_id", nullable = false)
    private AssessmentSection section;

    @Column(name = "question_order", nullable = false)
    private int questionOrder;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String prompt;

    @Column(name = "options_json", columnDefinition = "LONGTEXT")
    private String optionsJson;

    @Column(name = "correct_option_index")
    private Integer correctOptionIndex;

    @Column(name = "correct_option_indices_json", columnDefinition = "LONGTEXT")
    private String correctOptionIndicesJson;

    @Column(name = "allow_multiple_answers", nullable = false)
    @Builder.Default
    private boolean allowMultipleAnswers = false;

    @Column(name = "starter_code", columnDefinition = "LONGTEXT")
    private String starterCode;

    @Column(length = 40)
    private String language;

    @Column(name = "problem_id")
    private Long problemId;

    @Column(name = "expected_answer", columnDefinition = "LONGTEXT")
    private String expectedAnswer;

    @Column(nullable = false)
    @Builder.Default
    private int points = 1;
}
