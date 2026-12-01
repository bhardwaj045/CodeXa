package com.codehub.backend.controller;

import com.codehub.backend.dto.CourseDto;
import com.codehub.backend.model.User;
import com.codehub.backend.model.UserRole;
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

    @GetMapping
    public ResponseEntity<?> getAllCourses(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(courseService.getAllCourses(user));
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getCourseById(
            @PathVariable Long id,
            @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(courseService.getCourseById(id, user));
    }

    @PostMapping
    public ResponseEntity<?> createCourse(
            @Valid @RequestBody CourseDto.CreateCourseRequest request,
            @AuthenticationPrincipal User user) {
        if (user == null || user.getUserRole() != UserRole.ADMIN) {
            return ResponseEntity.status(403).body(Map.of("message", "Only administrators can add courses."));
        }
        return ResponseEntity.ok(courseService.createCourse(request, user));
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> updateCourse(
            @PathVariable Long id,
            @Valid @RequestBody CourseDto.CreateCourseRequest request,
            @AuthenticationPrincipal User user) {
        if (user == null || user.getUserRole() != UserRole.ADMIN) {
            return ResponseEntity.status(403).body(Map.of("message", "Only administrators can update courses."));
        }
        return ResponseEntity.ok(courseService.updateCourse(id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteCourse(
            @PathVariable Long id,
            @AuthenticationPrincipal User user) {
        if (user == null || user.getUserRole() != UserRole.ADMIN) {
            return ResponseEntity.status(403).body(Map.of("message", "Only administrators can delete courses."));
        }
        courseService.deleteCourse(id);
        return ResponseEntity.ok(Map.of("message", "Course deleted successfully."));
    }

    @PostMapping("/{courseId}/lessons/{lessonId}/complete")
    public ResponseEntity<?> completeLesson(
            @PathVariable Long courseId,
            @PathVariable Long lessonId,
            @AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Please sign in to track course progress."));
        }
        return ResponseEntity.ok(courseService.completeLesson(courseId, lessonId, user));
    }

    @PostMapping("/{courseId}/complete")
    public ResponseEntity<?> completeAllLessons(
            @PathVariable Long courseId,
            @AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Please sign in to complete the course."));
        }
        return ResponseEntity.ok(courseService.completeAllLessons(courseId, user));
    }
}
