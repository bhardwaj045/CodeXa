package com.codehub.backend.repository;

import com.codehub.backend.model.EarnedMilestoneCertificate;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface EarnedMilestoneCertificateRepository extends JpaRepository<EarnedMilestoneCertificate, Long> {
    List<EarnedMilestoneCertificate> findByUserIdOrderByMilestoneLevelAsc(Long userId);
    Optional<EarnedMilestoneCertificate> findByUserIdAndMilestoneLevel(Long userId, int milestoneLevel);
}
