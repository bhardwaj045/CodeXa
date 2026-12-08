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
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:problem_approval_test_db;DB_CLOSE_DELAY=-1;MODE=MySQL",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.flyway.enabled=false",
        "spring.mail.host=",
        "spring.mail.username=",
        "spring.mail.password="
})
class ProblemApprovalIntegrationTest {

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private JwtTokenProvider jwtTokenProvider;

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = JsonMapper.builder().build();

    private User admin;
    private User author;
    private User otherStudent;
    private String adminToken;
    private String authorToken;
    private String otherToken;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();

        admin = findOrCreate("approval-admin@codexa.test", "Catalog Admin", UserRole.ADMIN);
        author = findOrCreate("approval-author@codexa.test", "Problem Author", UserRole.STUDENT);
        otherStudent = findOrCreate("approval-other@codexa.test", "Other Student", UserRole.STUDENT);

        adminToken = jwtTokenProvider.generateToken(admin.getEmail(), admin.getUserRole().name());
        authorToken = jwtTokenProvider.generateToken(author.getEmail(), author.getUserRole().name());
        otherToken = jwtTokenProvider.generateToken(otherStudent.getEmail(), otherStudent.getUserRole().name());
    }

    @Test
    void userProblemSubmissionRequiresAdminApprovalAndSendsNotifications() throws Exception {
        // 1. Regular user creates a coding problem
        String createdJson = mockMvc.perform(post("/api/problems")
                        .header("Authorization", "Bearer " + authorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "User Proposed Binary Count",
                                  "description": "Count set bits in an integer n.",
                                  "difficulty": "MEDIUM",
                                  "topic": "Bit Manipulation",
                                  "problemConstraints": "1 <= n <= 10^9",
                                  "sampleInput": "7",
                                  "sampleOutput": "3",
                                  "starterCode": "public class Main {}"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.approvalStatus").value("PENDING"))
                .andReturn().getResponse().getContentAsString();
        Long problemId = ((Number) objectMapper.readValue(createdJson, Map.class).get("id")).longValue();

        // 2. Public catalog does NOT show the pending problem yet
        mockMvc.perform(get("/api/problems")
                        .header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == " + problemId + ")]").isEmpty());

        // 3. Another student cannot open unapproved problem directly (403), but creator can
        mockMvc.perform(get("/api/problems/{id}", problemId)
                        .header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/problems/{id}", problemId)
                        .header("Authorization", "Bearer " + authorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.approvalStatus").value("PENDING"));

        // 4. Creator sees it under my-submissions
        mockMvc.perform(get("/api/problems/my-submissions")
                        .header("Authorization", "Bearer " + authorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == " + problemId + ")].approvalStatus", hasItem("PENDING")));

        // 5. Admin receives PROBLEM_REVIEW notification
        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.notifications[?(@.problemId == " + problemId + ")].type", hasItem("PROBLEM_REVIEW")));

        // 6. Non-admin cannot approve (403)
        mockMvc.perform(post("/api/problems/{id}/approve", problemId)
                        .header("Authorization", "Bearer " + authorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());

        // 7. Admin approves -> becomes APPROVED, enters catalog, notifies author
        mockMvc.perform(post("/api/problems/{id}/approve", problemId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reviewNote\":\"Great bit manipulation problem!\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.approvalStatus").value("APPROVED"))
                .andExpect(jsonPath("$.reviewNote").value("Great bit manipulation problem!"));

        mockMvc.perform(get("/api/problems")
                        .header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == " + problemId + ")].title", hasItem("User Proposed Binary Count")));

        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + authorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.notifications[?(@.problemId == " + problemId + ")].type", hasItem("PROBLEM_REVIEW_RESULT")));

        // 8. Rejection flow keeps problem out of catalog and notifies author
        String rejectedJson = mockMvc.perform(post("/api/problems")
                        .header("Authorization", "Bearer " + authorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Incomplete Draft Challenge",
                                  "description": "Missing constraints.",
                                  "difficulty": "EASY",
                                  "topic": "Arrays"
                                }
                                """))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Long rejectedId = ((Number) objectMapper.readValue(rejectedJson, Map.class).get("id")).longValue();

        mockMvc.perform(post("/api/problems/{id}/reject", rejectedId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reviewNote\":\"Please add edge-case test cases.\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.approvalStatus").value("REJECTED"));

        mockMvc.perform(get("/api/problems")
                        .header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == " + rejectedId + ")]").isEmpty());

        // 9. Admin-created problem is immediately APPROVED
        String adminProbJson = mockMvc.perform(post("/api/problems")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Admin Official Challenge",
                                  "description": "Direct catalog challenge.",
                                  "difficulty": "HARD",
                                  "topic": "Graphs"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.approvalStatus").value("APPROVED"))
                .andReturn().getResponse().getContentAsString();
        Long adminProblemId = ((Number) objectMapper.readValue(adminProbJson, Map.class).get("id")).longValue();

        // 10. Assessment with organizations tags coding problem companies (capped at 7 displayed) & records full company search history
        mockMvc.perform(post("/api/assessments")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Multi-Org Campus Hiring Drive",
                                  "organizations": ["Google", "Amazon", "Meta", "Microsoft", "Apple", "Netflix", "Uber", "Adobe", "Flipkart"],
                                  "durationMinutes": 45,
                                  "proctored": false,
                                  "recipientEmails": ["%s"],
                                  "sections": [
                                    {
                                      "title": "Coding Round",
                                      "type": "CODING",
                                      "questions": [
                                        {
                                          "prompt": "Solve Admin Official Challenge",
                                          "language": "JAVA",
                                          "problemId": %d,
                                          "points": 10
                                        }
                                      ]
                                    }
                                  ]
                                }
                                """.formatted(author.getEmail(), adminProblemId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.organizations", hasSize(9)));

        // Displayed companies on the problem must NEVER exceed 7
        mockMvc.perform(get("/api/problems/{id}", adminProblemId)
                        .header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.companyList", hasSize(7)));

        // Catalog search by company works both for first 7 and recorded 9th company (Flipkart)
        mockMvc.perform(get("/api/problems")
                        .param("company", "Flipkart")
                        .header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == " + adminProblemId + ")].title", hasItem("Admin Official Challenge")));

        mockMvc.perform(get("/api/problems/companies"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasItem("Google")))
                .andExpect(jsonPath("$", hasItem("Flipkart")));
    }

    private User findOrCreate(String email, String name, UserRole role) {
        return userRepository.findByEmail(email).orElseGet(() -> userRepository.save(User.builder()
                .name(name)
                .email(email)
                .passwordHash("encoded_pw")
                .userRole(role)
                .build()));
    }
}
