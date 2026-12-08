package com.codehub.backend.service;

import com.codehub.backend.dto.AuthDto;
import com.codehub.backend.model.EmailVerificationOtp;
import com.codehub.backend.repository.EmailVerificationOtpRepository;
import com.codehub.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class EmailOtpService {

    private static final Logger log = LoggerFactory.getLogger(EmailOtpService.class);
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final String EMAIL_REGEX = "^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,63}$";

    public static final String PURPOSE_REGISTER = "REGISTER";
    public static final String PURPOSE_FORGOT_PASSWORD = "FORGOT_PASSWORD";
    public static final String PROVIDER_SUPABASE = "SUPABASE";
    public static final String PROVIDER_SMTP = "SMTP";
    public static final String PROVIDER_LOCAL = "LOCAL";
    public static final int OTP_EXPIRY_MINUTES = 10;
    public static final int MAX_VERIFY_ATTEMPTS = 5;

    private final EmailVerificationOtpRepository otpRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final SupabaseAuthClient supabaseAuthClient;

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @Value("${app.mail.from:no-reply@codexa.dev}")
    private String fromAddress;

    @Value("${spring.mail.host:}")
    private String mailHost;

    @Transactional
    public AuthDto.EmailOtpResponse sendOtp(String rawEmail, String rawPurpose) {
        String email = normalizeAndValidateEmail(rawEmail);
        String purpose = normalizeAndValidatePurpose(rawPurpose);

        if (PURPOSE_REGISTER.equals(purpose)) {
            if (userRepository.existsByEmail(email) || userRepository.findByEmail(rawEmail.trim()).isPresent()) {
                throw new RuntimeException("This email is already registered: " + email + ". Please sign in instead.");
            }
        } else if (PURPOSE_FORGOT_PASSWORD.equals(purpose)) {
            boolean exists = userRepository.findByEmail(email).isPresent()
                    || userRepository.findByEmail(rawEmail.trim()).isPresent();
            if (!exists) {
                throw new RuntimeException("No registered account found with email: " + email);
            }
        }

        // Invalidate any older active OTPs for this (email, purpose)
        List<EmailVerificationOtp> previousOtps = otpRepository.findByEmailAndPurposeAndUsedFalse(email, purpose);
        if (!previousOtps.isEmpty()) {
            for (EmailVerificationOtp old : previousOtps) {
                old.setUsed(true);
            }
            otpRepository.saveAll(previousOtps);
        }

        if (supabaseAuthClient.isConfigured()) {
            supabaseAuthClient.sendEmailOtp(email);
            otpRepository.save(EmailVerificationOtp.builder()
                    .email(email)
                    .purpose(purpose)
                    .otpHash(passwordEncoder.encode("PENDING_SUPABASE"))
                    .attempts(0)
                    .verified(false)
                    .used(false)
                    .deliveredViaSmtp(true)
                    .provider(PROVIDER_SUPABASE)
                    .expiresAt(LocalDateTime.now().plusMinutes(OTP_EXPIRY_MINUTES))
                    .build());

            return AuthDto.EmailOtpResponse.builder()
                    .message("Verification code sent to " + email + " via Supabase. Please check your inbox.")
                    .deliveredViaSmtp(true)
                    .expiresInSeconds(OTP_EXPIRY_MINUTES * 60)
                    .verified(false)
                    .build();
        }

        String otp = String.format("%06d", SECURE_RANDOM.nextInt(1_000_000));
        boolean deliveredViaSmtp = sendEmailMessage(email, purpose, otp);
        String provider = deliveredViaSmtp ? PROVIDER_SMTP : PROVIDER_LOCAL;

        otpRepository.save(EmailVerificationOtp.builder()
                .email(email)
                .purpose(purpose)
                .otpHash(passwordEncoder.encode(otp))
                .attempts(0)
                .verified(false)
                .used(false)
                .deliveredViaSmtp(deliveredViaSmtp)
                .provider(provider)
                .expiresAt(LocalDateTime.now().plusMinutes(OTP_EXPIRY_MINUTES))
                .build());

        if (deliveredViaSmtp) {
            return AuthDto.EmailOtpResponse.builder()
                    .message("Verification code sent to " + email + ". Please check your inbox.")
                    .deliveredViaSmtp(true)
                    .expiresInSeconds(OTP_EXPIRY_MINUTES * 60)
                    .verified(false)
                    .build();
        }

        return AuthDto.EmailOtpResponse.builder()
                .message("Email delivery is not configured on this server; use the generated local verification code.")
                .deliveredViaSmtp(false)
                .expiresInSeconds(OTP_EXPIRY_MINUTES * 60)
                .previewOtp(otp)
                .verified(false)
                .build();
    }

    @Transactional(noRollbackFor = RuntimeException.class)
    public AuthDto.EmailOtpResponse verifyOtp(String rawEmail, String rawPurpose, String rawOtp) {
        String email = normalizeAndValidateEmail(rawEmail);
        String purpose = normalizeAndValidatePurpose(rawPurpose);
        String otp = rawOtp != null ? rawOtp.trim() : "";
        if (otp.isBlank()) {
            throw new RuntimeException("Please enter the email verification code.");
        }

        EmailVerificationOtp record = loadValidActiveRecord(email, purpose);
        if (PROVIDER_SUPABASE.equals(record.getProvider())) {
            if (record.isVerified()) {
                assertOtpMatchesLocalHash(record, otp);
            } else {
                verifyWithSupabaseOrRecordAttempt(record, email, otp);
                record.setVerified(true);
                record.setOtpHash(passwordEncoder.encode(otp));
                otpRepository.save(record);
            }
        } else {
            assertOtpMatchesLocalHash(record, otp);
            record.setVerified(true);
            otpRepository.save(record);
        }

        return AuthDto.EmailOtpResponse.builder()
                .message("Email verified successfully.")
                .deliveredViaSmtp(record.isDeliveredViaSmtp())
                .expiresInSeconds(OTP_EXPIRY_MINUTES * 60)
                .verified(true)
                .build();
    }

    @Transactional(noRollbackFor = RuntimeException.class)
    public void consumeOtpForCompletion(String rawEmail, String rawPurpose, String rawOtp) {
        String email = normalizeAndValidateEmail(rawEmail);
        String purpose = normalizeAndValidatePurpose(rawPurpose);
        EmailVerificationOtp record = loadValidActiveRecord(email, purpose);
        String otp = rawOtp != null ? rawOtp.trim() : "";

        if (PROVIDER_SUPABASE.equals(record.getProvider())) {
            if (record.isVerified()) {
                if (!otp.isBlank()) {
                    assertOtpMatchesLocalHash(record, otp);
                }
            } else {
                if (otp.isBlank()) {
                    throw new RuntimeException("Email verification code (OTP) is required. Please check your inbox.");
                }
                verifyWithSupabaseOrRecordAttempt(record, email, otp);
            }
        } else {
            if (!otp.isBlank()) {
                assertOtpMatchesLocalHash(record, otp);
            } else if (!record.isVerified()) {
                throw new RuntimeException("Email verification code (OTP) is required. Please verify your email first.");
            }
        }

        record.setVerified(true);
        record.setUsed(true);
        otpRepository.save(record);
    }

    private void verifyWithSupabaseOrRecordAttempt(EmailVerificationOtp record, String email, String otp) {
        try {
            supabaseAuthClient.verifyEmailOtp(email, otp);
        } catch (RuntimeException ex) {
            int nextAttempts = record.getAttempts() + 1;
            record.setAttempts(nextAttempts);
            if (nextAttempts >= MAX_VERIFY_ATTEMPTS) {
                record.setUsed(true);
            }
            otpRepository.save(record);
            if (nextAttempts >= MAX_VERIFY_ATTEMPTS) {
                throw new RuntimeException("Incorrect verification code. Too many attempts — please request a new code.");
            }
            throw ex;
        }
    }

    private EmailVerificationOtp loadValidActiveRecord(String email, String purpose) {
        EmailVerificationOtp record = otpRepository
                .findTopByEmailAndPurposeAndUsedFalseOrderByCreatedAtDesc(email, purpose)
                .orElseThrow(() -> new RuntimeException("Please request an email verification code first."));

        if (record.getExpiresAt().isBefore(LocalDateTime.now())) {
            record.setUsed(true);
            otpRepository.save(record);
            throw new RuntimeException("Verification code has expired. Please request a new code.");
        }

        if (record.getAttempts() >= MAX_VERIFY_ATTEMPTS) {
            record.setUsed(true);
            otpRepository.save(record);
            throw new RuntimeException("Too many incorrect verification attempts. Please request a new code.");
        }
        return record;
    }

    private void assertOtpMatchesLocalHash(EmailVerificationOtp record, String otp) {
        if (!passwordEncoder.matches(otp, record.getOtpHash())) {
            int nextAttempts = record.getAttempts() + 1;
            record.setAttempts(nextAttempts);
            if (nextAttempts >= MAX_VERIFY_ATTEMPTS) {
                record.setUsed(true);
            }
            otpRepository.save(record);
            if (nextAttempts >= MAX_VERIFY_ATTEMPTS) {
                throw new RuntimeException("Incorrect verification code. Too many attempts — please request a new code.");
            }
            throw new RuntimeException("Incorrect email verification code. Please check the code and try again.");
        }
    }

    private boolean sendEmailMessage(String to, String purpose, String otp) {
        boolean smtpConfigured = mailSender != null && mailHost != null && !mailHost.isBlank();
        if (!smtpConfigured) {
            log.info("[EmailOtp] SMTP/Supabase not configured; generated {} OTP {} for {}", purpose, otp, to);
            return false;
        }

        String actionLabel = PURPOSE_REGISTER.equals(purpose)
                ? "complete your CodeXa registration"
                : "reset your CodeXa account password";
        String subject = PURPOSE_REGISTER.equals(purpose)
                ? "CodeXa Registration Verification Code: " + otp
                : "CodeXa Password Reset Code: " + otp;

        String body = "Hello,\n\n"
                + "Use the following 6-digit verification code to " + actionLabel + ":\n\n"
                + otp + "\n\n"
                + "This code will expire in " + OTP_EXPIRY_MINUTES + " minutes.\n"
                + "If you did not request this, you can safely ignore this email.\n\n"
                + "Regards,\nCodeXa Security";

        try {
            SimpleMailMessage msg = new SimpleMailMessage();
            msg.setFrom(fromAddress);
            msg.setTo(to);
            msg.setSubject(subject);
            msg.setText(body);
            mailSender.send(msg);
            return true;
        } catch (MailException ex) {
            log.warn("[EmailOtp] SMTP delivery failed for {} ({}): {}", to, purpose, ex.getMessage());
            throw new RuntimeException("Failed to send verification email via SMTP. Check your mail credentials or try again.");
        }
    }

    private String normalizeAndValidateEmail(String rawEmail) {
        String email = rawEmail != null ? rawEmail.trim().toLowerCase(Locale.ROOT) : "";
        if (email.isBlank() || !email.matches(EMAIL_REGEX)) {
            throw new RuntimeException("Invalid email format. Please enter a valid email address (e.g. name@example.com).");
        }
        return email;
    }

    private String normalizeAndValidatePurpose(String rawPurpose) {
        String purpose = rawPurpose != null ? rawPurpose.trim().toUpperCase(Locale.ROOT) : "";
        if (!PURPOSE_REGISTER.equals(purpose) && !PURPOSE_FORGOT_PASSWORD.equals(purpose)) {
            throw new RuntimeException("Unsupported verification purpose. Use REGISTER or FORGOT_PASSWORD.");
        }
        return purpose;
    }
}
