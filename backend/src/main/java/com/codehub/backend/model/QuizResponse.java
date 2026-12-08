package com.codehub.backend.model;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "quiz_responses")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class QuizResponse {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "attempt_id", nullable = false)
    private QuizAttempt attempt;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "question_id", nullable = false)
    private QuizQuestion question;

    @Column(name = "selected_option_index", nullable = false)
    private int selectedOptionIndex;

    @Column(nullable = false)
    @Builder.Default
    private boolean correct = false;

    @Column(name = "marks_awarded", nullable = false)
    @Builder.Default
    private int marksAwarded = 0;
}
