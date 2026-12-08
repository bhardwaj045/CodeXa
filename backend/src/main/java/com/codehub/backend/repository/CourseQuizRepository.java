package com.codehub.backend.repository;

import com.codehub.backend.model.CourseQuiz;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CourseQuizRepository extends JpaRepository<CourseQuiz, Long> {
    List<CourseQuiz> findByCourseIdOrderByIdAsc(Long courseId);
    List<CourseQuiz> findByModuleIdOrderByIdAsc(Long moduleId);
    List<CourseQuiz> findByLessonIdOrderByIdAsc(Long lessonId);
}
