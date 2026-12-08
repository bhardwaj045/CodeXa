package com.codehub.backend.controller;

import com.codehub.backend.dto.CourseDto;
import com.codehub.backend.model.AssignmentSubmission;
import com.codehub.backend.model.CourseResource;
import com.codehub.backend.model.User;
import com.codehub.backend.model.UserRole;
import com.codehub.backend.repository.AssignmentSubmissionRepository;
import com.codehub.backend.repository.CourseEnrollmentRepository;
import com.codehub.backend.repository.CourseResourceRepository;
import com.codehub.backend.service.*;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.util.StreamUtils;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class CourseLearningController {

    private static final long VIDEO_CHUNK_SIZE = 2 * 1024 * 1024L;

    private final CourseService courseService;
    private final CourseAdminService adminService;
    private final CourseAssessmentService assessmentService;
    private final RazorpayPaymentService paymentService;
    private final CourseStorageService storageService;
    private final CourseResourceRepository resourceRepository;
    private final CourseEnrollmentRepository enrollmentRepository;
    private final AssignmentSubmissionRepository assignmentSubmissionRepository;

    // -----------------------------------------------------
    // PUBLIC CATEGORIES & CERTIFICATE VERIFICATION
    // -----------------------------------------------------

    @GetMapping("/categories")
    public ResponseEntity<?> getPublicCategories() {
        return ResponseEntity.ok(adminService.getAllCategories());
    }

    @GetMapping("/certificates/verify/{certNumber}")
    public ResponseEntity<?> verifyCertificate(@PathVariable String certNumber) {
        try {
            return ResponseEntity.ok(courseService.verifyCertificateNumber(certNumber));
        } catch (RuntimeException ex) {
            return ResponseEntity.status(404).body(Map.of("message", ex.getMessage()));
        }
    }

    // -----------------------------------------------------
    // RAZORPAY CHECKOUT, VERIFICATION & WEBHOOK
    // -----------------------------------------------------

    @PostMapping("/checkout/{courseId}")
    public ResponseEntity<?> createCheckoutOrder(
            @PathVariable Long courseId,
            @AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Please sign in to purchase this course."));
        }
        try {
            return ResponseEntity.ok(paymentService.createCheckoutOrder(courseId, user));
        } catch (IllegalArgumentException | IllegalStateException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        } catch (RuntimeException ex) {
            return ResponseEntity.status(502).body(Map.of("message", ex.getMessage()));
        }
    }

    @PostMapping("/payments/verify")
    public ResponseEntity<?> verifyPayment(
            @RequestBody CourseDto.PaymentVerifyRequest req,
            @AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Authentication required."));
        }
        try {
            return ResponseEntity.ok(paymentService.verifyPayment(req, user));
        } catch (SecurityException ex) {
            return ResponseEntity.status(403).body(Map.of("message", ex.getMessage()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @PostMapping("/webhooks/razorpay")
    public ResponseEntity<?> handleRazorpayWebhook(
            HttpServletRequest request,
            @RequestHeader(value = "X-Razorpay-Signature", required = false) String signatureHeader) {
        try {
            String rawBody = StreamUtils.copyToString(request.getInputStream(), StandardCharsets.UTF_8);
            Map<String, Object> result = paymentService.handleWebhook(rawBody, signatureHeader);
            return ResponseEntity.ok(result);
        } catch (SecurityException ex) {
            return ResponseEntity.status(401).body(Map.of("message", ex.getMessage()));
        } catch (Exception ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    // -----------------------------------------------------
    // STUDENT LEARNING, PROGRESS & CERTIFICATES
    // -----------------------------------------------------

    @GetMapping("/my-learning")
    public ResponseEntity<?> getMyLearning(@AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Please sign in."));
        }
        return ResponseEntity.ok(courseService.getMyLearning(user));
    }

    @GetMapping("/my-learning/{courseId}")
    public ResponseEntity<?> getMyLearningCourse(
            @PathVariable Long courseId,
            @AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Please sign in."));
        }
        try {
            return ResponseEntity.ok(courseService.getMyLearningCourse(courseId, user));
        } catch (SecurityException ex) {
            return ResponseEntity.status(403).body(Map.of("message", ex.getMessage()));
        } catch (RuntimeException ex) {
            return ResponseEntity.status(404).body(Map.of("message", ex.getMessage()));
        }
    }

    @GetMapping("/lessons/{lessonId}")
    public ResponseEntity<?> getLessonDetail(
            @PathVariable Long lessonId,
            @AuthenticationPrincipal User user) {
        try {
            return ResponseEntity.ok(courseService.getLessonForUser(lessonId, user));
        } catch (SecurityException ex) {
            return ResponseEntity.status(403).body(Map.of("message", ex.getMessage()));
        } catch (RuntimeException ex) {
            return ResponseEntity.status(404).body(Map.of("message", ex.getMessage()));
        }
    }

    @PostMapping("/lessons/{lessonId}/progress")
    public ResponseEntity<?> updateLessonProgress(
            @PathVariable Long lessonId,
            @RequestBody CourseDto.LessonProgressRequest req,
            @AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Please sign in."));
        }
        try {
            return ResponseEntity.ok(courseService.updateLessonProgress(lessonId, req, user));
        } catch (SecurityException ex) {
            return ResponseEntity.status(403).body(Map.of("message", ex.getMessage()));
        } catch (IllegalStateException | IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @PostMapping("/quizzes/{quizId}/attempt")
    public ResponseEntity<?> submitQuizAttempt(
            @PathVariable Long quizId,
            @RequestBody CourseDto.QuizAttemptRequest req,
            @AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Please sign in."));
        }
        try {
            CourseDto.QuizAttemptResultResponse result = assessmentService.submitQuizAttempt(quizId, req, user);
            courseService.recheckAfterQuiz(user, quizId);
            return ResponseEntity.ok(result);
        } catch (SecurityException ex) {
            return ResponseEntity.status(403).body(Map.of("message", ex.getMessage()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @PostMapping(value = "/assignments/{assignmentId}/submit", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> submitAssignmentMultipart(
            @PathVariable Long assignmentId,
            @RequestParam(value = "submittedCode", required = false) String submittedCode,
            @RequestParam(value = "programmingLanguage", required = false) String programmingLanguage,
            @RequestParam(value = "notes", required = false) String notes,
            @RequestParam(value = "file", required = false) MultipartFile file,
            @AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Please sign in."));
        }
        try {
            CourseDto.AssignmentSubmissionResponse result = assessmentService.submitAssignment(
                    assignmentId, submittedCode, programmingLanguage, notes, file, user
            );
            courseService.recheckAfterAssignment(user, assignmentId);
            return ResponseEntity.ok(result);
        } catch (SecurityException ex) {
            return ResponseEntity.status(403).body(Map.of("message", ex.getMessage()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @PostMapping(value = "/assignments/{assignmentId}/submit", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> submitAssignmentJson(
            @PathVariable Long assignmentId,
            @RequestBody Map<String, String> body,
            @AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Please sign in."));
        }
        try {
            CourseDto.AssignmentSubmissionResponse result = assessmentService.submitAssignment(
                    assignmentId,
                    body.get("submittedCode"),
                    body.get("programmingLanguage"),
                    body.get("notes"),
                    null,
                    user
            );
            courseService.recheckAfterAssignment(user, assignmentId);
            return ResponseEntity.ok(result);
        } catch (SecurityException ex) {
            return ResponseEntity.status(403).body(Map.of("message", ex.getMessage()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @GetMapping("/my-certificates")
    public ResponseEntity<?> getMyCertificates(@AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Please sign in."));
        }
        return ResponseEntity.ok(courseService.getMyStoredCertificates(user));
    }

    // -----------------------------------------------------
    // PROTECTED MEDIA STREAMING (HTTP RANGE VIDEO + PDF + PUBLIC THUMBNAILS)
    // -----------------------------------------------------

    @GetMapping("/media/public/{subDir}/{fileName:.+}")
    public ResponseEntity<Resource> servePublicMedia(
            @PathVariable String subDir,
            @PathVariable String fileName) {
        if (!"thumbnails".equals(subDir)) {
            return ResponseEntity.status(403).build();
        }
        Resource fileRes = storageService.loadAsResource(subDir + "/" + fileName);
        MediaType mt = MediaTypeFactory.getMediaType(fileRes).orElse(MediaType.APPLICATION_OCTET_STREAM);
        return ResponseEntity.ok().contentType(mt).body(fileRes);
    }

    @GetMapping("/media/resources/{resourceId}")
    public ResponseEntity<?> streamCourseResource(
            @PathVariable Long resourceId,
            @RequestParam(defaultValue = "false") boolean download,
            @RequestHeader HttpHeaders headers,
            @AuthenticationPrincipal User user) throws IOException {
        CourseResource cr = resourceRepository.findById(resourceId)
                .orElseThrow(() -> new RuntimeException("Media resource not found."));

        boolean isAdmin = user != null && user.getUserRole() == UserRole.ADMIN;
        boolean isPreview = cr.getLesson() != null && cr.getLesson().isPreview();
        boolean isEnrolled = user != null && enrollmentRepository
                .existsByUserIdAndCourseIdAndStatus(user.getId(), cr.getCourse().getId(), "ACTIVE");

        if (!isAdmin && !isPreview && !isEnrolled) {
            if (user == null) {
                return ResponseEntity.status(401).body(Map.of("message", "Sign in and enroll to access this media."));
            }
            return ResponseEntity.status(403).body(Map.of("message", "Purchase or enroll in this course to access this content."));
        }

        if (!isAdmin && cr.getLesson() != null && courseService.isLessonLockedForUser(cr.getLesson(), user)) {
            return ResponseEntity.status(403).body(Map.of("message", "Complete the previous topic and module to unlock this media."));
        }

        if (download && !cr.isDownloadable() && !isAdmin) {
            return ResponseEntity.status(403).body(Map.of("message", "Downloads are disabled for this resource by the administrator."));
        }

        Resource fileRes = storageService.loadAsResource(cr.getStoragePath());
        MediaType mediaType = MediaTypeFactory.getMediaType(cr.getFileName())
                .orElse(MediaType.APPLICATION_OCTET_STREAM);
        if (cr.getMimeType() != null && !cr.getMimeType().isBlank()) {
            try {
                MediaType declaredType = MediaType.parseMediaType(cr.getMimeType());
                if (!MediaType.APPLICATION_OCTET_STREAM.equals(declaredType)) {
                    mediaType = declaredType;
                }
            } catch (InvalidMediaTypeException ignored) {
            }
        }

        String disposition = download
                ? "attachment; filename=\"" + cr.getFileName().replace("\"", "") + "\""
                : "inline; filename=\"" + cr.getFileName().replace("\"", "") + "\"";

        if ("VIDEO".equalsIgnoreCase(cr.getResourceType())) {
            if (headers.getRange().isEmpty()) {
                return ResponseEntity.ok()
                        .contentType(mediaType)
                        .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                        .body(fileRes);
            }
            long contentLength = fileRes.contentLength();
            if (contentLength == 0) {
                return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                    .header(HttpHeaders.CONTENT_RANGE, "bytes */0")
                    .build();
            }
            HttpRange range = headers.getRange().get(0);
            long start = range.getRangeStart(contentLength);
            if (start >= contentLength) {
                return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                    .header(HttpHeaders.CONTENT_RANGE, "bytes */" + contentLength)
                    .build();
            }
            long requestedEnd = range.getRangeEnd(contentLength);
            long end = Math.min(requestedEnd, Math.min(contentLength - 1, start + VIDEO_CHUNK_SIZE - 1));
            int rangeLength = Math.toIntExact(end - start + 1);
            byte[] rangeBytes;
            try (var input = fileRes.getInputStream()) {
                input.skipNBytes(start);
                rangeBytes = input.readNBytes(rangeLength);
            }
            if (rangeBytes.length != rangeLength) {
                throw new IOException("Could not read the requested video byte range.");
            }
            return ResponseEntity.status(HttpStatus.PARTIAL_CONTENT)
                    .contentType(mediaType)
                    .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                    .header(HttpHeaders.CONTENT_RANGE, "bytes " + start + "-" + end + "/" + contentLength)
                    .contentLength(rangeBytes.length)
                    .body(rangeBytes);
        }

        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition)
                .body(fileRes);
    }

    @GetMapping("/media/assignment-submissions/{submissionId}")
    public ResponseEntity<?> downloadAssignmentFile(
            @PathVariable Long submissionId,
            @AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Authentication required."));
        }
        AssignmentSubmission sub = assignmentSubmissionRepository.findById(submissionId)
                .orElseThrow(() -> new RuntimeException("Submission not found."));
        boolean isAdmin = user.getUserRole() == UserRole.ADMIN;
        boolean isOwner = sub.getUser() != null && sub.getUser().getId().equals(user.getId());
        if (!isAdmin && !isOwner) {
            return ResponseEntity.status(403).body(Map.of("message", "Access denied."));
        }
        if (sub.getFileStoragePath() == null || sub.getFileStoragePath().isBlank()) {
            return ResponseEntity.notFound().build();
        }
        Resource fileRes = storageService.loadAsResource(sub.getFileStoragePath());
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" +
                        (sub.getFileName() != null ? sub.getFileName().replace("\"", "") : "submission") + "\"")
                .body(fileRes);
    }

}
