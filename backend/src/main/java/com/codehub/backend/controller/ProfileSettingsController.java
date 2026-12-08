package com.codehub.backend.controller;

import com.codehub.backend.dto.ProfileSettingsDto;
import com.codehub.backend.model.User;
import com.codehub.backend.service.ProfileSettingsService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class ProfileSettingsController {

    private final ProfileSettingsService profileSettingsService;

    @GetMapping("/api/account/profile")
    public ResponseEntity<ProfileSettingsDto.AccountProfile> getAccountProfile(
            @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(profileSettingsService.getAccountProfile(user));
    }

    @PutMapping("/api/account/profile")
    public ResponseEntity<ProfileSettingsDto.AccountProfile> updateProfile(
            @AuthenticationPrincipal User user,
            @RequestBody ProfileSettingsDto.UpdateRequest request) {
        return ResponseEntity.ok(profileSettingsService.updateProfile(user, request));
    }

    @GetMapping("/api/profiles/{userId}")
    public ResponseEntity<ProfileSettingsDto.PublicProfile> getPublicProfile(@PathVariable Long userId) {
        return ResponseEntity.ok(profileSettingsService.getPublicProfile(userId));
    }
}
