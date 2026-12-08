package com.codehub.backend.controller;

import com.codehub.backend.dto.ProblemDto;
import com.codehub.backend.dto.ProblemRequest;
import com.codehub.backend.model.Difficulty;
import com.codehub.backend.model.ProblemApprovalStatus;
import com.codehub.backend.model.User;
import com.codehub.backend.service.ProblemService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/problems")
@RequiredArgsConstructor
public class ProblemController {

    private final ProblemService problemService;

    @GetMapping
    public ResponseEntity<List<ProblemDto>> getProblems(
            @RequestParam(required = false) String query,
            @RequestParam(required = false) Difficulty difficulty,
            @RequestParam(required = false) String topic,
            @RequestParam(required = false) String company,
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(problemService.getProblems(query, difficulty, topic, company, currentUser));
    }

    @GetMapping("/topics")
    public ResponseEntity<List<String>> getTopics() {
        return ResponseEntity.ok(problemService.getAllTopics());
    }

    @GetMapping("/companies")
    public ResponseEntity<List<String>> getCompanies() {
        return ResponseEntity.ok(problemService.getAllCompanies());
    }

    @GetMapping("/my-submissions")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<ProblemDto>> getMySubmittedProblems(@AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(problemService.getMySubmittedProblems(currentUser));
    }

    @GetMapping("/admin/all")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<ProblemDto>> getAdminProblems(
            @RequestParam(required = false) ProblemApprovalStatus status,
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(problemService.getAdminProblems(status, currentUser));
    }

    @GetMapping("/admin/pending-count")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Long>> getPendingApprovalCount() {
        return ResponseEntity.ok(Map.of("pendingCount", problemService.getPendingApprovalCount()));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ProblemDto> getProblemById(
            @PathVariable Long id,
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(problemService.getProblemById(id, currentUser));
    }

    @PostMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ProblemDto> createProblem(
            @Valid @RequestBody ProblemRequest request,
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(problemService.createProblem(request, currentUser));
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ProblemDto> approveProblem(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body,
            @AuthenticationPrincipal User currentUser) {
        String note = body != null ? body.get("reviewNote") : null;
        return ResponseEntity.ok(problemService.reviewProblem(id, ProblemApprovalStatus.APPROVED, note, currentUser));
    }

    @PostMapping("/{id}/reject")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ProblemDto> rejectProblem(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body,
            @AuthenticationPrincipal User currentUser) {
        String note = body != null ? body.get("reviewNote") : null;
        return ResponseEntity.ok(problemService.reviewProblem(id, ProblemApprovalStatus.REJECTED, note, currentUser));
    }

    @PutMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ProblemDto> updateProblem(
            @PathVariable Long id,
            @Valid @RequestBody ProblemRequest request,
            @AuthenticationPrincipal User currentUser) {
        if (!problemService.isAdminOrCreator(id, currentUser)) {
            throw new org.springframework.security.access.AccessDeniedException("Only an admin or the problem creator can update this problem.");
        }
        return ResponseEntity.ok(problemService.updateProblem(id, request, currentUser));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> deleteProblem(
            @PathVariable Long id,
            @AuthenticationPrincipal User currentUser) {
        if (!problemService.isAdminOrCreator(id, currentUser)) {
            throw new org.springframework.security.access.AccessDeniedException("Only an admin or the problem creator can delete this problem.");
        }
        problemService.deleteProblem(id);
        return ResponseEntity.noContent().build();
    }
}
