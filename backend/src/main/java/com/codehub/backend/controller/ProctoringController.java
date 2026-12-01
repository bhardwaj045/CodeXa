package com.codehub.backend.controller;

import com.codehub.backend.dto.ProctoringDto;
import com.codehub.backend.model.User;
import com.codehub.backend.model.UserRole;
import com.codehub.backend.service.ProctoringService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/proctoring")
@RequiredArgsConstructor
public class ProctoringController {

    private final ProctoringService proctoringService;

    @PostMapping("/contests/{contestId}/heartbeat")
    public ResponseEntity<?> heartbeat(
            @PathVariable Long contestId,
            @RequestBody(required = false) ProctoringDto.HeartbeatRequest request,
            @AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Authentication required."));
        }
        return ResponseEntity.ok(proctoringService.recordHeartbeat(contestId, user, request));
    }

    @PostMapping("/contests/{contestId}/violation")
    public ResponseEntity<?> recordViolation(
            @PathVariable Long contestId,
            @RequestBody ProctoringDto.ViolationRequest request,
            @AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Authentication required."));
        }
        return ResponseEntity.ok(proctoringService.recordViolation(contestId, user, request));
    }

    @GetMapping("/contests/{contestId}/feeds")
    public ResponseEntity<?> getFeeds(
            @PathVariable Long contestId,
            @AuthenticationPrincipal User user) {
        if (user == null || user.getUserRole() != UserRole.ADMIN) {
            return ResponseEntity.status(403).body(Map.of("message", "Only administrators can view proctoring feeds."));
        }
        return ResponseEntity.ok(proctoringService.getContestFeeds(contestId));
    }

    @GetMapping("/contests/{contestId}/feeds/{userId}")
    public ResponseEntity<?> getStudentFeed(
            @PathVariable Long contestId,
            @PathVariable Long userId,
            @AuthenticationPrincipal User user) {
        if (user == null || user.getUserRole() != UserRole.ADMIN) {
            return ResponseEntity.status(403).body(Map.of("message", "Only administrators can view proctoring feeds."));
        }
        ProctoringDto.ContestantFeed feed = proctoringService.getStudentFeed(contestId, userId);
        if (feed == null) {
            return ResponseEntity.ok(Map.of("userId", userId, "cameraActive", false));
        }
        return ResponseEntity.ok(feed);
    }

    @PostMapping("/contests/{contestId}/admin/action")
    public ResponseEntity<?> adminAction(
            @PathVariable Long contestId,
            @RequestBody ProctoringDto.AdminActionRequest request,
            @AuthenticationPrincipal User user) {
        if (user == null || user.getUserRole() != UserRole.ADMIN) {
            return ResponseEntity.status(403).body(Map.of("message", "Only administrators can perform proctoring actions."));
        }
        return ResponseEntity.ok(proctoringService.handleAdminAction(contestId, request));
    }
}
