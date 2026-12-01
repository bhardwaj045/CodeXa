package com.codehub.backend.dto;

import lombok.*;

import java.util.List;

public class ProctoringDto {

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ViolationItem {
        private Long id;
        private String time;
        private Long timestamp;
        private String reason;
        private String violationType;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class HeartbeatRequest {
        private String frameDataUrl;
        private boolean cameraActive;
        private int warningsCount;
        private boolean isBanned;
        private Long bannedUntil;
        private List<ViolationItem> warnings;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ViolationRequest {
        private String reason;
        private String violationType;
        private String time;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class AdminActionRequest {
        private Long userId;
        private String userName;
        private String action; // WARN, BAN, UNBAN
        private String reason;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ContestantFeed {
        private Long userId;
        private String userName;
        private String frameDataUrl;
        private boolean cameraActive;
        private long lastSeenAt;
        private long lastFrameAt;
        private int warningsCount;
        private boolean isBanned;
        private Long bannedUntil;
        private List<ViolationItem> warnings;
    }
}
