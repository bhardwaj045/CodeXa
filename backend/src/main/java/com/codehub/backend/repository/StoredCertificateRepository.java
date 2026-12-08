package com.codehub.backend.repository;

import com.codehub.backend.model.StoredCertificate;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface StoredCertificateRepository extends JpaRepository<StoredCertificate, Long> {
    List<StoredCertificate> findByUserIdOrderByCreatedAtDesc(Long userId);
    Optional<StoredCertificate> findByUserIdAndCourseId(Long userId, Long courseId);
    Optional<StoredCertificate> findByCertificateNumber(String certificateNumber);
    boolean existsByUserIdAndCourseId(Long userId, Long courseId);
    void deleteByCourseId(Long courseId);
}
