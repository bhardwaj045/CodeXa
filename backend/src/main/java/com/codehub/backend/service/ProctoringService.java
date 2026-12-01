package com.codehub.backend.service;

import com.codehub.backend.dto.ProctoringDto;
import com.codehub.backend.model.User;
import org.springframework.stereotype.Service;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class ProctoringService {

    private static final int MAX_WARNINGS = 5;
    private static final long BAN_DURATION_MS = 30L * 24 * 60 * 60 * 1000;
    private static final int MAX_FRAME_LENGTH = 350_000;
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm:ss");

    private final ConcurrentHashMap<Long, ConcurrentHashMap<Long, ProctoringDto.ContestantFeed>> contestFeeds = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<Long, Long> bannedUsers = new ConcurrentHashMap<>();

    public ProctoringDto.ContestantFeed recordHeartbeat(Long contestId, User user, ProctoringDto.HeartbeatRequest req) {
        ConcurrentHashMap<Long, ProctoringDto.ContestantFeed> roster =
                contestFeeds.computeIfAbsent(contestId, k -> new ConcurrentHashMap<>());

        long now = System.currentTimeMillis();
        ProctoringDto.ContestantFeed feed = roster.computeIfAbsent(user.getId(), id -> ProctoringDto.ContestantFeed.builder()
                .userId(user.getId())
                .userName(user.getName())
                .warnings(new ArrayList<>())
                .build());

        feed.setUserName(user.getName());
        feed.setLastSeenAt(now);
        feed.setCameraActive(req != null && req.isCameraActive());

        if (req != null && req.getFrameDataUrl() != null && !req.getFrameDataUrl().isBlank()) {
            String frame = req.getFrameDataUrl();
            if (frame.startsWith("data:image/") && frame.length() <= MAX_FRAME_LENGTH) {
                feed.setFrameDataUrl(frame);
                feed.setLastFrameAt(now);
            }
        } else if (req != null && !req.isCameraActive()) {
            feed.setFrameDataUrl(null);
        }

        // Sync client warnings only if client has more than server (and user is not pardoned/reset)
        if (req != null && req.getWarnings() != null && !req.getWarnings().isEmpty()) {
            List<ProctoringDto.ViolationItem> current = feed.getWarnings();
            if (current == null || req.getWarnings().size() > current.size()) {
                feed.setWarnings(new ArrayList<>(req.getWarnings().subList(0, Math.min(20, req.getWarnings().size()))));
                feed.setWarningsCount(Math.max(feed.getWarningsCount(), req.getWarningsCount()));
            }
        }

        // Sync global ban status
        Long globalBanUntil = bannedUsers.get(user.getId());
        if (globalBanUntil != null && now < globalBanUntil) {
            feed.setBanned(true);
            feed.setBannedUntil(globalBanUntil);
        } else if (globalBanUntil != null && now >= globalBanUntil) {
            bannedUsers.remove(user.getId());
            feed.setBanned(false);
            feed.setBannedUntil(null);
        } else if (req != null && req.isBanned() && req.getBannedUntil() != null && req.getBannedUntil() > now) {
            bannedUsers.put(user.getId(), req.getBannedUntil());
            feed.setBanned(true);
            feed.setBannedUntil(req.getBannedUntil());
        }

        return snapshot(feed);
    }

    public ProctoringDto.ContestantFeed recordViolation(Long contestId, User user, ProctoringDto.ViolationRequest req) {
        ConcurrentHashMap<Long, ProctoringDto.ContestantFeed> roster =
                contestFeeds.computeIfAbsent(contestId, k -> new ConcurrentHashMap<>());

        long now = System.currentTimeMillis();
        ProctoringDto.ContestantFeed feed = roster.computeIfAbsent(user.getId(), id -> ProctoringDto.ContestantFeed.builder()
                .userId(user.getId())
                .userName(user.getName())
                .warnings(new ArrayList<>())
                .build());

        feed.setUserName(user.getName());
        feed.setLastSeenAt(now);

        ProctoringDto.ViolationItem item = ProctoringDto.ViolationItem.builder()
                .id(now)
                .timestamp(now)
                .time(req != null && req.getTime() != null ? req.getTime() : LocalTime.now().format(TIME_FMT))
                .reason(req != null && req.getReason() != null ? req.getReason() : "Security violation detected")
                .violationType(req != null && req.getViolationType() != null ? req.getViolationType() : "PROCTOR_VIOLATION")
                .build();

        List<ProctoringDto.ViolationItem> list = feed.getWarnings() != null ? new ArrayList<>(feed.getWarnings()) : new ArrayList<>();
        list.add(0, item);
        if (list.size() > 25) {
            list = list.subList(0, 25);
        }
        feed.setWarnings(list);
        int nextCount = Math.max(feed.getWarningsCount() + 1, list.size());
        feed.setWarningsCount(nextCount);

        if (nextCount >= MAX_WARNINGS) {
            long banUntil = now + BAN_DURATION_MS;
            bannedUsers.put(user.getId(), banUntil);
            feed.setBanned(true);
            feed.setBannedUntil(banUntil);
        }

        return snapshot(feed);
    }

    public ProctoringDto.ContestantFeed handleAdminAction(Long contestId, ProctoringDto.AdminActionRequest req) {
        ConcurrentHashMap<Long, ProctoringDto.ContestantFeed> roster =
                contestFeeds.computeIfAbsent(contestId, k -> new ConcurrentHashMap<>());

        long now = System.currentTimeMillis();
        ProctoringDto.ContestantFeed feed = roster.computeIfAbsent(req.getUserId(), id -> ProctoringDto.ContestantFeed.builder()
                .userId(req.getUserId())
                .userName(req.getUserName() != null ? req.getUserName() : "Contestant #" + req.getUserId())
                .warnings(new ArrayList<>())
                .build());

        if (req.getUserName() != null && !req.getUserName().isBlank()) {
            feed.setUserName(req.getUserName());
        }

        String action = req.getAction() != null ? req.getAction().toUpperCase() : "";
        switch (action) {
            case "WARN" -> {
                ProctoringDto.ViolationItem item = ProctoringDto.ViolationItem.builder()
                        .id(now)
                        .timestamp(now)
                        .time(LocalTime.now().format(TIME_FMT))
                        .reason(req.getReason() != null ? req.getReason() : "Manual Administrator Security Warning")
                        .violationType("ADMIN_WARNING")
                        .build();
                List<ProctoringDto.ViolationItem> list = feed.getWarnings() != null ? new ArrayList<>(feed.getWarnings()) : new ArrayList<>();
                list.add(0, item);
                feed.setWarnings(list);
                int nextCount = Math.max(feed.getWarningsCount() + 1, list.size());
                feed.setWarningsCount(nextCount);
                if (nextCount >= MAX_WARNINGS) {
                    long banUntil = now + BAN_DURATION_MS;
                    bannedUsers.put(req.getUserId(), banUntil);
                    feed.setBanned(true);
                    feed.setBannedUntil(banUntil);
                }
            }
            case "BAN" -> {
                long banUntil = now + BAN_DURATION_MS;
                bannedUsers.put(req.getUserId(), banUntil);
                feed.setBanned(true);
                feed.setBannedUntil(banUntil);
                ProctoringDto.ViolationItem item = ProctoringDto.ViolationItem.builder()
                        .id(now)
                        .timestamp(now)
                        .time(LocalTime.now().format(TIME_FMT))
                        .reason(req.getReason() != null ? req.getReason() : "Manually disqualified by Contest Administrator (1-Month Ban)")
                        .violationType("ADMIN_BAN")
                        .build();
                List<ProctoringDto.ViolationItem> list = feed.getWarnings() != null ? new ArrayList<>(feed.getWarnings()) : new ArrayList<>();
                list.add(0, item);
                feed.setWarnings(list);
                feed.setWarningsCount(Math.max(MAX_WARNINGS, list.size()));
            }
            case "UNBAN" -> {
                bannedUsers.remove(req.getUserId());
                feed.setBanned(false);
                feed.setBannedUntil(null);
                feed.setWarnings(new ArrayList<>());
                feed.setWarningsCount(0);
            }
        }

        return snapshot(feed);
    }

    public List<ProctoringDto.ContestantFeed> getContestFeeds(Long contestId) {
        Map<Long, ProctoringDto.ContestantFeed> roster = contestFeeds.get(contestId);
        if (roster == null) return Collections.emptyList();
        List<ProctoringDto.ContestantFeed> result = new ArrayList<>();
        for (ProctoringDto.ContestantFeed f : roster.values()) {
            result.add(snapshot(f));
        }
        return result;
    }

    public ProctoringDto.ContestantFeed getStudentFeed(Long contestId, Long userId) {
        Map<Long, ProctoringDto.ContestantFeed> roster = contestFeeds.get(contestId);
        if (roster == null) return null;
        ProctoringDto.ContestantFeed feed = roster.get(userId);
        return feed != null ? snapshot(feed) : null;
    }

    private ProctoringDto.ContestantFeed snapshot(ProctoringDto.ContestantFeed f) {
        return ProctoringDto.ContestantFeed.builder()
                .userId(f.getUserId())
                .userName(f.getUserName())
                .frameDataUrl(f.getFrameDataUrl())
                .cameraActive(f.isCameraActive())
                .lastSeenAt(f.getLastSeenAt())
                .lastFrameAt(f.getLastFrameAt())
                .warningsCount(f.getWarningsCount())
                .isBanned(f.isBanned())
                .bannedUntil(f.getBannedUntil())
                .warnings(f.getWarnings() != null ? new ArrayList<>(f.getWarnings()) : Collections.emptyList())
                .build();
    }
}
