package com.codehub.backend;

import com.codehub.backend.dto.AuthDto;
import com.codehub.backend.model.User;
import com.codehub.backend.model.UserRole;
import com.codehub.backend.repository.EmailVerificationOtpRepository;
import com.codehub.backend.repository.UserRepository;
import com.codehub.backend.service.EmailOtpService;
import com.codehub.backend.service.SupabaseAuthClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:auth_otp_test_db;DB_CLOSE_DELAY=-1;MODE=MySQL",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.flyway.enabled=false",
        "app.supabase.url=",
        "app.supabase.publishable-key=",
        "spring.mail.host=",
        "spring.mail.username=",
        "spring.mail.password="
})
class AuthEmailOtpIntegrationTest {

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private EmailVerificationOtpRepository otpRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private EmailOtpService emailOtpService;

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = JsonMapper.builder().build();

    @BeforeEach
    void setup() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();
        otpRepository.deleteAll();
    }

    @Test
    void registrationRequiresEmailOtp_andLoginRemainsPasswordOnly() throws Exception {
        String newEmail = "otp_reg_user@codexa.dev";
        userRepository.findByEmail(newEmail).ifPresent(userRepository::delete);

        // 1. Registering without OTP fails
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(AuthDto.RegisterRequest.builder()
                                .name("OTP User")
                                .email(newEmail)
                                .password("Secret123")
                                .userRole(UserRole.STUDENT)
                                .build())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("verification code")));

        // 2. Send registration OTP
        MvcResult sendRes = mockMvc.perform(post("/api/auth/email-otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(AuthDto.SendEmailOtpRequest.builder()
                                .email(newEmail)
                                .purpose("REGISTER")
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deliveredViaSmtp").value(false))
                .andExpect(jsonPath("$.previewOtp", hasLength(6)))
                .andReturn();

        JsonNode sendJson = objectMapper.readTree(sendRes.getResponse().getContentAsString());
        String otp = sendJson.get("previewOtp").asText();

        // 3. Wrong OTP fails
        mockMvc.perform(post("/api/auth/email-otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(AuthDto.VerifyEmailOtpRequest.builder()
                                .email(newEmail)
                                .purpose("REGISTER")
                                .otp("000000".equals(otp) ? "111111" : "000000")
                                .build())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("Incorrect")));

        // 4. Correct OTP verifies cleanly
        mockMvc.perform(post("/api/auth/email-otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(AuthDto.VerifyEmailOtpRequest.builder()
                                .email(newEmail)
                                .purpose("REGISTER")
                                .otp(otp)
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true));

        // 5. Register with verified OTP succeeds and issues JWT
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(AuthDto.RegisterRequest.builder()
                                .name("OTP User")
                                .email(newEmail)
                                .password("Secret123")
                                .userRole(UserRole.STUDENT)
                                .otp(otp)
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token", not(blankOrNullString())))
                .andExpect(jsonPath("$.email").value(newEmail));

        // 6. Sending OTP for an already-registered email is blocked
        mockMvc.perform(post("/api/auth/email-otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(AuthDto.SendEmailOtpRequest.builder()
                                .email(newEmail)
                                .purpose("REGISTER")
                                .build())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("already registered")));

        // 7. Standard login works with password ONLY (no OTP required)
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(AuthDto.LoginRequest.builder()
                                .email(newEmail)
                                .password("Secret123")
                                .requestedRole(UserRole.STUDENT)
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token", not(blankOrNullString())));
    }

    @Test
    void forgotPasswordRequiresEmailOtp_andUpdatesPasswordOnValidOtp() throws Exception {
        String targetEmail = "otp_forgot_user@codexa.dev";
        userRepository.findByEmail(targetEmail).ifPresent(userRepository::delete);
        userRepository.save(User.builder()
                .name("Forgot OTP User")
                .email(targetEmail)
                .passwordHash(passwordEncoder.encode("OldPass123"))
                .userRole(UserRole.STUDENT)
                .build());

        // 1. Unknown email fails on forgot-password OTP send
        mockMvc.perform(post("/api/auth/email-otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(AuthDto.SendEmailOtpRequest.builder()
                                .email("missing_user_xyz@codexa.dev")
                                .purpose("FORGOT_PASSWORD")
                                .build())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("No registered account")));

        // 2. Resetting password without OTP fails
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(AuthDto.ResetPasswordRequest.builder()
                                .email(targetEmail)
                                .newPassword("NewPass456")
                                .build())))
                .andExpect(status().isBadRequest());

        // 3. Send FORGOT_PASSWORD OTP
        MvcResult sendRes = mockMvc.perform(post("/api/auth/email-otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(AuthDto.SendEmailOtpRequest.builder()
                                .email(targetEmail)
                                .purpose("FORGOT_PASSWORD")
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.previewOtp", hasLength(6)))
                .andReturn();

        String otp = objectMapper.readTree(sendRes.getResponse().getContentAsString()).get("previewOtp").asText();

        // 4. Wrong OTP fails and leaves old password active
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(AuthDto.ResetPasswordRequest.builder()
                                .email(targetEmail)
                                .otp("000000".equals(otp) ? "999999" : "000000")
                                .newPassword("NewPass456")
                                .build())))
                .andExpect(status().isBadRequest());

        // 5. Reset password with valid OTP succeeds
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(AuthDto.ResetPasswordRequest.builder()
                                .email(targetEmail)
                                .otp(otp)
                                .newPassword("NewPass456")
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message", containsString("successfully")));

        // 6. Reusing the consumed OTP fails
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(AuthDto.ResetPasswordRequest.builder()
                                .email(targetEmail)
                                .otp(otp)
                                .newPassword("AnotherPass789")
                                .build())))
                .andExpect(status().isBadRequest());

        // 7. New password signs in cleanly without OTP; old password fails
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(AuthDto.LoginRequest.builder()
                                .email(targetEmail)
                                .password("OldPass123")
                                .requestedRole(UserRole.STUDENT)
                                .build())))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(AuthDto.LoginRequest.builder()
                                .email(targetEmail)
                                .password("NewPass456")
                                .requestedRole(UserRole.STUDENT)
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token", not(blankOrNullString())));
    }

    @Test
    void smtpDeliveryOmitsPreviewOtpWhenMailHostIsConfigured() {
        String smtpEmail = "smtp_verified_user@codexa.dev";
        userRepository.findByEmail(smtpEmail).ifPresent(userRepository::delete);

        JavaMailSender mockMailSender = mock(JavaMailSender.class);
        Object originalSender = ReflectionTestUtils.getField(emailOtpService, "mailSender");
        Object originalHost = ReflectionTestUtils.getField(emailOtpService, "mailHost");
        try {
            ReflectionTestUtils.setField(emailOtpService, "mailSender", mockMailSender);
            ReflectionTestUtils.setField(emailOtpService, "mailHost", "smtp.example.com");

            AuthDto.EmailOtpResponse response = emailOtpService.sendOtp(smtpEmail, EmailOtpService.PURPOSE_REGISTER);
            assertTrue(response.isDeliveredViaSmtp());
            assertNull(response.getPreviewOtp());

            ArgumentCaptor<SimpleMailMessage> msgCaptor = ArgumentCaptor.forClass(SimpleMailMessage.class);
            verify(mockMailSender, times(1)).send(msgCaptor.capture());
            assertArrayEquals(new String[]{smtpEmail}, msgCaptor.getValue().getTo());
            assertTrue(msgCaptor.getValue().getSubject().contains("Registration Verification Code"));
        } finally {
            ReflectionTestUtils.setField(emailOtpService, "mailSender", originalSender);
            ReflectionTestUtils.setField(emailOtpService, "mailHost", originalHost);
        }
    }

    @Test
    void supabaseOtpFlow_verifiesOnceAndCompletesRegistrationWithoutDuplicateVerifyCall() throws Exception {
        String supaEmail = "supa_otp_user@codexa.dev";
        userRepository.findByEmail(supaEmail).ifPresent(userRepository::delete);

        SupabaseAuthClient mockSupabase = mock(SupabaseAuthClient.class);
        when(mockSupabase.isConfigured()).thenReturn(true);
        Object originalSupabase = ReflectionTestUtils.getField(emailOtpService, "supabaseAuthClient");
        try {
            ReflectionTestUtils.setField(emailOtpService, "supabaseAuthClient", mockSupabase);

            // 1. Send OTP via Supabase
            mockMvc.perform(post("/api/auth/email-otp/send")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(AuthDto.SendEmailOtpRequest.builder()
                                    .email(supaEmail)
                                    .purpose("REGISTER")
                                    .build())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.deliveredViaSmtp").value(true))
                    .andExpect(jsonPath("$.previewOtp").value(nullValue()))
                    .andExpect(jsonPath("$.message", containsString("Supabase")));

            verify(mockSupabase, times(1)).sendEmailOtp(supaEmail);

            // 2. Verify OTP button calls Supabase verify once
            mockMvc.perform(post("/api/auth/email-otp/verify")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(AuthDto.VerifyEmailOtpRequest.builder()
                                    .email(supaEmail)
                                    .purpose("REGISTER")
                                    .otp("654321")
                                    .build())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.verified").value(true));

            verify(mockSupabase, times(1)).verifyEmailOtp(supaEmail, "654321");

            // 3. Final register consumes the already-verified record WITHOUT re-calling Supabase verify
            mockMvc.perform(post("/api/auth/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(AuthDto.RegisterRequest.builder()
                                    .name("Supabase Verified Student")
                                    .email(supaEmail)
                                    .password("SupaPass123")
                                    .userRole(UserRole.STUDENT)
                                    .otp("654321")
                                    .build())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.email").value(supaEmail))
                    .andExpect(jsonPath("$.token", not(blankOrNullString())));

            verify(mockSupabase, times(1)).verifyEmailOtp(supaEmail, "654321");
        } finally {
            ReflectionTestUtils.setField(emailOtpService, "supabaseAuthClient", originalSupabase);
        }
    }
}
