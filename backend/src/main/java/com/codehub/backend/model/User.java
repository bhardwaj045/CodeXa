package com.codehub.backend.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Locale;

@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {
    private static final String ACCOUNT_ID_CHARACTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    private static final SecureRandom ACCOUNT_ID_RANDOM = new SecureRandom();

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(nullable = false, unique = true, length = 255)
    private String email;

    @Column(name = "account_id", unique = true, length = 36)
    private String accountId;

    @Column(name = "password_hash", nullable = false, length = 255)
    private String passwordHash;

    @Column(name = "phone_number", length = 32)
    private String phoneNumber;

    @Column(name = "date_of_birth")
    private LocalDate dateOfBirth;

    @Column(length = 40)
    private String gender;

    @Column(length = 160)
    private String location;

    @Column(name = "website_url", length = 2048)
    private String websiteUrl;

    @Column(name = "github_url", length = 2048)
    private String githubUrl;

    @Column(name = "linkedin_url", length = 2048)
    private String linkedinUrl;

    @Column(name = "show_email", nullable = false, columnDefinition = "BOOLEAN DEFAULT FALSE")
    @Builder.Default
    private boolean showEmail = false;

    @Column(name = "show_phone_number", nullable = false, columnDefinition = "BOOLEAN DEFAULT FALSE")
    @Builder.Default
    private boolean showPhoneNumber = false;

    @Column(name = "show_date_of_birth", nullable = false, columnDefinition = "BOOLEAN DEFAULT FALSE")
    @Builder.Default
    private boolean showDateOfBirth = false;

    @Column(name = "show_profile_info", nullable = false, columnDefinition = "BOOLEAN DEFAULT FALSE")
    @Builder.Default
    private boolean showProfileInfo = false;

    @Enumerated(EnumType.STRING)
    @Column(name = "user_role", nullable = false)
    @Builder.Default
    private UserRole userRole = UserRole.STUDENT;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @PrePersist
    private void ensureAccountId() {
        if (accountId == null || accountId.isBlank()) {
            accountId = generateAccountId();
        }
    }

    public static String generateAccountId() {
        StringBuilder accountId = new StringBuilder(9);
        for (int i = 0; i < 9; i++) {
            accountId.append(ACCOUNT_ID_CHARACTERS.charAt(
                    ACCOUNT_ID_RANDOM.nextInt(ACCOUNT_ID_CHARACTERS.length())));
        }
        return accountId.toString().toUpperCase(Locale.ROOT);
    }
}
