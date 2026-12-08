package com.codehub.backend.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "course_lessons")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CourseLesson {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "course_id", nullable = false)
    private Course course;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "module_id")
    private CourseModule module;

    @Column(name = "lesson_order", nullable = false)
    private int lessonOrder;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(name = "short_description", length = 500)
    private String shortDescription;

    @Column(columnDefinition = "LONGTEXT")
    private String content;

    @Column(name = "duration_minutes", nullable = false)
    @Builder.Default
    private int durationMinutes = 20;

    @Column(name = "is_preview")
    @Builder.Default
    private Boolean isPreview = false;

    @Column(name = "is_required")
    @Builder.Default
    private Boolean isRequired = true;

    @Column
    @Builder.Default
    private Boolean published = true;

    public boolean isPreview() {
        return Boolean.TRUE.equals(isPreview);
    }

    public void setPreview(boolean preview) {
        this.isPreview = preview;
    }

    public boolean isRequired() {
        return !Boolean.FALSE.equals(isRequired);
    }

    public void setRequired(boolean required) {
        this.isRequired = required;
    }

    public boolean isPublished() {
        return !Boolean.FALSE.equals(published);
    }

    public void setPublished(boolean published) {
        this.published = published;
    }

    @OneToMany(mappedBy = "lesson", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("blockOrder ASC")
    @Builder.Default
    private List<LessonContentBlock> contentBlocks = new ArrayList<>();

    @OneToMany(mappedBy = "lesson", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private List<CourseResource> resources = new ArrayList<>();

    @OneToMany(mappedBy = "lesson", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("displayOrder ASC")
    @Builder.Default
    private List<LessonProblem> lessonProblems = new ArrayList<>();

    @CreationTimestamp
    @Column(name = "created_at", columnDefinition = "TIMESTAMP DEFAULT CURRENT_TIMESTAMP", updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", columnDefinition = "TIMESTAMP DEFAULT CURRENT_TIMESTAMP")
    private LocalDateTime updatedAt;
}
