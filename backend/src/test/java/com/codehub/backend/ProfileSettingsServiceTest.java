package com.codehub.backend;

import com.codehub.backend.dto.ProfileSettingsDto;
import com.codehub.backend.model.User;
import com.codehub.backend.repository.LeaderboardEntryRepository;
import com.codehub.backend.repository.UserRepository;
import com.codehub.backend.service.ProfileSettingsService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class ProfileSettingsServiceTest {

    private UserRepository userRepository;
    private LeaderboardEntryRepository leaderboardEntryRepository;
    private ProfileSettingsService service;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        leaderboardEntryRepository = mock(LeaderboardEntryRepository.class);
        service = new ProfileSettingsService(userRepository, leaderboardEntryRepository);
    }

    @Test
    void publicProfileHidesPersonalDetailsUntilEnabled() {
        User user = User.builder()
                .id(7L)
                .name("Ada")
                .email("ada@example.com")
                .phoneNumber("+1 555 123 4567")
                .dateOfBirth(LocalDate.of(1990, 1, 1))
                .location("London")
                .websiteUrl("https://example.com")
                .build();
        when(userRepository.findById(7L)).thenReturn(Optional.of(user));

        ProfileSettingsDto.PublicProfile result = service.getPublicProfile(7L);

        assertEquals("Ada", result.getName());
        assertNull(result.getEmail());
        assertNull(result.getPhoneNumber());
        assertNull(result.getDateOfBirth());
        assertNull(result.getLocation());
        assertNull(result.getWebsiteUrl());
    }

    @Test
    void updateSavesPrivacyPreferencesAndValidatesPublicProfileUrls() {
        User user = User.builder().id(7L).name("Ada").email("ada@example.com").build();
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(userRepository.findById(7L)).thenReturn(Optional.of(user));

        ProfileSettingsDto.AccountProfile saved = service.updateProfile(user, ProfileSettingsDto.UpdateRequest.builder()
                .name("Ada Lovelace")
                .accountId("CXADA007")
                .phoneNumber("+1 555 123 4567")
                .dateOfBirth(LocalDate.of(1990, 1, 1))
                .location("London")
                .websiteUrl("https://example.com")
                .showEmail(true)
                .showPhoneNumber(true)
                .showDateOfBirth(true)
                .showProfileInfo(true)
                .build());
        ProfileSettingsDto.PublicProfile publicProfile = service.getPublicProfile(7L);

        assertTrue(saved.isShowEmail());
        assertTrue(saved.isShowPhoneNumber());
        assertTrue(saved.isShowDateOfBirth());
        assertTrue(saved.isShowProfileInfo());
        assertEquals("CXADA007", saved.getAccountId());
        assertEquals("ada@example.com", publicProfile.getEmail());
        assertEquals("+1 555 123 4567", publicProfile.getPhoneNumber());
        assertEquals(LocalDate.of(1990, 1, 1), publicProfile.getDateOfBirth());
        assertEquals("London", publicProfile.getLocation());

        ProfileSettingsDto.UpdateRequest invalidUrl = ProfileSettingsDto.UpdateRequest.builder()
                .name("Ada")
                .accountId("CXADA007")
                .websiteUrl("javascript:alert(1)")
                .build();
        assertThrows(IllegalArgumentException.class, () -> service.updateProfile(user, invalidUrl));
    }

    @Test
    void rejectsAccountIdAlreadyOwnedByAnotherUser() {
        User user = User.builder().id(7L).name("Ada").email("ada@example.com").accountId("CXADA007").build();
        User other = User.builder().id(8L).name("Grace").email("grace@example.com").accountId("CXGRACE").build();
        when(userRepository.findByAccountIdIgnoreCase("CXGRACE")).thenReturn(Optional.of(other));

        ProfileSettingsDto.UpdateRequest duplicateAccountId = ProfileSettingsDto.UpdateRequest.builder()
                .name("Ada")
                .accountId("CXGRACE")
                .build();
        assertTrue(assertThrows(IllegalArgumentException.class,
                () -> service.updateProfile(user, duplicateAccountId)).getMessage().contains("account ID"));
    }

    @Test
    void clearsAnEmailAccidentallyStoredAsPhoneNumber() {
        User user = User.builder().id(7L).name("Ada").email("ada@example.com").accountId("CXADA007").build();
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
        ProfileSettingsDto.AccountProfile saved = service.updateProfile(user, ProfileSettingsDto.UpdateRequest.builder()
                .name("Ada")
                .accountId("CXADA007")
                .phoneNumber("ada@example.com")
                .build());

        assertNull(saved.getPhoneNumber());
    }

    @Test
    void rejectsAccountIdsLongerThanNineCharacters() {
        User user = User.builder().id(7L).name("Ada").email("ada@example.com").accountId("CXADA007").build();
        ProfileSettingsDto.UpdateRequest request = ProfileSettingsDto.UpdateRequest.builder()
                .name("Ada")
                .accountId("TOOLONG123")
                .build();

        assertTrue(assertThrows(IllegalArgumentException.class,
                () -> service.updateProfile(user, request)).getMessage().contains("3 to 9"));
    }
}
