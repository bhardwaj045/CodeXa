package com.codehub.backend.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "assessment_assignments", uniqueConstraints = {
        @UniqueConstraint(name = "uq_assessment_recipient", columnNames = {"assessment_id", "recipient_id"})
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AssessmentAssignment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "assessment_id", nullable = false)
    private Assessment assessment;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "recipient_id", nullable = false)
    private User recipient;

    @Column(name = "started_at")
    private LocalDateTime startedAt;

    @Column(name = "proctor_warnings_count", nullable = false, columnDefinition = "INTEGER DEFAULT 0")
    @Builder.Default
    private int proctorWarningsCount = 0;

    @Column(name = "proctor_logs_json", columnDefinition = "LONGTEXT")
    private String proctorLogsJson;
}
