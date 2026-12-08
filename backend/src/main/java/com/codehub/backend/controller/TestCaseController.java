package com.codehub.backend.controller;

import com.codehub.backend.dto.TestCaseDto;
import com.codehub.backend.model.User;
import com.codehub.backend.model.UserRole;
import com.codehub.backend.service.ProblemService;
import com.codehub.backend.service.TestCaseService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/problems/{problemId}/test-cases")
@RequiredArgsConstructor
public class TestCaseController {

    private final TestCaseService testCaseService;
    private final ProblemService problemService;

    @GetMapping
    public ResponseEntity<List<TestCaseDto.Response>> getTestCases(
            @PathVariable Long problemId,
            @RequestParam(required = false, defaultValue = "false") boolean includeHidden,
            @AuthenticationPrincipal User currentUser) {
        boolean canSeeHidden = problemService.isAdminOrCreator(problemId, currentUser);
        return ResponseEntity.ok(testCaseService.getTestCases(problemId, canSeeHidden && includeHidden));
    }

    @PostMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<TestCaseDto.Response> addTestCase(
            @PathVariable Long problemId,
            @Valid @RequestBody TestCaseDto.Request request,
            @AuthenticationPrincipal User currentUser) {
        if (!problemService.isAdminOrCreator(problemId, currentUser)) {
            throw new AccessDeniedException("Only an admin or the problem creator can add test cases.");
        }
        return ResponseEntity.ok(testCaseService.addTestCase(problemId, request));
    }

    @PutMapping("/{testCaseId}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<TestCaseDto.Response> updateTestCase(
            @PathVariable Long problemId,
            @PathVariable Long testCaseId,
            @Valid @RequestBody TestCaseDto.Request request,
            @AuthenticationPrincipal User currentUser) {
        if (!problemService.isAdminOrCreator(problemId, currentUser)) {
            throw new AccessDeniedException("Only an admin or the problem creator can update test cases.");
        }
        return ResponseEntity.ok(testCaseService.updateTestCase(testCaseId, request));
    }

    @DeleteMapping("/{testCaseId}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> deleteTestCase(
            @PathVariable Long problemId,
            @PathVariable Long testCaseId,
            @AuthenticationPrincipal User currentUser) {
        if (!problemService.isAdminOrCreator(problemId, currentUser)) {
            throw new AccessDeniedException("Only an admin or the problem creator can delete test cases.");
        }
        testCaseService.deleteTestCase(testCaseId);
        return ResponseEntity.noContent().build();
    }
}
