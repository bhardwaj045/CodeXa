package com.codehub.backend.service;

import com.codehub.backend.dto.AccountSecurityDto;
import com.codehub.backend.model.User;
import com.codehub.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AccountPasswordService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final UserSessionService userSessionService;

    @Transactional
    public void changePassword(User user, AccountSecurityDto.ChangePasswordRequest request, String currentToken) {
        if (request.getCurrentPassword() == null
                || !passwordEncoder.matches(request.getCurrentPassword(), user.getPasswordHash())) {
            throw new IllegalArgumentException("The current password is incorrect.");
        }
        if (request.getNewPassword() == null || request.getNewPassword().trim().length() < 8) {
            throw new IllegalArgumentException("New password must be at least 8 characters long.");
        }
        if (passwordEncoder.matches(request.getNewPassword(), user.getPasswordHash())) {
            throw new IllegalArgumentException("Choose a password different from your current password.");
        }
        user.setPasswordHash(passwordEncoder.encode(request.getNewPassword().trim()));
        userRepository.save(user);
        userSessionService.revokeOtherSessions(user, currentToken);
    }
}
