package com.codehub.backend.service;

import com.codehub.backend.model.*;
import com.codehub.backend.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class CourseBootstrapService {

    private final CourseCategoryRepository categoryRepository;
    private final CourseRepository courseRepository;
    private final CourseModuleRepository moduleRepository;
    private final CourseLessonRepository lessonRepository;
    private final LessonContentBlockRepository contentBlockRepository;
    private final UserLessonProgressRepository legacyProgressRepository;
    private final LessonProgressRepository lessonProgressRepository;
    private final CourseEnrollmentRepository enrollmentRepository;
    private final StoredCertificateRepository storedCertificateRepository;

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void bootstrapCourseSystem() {
        seedDefaultCategories();
        backfillExistingCourses();
        backfillLegacyProgress();
    }

    private void seedDefaultCategories() {
        List<String[]> defaults = List.of(
                new String[]{"Java", "java", "Core Java, OOP, Collections, Streams, and Backend Java"},
                new String[]{"Python", "python", "Python Fundamentals, Data Structures, Scripting & OOP"},
                new String[]{"C++", "cpp", "Modern C++, STL, Pointers & Competitive Programming"},
                new String[]{"Data Structures", "data-structures", "Arrays, Trees, Graphs, Dynamic Programming & Algorithms"},
                new String[]{"Web Development", "web-development", "Full-Stack Web Engineering, React, APIs & Databases"},
                new String[]{"System Design", "system-design", "Scalable Distributed Architecture & Backend Engineering"}
        );
        int order = 1;
        for (String[] def : defaults) {
            if (categoryRepository.findBySlug(def[1]).isEmpty() && categoryRepository.findByNameIgnoreCase(def[0]).isEmpty()) {
                categoryRepository.save(CourseCategory.builder()
                        .name(def[0])
                        .slug(def[1])
                        .description(def[2])
                        .displayOrder(order)
                        .active(true)
                        .build());
            }
            order++;
        }
    }

    private void backfillExistingCourses() {
        courseRepository.backfillNullArchived();
        List<Course> courses = courseRepository.findAll();
        for (Course course : courses) {
            boolean dirty = false;

            if (course.getSlug() == null || course.getSlug().isBlank()) {
                course.setSlug(generateUniqueSlug(course.getTitle(), course.getId()));
                dirty = true;
            }
            if (course.getShortDescription() == null || course.getShortDescription().isBlank()) {
                course.setShortDescription(course.getDescription());
                dirty = true;
            }
            if (course.getCourseLanguage() == null || course.getCourseLanguage().isBlank()) {
                course.setCourseLanguage("English");
                dirty = true;
            }
            if (course.getCourseType() == null) {
                course.setCourseType(CourseType.FREE);
                dirty = true;
            }
            if (course.getOriginalPricePaise() == null) {
                course.setOriginalPricePaise(0L);
                dirty = true;
            }
            if (course.getDiscountedPricePaise() == null) {
                course.setDiscountedPricePaise(0L);
                dirty = true;
            }
            if (course.getStatus() == null) {
                course.setStatus(course.isPublished() ? CourseStatus.PUBLISHED : CourseStatus.DRAFT);
                dirty = true;
            }
            if (course.getCategoryEntity() == null && course.getCategory() != null) {
                categoryRepository.findByNameIgnoreCase(course.getCategory().trim())
                        .ifPresent(course::setCategoryEntity);
                dirty = true;
            }
            if (dirty) {
                course = courseRepository.save(course);
            }

            List<CourseModule> existingModules = moduleRepository.findByCourseIdOrderByModuleOrderAsc(course.getId());
            List<CourseLesson> allLessons = lessonRepository.findByCourseIdOrderByLessonOrderAsc(course.getId());

            CourseModule defaultModule;
            if (existingModules.isEmpty() && !allLessons.isEmpty()) {
                defaultModule = moduleRepository.save(CourseModule.builder()
                        .course(course)
                        .moduleOrder(1)
                        .title("Module 1: Core Curriculum")
                        .description("Core structured modules for " + course.getTitle())
                        .published(true)
                        .build());
            } else {
                defaultModule = existingModules.isEmpty() ? null : existingModules.get(0);
            }

            for (int i = 0; i < allLessons.size(); i++) {
                CourseLesson lesson = allLessons.get(i);
                boolean lessonChanged = false;
                if (lesson.getModule() == null && defaultModule != null) {
                    lesson.setModule(defaultModule);
                    lessonChanged = true;
                }
                if (i == 0 && !lesson.isPreview()) {
                    lesson.setPreview(true);
                    lessonChanged = true;
                }
                if (lessonChanged) {
                    lessonRepository.save(lesson);
                }

                List<LessonContentBlock> blocks = contentBlockRepository.findByLessonIdOrderByBlockOrderAsc(lesson.getId());
                if (blocks.isEmpty() && lesson.getContent() != null && !lesson.getContent().isBlank()) {
                    contentBlockRepository.save(LessonContentBlock.builder()
                            .lesson(lesson)
                            .blockOrder(1)
                            .blockType(ContentBlockType.TEXT)
                            .title("Lesson Overview")
                            .contentText(lesson.getContent())
                            .build());
                }
            }
        }
    }

    private void backfillLegacyProgress() {
        List<UserLessonProgress> legacyList = legacyProgressRepository.findAll();
        if (legacyList.isEmpty()) return;

        Map<String, List<UserLessonProgress>> grouped = new HashMap<>();
        for (UserLessonProgress ulp : legacyList) {
            if (ulp.getUser() == null || ulp.getCourse() == null || ulp.getLesson() == null) continue;
            if (lessonProgressRepository.findByUserIdAndLessonId(ulp.getUser().getId(), ulp.getLesson().getId()).isEmpty()) {
                lessonProgressRepository.save(LessonProgress.builder()
                        .user(ulp.getUser())
                        .course(ulp.getCourse())
                        .lesson(ulp.getLesson())
                        .completed(true)
                        .completedAt(ulp.getCompletedAt())
                        .build());
            }
            String key = ulp.getUser().getId() + ":" + ulp.getCourse().getId();
            grouped.computeIfAbsent(key, k -> new ArrayList<>()).add(ulp);
        }

        for (List<UserLessonProgress> group : grouped.values()) {
            User user = group.get(0).getUser();
            Course course = group.get(0).getCourse();
            if (course.getCourseType() != CourseType.FREE) continue;

            List<CourseLesson> requiredLessons = lessonRepository.findByCourseIdOrderByLessonOrderAsc(course.getId()).stream()
                    .filter(l -> l.isPublished() && l.isRequired())
                    .toList();
            int totalReq = Math.max(1, requiredLessons.size());
            long doneCount = lessonProgressRepository.findByUserIdAndCourseId(user.getId(), course.getId()).stream()
                    .filter(LessonProgress::isCompleted)
                    .count();
            int pct = (int) Math.min(100, Math.round((doneCount * 100.0) / totalReq));
            boolean allDone = doneCount >= totalReq;

            CourseEnrollment enrollment = enrollmentRepository.findByUserIdAndCourseId(user.getId(), course.getId())
                    .orElseGet(() -> enrollmentRepository.save(CourseEnrollment.builder()
                            .user(user)
                            .course(course)
                            .enrollmentType("FREE")
                            .status("ACTIVE")
                            .progressPercent(pct)
                            .completed(allDone)
                            .completedAt(allDone ? LocalDateTime.now() : null)
                            .build()));

            if (allDone && storedCertificateRepository.findByUserIdAndCourseId(user.getId(), course.getId()).isEmpty()) {
                String certNo = "CX-CERT-" + course.getId() + "-" + user.getId();
                storedCertificateRepository.save(StoredCertificate.builder()
                        .user(user)
                        .course(course)
                        .certificateNumber(certNo)
                        .badgeLabel((course.getCategory() != null ? course.getCategory() : "Course") + " Course")
                        .title(course.getTitle())
                        .description("Awarded for successfully completing all required modules in " + course.getTitle() + ".")
                        .issuedDate(LocalDate.now().toString())
                        .build());
            }
        }
    }

    private String generateUniqueSlug(String title, Long currentId) {
        String base = (title == null ? "course" : title.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", ""));
        if (base.isBlank()) base = "course";
        String candidate = base;
        int suffix = 1;
        while (true) {
            Optional<Course> existing = courseRepository.findBySlug(candidate);
            if (existing.isEmpty() || existing.get().getId().equals(currentId)) {
                return candidate;
            }
            candidate = base + "-" + (++suffix);
        }
    }
}
