package com.codehub.backend.repository;

import com.codehub.backend.model.Course;
import com.codehub.backend.model.CourseStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface CourseRepository extends JpaRepository<Course, Long> {
    List<Course> findAllByOrderByCreatedAtDesc();
    List<Course> findByPublishedTrueOrderByCreatedAtDesc();

    @Query("SELECT c FROM Course c WHERE c.published = true AND (c.archived IS NULL OR c.archived = false) ORDER BY c.createdAt DESC")
    List<Course> findByPublishedTrueAndArchivedFalseOrderByCreatedAtDesc();

    @Modifying
    @Query("UPDATE Course c SET c.archived = false WHERE c.archived IS NULL")
    int backfillNullArchived();

    List<Course> findByStatusOrderByCreatedAtDesc(CourseStatus status);
    Optional<Course> findBySlug(String slug);
    boolean existsBySlug(String slug);
}
