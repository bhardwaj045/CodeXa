package com.codehub.backend.repository;

import com.codehub.backend.model.LessonProgress;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface LessonProgressRepository extends JpaRepository<LessonProgress, Long> {
    Optional<LessonProgress> findByUserIdAndLessonId(Long userId, Long lessonId);
    List<LessonProgress> findByUserIdAndCourseId(Long userId, Long courseId);
    List<LessonProgress> findByLessonIdAndCompletedTrue(Long lessonId);
    List<LessonProgress> findByCourseIdAndCompletedTrue(Long courseId);
    List<LessonProgress> findByUserId(Long userId);
    void deleteByCourseId(Long courseId);
    void deleteByLessonId(Long lessonId);
}
