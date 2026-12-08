package com.codehub.backend.controller;

import com.codehub.backend.dto.AccountSecurityDto;
import com.codehub.backend.exception.OAuthLinkException;
import com.codehub.backend.model.OAuthProvider;
import com.codehub.backend.model.User;
import com.codehub.backend.service.OAuthAccountService;
import com.codehub.backend.service.AccountDeletionService;
import com.codehub.backend.service.AccountPasswordService;
import com.codehub.backend.service.UserSessionService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.core.env.Environment;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;

@RestController
@RequestMapping("/api/account")
@RequiredArgsConstructor
public class AccountSecurityController {

    private final OAuthAccountService oAuthAccountService;
    private final UserSessionService userSessionService;
    private final AccountDeletionService accountDeletionService;
    private final AccountPasswordService accountPasswordService;
    private final Environment environment;

    @DeleteMapping
    public ResponseEntity<Void> deleteAccount(
            @AuthenticationPrincipal User user,
            @RequestBody AccountSecurityDto.DeleteAccountRequest request) {
        accountDeletionService.deleteAccount(user, request);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/sessions")
    public ResponseEntity<List<AccountSecurityDto.SessionResponse>> getSessions(
            @AuthenticationPrincipal User user, HttpServletRequest request) {
        return ResponseEntity.ok(userSessionService.listSessions(user, bearerToken(request)));
    }

    @DeleteMapping("/sessions/{sessionId}")
    public ResponseEntity<Void> revokeSession(
            @AuthenticationPrincipal User user,
            @PathVariable Long sessionId,
            HttpServletRequest request) {
        userSessionService.revokeSession(user, sessionId, bearerToken(request));
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@AuthenticationPrincipal User user, HttpServletRequest request) {
        userSessionService.revokeCurrent(user, bearerToken(request));
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/password")
    public ResponseEntity<Void> changePassword(
            @AuthenticationPrincipal User user,
            @RequestBody AccountSecurityDto.ChangePasswordRequest changeRequest,
            HttpServletRequest request) {
        accountPasswordService.changePassword(user, changeRequest, bearerToken(request));
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/oauth")
    public ResponseEntity<List<AccountSecurityDto.ConnectedAccountResponse>> getConnectedAccounts(
            @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(oAuthAccountService.listConnections(user));
    }

    @GetMapping("/oauth/status")
    public ResponseEntity<List<AccountSecurityDto.ProviderStatus>> getOAuthStatus(
            @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(oAuthAccountService.listProviderStatus(user));
    }

    @PostMapping("/oauth/{provider}/authorize")
    public ResponseEntity<AccountSecurityDto.AuthorizationResponse> startOAuthLink(
            @AuthenticationPrincipal User user, @PathVariable String provider) {
        return ResponseEntity.ok(oAuthAccountService.startLink(user, parseProvider(provider)));
    }

    @DeleteMapping("/oauth/{provider}")
    public ResponseEntity<Void> disconnectOAuth(
            @AuthenticationPrincipal User user, @PathVariable String provider) {
        oAuthAccountService.disconnect(user, parseProvider(provider));
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/oauth/callback/{provider}")
    public ResponseEntity<Void> oauthGetCallback(
            @PathVariable String provider,
            @RequestParam(required = false) String code,
            @RequestParam(required = false) String state,
            @RequestParam(required = false) String error) {
        return finishOAuth(provider, code, state, error);
    }

    @PostMapping("/oauth/callback/{provider}")
    public ResponseEntity<Void> oauthPostCallback(
            @PathVariable String provider,
            @RequestParam(required = false) String code,
            @RequestParam(required = false) String state,
            @RequestParam(required = false) String error) {
        return finishOAuth(provider, code, state, error);
    }

    private ResponseEntity<Void> finishOAuth(String providerValue, String code, String state, String providerError) {
        try {
            if (providerError != null && !providerError.isBlank()) {
                throw new OAuthLinkException("The identity provider cancelled the connection.");
            }
            oAuthAccountService.completeLink(parseProvider(providerValue), code, state);
            return redirect("oauth=connected");
        } catch (OAuthLinkException ex) {
            return redirect("oauthError=" + encode(ex.getMessage()));
        }
    }

    private ResponseEntity<Void> redirect(String query) {
        String settingsUrl = environment.getProperty("app.oauth.frontend-settings-url", "http://localhost:5173/settings");
        return ResponseEntity.status(HttpStatus.FOUND)
                .location(URI.create(settingsUrl + (settingsUrl.contains("?") ? "&" : "?") + query))
                .build();
    }

    private OAuthProvider parseProvider(String provider) {
        try {
            return OAuthProvider.valueOf(provider.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new OAuthLinkException("That identity provider is not supported.");
        }
    }

    private String bearerToken(HttpServletRequest request) {
        String authorization = request.getHeader("Authorization");
        return authorization != null && authorization.startsWith("Bearer ")
                ? authorization.substring(7) : "";
    }

    private String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }
}
