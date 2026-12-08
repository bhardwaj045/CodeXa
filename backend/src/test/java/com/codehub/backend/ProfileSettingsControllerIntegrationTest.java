package com.codehub.backend;

import com.codehub.backend.model.User;
import com.codehub.backend.model.UserRole;
import com.codehub.backend.repository.UserRepository;
import com.codehub.backend.security.JwtTokenProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:account_deletion_test_db;DB_CLOSE_DELAY=-1;MODE=MySQL",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.flyway.enabled=false"
})
class ProfileSettingsControllerIntegrationTest {

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtTokenProvider tokenProvider;

    private final ObjectMapper objectMapper = JsonMapper.builder().build();
    private MockMvc mockMvc;
    private User user;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();
        user = userRepository.save(User.builder()
                .name("Settings Test User")
                .email("settings-" + UUID.randomUUID() + "@codexa.dev")
                .passwordHash(passwordEncoder.encode("correct-password"))
                .userRole(UserRole.STUDENT)
                .build());
    }

    @Test
    void profileUpdateKeepsEmailFixedAndReportsTheCurrentDevice() throws Exception {
        String token = tokenProvider.generateToken(user.getEmail(), user.getUserRole().name());
        String originalAccountId = user.getAccountId();
        assertEquals(9, originalAccountId.length());
        Map<String, Object> payload = new HashMap<>();
        payload.put("name", user.getName());
        payload.put("accountId", originalAccountId);
        payload.put("phoneNumber", user.getEmail());
        payload.put("showEmail", false);
        payload.put("showPhoneNumber", false);
        payload.put("showDateOfBirth", false);
        payload.put("showProfileInfo", false);

        mockMvc.perform(put("/api/account/profile")
                        .header("Authorization", "Bearer " + token)
                        .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/133.0.0.0 Safari/537.36")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email", is(user.getEmail())))
                .andExpect(jsonPath("$.accountId", is(originalAccountId)))
                .andExpect(jsonPath("$.phoneNumber").value(org.hamcrest.Matchers.nullValue()));

        mockMvc.perform(get("/api/account/profile")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email", is(user.getEmail())));
        mockMvc.perform(get("/api/account/sessions")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].current", is(true)))
                .andExpect(jsonPath("$[0].browserName", is("Chrome")))
                .andExpect(jsonPath("$[0].operatingSystem", is("Windows")))
                .andExpect(jsonPath("$[0].deviceName", is("Windows PC")));
    }

    @Test
    void passwordUpdateEndpointChangesTheStoredPassword() throws Exception {
        String token = tokenProvider.generateToken(user.getEmail(), user.getUserRole().name());
        Map<String, String> payload = Map.of(
                "currentPassword", "correct-password",
                "newPassword", "new-secure-password");

        mockMvc.perform(put("/api/account/password")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isNoContent());

        User updatedUser = userRepository.findById(user.getId()).orElseThrow();
        assertTrue(passwordEncoder.matches("new-secure-password", updatedUser.getPasswordHash()));
    }
}
