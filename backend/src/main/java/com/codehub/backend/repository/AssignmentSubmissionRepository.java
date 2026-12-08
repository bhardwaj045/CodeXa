package com.codehub.backend.repository;

import com.codehub.backend.model.AssignmentSubmission;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AssignmentSubmissionRepository extends JpaRepository<AssignmentSubmission, Long> {
    List<AssignmentSubmission> findByAssignmentIdOrderBySubmittedAtDesc(Long assignmentId);
    List<AssignmentSubmission> findByUserIdAndAssignmentCourseIdOrderBySubmittedAtDesc(Long userId, Long courseId);
    Optional<AssignmentSubmission> findTopByUserIdAndAssignmentIdOrderBySubmittedAtDesc(Long userId, Long assignmentId);
    List<AssignmentSubmission> findAllByOrderBySubmittedAtDesc();
}
