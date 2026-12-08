package com.codehub.backend.repository;

import com.codehub.backend.model.QuizQuestion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface QuizQuestionRepository extends JpaRepository<QuizQuestion, Long> {
    List<QuizQuestion> findByQuizIdOrderByQuestionOrderAsc(Long quizId);
}
