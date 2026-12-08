package com.codehub.backend.service;

import com.codehub.backend.dto.AccountSecurityDto;
import com.codehub.backend.model.User;
import com.codehub.backend.model.UserSession;
import com.codehub.backend.repository.UserRepository;
import com.codehub.backend.repository.UserSessionRepository;
import com.codehub.backend.security.JwtTokenProvider;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.HexFormat;
import java.util.List;

@Service
@RequiredArgsConstructor
public class UserSessionService {

    private final UserSessionRepository sessionRepository;
    private final UserRepository userRepository;
    private final JwtTokenProvider tokenProvider;

    @Transactional
    public void createSession(String token, Long userId, String userAgent) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Account not found."));
        String tokenId = tokenId(token);
        if (sessionRepository.findByTokenId(tokenId).isPresent()) return;
        LocalDateTime now = LocalDateTime.now();
        sessionRepository.save(buildSession(user, token, tokenId, userAgent, now));
    }

    @Transactional
    public boolean ensureActive(String token, User user, String userAgent) {
        String tokenId = tokenId(token);
        UserSession session = sessionRepository.findByTokenId(tokenId).orElseGet(() -> {
            LocalDateTime now = LocalDateTime.now();
            return sessionRepository.save(buildSession(user, token, tokenId, userAgent, now));
        });
        if (session.getRevokedAt() != null || !session.getExpiresAt().isAfter(LocalDateTime.now())) {
            return false;
        }
        if (session.getLastSeenAt().isBefore(LocalDateTime.now().minusMinutes(5))) {
            session.setLastSeenAt(LocalDateTime.now());
            sessionRepository.save(session);
        }
        return true;
    }

    @Transactional(readOnly = true)
    public List<AccountSecurityDto.SessionResponse> listSessions(User user, String currentToken) {
        String currentTokenId = tokenId(currentToken);
        return sessionRepository.findByUserIdAndRevokedAtIsNullOrderByLastSeenAtDesc(user.getId()).stream()
                .map(session -> {
                    String agent = session.getUserAgent() == null ? "" : session.getUserAgent();
                    String browser = browserName(agent);
                    String operatingSystem = operatingSystem(agent);
                    return AccountSecurityDto.SessionResponse.builder()
                            .id(session.getId())
                            .deviceName(deviceName(agent, operatingSystem))
                            .browserName(browser)
                            .operatingSystem(operatingSystem)
                            .createdAt(session.getCreatedAt())
                            .lastSeenAt(session.getLastSeenAt())
                            .current(session.getTokenId().equals(currentTokenId))
                            .build();
                })
                .toList();
    }

    @Transactional
    public void revokeSession(User user, Long sessionId, String currentToken) {
        UserSession session = sessionRepository.findById(sessionId)
                .orElseThrow(() -> new IllegalArgumentException("Session not found."));
        if (!session.getUser().getId().equals(user.getId())) {
            throw new IllegalArgumentException("You can only sign out your own devices.");
        }
        if (session.getTokenId().equals(tokenId(currentToken))) {
            throw new IllegalArgumentException("Use Log out to sign out this device.");
        }
        if (session.getRevokedAt() == null) {
            session.setRevokedAt(LocalDateTime.now());
            sessionRepository.save(session);
        }
    }

    @Transactional
    public void revokeCurrent(User user, String currentToken) {
        sessionRepository.findByTokenId(tokenId(currentToken))
                .filter(session -> session.getUser().getId().equals(user.getId()))
                .ifPresent(session -> {
                    if (session.getRevokedAt() == null) {
                        session.setRevokedAt(LocalDateTime.now());
                        sessionRepository.save(session);
                    }
                });
    }

    @Transactional
    public void revokeOtherSessions(User user, String currentToken) {
        String currentTokenId = tokenId(currentToken);
        LocalDateTime now = LocalDateTime.now();
        sessionRepository.findByUserIdAndRevokedAtIsNullOrderByLastSeenAtDesc(user.getId()).stream()
                .filter(session -> !session.getTokenId().equals(currentTokenId))
                .forEach(session -> session.setRevokedAt(now));
    }

    private UserSession buildSession(User user, String token, String tokenId, String userAgent, LocalDateTime now) {
        String agent = userAgent == null ? "" : userAgent;
        String browser = browserName(agent);
        String operatingSystem = operatingSystem(agent);
        return UserSession.builder()
                .user(user)
                .tokenId(tokenId)
                .deviceName(deviceName(agent, operatingSystem))
                .browserName(browser)
                .operatingSystem(operatingSystem)
                .userAgent(agent.length() > 512 ? agent.substring(0, 512) : agent)
                .createdAt(now)
                .lastSeenAt(now)
                .expiresAt(tokenProvider.getExpirationFromToken(token).toInstant()
                        .atZone(ZoneId.systemDefault()).toLocalDateTime())
                .build();
    }

    private String browserName(String userAgent) {
        if (userAgent.contains("Edg/")) return "Edge";
        if (userAgent.contains("OPR/")) return "Opera";
        if (userAgent.contains("SamsungBrowser/")) return "Samsung Internet";
        if (userAgent.contains("Chrome/")) return "Chrome";
        if (userAgent.contains("Firefox/")) return "Firefox";
        if (userAgent.contains("Safari/")) return "Safari";
        return "Browser";
    }

    private String operatingSystem(String userAgent) {
        if (userAgent.contains("CrOS")) return "ChromeOS";
        if (userAgent.contains("Windows")) return "Windows";
        if (userAgent.contains("Android")) return "Android";
        if (userAgent.contains("iPad")) return "iPadOS";
        if (userAgent.contains("iPhone") || userAgent.contains("iPod")) return "iOS";
        if (userAgent.contains("Mac OS X")) return "macOS";
        if (userAgent.contains("Linux")) return "Linux";
        return "Unknown OS";
    }

    private String deviceName(String userAgent, String operatingSystem) {
        if (userAgent.contains("iPhone")) return "iPhone";
        if (userAgent.contains("iPad")) return "iPad";
        if (userAgent.contains("Android")) return "Android device";
        if ("Windows".equals(operatingSystem)) return "Windows PC";
        if ("macOS".equals(operatingSystem)) return "Mac";
        if ("ChromeOS".equals(operatingSystem)) return "Chromebook";
        if ("Linux".equals(operatingSystem)) return "Linux PC";
        return "Unknown device";
    }

    private String tokenId(String token) {
        String tokenId = tokenProvider.getTokenId(token);
        if (tokenId != null && !tokenId.isBlank()) return tokenId;
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("Could not identify the active session.", ex);
        }
    }
}
