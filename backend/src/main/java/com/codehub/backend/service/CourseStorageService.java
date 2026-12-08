package com.codehub.backend.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Set;
import java.util.UUID;

@Service
@Slf4j
public class CourseStorageService {

    private static final Set<String> ALLOWED_SUBDIRS = Set.of(
            "videos", "pdfs", "thumbnails", "subtitles", "assignments", "attachments"
    );

    private final Path rootDir;

    public CourseStorageService(@Value("${app.course.upload-dir:./uploads/courses}") String uploadDir) {
        this.rootDir = Paths.get(uploadDir).toAbsolutePath().normalize();
        try {
            Files.createDirectories(this.rootDir);
        } catch (IOException e) {
            log.warn("Could not initialize course upload directory {}: {}", this.rootDir, e.getMessage());
        }
    }

    public StoredFileResult storeFile(MultipartFile file, String subDir) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Uploaded file cannot be empty.");
        }
        String safeSubDir = (subDir != null && ALLOWED_SUBDIRS.contains(subDir.toLowerCase()))
                ? subDir.toLowerCase()
                : "attachments";

        String originalName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "file";
        String sanitized = Paths.get(originalName).getFileName().toString()
                .replaceAll("[^a-zA-Z0-9._-]", "_");
        if (sanitized.isBlank()) {
            sanitized = "resource";
        }
        String storedFileName = UUID.randomUUID() + "_" + sanitized;

        try {
            Path targetDir = this.rootDir.resolve(safeSubDir).normalize();
            if (!targetDir.startsWith(this.rootDir)) {
                throw new SecurityException("Invalid storage path.");
            }
            Files.createDirectories(targetDir);
            Path destination = targetDir.resolve(storedFileName).normalize();
            if (!destination.startsWith(targetDir)) {
                throw new SecurityException("Invalid file destination.");
            }
            Files.copy(file.getInputStream(), destination, StandardCopyOption.REPLACE_EXISTING);

            String relativePath = safeSubDir + "/" + storedFileName;
            return new StoredFileResult(
                    originalName,
                    relativePath,
                    file.getContentType() != null ? file.getContentType() : "application/octet-stream",
                    file.getSize()
            );
        } catch (IOException e) {
            throw new RuntimeException("Failed to store uploaded course file: " + e.getMessage(), e);
        }
    }

    public Resource loadAsResource(String relativeStoragePath) {
        if (relativeStoragePath == null || relativeStoragePath.isBlank()) {
            throw new RuntimeException("File path is missing.");
        }
        Path resolved = this.rootDir.resolve(relativeStoragePath).normalize();
        if (!resolved.startsWith(this.rootDir) || !Files.exists(resolved)) {
            throw new RuntimeException("Requested course file not found.");
        }
        return new FileSystemResource(resolved);
    }

    public Path resolvePath(String relativeStoragePath) {
        if (relativeStoragePath == null || relativeStoragePath.isBlank()) {
            throw new RuntimeException("File path is missing.");
        }
        Path resolved = this.rootDir.resolve(relativeStoragePath).normalize();
        if (!resolved.startsWith(this.rootDir) || !Files.exists(resolved)) {
            throw new RuntimeException("Requested course file not found.");
        }
        return resolved;
    }

    public record StoredFileResult(String originalFileName, String relativePath, String mimeType, long sizeBytes) {}
}
