package com.codehub.backend.repository;

import com.codehub.backend.model.CourseCategory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CourseCategoryRepository extends JpaRepository<CourseCategory, Long> {
    List<CourseCategory> findAllByOrderByDisplayOrderAscNameAsc();
    List<CourseCategory> findByActiveTrueOrderByDisplayOrderAscNameAsc();
    Optional<CourseCategory> findBySlug(String slug);
    Optional<CourseCategory> findByNameIgnoreCase(String name);
}
