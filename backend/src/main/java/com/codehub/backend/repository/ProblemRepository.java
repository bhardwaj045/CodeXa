package com.codehub.backend.repository;

import com.codehub.backend.model.Difficulty;
import com.codehub.backend.model.Problem;
import com.codehub.backend.model.ProblemApprovalStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ProblemRepository extends JpaRepository<Problem, Long> {
    List<Problem> findByDifficulty(Difficulty difficulty);
    List<Problem> findByTopicIgnoreCase(String topic);
    List<Problem> findByCreatedByIdOrderByCreatedAtDesc(Long createdById);
    List<Problem> findByApprovalStatusOrderByCreatedAtDesc(ProblemApprovalStatus approvalStatus);
    long countByApprovalStatus(ProblemApprovalStatus approvalStatus);

    @Query("SELECT p FROM Problem p WHERE (p.approvalStatus IS NULL OR p.approvalStatus = com.codehub.backend.model.ProblemApprovalStatus.APPROVED) ORDER BY p.id ASC")
    List<Problem> findAllApprovedOrderByIdAsc();

    @Query("SELECT COUNT(p) FROM Problem p WHERE (p.approvalStatus IS NULL OR p.approvalStatus = com.codehub.backend.model.ProblemApprovalStatus.APPROVED)")
    long countApproved();

    @Query("SELECT COUNT(p) FROM Problem p WHERE p.difficulty = :difficulty AND (p.approvalStatus IS NULL OR p.approvalStatus = com.codehub.backend.model.ProblemApprovalStatus.APPROVED)")
    long countApprovedByDifficulty(@Param("difficulty") Difficulty difficulty);

    @Query("SELECT p FROM Problem p WHERE " +
           "(p.approvalStatus IS NULL OR p.approvalStatus = com.codehub.backend.model.ProblemApprovalStatus.APPROVED) " +
           "AND (:query IS NULL OR LOWER(p.title) LIKE LOWER(CONCAT('%', :query, '%')) OR LOWER(p.topic) LIKE LOWER(CONCAT('%', :query, '%'))) " +
           "AND (:difficulty IS NULL OR p.difficulty = :difficulty) " +
           "AND (:topic IS NULL OR LOWER(p.topic) = LOWER(:topic)) " +
           "ORDER BY p.id ASC")
    List<Problem> searchProblems(
        @Param("query") String query,
        @Param("difficulty") Difficulty difficulty,
        @Param("topic") String topic
    );

    @Query("SELECT DISTINCT p.topic FROM Problem p WHERE p.topic IS NOT NULL AND (p.approvalStatus IS NULL OR p.approvalStatus = com.codehub.backend.model.ProblemApprovalStatus.APPROVED)")
    List<String> findDistinctTopics();

    long countByDifficulty(Difficulty difficulty);
}
