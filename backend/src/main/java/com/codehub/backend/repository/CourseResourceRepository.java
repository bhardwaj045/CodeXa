package com.codehub.backend.repository;

import com.codehub.backend.model.CourseResource;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CourseResourceRepository extends JpaRepository<CourseResource, Long> {
    List<CourseResource> findByLessonIdOrderByCreatedAtAsc(Long lessonId);
    List<CourseResource> findByCourseIdOrderByCreatedAtAsc(Long courseId);
}
