package com.codehub.backend.repository;

import com.codehub.backend.model.QuizResponse;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface QuizResponseRepository extends JpaRepository<QuizResponse, Long> {
    List<QuizResponse> findByAttemptId(Long attemptId);

    @Modifying
    @Query("delete from QuizResponse response where response.attempt.quiz.id = :quizId")
    int deleteForQuizId(@Param("quizId") Long quizId);
}
