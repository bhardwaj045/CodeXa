package com.codehub.backend.repository;

import com.codehub.backend.model.CourseAssignment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CourseAssignmentRepository extends JpaRepository<CourseAssignment, Long> {
    List<CourseAssignment> findByCourseIdOrderByIdAsc(Long courseId);
    List<CourseAssignment> findByModuleIdOrderByIdAsc(Long moduleId);
    List<CourseAssignment> findByLessonIdOrderByIdAsc(Long lessonId);
}
