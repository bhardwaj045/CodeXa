package com.codehub.backend.repository;

import com.codehub.backend.model.User;
import com.codehub.backend.model.UserRole;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);
    Optional<User> findByEmailIgnoreCase(String email);
    Optional<User> findByAccountIdIgnoreCase(String accountId);
    boolean existsByEmail(String email);
    long countByUserRole(UserRole userRole);
    List<User> findByUserRole(UserRole userRole);
}
