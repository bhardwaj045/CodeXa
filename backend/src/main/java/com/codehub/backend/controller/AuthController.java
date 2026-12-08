package com.codehub.backend.controller;

import com.codehub.backend.dto.AuthDto;
import com.codehub.backend.dto.UserDto;
import com.codehub.backend.model.User;
import com.codehub.backend.service.AuthService;
import com.codehub.backend.service.EmailOtpService;
import com.codehub.backend.service.UserSessionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import jakarta.servlet.http.HttpServletRequest;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final UserSessionService userSessionService;
    private final EmailOtpService emailOtpService;

    @PostMapping("/email-otp/send")
    public ResponseEntity<AuthDto.EmailOtpResponse> sendEmailOtp(@Valid @RequestBody AuthDto.SendEmailOtpRequest request) {
        return ResponseEntity.ok(emailOtpService.sendOtp(request.getEmail(), request.getPurpose()));
    }

    @PostMapping("/email-otp/verify")
    public ResponseEntity<AuthDto.EmailOtpResponse> verifyEmailOtp(@Valid @RequestBody AuthDto.VerifyEmailOtpRequest request) {
        return ResponseEntity.ok(emailOtpService.verifyOtp(request.getEmail(), request.getPurpose(), request.getOtp()));
    }

    @PostMapping("/register")
    public ResponseEntity<AuthDto.AuthResponse> register(
            @Valid @RequestBody AuthDto.RegisterRequest request, HttpServletRequest servletRequest) {
        AuthDto.AuthResponse response = authService.register(request);
        userSessionService.createSession(response.getToken(), response.getId(), servletRequest.getHeader("User-Agent"));
        return ResponseEntity.ok(response);
    }

    @PostMapping("/login")
    public ResponseEntity<AuthDto.AuthResponse> login(
            @Valid @RequestBody AuthDto.LoginRequest request, HttpServletRequest servletRequest) {
        AuthDto.AuthResponse response = authService.login(request);
        userSessionService.createSession(response.getToken(), response.getId(), servletRequest.getHeader("User-Agent"));
        return ResponseEntity.ok(response);
    }

    @PostMapping("/google")
    public ResponseEntity<AuthDto.AuthResponse> googleLogin(
            @Valid @RequestBody AuthDto.GoogleLoginRequest request, HttpServletRequest servletRequest) {
        AuthDto.AuthResponse response = authService.googleLogin(request);
        userSessionService.createSession(response.getToken(), response.getId(), servletRequest.getHeader("User-Agent"));
        return ResponseEntity.ok(response);
    }

    @PostMapping("/reset-password")
    public ResponseEntity<java.util.Map<String, String>> resetPassword(@Valid @RequestBody AuthDto.ResetPasswordRequest request) {
        authService.resetPassword(request);
        return ResponseEntity.ok(java.util.Map.of("message", "Password has been successfully updated. You can now sign in with your new password."));
    }

    @GetMapping("/me")
    public ResponseEntity<UserDto> getCurrentUser(@AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(UserDto.builder()
                .id(user.getId())
                .name(user.getName())
                .email(user.getEmail())
                .userRole(user.getUserRole())
                .createdAt(user.getCreatedAt())
                .build());
    }
}
