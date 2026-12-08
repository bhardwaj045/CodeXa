package com.codehub.backend.repository;

import com.codehub.backend.model.QuizAttempt;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface QuizAttemptRepository extends JpaRepository<QuizAttempt, Long> {
    List<QuizAttempt> findByUserIdAndQuizIdOrderByAttemptNumberDesc(Long userId, Long quizId);
    List<QuizAttempt> findByQuizIdOrderBySubmittedAtDesc(Long quizId);
    List<QuizAttempt> findByUserIdAndQuizCourseId(Long userId, Long courseId);
    long countByUserIdAndQuizId(Long userId, Long quizId);
    long countByQuizId(Long quizId);

    @Modifying
    @Query("delete from QuizAttempt attempt where attempt.quiz.id = :quizId")
    int deleteForQuizId(@Param("quizId") Long quizId);
}
