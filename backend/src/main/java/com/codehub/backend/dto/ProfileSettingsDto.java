package com.codehub.backend.dto;

import lombok.*;

import java.time.LocalDate;

public class ProfileSettingsDto {

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class UpdateRequest {
        private String name;
        private String accountId;
        private String phoneNumber;
        private LocalDate dateOfBirth;
        private String gender;
        private String location;
        private String websiteUrl;
        private String githubUrl;
        private String linkedinUrl;
        private boolean showEmail;
        private boolean showPhoneNumber;
        private boolean showDateOfBirth;
        private boolean showProfileInfo;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class AccountProfile {
        private Long id;
        private String name;
        private String email;
        private String accountId;
        private String phoneNumber;
        private LocalDate dateOfBirth;
        private String gender;
        private String location;
        private String websiteUrl;
        private String githubUrl;
        private String linkedinUrl;
        private boolean showEmail;
        private boolean showPhoneNumber;
        private boolean showDateOfBirth;
        private boolean showProfileInfo;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class PublicProfile {
        private Long id;
        private String name;
        private String email;
        private String phoneNumber;
        private LocalDate dateOfBirth;
        private String gender;
        private String location;
        private String websiteUrl;
        private String githubUrl;
        private String linkedinUrl;
        private int problemsSolved;
        private int totalPoints;
    }
}
