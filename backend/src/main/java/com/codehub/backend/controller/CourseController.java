package com.codehub.backend.controller;

import com.codehub.backend.dto.CourseDto;
import com.codehub.backend.model.User;
import com.codehub.backend.model.UserRole;
import com.codehub.backend.service.CourseAdminService;
import com.codehub.backend.service.CourseService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/courses")
@RequiredArgsConstructor
public class CourseController {

    private final CourseService courseService;
    private final CourseAdminService courseAdminService;

    @GetMapping
    public ResponseEntity<?> getAllCourses(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(courseService.getAllCourses(user));
    }

    @GetMapping("/{slugOrId}")
    public ResponseEntity<?> getCourseBySlugOrId(
            @PathVariable String slugOrId,
            @AuthenticationPrincipal User user) {
        try {
            return ResponseEntity.ok(courseService.getCourseBySlugOrId(slugOrId, user));
        } catch (RuntimeException ex) {
            return ResponseEntity.status(404).body(Map.of("message", ex.getMessage()));
        }
    }

    @PostMapping("/{id}/enroll")
    public ResponseEntity<?> enrollFreeCourse(
            @PathVariable Long id,
            @AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Please sign in to enroll in this course."));
        }
        try {
            return ResponseEntity.ok(courseService.enrollFreeCourse(id, user));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        } catch (RuntimeException ex) {
            return ResponseEntity.status(404).body(Map.of("message", ex.getMessage()));
        }
    }

    @PostMapping
    public ResponseEntity<?> createCourse(
            @Valid @RequestBody CourseDto.CreateCourseRequest request,
            @AuthenticationPrincipal User user) {
        if (user == null || user.getUserRole() != UserRole.ADMIN) {
            return ResponseEntity.status(403).body(Map.of("message", "Only administrators can add courses."));
        }
        try {
            return ResponseEntity.ok(courseAdminService.createCourse(request, user));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> updateCourse(
            @PathVariable Long id,
            @Valid @RequestBody CourseDto.CreateCourseRequest request,
            @AuthenticationPrincipal User user) {
        if (user == null || user.getUserRole() != UserRole.ADMIN) {
            return ResponseEntity.status(403).body(Map.of("message", "Only administrators can update courses."));
        }
        try {
            return ResponseEntity.ok(courseAdminService.updateCourse(id, request, user));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteCourse(
            @PathVariable Long id,
            @AuthenticationPrincipal User user) {
        if (user == null || user.getUserRole() != UserRole.ADMIN) {
            return ResponseEntity.status(403).body(Map.of("message", "Only administrators can delete courses."));
        }
        try {
            courseAdminService.deleteCourseSafely(id);
            return ResponseEntity.ok(Map.of("message", "Course deleted successfully."));
        } catch (IllegalStateException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @PostMapping("/{courseId}/lessons/{lessonId}/complete")
    public ResponseEntity<?> completeLesson(
            @PathVariable Long courseId,
            @PathVariable Long lessonId,
            @AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Please sign in to track course progress."));
        }
        try {
            return ResponseEntity.ok(courseService.completeLesson(courseId, lessonId, user));
        } catch (SecurityException ex) {
            return ResponseEntity.status(403).body(Map.of("message", ex.getMessage()));
        } catch (IllegalStateException | IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @PostMapping("/{courseId}/complete")
    public ResponseEntity<?> completeAllLessons(
            @PathVariable Long courseId,
            @AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Please sign in to complete the course."));
        }
        try {
            return ResponseEntity.ok(courseService.completeAllLessons(courseId, user));
        } catch (SecurityException ex) {
            return ResponseEntity.status(403).body(Map.of("message", ex.getMessage()));
        } catch (IllegalStateException | IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }
}
