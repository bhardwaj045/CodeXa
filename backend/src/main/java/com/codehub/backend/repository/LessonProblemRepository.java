package com.codehub.backend.repository;

import com.codehub.backend.model.LessonProblem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface LessonProblemRepository extends JpaRepository<LessonProblem, Long> {
    List<LessonProblem> findByLessonIdOrderByDisplayOrderAsc(Long lessonId);
    Optional<LessonProblem> findByLessonIdAndProblemId(Long lessonId, Long problemId);
    void deleteByLessonId(Long lessonId);
}
