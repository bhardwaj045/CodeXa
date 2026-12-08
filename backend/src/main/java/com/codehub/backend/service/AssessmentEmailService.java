package com.codehub.backend.service;

import com.codehub.backend.model.*;
import com.codehub.backend.repository.AssessmentEmailLogRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.format.DateTimeFormatter;

@Service
@RequiredArgsConstructor
public class AssessmentEmailService {

    private static final Logger log = LoggerFactory.getLogger(AssessmentEmailService.class);
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("MMM dd, yyyy hh:mm a");

    private final AssessmentEmailLogRepository emailLogRepository;

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @Value("${app.frontend.base-url:http://localhost:5173}")
    private String frontendBaseUrl;

    @Value("${app.mail.from:no-reply@codexa.dev}")
    private String fromAddress;

    @Value("${spring.mail.host:}")
    private String mailHost;

    @Transactional
    public void sendAssessmentInviteEmail(Assessment assessment, User recipient) {
        if (assessment == null || recipient == null || recipient.getEmail() == null) {
            return;
        }
        String base = frontendBaseUrl.endsWith("/") ? frontendBaseUrl.substring(0, frontendBaseUrl.length() - 1) : frontendBaseUrl;
        String examUrl = base + "/assessments/" + assessment.getId();

        StringBuilder body = new StringBuilder();
        body.append("Hello ").append(recipient.getName() != null ? recipient.getName() : "Student").append(",\n\n");
        body.append(assessment.getCreator().getName())
                .append(" has invited you to take a proctored assessment on CodeXa: \"")
                .append(assessment.getTitle()).append("\".\n\n");
        if (assessment.getStartTime() != null) {
            body.append("Exam Start Time: ").append(assessment.getStartTime().format(DATE_FMT)).append("\n");
        } else {
            body.append("Exam Start Time: Available Immediately\n");
        }
        if (assessment.getDurationMinutes() != null && assessment.getDurationMinutes() > 0) {
            body.append("Duration: ").append(assessment.getDurationMinutes()).append(" minutes\n");
        }
        if (assessment.getMaxStartDelayMinutes() != null) {
            body.append("Maximum Delay to Start: ").append(assessment.getMaxStartDelayMinutes()).append(" minutes after start time\n");
        }
        body.append("Proctoring: ").append(assessment.isProctored() ? "Full Proctored Exam (Fullscreen, Tab-Switch & Camera Monitoring)" : "Standard").append("\n\n");
        body.append("Open your assessment using this link:\n").append(examUrl).append("\n\n");
        body.append("Best of luck,\nCodeXa Assessment Platform");

        String subject = "Assessment Invitation: " + assessment.getTitle();
        boolean sentSmtp = trySendSmtp(recipient.getEmail(), subject, body.toString());

        emailLogRepository.save(AssessmentEmailLog.builder()
                .assessmentId(assessment.getId())
                .recipientEmail(recipient.getEmail())
                .emailType("INVITE")
                .subject(subject)
                .body(body.toString())
                .examUrl(examUrl)
                .deliveredViaSmtp(sentSmtp)
                .build());
    }

    @Transactional
    public void sendAssessmentMarksEmail(AssessmentSubmission submission, Assessment assessment, User student) {
        if (submission == null || assessment == null || student == null || student.getEmail() == null) {
            return;
        }
        String base = frontendBaseUrl.endsWith("/") ? frontendBaseUrl.substring(0, frontendBaseUrl.length() - 1) : frontendBaseUrl;
        String historyUrl = base + "/assessments";

        int total = submission.getTotalPossiblePoints();
        int score = submission.getTotalScore();
        int pct = total > 0 ? (int) Math.round((score * 100.0) / total) : 0;

        StringBuilder body = new StringBuilder();
        body.append("Hello ").append(student.getName() != null ? student.getName() : "Student").append(",\n\n");
        body.append("Your submission for the assessment \"").append(assessment.getTitle()).append("\" has been graded.\n\n");
        body.append("Total Marks: ").append(score).append(" / ").append(total).append(" (").append(pct).append("%)\n");
        if (submission.getQuizTotalPoints() > 0) {
            body.append("Quiz Score: ").append(submission.getQuizScore()).append(" / ").append(submission.getQuizTotalPoints()).append("\n");
        }
        if (submission.getAiTotalPoints() > 0) {
            body.append("AI-Graded Written Questions Score: ").append(submission.getAiGradedScore()).append(" / ").append(submission.getAiTotalPoints()).append("\n");
        }
        body.append("Proctoring Warnings Recorded: ").append(submission.getProctorWarningsCount()).append("\n\n");

        boolean hasAiAnswers = submission.getAnswers().stream().anyMatch(AssessmentAnswer::isGradedByAi);
        if (hasAiAnswers) {
            body.append("--- Written Answer AI Evaluation ---\n");
            for (AssessmentAnswer ans : submission.getAnswers()) {
                if (ans.isGradedByAi()) {
                    body.append("- Question: ").append(ans.getQuestion().getPrompt()).append("\n");
                    body.append("  Verdict: ").append(ans.getAiVerdict())
                            .append(" (").append(ans.getAwardedPoints()).append("/").append(ans.getMaxPoints()).append(" marks)\n");
                    if (ans.getAiFeedback() != null && !ans.getAiFeedback().isBlank()) {
                        body.append("  AI Feedback: ").append(ans.getAiFeedback()).append("\n");
                    }
                }
            }
            body.append("\n");
        }

        body.append("View your full assessment report in your Assessment History:\n").append(historyUrl).append("\n\n");
        body.append("Regards,\nCodeXa Assessment Platform");

        String subject = "Assessment Result & Marks: " + assessment.getTitle() + " (" + score + "/" + total + ")";
        boolean sentSmtp = trySendSmtp(student.getEmail(), subject, body.toString());

        emailLogRepository.save(AssessmentEmailLog.builder()
                .assessmentId(assessment.getId())
                .recipientEmail(student.getEmail())
                .emailType("MARKS_RESULT")
                .subject(subject)
                .body(body.toString())
                .examUrl(historyUrl)
                .deliveredViaSmtp(sentSmtp)
                .build());
    }

    private boolean trySendSmtp(String to, String subject, String body) {
        if (mailSender == null || mailHost == null || mailHost.isBlank()) {
            log.info("[AssessmentEmail] SMTP host not configured; recorded email in assessment_email_logs for {} -> {}", to, subject);
            return false;
        }
        try {
            SimpleMailMessage msg = new SimpleMailMessage();
            msg.setFrom(fromAddress);
            msg.setTo(to);
            msg.setSubject(subject);
            msg.setText(body);
            mailSender.send(msg);
            log.info("[AssessmentEmail] Sent email via SMTP ({}) to {} -> {}", mailHost, to, subject);
            return true;
        } catch (MailException ex) {
            log.warn("[AssessmentEmail] SMTP delivery failed for {}: {}", to, ex.getMessage());
            return false;
        }
    }
}
