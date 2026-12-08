package com.codehub.backend.repository;

import com.codehub.backend.model.CourseLesson;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CourseLessonRepository extends JpaRepository<CourseLesson, Long> {
    List<CourseLesson> findByCourseIdOrderByLessonOrderAsc(Long courseId);
    List<CourseLesson> findByModuleIdOrderByLessonOrderAsc(Long moduleId);
}
