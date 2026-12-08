package com.codehub.backend.controller;

import com.codehub.backend.dto.AssessmentDto;
import com.codehub.backend.dto.ProctoringDto;
import com.codehub.backend.model.User;
import com.codehub.backend.service.AssessmentService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/assessments")
@RequiredArgsConstructor
public class AssessmentController {

    private final AssessmentService assessmentService;

    @GetMapping
    public ResponseEntity<List<AssessmentDto.AssessmentResponse>> getMyAssessments(
            @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(assessmentService.listFor(user));
    }

    @GetMapping("/history")
    public ResponseEntity<List<AssessmentDto.StudentHistoryItem>> getMyHistory(
            @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(assessmentService.getMyHistory(user));
    }

    @PostMapping
    public ResponseEntity<AssessmentDto.AssessmentResponse> createAssessment(
            @RequestBody AssessmentDto.CreateRequest request,
            @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(assessmentService.create(request, user));
    }

    @GetMapping("/{id}")
    public ResponseEntity<AssessmentDto.AssessmentResponse> getAssessment(
            @PathVariable Long id,
            @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(assessmentService.get(id, user));
    }

    @PostMapping("/{id}/start")
    public ResponseEntity<AssessmentDto.AssessmentResponse> startAssessment(
            @PathVariable Long id,
            @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(assessmentService.startAssessment(id, user));
    }

    @PostMapping("/{id}/proctor/violation")
    public ResponseEntity<AssessmentDto.ProctorViolationResponse> recordProctorViolation(
            @PathVariable Long id,
            @RequestBody(required = false) ProctoringDto.ViolationRequest request,
            @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(assessmentService.recordProctorViolation(id, request, user));
    }

    @PostMapping("/{id}/submissions")
    public ResponseEntity<AssessmentDto.SubmissionResponse> submitAssessment(
            @PathVariable Long id,
            @RequestBody AssessmentDto.SubmitRequest request,
            @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(assessmentService.submit(id, request, user));
    }

    @GetMapping("/{id}/submissions")
    public ResponseEntity<List<AssessmentDto.SubmissionReview>> getSubmissions(
            @PathVariable Long id,
            @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(assessmentService.getSubmissions(id, user));
    }

    @GetMapping("/{id}/report")
    public ResponseEntity<AssessmentDto.CreatorAssessmentReport> getCreatorReport(
            @PathVariable Long id,
            @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(assessmentService.getCreatorReport(id, user));
    }
}
