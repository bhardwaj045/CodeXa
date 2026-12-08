package com.codehub.backend.dto;

import com.codehub.backend.model.Difficulty;
import com.codehub.backend.model.ProblemApprovalStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.time.LocalDateTime;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProblemDto {
    private Long id;
    private int displayNumber;
    private String title;
    private String description;
    private Difficulty difficulty;
    private String topic;
    private String problemConstraints;
    private String sampleInput;
    private String sampleOutput;
    private String hints;
    private String solutionCode;
    private String solutionApproach;
    private String editorial;
    private String starterCode;
    private String companies;
    private List<String> companyList;
    private List<CompanyAskSummary> companyAskHistory;
    private String followUp;
    private Long createdById;
    private String createdByName;
    private String createdByEmail;
    private ProblemApprovalStatus approvalStatus;
    private String reviewNote;
    private LocalDateTime reviewedAt;
    private String reviewedByName;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private String status; // SOLVED, ATTEMPTED, UNSOLVED
    private int testCasesCount;
    private long totalSubmissions;
    private long acceptedSubmissions;
    private long attemptedUsersCount;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CompanyAskSummary {
        private String companyName;
        private int assessmentCount;
        private int totalRecords;
        private String latestAssessmentTitle;
        private LocalDateTime lastAskedAt;
    }
}
