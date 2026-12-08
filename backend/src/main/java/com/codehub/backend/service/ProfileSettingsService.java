package com.codehub.backend.service;

import com.codehub.backend.dto.ProfileSettingsDto;
import com.codehub.backend.model.LeaderboardEntry;
import com.codehub.backend.model.User;
import com.codehub.backend.repository.LeaderboardEntryRepository;
import com.codehub.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.time.LocalDate;
import java.util.Locale;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class ProfileSettingsService {

    private static final Pattern EMAIL_PATTERN =
            Pattern.compile("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,63}$");
    private static final Pattern ACCOUNT_ID_PATTERN = Pattern.compile("^[A-Za-z0-9][A-Za-z0-9_-]{2,8}$");

    private final UserRepository userRepository;
    private final LeaderboardEntryRepository leaderboardEntryRepository;

    @Transactional(readOnly = true)
    public ProfileSettingsDto.AccountProfile getAccountProfile(User user) {
        return toAccountProfile(user);
    }

    @Transactional
    public ProfileSettingsDto.AccountProfile updateProfile(User user, ProfileSettingsDto.UpdateRequest request) {
        String accountId = requiredText(request.getAccountId(), "Account ID is required.");
        if (!ACCOUNT_ID_PATTERN.matcher(accountId).matches()) {
            throw new IllegalArgumentException("Account ID must be 3 to 9 letters, numbers, hyphens, or underscores.");
        }
        accountId = accountId.toUpperCase(Locale.ROOT);

        String name = requiredText(request.getName(), "Display name is required.");
        if (name.length() > 100) {
            throw new IllegalArgumentException("Display name must be 100 characters or fewer.");
        }
        if (request.getDateOfBirth() != null && request.getDateOfBirth().isAfter(LocalDate.now())) {
            throw new IllegalArgumentException("Date of birth cannot be in the future.");
        }
        userRepository.findByAccountIdIgnoreCase(accountId)
                .filter(existing -> !existing.getId().equals(user.getId()))
                .ifPresent(existing -> {
                    throw new IllegalArgumentException("That account ID is already in use.");
                });

        user.setName(name);
        user.setAccountId(accountId);
        user.setPhoneNumber(cleanPhoneNumber(request.getPhoneNumber()));
        user.setDateOfBirth(request.getDateOfBirth());
        user.setGender(limit(cleanText(request.getGender()), 40, "Gender"));
        user.setLocation(limit(cleanText(request.getLocation()), 160, "Location"));
        user.setWebsiteUrl(validateUrl(request.getWebsiteUrl(), "Website"));
        user.setGithubUrl(validateUrl(request.getGithubUrl(), "GitHub"));
        user.setLinkedinUrl(validateUrl(request.getLinkedinUrl(), "LinkedIn"));
        user.setShowEmail(request.isShowEmail());
        user.setShowPhoneNumber(request.isShowPhoneNumber());
        user.setShowDateOfBirth(request.isShowDateOfBirth());
        user.setShowProfileInfo(request.isShowProfileInfo());

        return toAccountProfile(userRepository.save(user));
    }

    @Transactional(readOnly = true)
    public ProfileSettingsDto.PublicProfile getPublicProfile(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Profile not found."));
        LeaderboardEntry entry = leaderboardEntryRepository.findByUserId(userId).orElse(null);
        boolean showProfileInfo = user.isShowProfileInfo();
        return ProfileSettingsDto.PublicProfile.builder()
                .id(user.getId())
                .name(user.getName())
                .email(user.isShowEmail() ? user.getEmail() : null)
                .phoneNumber(user.isShowPhoneNumber() ? cleanPhoneNumber(user.getPhoneNumber()) : null)
                .dateOfBirth(user.isShowDateOfBirth() ? user.getDateOfBirth() : null)
                .gender(showProfileInfo ? user.getGender() : null)
                .location(showProfileInfo ? user.getLocation() : null)
                .websiteUrl(showProfileInfo ? user.getWebsiteUrl() : null)
                .githubUrl(showProfileInfo ? user.getGithubUrl() : null)
                .linkedinUrl(showProfileInfo ? user.getLinkedinUrl() : null)
                .problemsSolved(entry == null ? 0 : entry.getProblemsSolved())
                .totalPoints(entry == null ? 0 : entry.getTotalPoints())
                .build();
    }

    private ProfileSettingsDto.AccountProfile toAccountProfile(User user) {
        return ProfileSettingsDto.AccountProfile.builder()
                .id(user.getId())
                .name(user.getName())
                .email(user.getEmail())
                .accountId(user.getAccountId())
                .phoneNumber(cleanPhoneNumber(user.getPhoneNumber()))
                .dateOfBirth(user.getDateOfBirth())
                .gender(user.getGender())
                .location(user.getLocation())
                .websiteUrl(user.getWebsiteUrl())
                .githubUrl(user.getGithubUrl())
                .linkedinUrl(user.getLinkedinUrl())
                .showEmail(user.isShowEmail())
                .showPhoneNumber(user.isShowPhoneNumber())
                .showDateOfBirth(user.isShowDateOfBirth())
                .showProfileInfo(user.isShowProfileInfo())
                .build();
    }

    private String cleanPhoneNumber(String value) {
        String phoneNumber = cleanText(value);
        return phoneNumber != null && EMAIL_PATTERN.matcher(phoneNumber).matches() ? null : phoneNumber;
    }

    private String validateUrl(String value, String label) {
        String url = cleanText(value);
        if (url == null) return null;
        if (url.length() > 2048) {
            throw new IllegalArgumentException(label + " URL must be 2048 characters or fewer.");
        }
        try {
            URI parsed = URI.create(url);
            if (!("http".equalsIgnoreCase(parsed.getScheme()) || "https".equalsIgnoreCase(parsed.getScheme()))
                    || parsed.getHost() == null) {
                throw new IllegalArgumentException();
            }
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException(label + " must be a valid http or https URL.");
        }
        return url;
    }

    private String limit(String value, int maxLength, String label) {
        if (value != null && value.length() > maxLength) {
            throw new IllegalArgumentException(label + " must be " + maxLength + " characters or fewer.");
        }
        return value;
    }

    private String requiredText(String value, String message) {
        String text = cleanText(value);
        if (text == null) throw new IllegalArgumentException(message);
        return text;
    }

    private String cleanText(String value) {
        if (value == null || value.isBlank()) return null;
        return value.trim();
    }
}
