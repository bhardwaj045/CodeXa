package com.codehub.backend.repository;

import com.codehub.backend.model.OAuthLinkState;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.Optional;

public interface OAuthLinkStateRepository extends JpaRepository<OAuthLinkState, String> {
    Optional<OAuthLinkState> findByStateAndExpiresAtAfter(String state, LocalDateTime now);
    void deleteByExpiresAtBefore(LocalDateTime now);
}
