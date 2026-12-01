package com.codehub.backend.repository;

import com.codehub.backend.model.UserLessonProgress;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface UserLessonProgressRepository extends JpaRepository<UserLessonProgress, Long> {
    List<UserLessonProgress> findByUserId(Long userId);
    List<UserLessonProgress> findByUserIdAndCourseId(Long userId, Long courseId);
    boolean existsByUserIdAndLessonId(Long userId, Long lessonId);
    void deleteByCourseId(Long courseId);
    void deleteByLessonId(Long lessonId);
}
