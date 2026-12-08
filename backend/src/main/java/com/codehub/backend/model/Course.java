package com.codehub.backend.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "courses")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Course {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(unique = true, length = 220)
    private String slug;

    @Column(name = "short_description", length = 500)
    private String shortDescription;

    @Column(name = "thumbnail_url", length = 500)
    private String thumbnailUrl;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id")
    private CourseCategory categoryEntity;

    @Column(nullable = false, length = 80)
    @Builder.Default
    private String category = "Java";

    @Column(nullable = false, length = 40)
    @Builder.Default
    private String level = "Beginner";

    @Column(name = "course_language", length = 60)
    @Builder.Default
    private String courseLanguage = "English";

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "learning_objectives", columnDefinition = "LONGTEXT")
    private String learningObjectives;

    @Column(columnDefinition = "LONGTEXT")
    private String prerequisites;

    @Column(name = "what_students_will_learn", columnDefinition = "LONGTEXT")
    private String whatStudentsWillLearn;

    @Column(name = "duration_label", length = 60)
    @Builder.Default
    private String durationLabel = "4 Hours";

    @Enumerated(EnumType.STRING)
    @Column(name = "course_type", length = 20)
    @Builder.Default
    private CourseType courseType = CourseType.FREE;

    @Column(name = "original_price_paise")
    @Builder.Default
    private Long originalPricePaise = 0L;

    @Column(name = "discounted_price_paise")
    @Builder.Default
    private Long discountedPricePaise = 0L;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    @Builder.Default
    private CourseStatus status = CourseStatus.PUBLISHED;

    @Column
    @Builder.Default
    private Boolean archived = false;

    public boolean isArchived() {
        return Boolean.TRUE.equals(archived);
    }

    public void setArchived(boolean archived) {
        this.archived = archived;
    }

    @Column(nullable = false)
    @Builder.Default
    private boolean published = true;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by")
    private User createdBy;

    @OneToMany(mappedBy = "course", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("moduleOrder ASC")
    @Builder.Default
    private List<CourseModule> modules = new ArrayList<>();

    @OneToMany(mappedBy = "course", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("lessonOrder ASC")
    @Builder.Default
    private List<CourseLesson> lessons = new ArrayList<>();

    @CreationTimestamp
    @Column(name = "created_at", columnDefinition = "TIMESTAMP DEFAULT CURRENT_TIMESTAMP", updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", columnDefinition = "TIMESTAMP DEFAULT CURRENT_TIMESTAMP")
    private LocalDateTime updatedAt;
}
