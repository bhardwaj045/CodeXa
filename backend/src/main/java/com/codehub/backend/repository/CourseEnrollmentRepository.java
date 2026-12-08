package com.codehub.backend.repository;

import com.codehub.backend.model.CourseEnrollment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CourseEnrollmentRepository extends JpaRepository<CourseEnrollment, Long> {
    List<CourseEnrollment> findByUserIdOrderByEnrolledAtDesc(Long userId);
    List<CourseEnrollment> findByCourseIdOrderByEnrolledAtDesc(Long courseId);
    List<CourseEnrollment> findByCourseIdAndCompletedTrue(Long courseId);
    List<CourseEnrollment> findAllByOrderByEnrolledAtDesc();
    Optional<CourseEnrollment> findByUserIdAndCourseId(Long userId, Long courseId);
    boolean existsByUserIdAndCourseIdAndStatus(Long userId, Long courseId, String status);
    long countByCourseIdAndStatus(Long courseId, String status);
    long countByStatus(String status);
    void deleteByCourseId(Long courseId);
}
