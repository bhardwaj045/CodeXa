package com.codehub.backend.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "lesson_progress", uniqueConstraints = {
        @UniqueConstraint(columnNames = {"user_id", "lesson_id"})
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LessonProgress {
    public static final int VIDEO_UNLOCK_LEAD_SECONDS = 30;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "course_id", nullable = false)
    private Course course;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "lesson_id", nullable = false)
    private CourseLesson lesson;

    @Column(name = "last_video_position_seconds", nullable = false)
    @Builder.Default
    private int lastVideoPositionSeconds = 0;

    @Column(name = "watched_seconds", columnDefinition = "INTEGER DEFAULT 0")
    @Builder.Default
    private Integer watchedSeconds = 0;

    @Column(name = "last_ping_at")
    private LocalDateTime lastPingAt;

    public int getWatchedSeconds() {
        return watchedSeconds != null ? watchedSeconds : 0;
    }

    public void setWatchedSeconds(int watchedSeconds) {
        this.watchedSeconds = watchedSeconds;
    }

    public boolean hasReachedVideoUnlockPoint(int durationSeconds) {
        return durationSeconds > 0
                && getWatchedSeconds() >= Math.max(0, durationSeconds - VIDEO_UNLOCK_LEAD_SECONDS);
    }

    @Column(name = "video_duration_seconds", nullable = false)
    @Builder.Default
    private int videoDurationSeconds = 0;

    @Column(name = "video_completed", nullable = false)
    @Builder.Default
    private boolean videoCompleted = false;

    @Column(nullable = false)
    @Builder.Default
    private boolean completed = false;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @Column(name = "completed_snapshot_json", columnDefinition = "LONGTEXT")
    private String completedSnapshotJson;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
}
