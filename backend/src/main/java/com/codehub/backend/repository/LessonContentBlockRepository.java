package com.codehub.backend.repository;

import com.codehub.backend.model.LessonContentBlock;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LessonContentBlockRepository extends JpaRepository<LessonContentBlock, Long> {
    List<LessonContentBlock> findByLessonIdOrderByBlockOrderAsc(Long lessonId);
}
