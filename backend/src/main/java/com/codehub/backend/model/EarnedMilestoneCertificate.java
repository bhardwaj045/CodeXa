package com.codehub.backend.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(
        name = "earned_milestone_certificates",
        uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "milestone_level"})
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class EarnedMilestoneCertificate {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "milestone_level", nullable = false)
    private int milestoneLevel;

    @Column(name = "certificate_code", nullable = false, length = 80)
    private String certificateCode;

    @Column(name = "badge_label", nullable = false, length = 60)
    private String badgeLabel;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "target_count", nullable = false)
    private int targetCount;

    @Column(name = "earned_date", length = 30)
    private String earnedDate;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;
}
