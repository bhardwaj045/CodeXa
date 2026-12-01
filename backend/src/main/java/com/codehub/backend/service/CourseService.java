package com.codehub.backend.service;

import com.codehub.backend.dto.CourseDto;
import com.codehub.backend.dto.DashboardDto;
import com.codehub.backend.model.*;
import com.codehub.backend.repository.CourseRepository;
import com.codehub.backend.repository.UserLessonProgressRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class CourseService {

    private final CourseRepository courseRepository;
    private final UserLessonProgressRepository progressRepository;

    @Transactional(readOnly = true)
    public List<CourseDto.CourseResponse> getAllCourses(User user) {
        boolean isAdmin = user != null && user.getUserRole() == UserRole.ADMIN;
        List<Course> courses = isAdmin
                ? courseRepository.findAllByOrderByCreatedAtDesc()
                : courseRepository.findByPublishedTrueOrderByCreatedAtDesc();

        Map<Long, List<UserLessonProgress>> progressByCourse = new HashMap<>();
        if (user != null) {
            progressByCourse = progressRepository.findByUserId(user.getId()).stream()
                    .collect(Collectors.groupingBy(p -> p.getCourse().getId()));
        }

        Map<Long, List<UserLessonProgress>> finalProgress = progressByCourse;
        return courses.stream()
                .map(c -> mapCourse(c, finalProgress.getOrDefault(c.getId(), Collections.emptyList()), false))
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public CourseDto.CourseResponse getCourseById(Long courseId, User user) {
        Course course = courseRepository.findById(courseId)
                .orElseThrow(() -> new RuntimeException("Course not found with ID: " + courseId));

        if (!course.isPublished() && (user == null || user.getUserRole() != UserRole.ADMIN)) {
            throw new RuntimeException("Course is not published.");
        }

        List<UserLessonProgress> progress = user != null
                ? progressRepository.findByUserIdAndCourseId(user.getId(), courseId)
                : Collections.emptyList();

        return mapCourse(course, progress, true);
    }

    @Transactional
    public CourseDto.CourseResponse createCourse(CourseDto.CreateCourseRequest req, User admin) {
        Course course = Course.builder()
                .title(req.getTitle().trim())
                .category(req.getCategory() != null && !req.getCategory().isBlank() ? req.getCategory().trim() : "General")
                .level(req.getLevel() != null && !req.getLevel().isBlank() ? req.getLevel().trim() : "Beginner")
                .description(req.getDescription() != null ? req.getDescription().trim() : "")
                .durationLabel(req.getDurationLabel() != null && !req.getDurationLabel().isBlank() ? req.getDurationLabel().trim() : "Self-Paced")
                .published(req.getPublished() == null || req.getPublished())
                .createdBy(admin)
                .build();

        applyLessons(course, req.getLessons());
        ensureMinimumLesson(course);
        Course saved = courseRepository.save(course);
        return mapCourse(saved, Collections.emptyList(), true);
    }

    @Transactional
    public CourseDto.CourseResponse updateCourse(Long id, CourseDto.CreateCourseRequest req) {
        Course course = courseRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Course not found with ID: " + id));

        course.setTitle(req.getTitle().trim());
        course.setCategory(req.getCategory() != null && !req.getCategory().isBlank() ? req.getCategory().trim() : "General");
        course.setLevel(req.getLevel() != null && !req.getLevel().isBlank() ? req.getLevel().trim() : "Beginner");
        course.setDescription(req.getDescription() != null ? req.getDescription().trim() : "");
        course.setDurationLabel(req.getDurationLabel() != null && !req.getDurationLabel().isBlank() ? req.getDurationLabel().trim() : "Self-Paced");
        if (req.getPublished() != null) {
            course.setPublished(req.getPublished());
        }

        if (req.getLessons() != null) {
            progressRepository.deleteByCourseId(id);
            course.getLessons().clear();
            applyLessons(course, req.getLessons());
            ensureMinimumLesson(course);
        }

        Course saved = courseRepository.save(course);
        return mapCourse(saved, Collections.emptyList(), true);
    }

    private void ensureMinimumLesson(Course course) {
        if (course.getLessons().isEmpty()) {
            course.getLessons().add(CourseLesson.builder()
                    .course(course)
                    .lessonOrder(1)
                    .title("1. Complete " + course.getTitle())
                    .content(course.getDescription() != null && !course.getDescription().isBlank()
                            ? course.getDescription()
                            : "Review the course syllabus and mark this module complete to earn your certificate.")
                    .durationMinutes(30)
                    .build());
        }
    }

    @Transactional
    public void deleteCourse(Long id) {
        if (!courseRepository.existsById(id)) {
            throw new RuntimeException("Course not found with ID: " + id);
        }
        progressRepository.deleteByCourseId(id);
        courseRepository.deleteById(id);
    }

    @Transactional
    public CourseDto.CourseResponse completeLesson(Long courseId, Long lessonId, User user) {
        Course course = courseRepository.findById(courseId)
                .orElseThrow(() -> new RuntimeException("Course not found with ID: " + courseId));

        CourseLesson lesson = course.getLessons().stream()
                .filter(l -> l.getId().equals(lessonId))
                .findFirst()
                .orElseThrow(() -> new RuntimeException("Lesson not found in course."));

        if (!progressRepository.existsByUserIdAndLessonId(user.getId(), lessonId)) {
            progressRepository.save(UserLessonProgress.builder()
                    .user(user)
                    .course(course)
                    .lesson(lesson)
                    .build());
        }

        List<UserLessonProgress> progress = progressRepository.findByUserIdAndCourseId(user.getId(), courseId);
        return mapCourse(course, progress, true);
    }

    @Transactional
    public CourseDto.CourseResponse completeAllLessons(Long courseId, User user) {
        Course course = courseRepository.findById(courseId)
                .orElseThrow(() -> new RuntimeException("Course not found with ID: " + courseId));

        for (CourseLesson lesson : course.getLessons()) {
            if (!progressRepository.existsByUserIdAndLessonId(user.getId(), lesson.getId())) {
                progressRepository.save(UserLessonProgress.builder()
                        .user(user)
                        .course(course)
                        .lesson(lesson)
                        .build());
            }
        }

        List<UserLessonProgress> progress = progressRepository.findByUserIdAndCourseId(user.getId(), courseId);
        return mapCourse(course, progress, true);
    }

    @Transactional(readOnly = true)
    public List<DashboardDto.CertificateItem> getCourseCertificatesForUser(User user) {
        List<Course> courses = courseRepository.findByPublishedTrueOrderByCreatedAtDesc();
        Map<Long, List<UserLessonProgress>> progressByCourse = progressRepository.findByUserId(user.getId()).stream()
                .collect(Collectors.groupingBy(p -> p.getCourse().getId()));

        List<DashboardDto.CertificateItem> items = new ArrayList<>();
        for (Course c : courses) {
            int total = c.getLessons().size();
            int effectiveTotal = Math.max(1, total);

            List<UserLessonProgress> courseProg = progressByCourse.getOrDefault(c.getId(), Collections.emptyList());
            Set<Long> completedIds = courseProg.stream().map(p -> p.getLesson().getId()).collect(Collectors.toSet());
            int completedCount = (int) c.getLessons().stream().filter(l -> completedIds.contains(l.getId())).count();
            boolean unlocked = total > 0 && completedCount >= total;

            String unlockedDate = null;
            if (unlocked && !courseProg.isEmpty()) {
                unlockedDate = courseProg.stream()
                        .map(UserLessonProgress::getCompletedAt)
                        .filter(Objects::nonNull)
                        .max(LocalDateTime::compareTo)
                        .map(dt -> dt.toLocalDate().toString())
                        .orElse(null);
            }

            items.add(DashboardDto.CertificateItem.builder()
                    .id("CX-COURSE-" + c.getId() + "-" + user.getId())
                    .courseId(c.getId())
                    .category("COURSE")
                    .badgeLabel(c.getCategory() + " Course")
                    .title(c.getTitle())
                    .description(c.getDescription() != null && !c.getDescription().isBlank()
                            ? c.getDescription()
                            : "Awarded for successfully completing all " + effectiveTotal + " modules in the " + c.getTitle() + " course.")
                    .currentCount(completedCount)
                    .targetCount(effectiveTotal)
                    .unlocked(unlocked)
                    .unlockedDate(unlockedDate)
                    .build());
        }
        return items;
    }

    private void applyLessons(Course course, List<CourseDto.LessonRequest> lessons) {
        if (lessons == null || lessons.isEmpty()) return;
        int order = 1;
        for (CourseDto.LessonRequest l : lessons) {
            if (l.getTitle() == null || l.getTitle().isBlank()) continue;
            course.getLessons().add(CourseLesson.builder()
                    .course(course)
                    .lessonOrder(order++)
                    .title(l.getTitle().trim())
                    .content(l.getContent() != null ? l.getContent().trim() : "")
                    .durationMinutes(l.getDurationMinutes() != null && l.getDurationMinutes() > 0 ? l.getDurationMinutes() : 15)
                    .build());
        }
    }

    private CourseDto.CourseResponse mapCourse(Course c, List<UserLessonProgress> progress, boolean includeLessons) {
        Set<Long> completedIds = progress.stream()
                .map(p -> p.getLesson().getId())
                .collect(Collectors.toSet());

        List<CourseLesson> lessons = c.getLessons() != null ? c.getLessons() : Collections.emptyList();
        int total = lessons.size();
        int completedCount = (int) lessons.stream().filter(l -> completedIds.contains(l.getId())).count();
        boolean completed = total > 0 && completedCount >= total;

        String completedDate = null;
        if (completed && !progress.isEmpty()) {
            completedDate = progress.stream()
                    .map(UserLessonProgress::getCompletedAt)
                    .filter(Objects::nonNull)
                    .max(LocalDateTime::compareTo)
                    .map(dt -> dt.toLocalDate().toString())
                    .orElse(null);
        }

        List<CourseDto.LessonResponse> lessonResponses = includeLessons
                ? lessons.stream().map(l -> CourseDto.LessonResponse.builder()
                        .id(l.getId())
                        .lessonOrder(l.getLessonOrder())
                        .title(l.getTitle())
                        .content(l.getContent())
                        .durationMinutes(l.getDurationMinutes())
                        .completed(completedIds.contains(l.getId()))
                        .build()).collect(Collectors.toList())
                : null;

        return CourseDto.CourseResponse.builder()
                .id(c.getId())
                .title(c.getTitle())
                .category(c.getCategory())
                .level(c.getLevel())
                .description(c.getDescription())
                .durationLabel(c.getDurationLabel())
                .published(c.isPublished())
                .totalLessons(total)
                .completedLessons(completedCount)
                .completed(completed)
                .completedDate(completedDate)
                .createdAt(c.getCreatedAt())
                .lessons(lessonResponses)
                .build();
    }
}
