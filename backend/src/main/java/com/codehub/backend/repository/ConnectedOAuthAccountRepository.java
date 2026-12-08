package com.codehub.backend.repository;

import com.codehub.backend.model.ConnectedOAuthAccount;
import com.codehub.backend.model.OAuthProvider;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ConnectedOAuthAccountRepository extends JpaRepository<ConnectedOAuthAccount, Long> {
    List<ConnectedOAuthAccount> findByUserIdOrderByProvider(Long userId);
    Optional<ConnectedOAuthAccount> findByProviderAndProviderUserId(OAuthProvider provider, String providerUserId);
    Optional<ConnectedOAuthAccount> findByUserIdAndProvider(Long userId, OAuthProvider provider);
    void deleteByUserIdAndProvider(Long userId, OAuthProvider provider);
}
