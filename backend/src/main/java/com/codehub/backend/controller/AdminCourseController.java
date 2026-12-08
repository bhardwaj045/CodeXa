package com.codehub.backend.controller;

import com.codehub.backend.dto.CourseDto;
import com.codehub.backend.model.User;
import com.codehub.backend.model.UserRole;
import com.codehub.backend.service.CourseAdminService;
import com.codehub.backend.service.CourseAssessmentService;
import com.codehub.backend.service.CourseService;
import com.codehub.backend.service.CourseStorageService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminCourseController {

    private final CourseAdminService adminService;
    private final CourseAssessmentService assessmentService;
    private final CourseService courseService;
    private final CourseStorageService storageService;

    private ResponseEntity<?> requireAdmin(User user) {
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Authentication required."));
        }
        if (user.getUserRole() != UserRole.ADMIN) {
            return ResponseEntity.status(403).body(Map.of("message", "Administrator access required."));
        }
        return null;
    }

    // -----------------------------------------------------
    // 2.1 ALL COURSES DASHBOARD & 2.2 COURSE CRUD
    // -----------------------------------------------------

    @GetMapping("/courses")
    public ResponseEntity<?> getCoursesDashboard(@AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(adminService.getAdminCoursesDashboard(admin));
    }

    @GetMapping("/courses/{id}")
    public ResponseEntity<?> getCourseBuilderDetail(
            @PathVariable Long id,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(courseService.getAdminCourseById(id, admin));
    }

    @PostMapping("/courses")
    public ResponseEntity<?> createCourse(
            @RequestBody CourseDto.CreateCourseRequest req,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        try {
            return ResponseEntity.ok(adminService.createCourse(req, admin));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @PutMapping("/courses/{id}")
    public ResponseEntity<?> updateCourse(
            @PathVariable Long id,
            @RequestBody CourseDto.CreateCourseRequest req,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        try {
            return ResponseEntity.ok(adminService.updateCourse(id, req, admin));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @PostMapping("/courses/{id}/publish")
    public ResponseEntity<?> publishCourse(
            @PathVariable Long id,
            @RequestParam(defaultValue = "true") boolean publish,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(adminService.publishCourse(id, publish, admin));
    }

    @PostMapping("/courses/{id}/archive")
    public ResponseEntity<?> archiveCourse(
            @PathVariable Long id,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(adminService.archiveCourse(id, admin));
    }

    @DeleteMapping("/courses/{id}")
    public ResponseEntity<?> deleteCourseSafely(
            @PathVariable Long id,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        try {
            adminService.deleteCourseSafely(id);
            return ResponseEntity.ok(Map.of("message", "Course deleted successfully."));
        } catch (IllegalStateException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @PostMapping(value = "/courses/upload-thumbnail", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> uploadCourseThumbnail(
            @RequestParam("file") MultipartFile file,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        CourseStorageService.StoredFileResult stored = storageService.storeFile(file, "thumbnails");
        String publicUrl = "/api/media/public/" + stored.relativePath();
        return ResponseEntity.ok(Map.of(
                "url", publicUrl,
                "fileName", stored.originalFileName(),
                "sizeBytes", stored.sizeBytes()
        ));
    }

    // -----------------------------------------------------
    // CATEGORIES
    // -----------------------------------------------------

    @GetMapping("/categories")
    public ResponseEntity<?> getCategories(@AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(adminService.getAllCategories());
    }

    @PostMapping("/categories")
    public ResponseEntity<?> createCategory(
            @RequestBody CourseDto.CategoryRequest req,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        try {
            return ResponseEntity.ok(adminService.createCategory(req));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @PutMapping("/categories/{id}")
    public ResponseEntity<?> updateCategory(
            @PathVariable Long id,
            @RequestBody CourseDto.CategoryRequest req,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        try {
            return ResponseEntity.ok(adminService.updateCategory(id, req));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @DeleteMapping("/categories/{id}")
    public ResponseEntity<?> deleteCategory(
            @PathVariable Long id,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        adminService.deleteCategory(id);
        return ResponseEntity.ok(Map.of("message", "Category deleted."));
    }

    // -----------------------------------------------------
    // 2.3 MODULES & LESSONS & DRAG-DROP REORDER
    // -----------------------------------------------------

    @PostMapping("/courses/{courseId}/modules")
    public ResponseEntity<?> createModule(
            @PathVariable Long courseId,
            @RequestBody CourseDto.ModuleRequest req,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(adminService.createModule(courseId, req));
    }

    @PutMapping("/modules/{moduleId}")
    public ResponseEntity<?> updateModule(
            @PathVariable Long moduleId,
            @RequestBody CourseDto.ModuleRequest req,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(adminService.updateModule(moduleId, req));
    }

    @DeleteMapping("/modules/{moduleId}")
    public ResponseEntity<?> deleteModule(
            @PathVariable Long moduleId,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        adminService.deleteModule(moduleId);
        return ResponseEntity.ok(Map.of("message", "Module deleted."));
    }

    @PutMapping("/courses/{courseId}/modules/reorder")
    public ResponseEntity<?> reorderModules(
            @PathVariable Long courseId,
            @RequestBody Map<String, List<Long>> body,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        adminService.reorderModules(courseId, body.get("orderedIds"));
        return ResponseEntity.ok(Map.of("message", "Modules reordered."));
    }

    @PostMapping("/modules/{moduleId}/lessons")
    public ResponseEntity<?> createLesson(
            @PathVariable Long moduleId,
            @RequestBody CourseDto.LessonRequest req,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(adminService.createLesson(moduleId, req));
    }

    @PutMapping("/lessons/{lessonId}")
    public ResponseEntity<?> updateLesson(
            @PathVariable Long lessonId,
            @RequestBody CourseDto.LessonRequest req,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(adminService.updateLesson(lessonId, req));
    }

    @DeleteMapping("/lessons/{lessonId}")
    public ResponseEntity<?> deleteLesson(
            @PathVariable Long lessonId,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        adminService.deleteLesson(lessonId);
        return ResponseEntity.ok(Map.of("message", "Lesson deleted."));
    }

    @PutMapping("/modules/{moduleId}/lessons/reorder")
    public ResponseEntity<?> reorderLessons(
            @PathVariable Long moduleId,
            @RequestBody Map<String, List<Long>> body,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        adminService.reorderLessons(moduleId, body.get("orderedIds"));
        return ResponseEntity.ok(Map.of("message", "Lessons reordered."));
    }

    // -----------------------------------------------------
    // 2.4 CONTENT BLOCKS, MEDIA UPLOAD & LINKED PROBLEMS
    // -----------------------------------------------------

    @PostMapping("/lessons/{lessonId}/blocks")
    public ResponseEntity<?> createContentBlock(
            @PathVariable Long lessonId,
            @RequestBody CourseDto.ContentBlockRequest req,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(adminService.addOrUpdateContentBlock(lessonId, null, req));
    }

    @PutMapping("/blocks/{blockId}")
    public ResponseEntity<?> updateContentBlock(
            @PathVariable Long blockId,
            @RequestBody CourseDto.ContentBlockRequest req,
            @RequestParam(required = false) Long lessonId,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(adminService.addOrUpdateContentBlock(lessonId, blockId, req));
    }

    @DeleteMapping("/blocks/{blockId}")
    public ResponseEntity<?> deleteContentBlock(
            @PathVariable Long blockId,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        adminService.deleteContentBlock(blockId);
        return ResponseEntity.ok(Map.of("message", "Content block deleted."));
    }

    @PutMapping("/lessons/{lessonId}/primary-video")
    public ResponseEntity<?> upsertPrimaryVideo(
            @PathVariable Long lessonId,
            @RequestBody CourseDto.PrimaryVideoRequest req,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        try {
            return ResponseEntity.ok(adminService.upsertPrimaryVideo(lessonId, req));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @PutMapping("/lessons/{lessonId}/blocks/reorder")
    public ResponseEntity<?> reorderContentBlocks(
            @PathVariable Long lessonId,
            @RequestBody Map<String, List<Long>> body,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        adminService.reorderBlocks(lessonId, body.get("orderedIds"));
        return ResponseEntity.ok(Map.of("message", "Blocks reordered."));
    }

    @PostMapping(value = "/lessons/{lessonId}/resources", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> uploadLessonResource(
            @PathVariable Long lessonId,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "title", required = false) String title,
            @RequestParam(value = "description", required = false) String description,
            @RequestParam(value = "resourceType", defaultValue = "PDF") String resourceType,
            @RequestParam(value = "downloadable", defaultValue = "true") boolean downloadable,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(adminService.uploadLessonResource(lessonId, file, title, description, resourceType, downloadable));
    }

    @DeleteMapping("/resources/{resourceId}")
    public ResponseEntity<?> deleteResource(
            @PathVariable Long resourceId,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        adminService.deleteResource(resourceId);
        return ResponseEntity.ok(Map.of("message", "Resource deleted."));
    }

    @PostMapping("/lessons/{lessonId}/problems")
    public ResponseEntity<?> linkProblemToLesson(
            @PathVariable Long lessonId,
            @RequestBody CourseDto.LinkProblemRequest req,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(adminService.linkProblemToLesson(lessonId, req));
    }

    @DeleteMapping("/lesson-problems/{lessonProblemId}")
    public ResponseEntity<?> unlinkProblem(
            @PathVariable Long lessonProblemId,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        adminService.unlinkProblemFromLesson(lessonProblemId);
        return ResponseEntity.ok(Map.of("message", "Coding problem unlinked."));
    }

    // -----------------------------------------------------
    // 2.5 QUIZZES & 2.6 ASSIGNMENTS MANAGEMENT
    // -----------------------------------------------------

    @PostMapping("/courses/{courseId}/quizzes")
    public ResponseEntity<?> createQuiz(
            @PathVariable Long courseId,
            @RequestBody CourseDto.QuizRequest req,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        try {
            if (req.getLessonId() != null) {
                courseService.preserveCompletedSnapshotsForLesson(req.getLessonId());
            } else {
                courseService.preserveCompletedSnapshotsForCourse(courseId);
            }
            return ResponseEntity.ok(assessmentService.createOrUpdateQuiz(courseId, null, req));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @PutMapping("/quizzes/{quizId}")
    public ResponseEntity<?> updateQuiz(
            @PathVariable Long quizId,
            @RequestBody CourseDto.QuizRequest req,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        try {
            courseService.preserveCompletedSnapshotsForQuiz(quizId);
            return ResponseEntity.ok(assessmentService.createOrUpdateQuiz(null, quizId, req));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @DeleteMapping("/quizzes/{quizId}")
    public ResponseEntity<?> deleteQuiz(
            @PathVariable Long quizId,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        courseService.preserveCompletedSnapshotsForQuiz(quizId);
        assessmentService.deleteQuiz(quizId);
        return ResponseEntity.ok(Map.of("message", "Quiz deleted."));
    }

    @PostMapping("/courses/{courseId}/assignments")
    public ResponseEntity<?> createAssignment(
            @PathVariable Long courseId,
            @RequestBody CourseDto.AssignmentRequest req,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(assessmentService.createOrUpdateAssignment(courseId, null, req));
    }

    @PutMapping("/assignments/{assignmentId}")
    public ResponseEntity<?> updateAssignment(
            @PathVariable Long assignmentId,
            @RequestBody CourseDto.AssignmentRequest req,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(assessmentService.createOrUpdateAssignment(null, assignmentId, req));
    }

    @DeleteMapping("/assignments/{assignmentId}")
    public ResponseEntity<?> deleteAssignment(
            @PathVariable Long assignmentId,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        assessmentService.deleteAssignment(assignmentId);
        return ResponseEntity.ok(Map.of("message", "Assignment deleted."));
    }

    @GetMapping("/assignments/{assignmentId}/submissions")
    public ResponseEntity<?> getAssignmentSubmissions(
            @PathVariable Long assignmentId,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(assessmentService.getSubmissionsForAssignment(assignmentId));
    }

    @PutMapping("/assignment-submissions/{submissionId}/grade")
    public ResponseEntity<?> gradeAssignmentSubmission(
            @PathVariable Long submissionId,
            @RequestBody CourseDto.AssignmentGradeRequest req,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(assessmentService.gradeAssignmentSubmission(submissionId, req));
    }

    // -----------------------------------------------------
    // ENROLLMENTS, PAYMENTS & ANALYTICS
    // -----------------------------------------------------

    @GetMapping("/enrollments")
    public ResponseEntity<?> getAllEnrollments(
            @RequestParam(required = false) Long courseId,
            @AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(adminService.getAllEnrollments(courseId));
    }

    @GetMapping("/payments")
    public ResponseEntity<?> getAllPayments(@AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(adminService.getAllPayments());
    }

    @GetMapping("/course-analytics")
    public ResponseEntity<?> getCourseAnalytics(@AuthenticationPrincipal User admin) {
        ResponseEntity<?> err = requireAdmin(admin);
        if (err != null) return err;
        return ResponseEntity.ok(adminService.getCourseAnalytics());
    }
}
