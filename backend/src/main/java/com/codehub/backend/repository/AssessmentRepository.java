package com.codehub.backend.repository;

import com.codehub.backend.model.Assessment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AssessmentRepository extends JpaRepository<Assessment, Long> {
    List<Assessment> findByCreatorIdOrderByCreatedAtDesc(Long creatorId);
}
