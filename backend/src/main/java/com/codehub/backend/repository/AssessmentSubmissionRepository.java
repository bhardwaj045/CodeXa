package com.codehub.backend.repository;

import com.codehub.backend.model.AssessmentSubmission;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface AssessmentSubmissionRepository extends JpaRepository<AssessmentSubmission, Long> {
    Optional<AssessmentSubmission> findByAssessmentIdAndUserId(Long assessmentId, Long userId);
    List<AssessmentSubmission> findByAssessmentIdOrderBySubmittedAtDesc(Long assessmentId);
    List<AssessmentSubmission> findByUserIdAndAssessmentIdIn(Long userId, Collection<Long> assessmentIds);
    List<AssessmentSubmission> findByUserIdOrderBySubmittedAtDesc(Long userId);
}
