package com.codehub.backend.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.*;

import java.time.LocalDateTime;
import java.util.List;

public class CourseDto {

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class LessonRequest {
        private Long id;
        @NotBlank(message = "Lesson title is required")
        private String title;
        private String content;
        private Integer durationMinutes;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CreateCourseRequest {
        @NotBlank(message = "Course title is required")
        private String title;
        private String category;
        private String level;
        private String description;
        private String durationLabel;
        private Boolean published;
        private List<LessonRequest> lessons;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class LessonResponse {
        private Long id;
        private int lessonOrder;
        private String title;
        private String content;
        private int durationMinutes;
        private boolean completed;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CourseResponse {
        private Long id;
        private String title;
        private String category;
        private String level;
        private String description;
        private String durationLabel;
        private boolean published;
        private int totalLessons;
        private int completedLessons;
        private boolean completed;
        private String completedDate;
        private LocalDateTime createdAt;
        private List<LessonResponse> lessons;
    }
}
