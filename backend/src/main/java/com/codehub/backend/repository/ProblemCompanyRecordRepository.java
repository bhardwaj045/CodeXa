package com.codehub.backend.repository;

import com.codehub.backend.model.ProblemCompanyRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ProblemCompanyRecordRepository extends JpaRepository<ProblemCompanyRecord, Long> {

    List<ProblemCompanyRecord> findByProblemIdOrderByRecordedAtDesc(Long problemId);

    boolean existsByProblemIdAndCompanyNameIgnoreCaseAndAssessmentId(Long problemId, String companyName, Long assessmentId);

    boolean existsByProblemIdAndCompanyNameIgnoreCaseAndAssessmentIdIsNull(Long problemId, String companyName);

    @Query("SELECT DISTINCT r.problem.id FROM ProblemCompanyRecord r WHERE LOWER(r.companyName) LIKE LOWER(CONCAT('%', :company, '%'))")
    List<Long> findProblemIdsByCompanyLike(@Param("company") String company);

    @Query("SELECT DISTINCT r.companyName FROM ProblemCompanyRecord r ORDER BY r.companyName ASC")
    List<String> findDistinctCompanyNames();

    @Modifying
    void deleteByProblemId(Long problemId);
}
