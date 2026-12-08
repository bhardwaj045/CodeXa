package com.codehub.backend;

import com.codehub.backend.dto.AccountSecurityDto;
import com.codehub.backend.model.User;
import com.codehub.backend.model.UserRole;
import com.codehub.backend.repository.UserRepository;
import com.codehub.backend.service.AccountDeletionService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

@SpringBootTest
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:account_deletion_test_db;DB_CLOSE_DELAY=-1;MODE=MySQL",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.flyway.enabled=false"
})
class AccountDeletionServiceTest {

    @Autowired private AccountDeletionService accountDeletionService;
    @Autowired private UserRepository userRepository;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private PasswordEncoder passwordEncoder;

    private User user;

    @BeforeEach
    void setUp() {
        jdbcTemplate.execute("CREATE TABLE account_deletion_test_child ("
                + "id BIGINT PRIMARY KEY, user_id BIGINT NOT NULL, "
                + "CONSTRAINT fk_account_deletion_test_user FOREIGN KEY (user_id) REFERENCES users(id))");
        user = userRepository.save(User.builder()
                .name("Deletion Test User")
                .email("account-deletion-" + UUID.randomUUID() + "@codexa.dev")
                .passwordHash(passwordEncoder.encode("correct-password"))
                .userRole(UserRole.STUDENT)
                .build());
        jdbcTemplate.update("INSERT INTO account_deletion_test_child (id, user_id) VALUES (?, ?)", 1L, user.getId());
    }

    @AfterEach
    void tearDown() {
        jdbcTemplate.execute("DROP TABLE IF EXISTS account_deletion_test_child");
    }

    @Test
    void deletesTheUserAndDependentRowsAfterPasswordConfirmation() {
        accountDeletionService.deleteAccount(user, AccountSecurityDto.DeleteAccountRequest.builder()
                .currentPassword("correct-password")
                .confirmation("DELETE")
                .build());

        assertFalse(userRepository.existsById(user.getId()));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM account_deletion_test_child", Integer.class));
    }
}
