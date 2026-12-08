package com.codehub.backend.repository;

import com.codehub.backend.model.AssessmentAssignment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AssessmentAssignmentRepository extends JpaRepository<AssessmentAssignment, Long> {
    List<AssessmentAssignment> findByRecipientIdOrderByAssessmentCreatedAtDesc(Long recipientId);
    boolean existsByAssessmentIdAndRecipientId(Long assessmentId, Long recipientId);
    List<AssessmentAssignment> findByAssessmentIdOrderByRecipientEmailAsc(Long assessmentId);
}
