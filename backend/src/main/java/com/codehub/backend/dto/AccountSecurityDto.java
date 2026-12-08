package com.codehub.backend.dto;

import com.codehub.backend.model.OAuthProvider;
import lombok.*;

import java.time.LocalDateTime;

public class AccountSecurityDto {

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class SessionResponse {
        private Long id;
        private String deviceName;
        private String browserName;
        private String operatingSystem;
        private LocalDateTime createdAt;
        private LocalDateTime lastSeenAt;
        private boolean current;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ConnectedAccountResponse {
        private OAuthProvider provider;
        private String email;
        private LocalDateTime connectedAt;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ProviderStatus {
        private OAuthProvider provider;
        private boolean configured;
        private boolean connected;
        private String email;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class AuthorizationResponse {
        private String authorizationUrl;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class DeleteAccountRequest {
        private String currentPassword;
        private String confirmation;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ChangePasswordRequest {
        private String currentPassword;
        private String newPassword;
    }
}
