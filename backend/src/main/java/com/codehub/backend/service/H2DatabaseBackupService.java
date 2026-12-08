package com.codehub.backend.service;

import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;

@Component
@RequiredArgsConstructor
public class H2DatabaseBackupService {

    private static final Logger log = LoggerFactory.getLogger(H2DatabaseBackupService.class);
    private static final DateTimeFormatter TS_FMT = DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss");
    private static final int MAX_ROLLING_BACKUPS = 5;

    private final JdbcTemplate jdbcTemplate;

    @Value("${spring.datasource.url:}")
    private String datasourceUrl;

    @Value("${app.db.backup-dir:C:/Users/Raj/OneDrive/Desktop/CodeXa/backend/data/backups}")
    private String backupDirPath;

    @EventListener(ApplicationReadyEvent.class)
    public void backupOnStartup() {
        createSnapshot("startup");
    }

    @PreDestroy
    public void backupOnShutdown() {
        createSnapshot("shutdown");
    }

    public void createSnapshot(String reason) {
        if (datasourceUrl == null || !datasourceUrl.startsWith("jdbc:h2:file:")) {
            return;
        }
        try {
            Path backupDir = Paths.get(backupDirPath);
            Files.createDirectories(backupDir);

            String ts = LocalDateTime.now().format(TS_FMT);
            Path snapshotFile = backupDir.resolve("codepractice-" + reason + "-" + ts + ".sql").toAbsolutePath();
            String sqlPath = snapshotFile.toString().replace("\\", "/").replace("'", "''");
            jdbcTemplate.execute("SCRIPT TO '" + sqlPath + "'");

            Path latestFile = backupDir.resolve("codepractice-latest.sql").toAbsolutePath();
            Files.copy(snapshotFile, latestFile, java.nio.file.StandardCopyOption.REPLACE_EXISTING);

            pruneOldSnapshots(backupDir);
            log.info("[H2Backup] Exported {} SQL snapshot to {}", reason, snapshotFile.getFileName());
        } catch (Exception ex) {
            log.warn("[H2Backup] Could not export {} SQL snapshot: {}", reason, ex.getMessage());
        }
    }

    private void pruneOldSnapshots(Path backupDir) {
        try (Stream<Path> stream = Files.list(backupDir)) {
            List<Path> timestamped = stream
                    .filter(Files::isRegularFile)
                    .filter(p -> {
                        String name = p.getFileName().toString();
                        return name.startsWith("codepractice-") && name.endsWith(".sql")
                                && !name.equals("codepractice-latest.sql");
                    })
                    .sorted(Comparator.comparingLong((Path p) -> p.toFile().lastModified()).reversed())
                    .toList();

            for (int i = MAX_ROLLING_BACKUPS; i < timestamped.size(); i++) {
                Files.deleteIfExists(timestamped.get(i));
            }
        } catch (Exception ignored) {
            // Non-fatal cleanup
        }
    }
}
