package com.codehub.backend.service;

import com.codehub.backend.dto.AccountSecurityDto;
import com.codehub.backend.exception.OAuthLinkException;
import com.codehub.backend.model.ConnectedOAuthAccount;
import com.codehub.backend.model.OAuthLinkState;
import com.codehub.backend.model.OAuthProvider;
import com.codehub.backend.model.User;
import com.codehub.backend.repository.ConnectedOAuthAccountRepository;
import com.codehub.backend.repository.OAuthLinkStateRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.core.env.Environment;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriComponentsBuilder;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class OAuthAccountService {

    private static final ParameterizedTypeReference<Map<String, Object>> MAP_TYPE = new ParameterizedTypeReference<>() {};
    private static final String APPLE_ISSUER = "https://appleid.apple.com";
    private static final String APPLE_JWKS = "https://appleid.apple.com/auth/keys";

    private final ConnectedOAuthAccountRepository accountRepository;
    private final OAuthLinkStateRepository stateRepository;
    private final Environment environment;
    private final RestClient restClient = RestClient.create();
    private volatile JwtDecoder appleJwtDecoder;

    @Transactional
    public AccountSecurityDto.AuthorizationResponse startLink(User user, OAuthProvider provider) {
        String clientId = requiredSetting(provider, "client-id");
        requiredSetting(provider, "client-secret");
        LocalDateTime now = LocalDateTime.now();
        stateRepository.deleteByExpiresAtBefore(now);
        String state = UUID.randomUUID().toString();
        stateRepository.save(OAuthLinkState.builder()
                .state(state)
                .user(user)
                .provider(provider)
                .createdAt(now)
                .expiresAt(now.plusMinutes(10))
                .build());

        String callback = callbackUri(provider);
        UriComponentsBuilder builder = UriComponentsBuilder.fromUriString(authorizationEndpoint(provider))
                .queryParam("client_id", clientId)
                .queryParam("redirect_uri", callback)
                .queryParam("response_type", "code")
                .queryParam("state", state);
        switch (provider) {
            case GOOGLE -> builder.queryParam("scope", "openid email profile")
                    .queryParam("access_type", "online")
                    .queryParam("prompt", "select_account");
            case GITHUB -> builder.queryParam("scope", "read:user user:email");
            case APPLE -> builder.queryParam("scope", "name email")
                    .queryParam("response_mode", "form_post");
            case LINKEDIN -> builder.queryParam("scope", "openid profile email");
        }
        return AccountSecurityDto.AuthorizationResponse.builder()
                .authorizationUrl(builder.build().encode().toUriString())
                .build();
    }

    @Transactional
    public void completeLink(OAuthProvider provider, String code, String state) {
        if (code == null || code.isBlank() || state == null || state.isBlank()) {
            throw new OAuthLinkException("The identity provider returned an incomplete authorization response.");
        }
        OAuthLinkState linkState = stateRepository.findByStateAndExpiresAtAfter(state, LocalDateTime.now())
                .orElseThrow(() -> new OAuthLinkException("This connection request expired. Start again from settings."));
        if (linkState.getProvider() != provider) {
            throw new OAuthLinkException("The identity provider does not match the connection request.");
        }
        stateRepository.delete(linkState);

        ProviderIdentity identity = retrieveIdentity(provider, code);
        accountRepository.findByProviderAndProviderUserId(provider, identity.subject())
                .filter(existing -> !existing.getUser().getId().equals(linkState.getUser().getId()))
                .ifPresent(existing -> {
                    throw new OAuthLinkException("This " + providerLabel(provider) + " account is connected to another CodeXa account.");
                });

        ConnectedOAuthAccount connected = accountRepository.findByUserIdAndProvider(
                        linkState.getUser().getId(), provider)
                .orElseGet(() -> ConnectedOAuthAccount.builder()
                        .user(linkState.getUser())
                        .provider(provider)
                        .providerUserId(identity.subject())
                        .connectedAt(LocalDateTime.now())
                        .build());
        if (!connected.getProviderUserId().equals(identity.subject())) {
            throw new OAuthLinkException("Disconnect the existing " + providerLabel(provider) + " account before connecting another.");
        }
        connected.setProviderEmail(identity.email());
        accountRepository.save(connected);
    }

    @Transactional(readOnly = true)
    public List<AccountSecurityDto.ConnectedAccountResponse> listConnections(User user) {
        return accountRepository.findByUserIdOrderByProvider(user.getId()).stream()
                .map(account -> AccountSecurityDto.ConnectedAccountResponse.builder()
                        .provider(account.getProvider())
                        .email(account.getProviderEmail())
                        .connectedAt(account.getConnectedAt())
                        .build())
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AccountSecurityDto.ProviderStatus> listProviderStatus(User user) {
        Map<OAuthProvider, ConnectedOAuthAccount> connectedByProvider = accountRepository
                .findByUserIdOrderByProvider(user.getId()).stream()
                .collect(java.util.stream.Collectors.toMap(ConnectedOAuthAccount::getProvider, account -> account));
        return java.util.Arrays.stream(OAuthProvider.values())
                .map(provider -> {
                    ConnectedOAuthAccount connected = connectedByProvider.get(provider);
                    return AccountSecurityDto.ProviderStatus.builder()
                            .provider(provider)
                            .configured(isConfigured(provider))
                            .connected(connected != null)
                            .email(connected == null ? null : connected.getProviderEmail())
                            .build();
                })
                .toList();
    }

    @Transactional
    public void disconnect(User user, OAuthProvider provider) {
        accountRepository.findByUserIdAndProvider(user.getId(), provider)
                .orElseThrow(() -> new OAuthLinkException("No " + providerLabel(provider) + " account is connected."));
        accountRepository.deleteByUserIdAndProvider(user.getId(), provider);
    }

    private ProviderIdentity retrieveIdentity(OAuthProvider provider, String code) {
        try {
            Map<String, Object> token = exchangeCode(provider, code);
            String accessToken = stringValue(token.get("access_token"));
            if (provider == OAuthProvider.APPLE) return appleIdentity(token);
            if (accessToken == null) throw new OAuthLinkException("The provider did not return an access token.");
            return switch (provider) {
                case GOOGLE -> openIdIdentity(accessToken, "https://openidconnect.googleapis.com/v1/userinfo", true);
                case LINKEDIN -> openIdIdentity(accessToken, "https://api.linkedin.com/v2/userinfo", true);
                case GITHUB -> githubIdentity(accessToken);
                case APPLE -> throw new IllegalStateException("Apple identity is handled separately.");
            };
        } catch (OAuthLinkException ex) {
            throw ex;
        } catch (RestClientException ex) {
            throw new OAuthLinkException("Could not verify the " + providerLabel(provider) + " account. Try again.", ex);
        }
    }

    private Map<String, Object> exchangeCode(OAuthProvider provider, String code) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("grant_type", "authorization_code");
        form.add("code", code);
        form.add("redirect_uri", callbackUri(provider));
        form.add("client_id", requiredSetting(provider, "client-id"));
        form.add("client_secret", requiredSetting(provider, "client-secret"));
        return restClient.post()
                .uri(tokenEndpoint(provider))
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .accept(MediaType.APPLICATION_JSON)
                .body(form)
                .retrieve()
                .body(MAP_TYPE);
    }

    private ProviderIdentity openIdIdentity(String accessToken, String endpoint, boolean requireVerifiedEmail) {
        Map<String, Object> info = restClient.get()
                .uri(endpoint)
                .headers(headers -> headers.setBearerAuth(accessToken))
                .accept(MediaType.APPLICATION_JSON)
                .retrieve()
                .body(MAP_TYPE);
        String subject = stringValue(info.get("sub"));
        String email = stringValue(info.get("email"));
        boolean verified = Boolean.TRUE.equals(info.get("email_verified"));
        if (subject == null || (requireVerifiedEmail && (email == null || !verified))) {
            throw new OAuthLinkException("The provider did not return a verified account identity.");
        }
        return new ProviderIdentity(subject, email);
    }

    private ProviderIdentity githubIdentity(String accessToken) {
        Map<String, Object> profile = restClient.get()
                .uri("https://api.github.com/user")
                .headers(headers -> headers.setBearerAuth(accessToken))
                .accept(MediaType.APPLICATION_JSON)
                .retrieve()
                .body(MAP_TYPE);
        Object rawId = profile.get("id");
        if (rawId == null) throw new OAuthLinkException("GitHub did not return an account identifier.");
        List<?> emails = restClient.get()
                .uri("https://api.github.com/user/emails")
                .headers(headers -> headers.setBearerAuth(accessToken))
                .accept(MediaType.APPLICATION_JSON)
                .retrieve()
                .body(new ParameterizedTypeReference<>() {});
        String verifiedEmail = emails == null ? null : emails.stream()
                .filter(Map.class::isInstance)
                .map(Map.class::cast)
                .filter(email -> Boolean.TRUE.equals(email.get("primary")) && Boolean.TRUE.equals(email.get("verified")))
                .map(email -> stringValue(email.get("email")))
                .findFirst()
                .orElse(null);
        return new ProviderIdentity(String.valueOf(rawId), verifiedEmail);
    }

    private ProviderIdentity appleIdentity(Map<String, Object> token) {
        String idToken = stringValue(token.get("id_token"));
        if (idToken == null) throw new OAuthLinkException("Apple did not return an identity token.");
        try {
            Jwt jwt = appleDecoder().decode(idToken);
            String clientId = requiredSetting(OAuthProvider.APPLE, "client-id");
            if (!jwt.getAudience().contains(clientId)) {
                throw new OAuthLinkException("Apple returned an identity token for a different application.");
            }
            String email = jwt.getClaimAsString("email");
            if (jwt.getSubject() == null || jwt.getIssuer() == null
                    || !APPLE_ISSUER.equals(jwt.getIssuer().toString()) || email == null
                    || !Boolean.parseBoolean(String.valueOf(jwt.getClaims().get("email_verified")))) {
                throw new OAuthLinkException("Apple did not return a verified account identity.");
            }
            return new ProviderIdentity(jwt.getSubject(), email);
        } catch (JwtException ex) {
            throw new OAuthLinkException("Could not verify Apple’s identity token.", ex);
        }
    }

    private JwtDecoder appleDecoder() {
        JwtDecoder current = appleJwtDecoder;
        if (current != null) return current;
        synchronized (this) {
            if (appleJwtDecoder == null) {
                appleJwtDecoder = NimbusJwtDecoder.withJwkSetUri(APPLE_JWKS).build();
            }
            return appleJwtDecoder;
        }
    }

    private String authorizationEndpoint(OAuthProvider provider) {
        return switch (provider) {
            case GOOGLE -> "https://accounts.google.com/o/oauth2/v2/auth";
            case GITHUB -> "https://github.com/login/oauth/authorize";
            case APPLE -> "https://appleid.apple.com/auth/authorize";
            case LINKEDIN -> "https://www.linkedin.com/oauth/v2/authorization";
        };
    }

    private String tokenEndpoint(OAuthProvider provider) {
        return switch (provider) {
            case GOOGLE -> "https://oauth2.googleapis.com/token";
            case GITHUB -> "https://github.com/login/oauth/access_token";
            case APPLE -> "https://appleid.apple.com/auth/token";
            case LINKEDIN -> "https://www.linkedin.com/oauth/v2/accessToken";
        };
    }

    private String callbackUri(OAuthProvider provider) {
        String base = environment.getProperty("app.oauth.callback-base-url",
                "http://localhost:8080/api/account/oauth/callback");
        return base.replaceAll("/+$", "") + "/" + provider.name().toLowerCase();
    }

    private String requiredSetting(OAuthProvider provider, String suffix) {
        String value = environment.getProperty("app.oauth." + provider.name().toLowerCase() + "." + suffix);
        if (value == null || value.isBlank()) {
            throw new OAuthLinkException(providerLabel(provider) + " account linking is not configured on this server.");
        }
        return value;
    }

    private boolean isConfigured(OAuthProvider provider) {
        return hasSetting(provider, "client-id") && hasSetting(provider, "client-secret");
    }

    private boolean hasSetting(OAuthProvider provider, String suffix) {
        String value = environment.getProperty("app.oauth." + provider.name().toLowerCase() + "." + suffix);
        return value != null && !value.isBlank();
    }

    private String stringValue(Object value) {
        return value == null ? null : String.valueOf(value);
    }

    private String providerLabel(OAuthProvider provider) {
        return switch (provider) {
            case GOOGLE -> "Google";
            case GITHUB -> "GitHub";
            case APPLE -> "Apple";
            case LINKEDIN -> "LinkedIn";
        };
    }

    private record ProviderIdentity(String subject, String email) {}
}
