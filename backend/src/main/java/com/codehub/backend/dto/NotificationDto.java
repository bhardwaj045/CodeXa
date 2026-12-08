package com.codehub.backend.dto;

import lombok.*;

import java.time.LocalDateTime;
import java.util.List;

public class NotificationDto {

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class NotificationItem {
        private Long id;
        private Long contestId;
        private Long assessmentId;
        private Long problemId;
        private String title;
        private String message;
        private String type;
        private boolean isRead;
        private LocalDateTime createdAt;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class NotificationSummary {
        private long unreadCount;
        private List<NotificationItem> notifications;
    }
}
