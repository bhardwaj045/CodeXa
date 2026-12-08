package com.codehub.backend.repository;

import com.codehub.backend.model.CourseActivityLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CourseActivityLogRepository extends JpaRepository<CourseActivityLog, Long> {
    List<CourseActivityLog> findTop50ByCourseIdOrderByCreatedAtDesc(Long courseId);
    List<CourseActivityLog> findTop30ByUserIdOrderByCreatedAtDesc(Long userId);
}
