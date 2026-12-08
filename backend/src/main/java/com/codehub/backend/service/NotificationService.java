package com.codehub.backend.service;

import com.codehub.backend.dto.NotificationDto;
import com.codehub.backend.model.AppNotification;
import com.codehub.backend.model.Assessment;
import com.codehub.backend.model.Contest;
import com.codehub.backend.model.Problem;
import com.codehub.backend.model.User;
import com.codehub.backend.model.UserRole;
import com.codehub.backend.repository.AppNotificationRepository;
import com.codehub.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private final AppNotificationRepository notificationRepository;
    private final UserRepository userRepository;

    private static final DateTimeFormatter START_FORMATTER = DateTimeFormatter.ofPattern("MMM dd, yyyy 'at' hh:mm a");

    @Transactional
    public void notifyStudentsContestAdded(Contest contest) {
        if (contest == null) return;
        List<User> students = userRepository.findByUserRole(UserRole.STUDENT);
        if (students.isEmpty()) return;

        String whenText = contest.getStartTime() != null
                ? contest.getStartTime().format(START_FORMATTER)
                : "soon";
        String title = "New Contest Added: " + contest.getTitle();
        String msg = "Admin scheduled \"" + contest.getTitle() + "\" (" + contest.getDurationMinutes()
                + " mins) starting " + whenText + ". Open Contests to register!";

        List<AppNotification> batch = new ArrayList<>();
        for (User student : students) {
            batch.add(AppNotification.builder()
                    .user(student)
                    .contestId(contest.getId())
                    .title(title)
                    .message(msg)
                    .type("CONTEST")
                    .isRead(false)
                    .build());
        }
        notificationRepository.saveAll(batch);
    }

    @Transactional
    public void notifyAssessmentAssigned(Assessment assessment, User recipient) {
        if (assessment == null || recipient == null) {
            return;
        }
        String scheduleNote = assessment.getStartTime() != null
                ? " Starts " + assessment.getStartTime().format(START_FORMATTER)
                + (assessment.getDurationMinutes() != null ? " (" + assessment.getDurationMinutes() + " mins)" : "") + "."
                : "";
        notificationRepository.save(AppNotification.builder()
                .user(recipient)
                .assessmentId(assessment.getId())
                .title("New assessment: " + assessment.getTitle())
                .message(assessment.getCreator().getName() + " assigned you an assessment." + scheduleNote)
                .type("ASSESSMENT")
                .isRead(false)
                .build());
    }

    @Transactional
    public void notifyAdminsProblemSubmitted(Problem problem, User submitter) {
        if (problem == null) return;
        List<User> admins = userRepository.findByUserRole(UserRole.ADMIN);
        if (admins.isEmpty()) return;

        String who = submitter != null
                ? submitter.getName() + " (" + submitter.getEmail() + ")"
                : "A user";
        String title = "Problem Review Request: " + problem.getTitle();
        String msg = who + " submitted a " + problem.getDifficulty()
                + " coding problem (" + (problem.getTopic() != null ? problem.getTopic() : "General")
                + "). Review & grant approval to publish it in the Problem Catalog.";

        List<AppNotification> batch = new ArrayList<>();
        for (User admin : admins) {
            batch.add(AppNotification.builder()
                    .user(admin)
                    .problemId(problem.getId())
                    .title(title)
                    .message(msg)
                    .type("PROBLEM_REVIEW")
                    .isRead(false)
                    .build());
        }
        notificationRepository.saveAll(batch);
    }

    @Transactional
    public void notifyUserProblemReviewed(Problem problem, boolean approved, String reviewNote) {
        if (problem == null || problem.getCreatedBy() == null) return;
        User author = problem.getCreatedBy();
        if (author.getUserRole() == UserRole.ADMIN) return;

        String title = approved
                ? "Problem Approved: " + problem.getTitle()
                : "Problem Declined: " + problem.getTitle();
        String noteSuffix = (reviewNote != null && !reviewNote.trim().isEmpty())
                ? " Admin note: " + reviewNote.trim()
                : "";
        String msg = approved
                ? "Your coding problem \"" + problem.getTitle() + "\" was approved by Admin and added to the Problem Catalog!" + noteSuffix
                : "Your coding problem \"" + problem.getTitle() + "\" was not added to the Problem Catalog." + noteSuffix;

        notificationRepository.save(AppNotification.builder()
                .user(author)
                .problemId(problem.getId())
                .title(title)
                .message(msg)
                .type("PROBLEM_REVIEW_RESULT")
                .isRead(false)
                .build());
    }

    @Transactional
    public void notifyAssessmentGraded(com.codehub.backend.model.AssessmentSubmission submission, User student) {
        if (submission == null || student == null || submission.getAssessment() == null) {
            return;
        }
        int total = submission.getTotalPossiblePoints();
        int score = submission.getTotalScore();
        int pct = total > 0 ? (int) Math.round((score * 100.0) / total) : 0;
        notificationRepository.save(AppNotification.builder()
                .user(student)
                .assessmentId(submission.getAssessment().getId())
                .title("Marks ready: " + submission.getAssessment().getTitle())
                .message("You scored " + score + " / " + total + " (" + pct + "%). Proctoring warnings: "
                        + submission.getProctorWarningsCount() + ". Result summary emailed to " + student.getEmail() + ".")
                .type("ASSESSMENT")
                .isRead(false)
                .build());
    }

    @Transactional(readOnly = true)
    public NotificationDto.NotificationSummary getUserNotifications(User user) {
        if (user == null) {
            return NotificationDto.NotificationSummary.builder()
                    .unreadCount(0)
                    .notifications(List.of())
                    .build();
        }
        long unread = notificationRepository.countByUserIdAndIsReadFalse(user.getId());
        List<NotificationDto.NotificationItem> items = notificationRepository
                .findTop30ByUserIdOrderByCreatedAtDesc(user.getId())
                .stream()
                .map(n -> NotificationDto.NotificationItem.builder()
                        .id(n.getId())
                        .contestId(n.getContestId())
                        .assessmentId(n.getAssessmentId())
                        .problemId(n.getProblemId())
                        .title(n.getTitle())
                        .message(n.getMessage())
                        .type(n.getType())
                        .isRead(n.isRead())
                        .createdAt(n.getCreatedAt())
                        .build())
                .collect(Collectors.toList());

        return NotificationDto.NotificationSummary.builder()
                .unreadCount(unread)
                .notifications(items)
                .build();
    }

    @Transactional
    public void markAsRead(Long notificationId, User user) {
        if (user == null) return;
        notificationRepository.findById(notificationId).ifPresent(n -> {
            if (n.getUser().getId().equals(user.getId()) && !n.isRead()) {
                n.setRead(true);
                notificationRepository.save(n);
            }
        });
    }

    @Transactional
    public void markAllAsRead(User user) {
        if (user == null) return;
        List<AppNotification> unread = notificationRepository.findByUserIdAndIsReadFalse(user.getId());
        if (unread.isEmpty()) return;
        for (AppNotification n : unread) {
            n.setRead(true);
        }
        notificationRepository.saveAll(unread);
    }
}
