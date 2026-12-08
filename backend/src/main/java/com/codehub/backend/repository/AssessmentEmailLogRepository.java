package com.codehub.backend.repository;

import com.codehub.backend.model.AssessmentEmailLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AssessmentEmailLogRepository extends JpaRepository<AssessmentEmailLog, Long> {
    List<AssessmentEmailLog> findByAssessmentIdOrderBySentAtDesc(Long assessmentId);
    List<AssessmentEmailLog> findByRecipientEmailIgnoreCaseOrderBySentAtDesc(String email);
}
