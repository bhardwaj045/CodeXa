package com.codehub.backend.service;

import com.codehub.backend.dto.ContestDto;
import com.codehub.backend.dto.SubmissionDto;
import com.codehub.backend.model.*;
import com.codehub.backend.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class ContestService {

    private final ContestRepository contestRepository;
    private final ContestProblemRepository contestProblemRepository;
    private final ContestParticipantRepository contestParticipantRepository;
    private final ProblemRepository problemRepository;
    private final SubmissionRepository submissionRepository;
    private final NotificationService notificationService;

    private static final String[] ORDER_LABELS = {"A", "B", "C", "D", "E", "F", "G", "H"};

    @Transactional
    public ContestDto.DetailResponse createContest(ContestDto.CreateRequest req, User admin) {
        int duration = (req.getDurationMinutes() != null && req.getDurationMinutes() > 0)
                ? req.getDurationMinutes() : 120; // Default 2 hours

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime startTime = req.getStartTime() != null ? req.getStartTime() : now;
        if (startTime.isBefore(now.minusMinutes(1))) {
            throw new IllegalArgumentException("Contest start date & time cannot be in the past.");
        }
        LocalDateTime endTime = startTime.plusMinutes(duration);

        // Automatically configure initial status so contest starts on its own at scheduled startTime
        ContestStatus initialStatus = now.isBefore(startTime)
                ? ContestStatus.PUBLISHED // Scheduled & ready, auto-starts when startTime arrives
                : ContestStatus.LIVE; // Auto-started live immediately if startTime is current

        Contest contest = Contest.builder()
                .title(req.getTitle())
                .description(req.getDescription())
                .startTime(startTime)
                .endTime(endTime)
                .durationMinutes(duration)
                .status(initialStatus)
                .createdBy(admin)
                .build();

        Contest saved = contestRepository.save(contest);

        // Assign problems if provided (up to 5)
        if (req.getProblemIds() != null && !req.getProblemIds().isEmpty()) {
            int order = 1;
            int defaultPoints = 100;
            for (Long probId : req.getProblemIds()) {
                Problem p = problemRepository.findById(probId).orElse(null);
                if (p != null) {
                    ContestProblem cp = ContestProblem.builder()
                            .contest(saved)
                            .problem(p)
                            .problemOrder(order)
                            .points(defaultPoints)
                            .build();
                    contestProblemRepository.save(cp);
                    order++;
                    defaultPoints += 100; // 100, 200, 300, 400, 500
                }
            }
        }

        // Notify all student users when Admin adds a new contest
        notificationService.notifyStudentsContestAdded(saved);

        return getContestDetail(saved.getId(), admin);
    }

    @Transactional
    public ContestDto.DetailResponse assignProblems(Long contestId, List<ContestDto.ProblemAssignItem> items, User admin) {
        Contest contest = contestRepository.findById(contestId)
                .orElseThrow(() -> new RuntimeException("Contest not found with ID: " + contestId));

        contestProblemRepository.deleteByContestId(contestId);

        int fallbackOrder = 1;
        for (ContestDto.ProblemAssignItem item : items) {
            Problem p = problemRepository.findById(item.getProblemId()).orElse(null);
            if (p != null) {
                int order = (item.getProblemOrder() != null && item.getProblemOrder() > 0)
                        ? item.getProblemOrder() : fallbackOrder;
                int points = (item.getPoints() != null && item.getPoints() > 0)
                        ? item.getPoints() : 100 * order;

                ContestProblem cp = ContestProblem.builder()
                        .contest(contest)
                        .problem(p)
                        .problemOrder(order)
                        .points(points)
                        .build();
                contestProblemRepository.save(cp);
                fallbackOrder++;
            }
        }

        return getContestDetail(contestId, admin);
    }

    @Transactional
    public ContestDto.SummaryResponse publishContest(Long contestId) {
        Contest contest = contestRepository.findById(contestId)
                .orElseThrow(() -> new RuntimeException("Contest not found with ID: " + contestId));

        contest.setStatus(ContestStatus.PUBLISHED);
        updateDynamicStatus(contest);
        Contest saved = contestRepository.save(contest);
        return mapToSummary(saved, null);
    }

    @Transactional
    public ContestDto.SummaryResponse startContestNow(Long contestId) {
        Contest contest = contestRepository.findById(contestId)
                .orElseThrow(() -> new RuntimeException("Contest not found with ID: " + contestId));

        LocalDateTime now = LocalDateTime.now();
        contest.setStartTime(now);
        contest.setEndTime(now.plusMinutes(contest.getDurationMinutes()));
        contest.setStatus(ContestStatus.LIVE);
        Contest saved = contestRepository.save(contest);
        return mapToSummary(saved, null);
    }

    public List<ContestDto.SummaryResponse> getAllContests(User user) {
        List<Contest> all = contestRepository.findAllByOrderByStartTimeDesc();
        LocalDateTime now = LocalDateTime.now();

        for (Contest c : all) {
            updateDynamicStatus(c);
        }

        return all.stream()
                .map(c -> mapToSummary(c, user))
                .collect(Collectors.toList());
    }

    public ContestDto.DetailResponse getContestDetail(Long contestId, User user) {
        Contest contest = contestRepository.findById(contestId)
                .orElseThrow(() -> new RuntimeException("Contest not found with ID: " + contestId));

        updateDynamicStatus(contest);

        boolean isRegistered = user != null && (user.getUserRole() == UserRole.ADMIN || contestParticipantRepository.existsByContestIdAndUserId(contestId, user.getId()));
        long totalParticipants = contestParticipantRepository.countByContestId(contestId);

        ContestParticipant currentParticipant = (user != null && user.getUserRole() != UserRole.ADMIN)
                ? contestParticipantRepository.findByContestIdAndUserId(contestId, user.getId()).orElse(null)
                : null;
        boolean isFinishedByUser = currentParticipant != null && Boolean.TRUE.equals(currentParticipant.getFinished());
        LocalDateTime userFinishedAt = currentParticipant != null ? currentParticipant.getFinishedAt() : null;

        List<ContestProblem> cpList = contestProblemRepository.findByContestIdOrderByProblemOrderAsc(contestId);

        Set<Long> solvedProblemIds = new HashSet<>();
        if (user != null && isRegistered) {
            List<Submission> userSubs = submissionRepository.findByContestIdAndUserIdOrderBySubmittedAtDesc(contestId, user.getId());
            for (Submission s : userSubs) {
                if (s.getSubmissionStatus() == SubmissionStatus.ACCEPTED) {
                    solvedProblemIds.add(s.getProblem().getId());
                }
            }
        }

        List<ContestDto.ContestProblemResponse> problemResponses = new ArrayList<>();
        // If user is not registered in the contest (and not ADMIN), they CANNOT see the contest problems or problem details!
        if (isRegistered) {
            for (int i = 0; i < cpList.size(); i++) {
                ContestProblem cp = cpList.get(i);
                Problem p = cp.getProblem();
                String label = i < ORDER_LABELS.length ? ORDER_LABELS[i] : String.valueOf(i + 1);

                problemResponses.add(ContestDto.ContestProblemResponse.builder()
                        .id(cp.getId())
                        .problemId(p.getId())
                        .title(p.getTitle())
                        .difficulty(p.getDifficulty())
                        .topic(p.getTopic())
                        .problemOrder(cp.getProblemOrder())
                        .orderLabel(label)
                        .points(cp.getPoints())
                        .isSolved(solvedProblemIds.contains(p.getId()))
                        .attemptedCount(submissionRepository.countDistinctUsersByProblemId(p.getId()))
                        .build());
            }
        }

        return ContestDto.DetailResponse.builder()
                .id(contest.getId())
                .title(contest.getTitle())
                .description(contest.getDescription())
                .startTime(contest.getStartTime())
                .endTime(contest.getEndTime())
                .durationMinutes(contest.getDurationMinutes())
                .status(contest.getStatus())
                .totalParticipants(totalParticipants)
                .isRegistered(isRegistered)
                .isFinishedByUser(isFinishedByUser)
                .userFinishedAt(userFinishedAt)
                .problems(problemResponses)
                .build();
    }

    @Transactional
    public ContestDto.SummaryResponse joinContest(Long contestId, User user) {
        Contest contest = contestRepository.findById(contestId)
                .orElseThrow(() -> new RuntimeException("Contest not found with ID: " + contestId));

        updateDynamicStatus(contest);

        if (user != null && user.getUserRole() == UserRole.ADMIN) {
            // Admins are contest organizers and do not register as contestants
            return mapToSummary(contest, user);
        }

        boolean alreadyRegistered = user != null && contestParticipantRepository.existsByContestIdAndUserId(contestId, user.getId());
        if (alreadyRegistered) {
            return mapToSummary(contest, user);
        }

        if (contest.getStatus() == ContestStatus.COMPLETED) {
            throw new RuntimeException("This contest has concluded. Problem submissions are available for practice mode.");
        }

        boolean hasStarted = contest.getStatus() == ContestStatus.LIVE
                || (contest.getStartTime() != null && !LocalDateTime.now().isBefore(contest.getStartTime()));
        if (hasStarted) {
            throw new IllegalArgumentException("Registration is closed. You cannot register after the contest has started.");
        }

        if (user != null) {
            ContestParticipant cp = ContestParticipant.builder()
                    .contest(contest)
                    .user(user)
                    .score(0)
                    .problemsSolved(0)
                    .penaltySeconds(0L)
                    .build();
            contestParticipantRepository.save(cp);
        }

        return mapToSummary(contest, user);
    }

    public boolean isUserRegisteredForContest(Long contestId, Long userId) {
        if (contestId == null || userId == null) return false;
        return contestParticipantRepository.existsByContestIdAndUserId(contestId, userId);
    }

    public boolean isUserFinishedContest(Long contestId, Long userId) {
        if (contestId == null || userId == null) return false;
        return contestParticipantRepository.findByContestIdAndUserId(contestId, userId)
                .map(p -> Boolean.TRUE.equals(p.getFinished()))
                .orElse(false);
    }

    @Transactional
    public ContestDto.DetailResponse finishContestForUser(Long contestId, User user) {
        if (user == null) {
            throw new RuntimeException("Please sign in to submit the contest.");
        }
        if (user.getUserRole() == UserRole.ADMIN) {
            return getContestDetail(contestId, user);
        }
        ContestParticipant participant = contestParticipantRepository.findByContestIdAndUserId(contestId, user.getId())
                .orElseThrow(() -> new RuntimeException("You are not registered for this contest."));

        if (!Boolean.TRUE.equals(participant.getFinished())) {
            participant.setFinished(true);
            participant.setFinishedAt(LocalDateTime.now());
            contestParticipantRepository.save(participant);
            recalculateLeaderboardRanks(contestId);
        }
        return getContestDetail(contestId, user);
    }

    @Transactional
    public void handleContestSubmission(Submission submission) {
        if (submission.getContestId() == null) return;
        if (submission.getUser() != null && submission.getUser().getUserRole() == UserRole.ADMIN) {
            // Admins do not score in contest leaderboards
            return;
        }

        Long contestId = submission.getContestId();
        Contest contest = contestRepository.findById(contestId).orElse(null);
        if (contest == null) return;

        User user = submission.getUser();
        Problem problem = submission.getProblem();

        ContestParticipant participant = contestParticipantRepository.findByContestIdAndUserId(contestId, user.getId())
                .orElseGet(() -> contestParticipantRepository.save(ContestParticipant.builder()
                        .contest(contest)
                        .user(user)
                        .score(0)
                        .problemsSolved(0)
                        .penaltySeconds(0L)
                        .build()));

        if (Boolean.TRUE.equals(participant.getFinished())) {
            return;
        }

        ContestProblem cp = contestProblemRepository.findByContestIdAndProblemId(contestId, problem.getId()).orElse(null);
        if (cp == null) return;

        // Check if user already solved this problem in this contest
        List<Submission> previousAccepted = submissionRepository.findByContestIdAndUserIdOrderBySubmittedAtDesc(contestId, user.getId())
                .stream()
                .filter(s -> s.getProblem().getId().equals(problem.getId()) && s.getSubmissionStatus() == SubmissionStatus.ACCEPTED && !s.getId().equals(submission.getId()))
                .toList();

        if (previousAccepted.isEmpty() && submission.getSubmissionStatus() == SubmissionStatus.ACCEPTED) {
            // First time solving this problem in contest!
            participant.setScore(participant.getScore() + cp.getPoints());
            participant.setProblemsSolved(participant.getProblemsSolved() + 1);

            // Calculate penalty time (minutes since contest start + 20 min per failed attempt)
            LocalDateTime subTime = submission.getSubmittedAt() != null ? submission.getSubmittedAt() : LocalDateTime.now();
            long minutesSinceStart = Math.max(0, Duration.between(contest.getStartTime(), subTime).toMinutes());
            long failedAttempts = submissionRepository.findByContestIdAndUserIdOrderBySubmittedAtDesc(contestId, user.getId())
                    .stream()
                    .filter(s -> s.getProblem().getId().equals(problem.getId()) && s.getSubmissionStatus() != SubmissionStatus.ACCEPTED && s.getSubmittedAt() != null && s.getSubmittedAt().isBefore(subTime))
                    .count();

            long penaltyAddition = minutesSinceStart + (failedAttempts * 20);
            participant.setPenaltySeconds(participant.getPenaltySeconds() + (penaltyAddition * 60));
            contestParticipantRepository.save(participant);

            // Update rank positions for all participants in this contest
            recalculateLeaderboardRanks(contestId);
        }
    }

    public List<ContestDto.LeaderboardEntryResponse> getContestLeaderboard(Long contestId, User user) {
        // If user is not registered in this contest (and not ADMIN), they CANNOT see contestant details or leaderboard!
        if (user == null) {
            return Collections.emptyList();
        }
        boolean isAuthorized = user.getUserRole() == UserRole.ADMIN || contestParticipantRepository.existsByContestIdAndUserId(contestId, user.getId());
        if (!isAuthorized) {
            return Collections.emptyList();
        }

        List<ContestParticipant> participants = contestParticipantRepository.findByContestIdOrderByScoreDescPenaltySecondsAsc(contestId);
        List<ContestProblem> cpList = contestProblemRepository.findByContestIdOrderByProblemOrderAsc(contestId);
        List<Submission> allContestSubs = submissionRepository.findByContestIdOrderBySubmittedAtDesc(contestId);

        List<ContestDto.LeaderboardEntryResponse> result = new ArrayList<>();
        int rank = 1;

        for (ContestParticipant p : participants) {
            if (p.getUser() != null && p.getUser().getUserRole() == UserRole.ADMIN) {
                continue; // Do not include administrators on the contestant leaderboard
            }
            Map<Long, ContestDto.ProblemScoreStatus> problemMap = new HashMap<>();

            for (ContestProblem cp : cpList) {
                Long probId = cp.getProblem().getId();
                List<Submission> probSubs = allContestSubs.stream()
                        .filter(s -> s.getUser().getId().equals(p.getUser().getId()) && s.getProblem().getId().equals(probId))
                        .sorted(Comparator.comparing(Submission::getSubmittedAt))
                        .toList();

                boolean solved = false;
                int attempts = 0;
                Long solvedMins = null;

                for (Submission s : probSubs) {
                    attempts++;
                    if (s.getSubmissionStatus() == SubmissionStatus.ACCEPTED) {
                        solved = true;
                        solvedMins = Math.max(0, Duration.between(cp.getContest().getStartTime(), s.getSubmittedAt()).toMinutes());
                        break;
                    }
                }

                problemMap.put(probId, ContestDto.ProblemScoreStatus.builder()
                        .solved(solved)
                        .points(solved ? cp.getPoints() : 0)
                        .attempts(attempts)
                        .solvedMinutes(solvedMins)
                        .build());
            }

            result.add(ContestDto.LeaderboardEntryResponse.builder()
                    .rank(rank++)
                    .userId(p.getUser().getId())
                    .userName(p.getUser().getName())
                    .score(p.getScore())
                    .problemsSolved(p.getProblemsSolved())
                    .penaltyMinutes(p.getPenaltySeconds() / 60)
                    .finished(Boolean.TRUE.equals(p.getFinished()))
                    .finishedAt(p.getFinishedAt())
                    .problemResults(problemMap)
                    .build());
        }

        return result;
    }

    public List<SubmissionDto.Response> getContestSubmissions(Long contestId, User user) {
        // If user is not registered in this contest (and not ADMIN), they CANNOT see contestant submissions!
        if (user == null) {
            return Collections.emptyList();
        }
        boolean isAuthorized = user.getUserRole() == UserRole.ADMIN || contestParticipantRepository.existsByContestIdAndUserId(contestId, user.getId());
        if (!isAuthorized) {
            return Collections.emptyList();
        }

        return submissionRepository.findByContestIdOrderBySubmittedAtDesc(contestId).stream()
                .map(s -> SubmissionDto.Response.builder()
                        .id(s.getId())
                        .userId(s.getUser().getId())
                        .userName(s.getUser().getName())
                        .problemId(s.getProblem().getId())
                        .problemTitle(s.getProblem().getTitle())
                        .programmingLanguage(s.getProgrammingLanguage())
                        .submissionStatus(s.getSubmissionStatus())
                        .executionTimeMs(s.getExecutionTimeMs())
                        .memoryUsedKb(s.getMemoryUsedKb())
                        .submittedAt(s.getSubmittedAt())
                        .contestId(s.getContestId())
                        .sourceCode(s.getSourceCode())
                        .build())
                .collect(Collectors.toList());
    }

    private void recalculateLeaderboardRanks(Long contestId) {
        List<ContestParticipant> list = contestParticipantRepository.findByContestIdOrderByScoreDescPenaltySecondsAsc(contestId);
        int pos = 1;
        for (ContestParticipant cp : list) {
            cp.setRankPosition(pos++);
            contestParticipantRepository.save(cp);
        }
    }

    /**
     * Automatic background scheduler: Runs every 5 seconds to automatically transition contests
     * from PUBLISHED -> LIVE when scheduled startTime arrives, and LIVE -> COMPLETED when endTime arrives.
     * No administrator manual action is required.
     */
    @Scheduled(fixedRate = 5000)
    @Transactional
    public void autoTransitionContestStatuses() {
        List<Contest> all = contestRepository.findAll();
        LocalDateTime now = LocalDateTime.now();
        for (Contest c : all) {
            if (c.getStatus() != ContestStatus.DRAFT) {
                if (now.isBefore(c.getStartTime()) && c.getStatus() != ContestStatus.PUBLISHED) {
                    c.setStatus(ContestStatus.PUBLISHED);
                    contestRepository.save(c);
                } else if (now.isAfter(c.getEndTime()) && c.getStatus() != ContestStatus.COMPLETED) {
                    c.setStatus(ContestStatus.COMPLETED);
                    contestRepository.save(c);
                } else if (!now.isBefore(c.getStartTime()) && !now.isAfter(c.getEndTime()) && c.getStatus() != ContestStatus.LIVE) {
                    c.setStatus(ContestStatus.LIVE);
                    contestRepository.save(c);
                    log.info("Contest '{}' (ID: {}) automatically transitioned to LIVE at scheduled time {}", c.getTitle(), c.getId(), c.getStartTime());
                }
            }
        }
    }

    private void updateDynamicStatus(Contest contest) {
        LocalDateTime now = LocalDateTime.now();
        if (contest.getStatus() != ContestStatus.DRAFT) {
            if (now.isBefore(contest.getStartTime())) {
                contest.setStatus(ContestStatus.PUBLISHED);
            } else if (now.isAfter(contest.getEndTime())) {
                contest.setStatus(ContestStatus.COMPLETED);
            } else {
                contest.setStatus(ContestStatus.LIVE);
            }
        }
    }

    private ContestDto.SummaryResponse mapToSummary(Contest c, User user) {
        ContestParticipant participant = (user != null)
                ? contestParticipantRepository.findByContestIdAndUserId(c.getId(), user.getId()).orElse(null)
                : null;
        boolean isReg = participant != null;
        boolean isFin = participant != null && Boolean.TRUE.equals(participant.getFinished());
        long partCount = contestParticipantRepository.countByContestId(c.getId());
        int probCount = contestProblemRepository.findByContestIdOrderByProblemOrderAsc(c.getId()).size();

        return ContestDto.SummaryResponse.builder()
                .id(c.getId())
                .title(c.getTitle())
                .description(c.getDescription())
                .startTime(c.getStartTime())
                .endTime(c.getEndTime())
                .durationMinutes(c.getDurationMinutes())
                .status(c.getStatus())
                .totalProblems(probCount)
                .totalParticipants(partCount)
                .isRegistered(isReg)
                .isFinishedByUser(isFin)
                .createdByName(c.getCreatedBy() != null ? c.getCreatedBy().getName() : "Admin")
                .build();
    }
}
