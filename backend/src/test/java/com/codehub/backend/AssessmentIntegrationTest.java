package com.codehub.backend;

import com.codehub.backend.dto.AssessmentDto;
import com.codehub.backend.dto.ProctoringDto;
import com.codehub.backend.model.AssessmentEmailLog;
import com.codehub.backend.model.AssessmentSectionType;
import com.codehub.backend.model.User;
import com.codehub.backend.model.UserRole;
import com.codehub.backend.repository.AssessmentEmailLogRepository;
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

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:assessment_test_db;DB_CLOSE_DELAY=-1;MODE=MySQL",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.flyway.enabled=false",
        "spring.mail.host=",
        "spring.mail.username=",
        "spring.mail.password="
})
class AssessmentIntegrationTest {

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private AssessmentEmailLogRepository emailLogRepository;
    @Autowired private JwtTokenProvider jwtTokenProvider;

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = JsonMapper.builder().build();
    private User creator;
    private User recipient;
    private User unassigned;
    private String creatorToken;
    private String recipientToken;
    private String unassignedToken;

    @BeforeEach
    void setup() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();
        creator = findOrCreate("assessment_creator@codexa.dev", "Assessment Creator");
        recipient = findOrCreate("assessment_recipient@codexa.dev", "Assessment Recipient");
        unassigned = findOrCreate("assessment_unassigned@codexa.dev", "Unassigned User");
        creatorToken = jwtTokenProvider.generateToken(creator.getEmail(), creator.getUserRole().name());
        recipientToken = jwtTokenProvider.generateToken(recipient.getEmail(), recipient.getUserRole().name());
        unassignedToken = jwtTokenProvider.generateToken(unassigned.getEmail(), unassigned.getUserRole().name());
    }

    @Test
    void assessmentIsPrivateNotifiesRecipientAndAcceptsOneSubmission() throws Exception {
        AssessmentDto.CreateRequest request = AssessmentDto.CreateRequest.builder()
                .title("Private assessment")
                .description("Complete each section.")
                .recipientEmails(List.of(recipient.getEmail()))
                .sections(List.of(
                        AssessmentDto.SectionRequest.builder()
                                .title("Quiz section")
                                .type(com.codehub.backend.model.AssessmentSectionType.QUIZ)
                                .questions(List.of(
                                        AssessmentDto.QuestionRequest.builder()
                                                .prompt("Which option is correct?")
                                                .options(List.of("Correct", "Incorrect"))
                                                .correctOptionIndex(0)
                                                .points(2)
                                                .build(),
                                        AssessmentDto.QuestionRequest.builder()
                                                .prompt("Select both correct options.")
                                                .options(List.of("A", "B", "C", "D"))
                                                .allowMultipleAnswers(true)
                                                .correctOptionIndices(List.of(0, 2))
                                                .points(3)
                                                .build(),
                                        AssessmentDto.QuestionRequest.builder()
                                                .prompt("Choose the exact matching set.")
                                                .options(List.of("A", "B", "C", "D"))
                                                .allowMultipleAnswers(true)
                                                .correctOptionIndices(List.of(1, 3))
                                                .points(4)
                                                .build()))
                                .build(),
                        AssessmentDto.SectionRequest.builder()
                                .title("Answer section")
                                .type(com.codehub.backend.model.AssessmentSectionType.SHORT_ANSWER)
                                .questions(List.of(AssessmentDto.QuestionRequest.builder()
                                        .prompt("Explain your reasoning.")
                                        .build()))
                                .build()))
                .build();

        String createdJson = mockMvc.perform(post("/api/assessments")
                        .header("Authorization", "Bearer " + creatorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.creator", is(true)))
                .andExpect(jsonPath("$.recipientEmails", hasItem(recipient.getEmail())))
                .andReturn().getResponse().getContentAsString();
        AssessmentDto.AssessmentResponse created =
                objectMapper.readValue(createdJson, AssessmentDto.AssessmentResponse.class);

        mockMvc.perform(get("/api/assessments")
                        .header("Authorization", "Bearer " + creatorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id", is(created.getId().intValue())));
        mockMvc.perform(get("/api/assessments")
                        .header("Authorization", "Bearer " + recipientToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id", is(created.getId().intValue())));
        mockMvc.perform(get("/api/assessments")
                        .header("Authorization", "Bearer " + unassignedToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));

        String recipientJson = mockMvc.perform(get("/api/assessments/{id}", created.getId())
                        .header("Authorization", "Bearer " + recipientToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.creator", is(false)))
                .andExpect(jsonPath("$.sections[0].questions[0].correctOptionIndex").value(nullValue()))
                .andExpect(jsonPath("$.sections[0].questions[1].correctOptionIndices", hasSize(0)))
                .andReturn().getResponse().getContentAsString();
        AssessmentDto.AssessmentResponse available =
                objectMapper.readValue(recipientJson, AssessmentDto.AssessmentResponse.class);

        mockMvc.perform(get("/api/assessments/{id}", created.getId())
                        .header("Authorization", "Bearer " + unassignedToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + recipientToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.notifications[?(@.assessmentId == " + created.getId() + ")]").isNotEmpty());

        List<AssessmentDto.AnswerRequest> answers = List.of(
                AssessmentDto.AnswerRequest.builder()
                        .questionId(available.getSections().get(0).getQuestions().get(0).getId())
                        .selectedOptionIndex(0)
                        .build(),
                AssessmentDto.AnswerRequest.builder()
                        .questionId(available.getSections().get(0).getQuestions().get(1).getId())
                        .selectedOptionIndices(List.of(0, 2))
                        .build(),
                AssessmentDto.AnswerRequest.builder()
                        .questionId(available.getSections().get(0).getQuestions().get(2).getId())
                        .selectedOptionIndices(List.of(1, 2, 3))
                        .build(),
                AssessmentDto.AnswerRequest.builder()
                        .questionId(available.getSections().get(1).getQuestions().get(0).getId())
                        .answerText("Because it satisfies the requirement.")
                        .build());
        String submissionJson = mockMvc.perform(post("/api/assessments/{id}/submissions", created.getId())
                        .header("Authorization", "Bearer " + recipientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new AssessmentDto.SubmitRequest(answers))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quizScore", is(5)))
                .andExpect(jsonPath("$.quizTotalPoints", is(9)))
                .andReturn().getResponse().getContentAsString();
        AssessmentDto.SubmissionResponse submission =
                objectMapper.readValue(submissionJson, AssessmentDto.SubmissionResponse.class);
        assertEquals(5, submission.getQuizScore());

        mockMvc.perform(post("/api/assessments/{id}/submissions", created.getId())
                        .header("Authorization", "Bearer " + recipientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new AssessmentDto.SubmitRequest(answers))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/assessments/{id}/submissions", created.getId())
                        .header("Authorization", "Bearer " + creatorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].answers[1].correct", is(true)))
                .andExpect(jsonPath("$[0].answers[2].correct", is(false)))
                .andExpect(jsonPath("$[0].answers[2].correctOptionIndices", contains(1, 3)))
                .andExpect(jsonPath("$[0].answers[3].answerText", is("Because it satisfies the requirement.")));
    }

    @Test
    void rejectsUnregisteredRecipientEmails() throws Exception {
        Map<String, Object> request = Map.of(
                "title", "Assessment with unknown recipient",
                "recipientEmails", List.of("not_registered@codexa.dev"),
                "sections", List.of(Map.of(
                        "title", "Short answers",
                        "type", "SHORT_ANSWER",
                        "questions", List.of(Map.of("prompt", "Answer this question.")))));

        mockMvc.perform(post("/api/assessments")
                        .header("Authorization", "Bearer " + creatorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("No registered user")));
    }

    @Test
    void rejectsMalformedRecipientEmails() throws Exception {
        Map<String, Object> request = Map.of(
                "title", "Assessment with malformed recipient",
                "recipientEmails", List.of("not-an-email"),
                "sections", List.of(Map.of(
                        "title", "Answers",
                        "type", "SHORT_ANSWER",
                        "questions", List.of(Map.of("prompt", "Answer this question.")))));

        mockMvc.perform(post("/api/assessments")
                        .header("Authorization", "Bearer " + creatorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("Invalid recipient email")));
    }

    @Test
    void proctoredScheduledAssessment_aiGradesLongAnswersEmailsResultsAndTracksHistoryAndReport() throws Exception {
        LocalDateTime now = LocalDateTime.now();

        // 1. Creator creates an assessment with schedule (started 1 min ago, 45 min duration, 15 min max start delay),
        //    proctoring enabled, MCQ + Long Answer AI-graded questions, assigned to recipient and unassigned user
        AssessmentDto.CreateRequest createReq = AssessmentDto.CreateRequest.builder()
                .title("Proctored DSA & AI Long-Answer Exam")
                .description("Scheduled proctored test.")
                .startTime(now.minusMinutes(1))
                .durationMinutes(45)
                .maxStartDelayMinutes(15)
                .proctored(true)
                .maxProctorWarnings(5)
                .recipientEmails(List.of(recipient.getEmail(), unassigned.getEmail()))
                .sections(List.of(
                        AssessmentDto.SectionRequest.builder()
                                .title("MCQ Section")
                                .type(AssessmentSectionType.QUIZ)
                                .questions(List.of(AssessmentDto.QuestionRequest.builder()
                                        .prompt("Time complexity of binary search?")
                                        .options(List.of("O(n)", "O(log n)", "O(n^2)", "O(1)"))
                                        .correctOptionIndex(1)
                                        .points(4)
                                        .build()))
                                .build(),
                        AssessmentDto.SectionRequest.builder()
                                .title("Long Answer Section")
                                .type(AssessmentSectionType.LONG_ANSWER)
                                .questions(List.of(
                                        AssessmentDto.QuestionRequest.builder()
                                                .prompt("Explain how binary search works on a sorted array.")
                                                .expectedAnswer("Binary search compares the target with the middle element of a sorted array and halves the search interval repeatedly until found.")
                                                .points(6)
                                                .build(),
                                        AssessmentDto.QuestionRequest.builder()
                                                .prompt("Describe hash table collision handling.")
                                                .expectedAnswer("Chaining with linked lists or open addressing probes handles hash collisions.")
                                                .points(4)
                                                .build()))
                                .build()))
                .build();

        String createdJson = mockMvc.perform(post("/api/assessments")
                        .header("Authorization", "Bearer " + creatorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(createReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.proctored", is(true)))
                .andExpect(jsonPath("$.durationMinutes", is(45)))
                .andExpect(jsonPath("$.maxStartDelayMinutes", is(15)))
                .andReturn().getResponse().getContentAsString();
        AssessmentDto.AssessmentResponse created = objectMapper.readValue(createdJson, AssessmentDto.AssessmentResponse.class);

        // Invite emails containing exam link were dispatched for both recipients
        List<AssessmentEmailLog> inviteLogs = emailLogRepository.findByAssessmentIdOrderBySentAtDesc(created.getId()).stream()
                .filter(e -> "INVITE".equals(e.getEmailType()))
                .toList();
        assertEquals(2, inviteLogs.size());
        assertTrue(inviteLogs.get(0).getBody().contains("/assessments/" + created.getId()));

        // 2. Recipient starts proctored exam and triggers 2 proctoring warnings
        mockMvc.perform(post("/api/assessments/{id}/start", created.getId())
                        .header("Authorization", "Bearer " + recipientToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessStatus", is("STARTED")));

        mockMvc.perform(post("/api/assessments/{id}/proctor/violation", created.getId())
                        .header("Authorization", "Bearer " + recipientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(ProctoringDto.ViolationRequest.builder()
                                .violationType("TAB_SWITCH")
                                .reason("Switched browser tab during exam")
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.warningsCount", is(1)))
                .andExpect(jsonPath("$.autoSubmitRequired", is(false)));

        mockMvc.perform(post("/api/assessments/{id}/proctor/violation", created.getId())
                        .header("Authorization", "Bearer " + recipientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(ProctoringDto.ViolationRequest.builder()
                                .violationType("FULLSCREEN_EXIT")
                                .reason("Exited fullscreen mode")
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.warningsCount", is(2)));

        // 3. Recipient submits: MCQ right (+4), Q1 Long right (+6), Q2 Long wrong ("i don't know", +0)
        Long mcqId = created.getSections().get(0).getQuestions().get(0).getId();
        Long long1Id = created.getSections().get(1).getQuestions().get(0).getId();
        Long long2Id = created.getSections().get(1).getQuestions().get(1).getId();

        AssessmentDto.SubmitRequest submitReq = AssessmentDto.SubmitRequest.builder()
                .answers(List.of(
                        AssessmentDto.AnswerRequest.builder().questionId(mcqId).selectedOptionIndex(1).build(),
                        AssessmentDto.AnswerRequest.builder().questionId(long1Id)
                                .answerText("Binary search checks the middle element of the sorted array and repeatedly halves the search interval until the target is found.")
                                .build(),
                        AssessmentDto.AnswerRequest.builder().questionId(long2Id).answerText("i don't know").build()))
                .build();

        mockMvc.perform(post("/api/assessments/{id}/submissions", created.getId())
                        .header("Authorization", "Bearer " + recipientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(submitReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quizScore", is(4)))
                .andExpect(jsonPath("$.aiGradedScore", is(6)))
                .andExpect(jsonPath("$.aiTotalPoints", is(10)))
                .andExpect(jsonPath("$.totalScore", is(10)))
                .andExpect(jsonPath("$.totalPossiblePoints", is(14)))
                .andExpect(jsonPath("$.proctorWarningsCount", is(2)))
                .andExpect(jsonPath("$.emailResultSent", is(true)))
                .andExpect(jsonPath("$.answers[1].gradedByAi", is(true)))
                .andExpect(jsonPath("$.answers[1].aiVerdict", is("RIGHT")))
                .andExpect(jsonPath("$.answers[2].aiVerdict", is("WRONG")));

        // Marks email recorded for student
        assertTrue(emailLogRepository.findByRecipientEmailIgnoreCaseOrderBySentAtDesc(recipient.getEmail())
                .stream().anyMatch(e -> "MARKS_RESULT".equals(e.getEmailType()) && e.getAssessmentId().equals(created.getId())));

        // 4. Student Assessment History reflects submission, marks, AI feedback, and warnings
        mockMvc.perform(get("/api/assessments/history")
                        .header("Authorization", "Bearer " + recipientToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.assessmentId == " + created.getId() + ")].totalScore", hasItem(10)))
                .andExpect(jsonPath("$[?(@.assessmentId == " + created.getId() + ")].proctorWarningsCount", hasItem(2)));

        // 5. Creator report displays every invited student's status, marks, and proctoring warnings
        mockMvc.perform(get("/api/assessments/{id}/report", created.getId())
                        .header("Authorization", "Bearer " + creatorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalInvited", is(2)))
                .andExpect(jsonPath("$.submittedCount", is(1)))
                .andExpect(jsonPath("$.totalWarnings", is(2)))
                .andExpect(jsonPath("$.students[?(@.userEmail == '" + recipient.getEmail() + "')].totalScore", hasItem(10)))
                .andExpect(jsonPath("$.students[?(@.userEmail == '" + unassigned.getEmail() + "')].status", hasItem("NOT_STARTED")));

        // 6. Late entry blocked when maxStartDelayMinutes has passed
        AssessmentDto.CreateRequest expiredReq = AssessmentDto.CreateRequest.builder()
                .title("Late Entry Blocked Exam")
                .startTime(now.minusMinutes(30))
                .durationMinutes(30)
                .maxStartDelayMinutes(5)
                .proctored(true)
                .recipientEmails(List.of(creator.getEmail()))
                .sections(List.of(AssessmentDto.SectionRequest.builder()
                        .title("S1").type(AssessmentSectionType.LONG_ANSWER)
                        .questions(List.of(AssessmentDto.QuestionRequest.builder().prompt("Explain OOP.").points(5).build()))
                        .build()))
                .build();

        // Notice recipient acts as Creator here while creator acts as Student (dual role!)
        String expiredJson = mockMvc.perform(post("/api/assessments")
                        .header("Authorization", "Bearer " + recipientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(expiredReq)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Long expiredId = ((Number) objectMapper.readValue(expiredJson, Map.class).get("id")).longValue();

        mockMvc.perform(post("/api/assessments/{id}/start", expiredId)
                        .header("Authorization", "Bearer " + creatorToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("Maximum start delay window")));
    }

    @Test
    void userCanCreateCodingProblemInCatalogAndLinkToAssessmentWithLiveJudge() throws Exception {
        // 1. Student/creator adds a coding problem directly into Problem Catalog
        String createProblemJson = mockMvc.perform(post("/api/problems")
                        .header("Authorization", "Bearer " + creatorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Echo Double Integer",
                                  "description": "Read integer n and print 2*n.",
                                  "difficulty": "EASY",
                                  "topic": "Math",
                                  "problemConstraints": "1 <= n <= 1000",
                                  "sampleInput": "7",
                                  "sampleOutput": "14",
                                  "starterCode": "import java.util.*;\\npublic class Main { public static void main(String[] a){ Scanner s=new Scanner(System.in); System.out.print(s.nextInt()*2); } }"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Echo Double Integer"))
                .andReturn().getResponse().getContentAsString();
        Long catalogProblemId = ((Number) objectMapper.readValue(createProblemJson, Map.class).get("id")).longValue();

        // 2. Creator adds a test case to their catalog problem
        mockMvc.perform(post("/api/problems/{problemId}/test-cases", catalogProblemId)
                        .header("Authorization", "Bearer " + creatorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "inputData": "7",
                                  "expectedOutput": "14",
                                  "isHidden": false,
                                  "testCaseOrder": 1
                                }
                                """))
                .andExpect(status().isOk());

        // 3. Another non-creator student CANNOT delete the creator's problem (403)
        mockMvc.perform(delete("/api/problems/{id}", catalogProblemId)
                        .header("Authorization", "Bearer " + recipientToken))
                .andExpect(status().isForbidden());

        // 4. Creator links catalog problem into an immediate-start assessment with duration
        AssessmentDto.CreateRequest req = AssessmentDto.CreateRequest.builder()
                .title("Coding Catalog Assessment")
                .durationMinutes(30)
                .proctored(true)
                .recipientEmails(List.of(recipient.getEmail()))
                .sections(List.of(AssessmentDto.SectionRequest.builder()
                        .title("Coding Task")
                        .type(AssessmentSectionType.CODING)
                        .questions(List.of(AssessmentDto.QuestionRequest.builder()
                                .prompt("Double the input integer")
                                .language("JAVA")
                                .problemId(catalogProblemId)
                                .points(10)
                                .build()))
                        .build()))
                .build();

        String assessJson = mockMvc.perform(post("/api/assessments")
                        .header("Authorization", "Bearer " + creatorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sections[0].questions[0].problemId").value(catalogProblemId))
                .andReturn().getResponse().getContentAsString();
        Map<?, ?> createdMap = objectMapper.readValue(assessJson, Map.class);
        Long assessId = ((Number) createdMap.get("id")).longValue();
        List<?> sections = (List<?>) createdMap.get("sections");
        List<?> qs = (List<?>) ((Map<?, ?>) sections.get(0)).get("questions");
        Long qId = ((Number) ((Map<?, ?>) qs.get(0)).get("id")).longValue();

        // 5. Recipient starts & submits working Java solution; JudgeEngine verifies 1/1 test case
        mockMvc.perform(post("/api/assessments/{id}/start", assessId)
                        .header("Authorization", "Bearer " + recipientToken))
                .andExpect(status().isOk());

        AssessmentDto.SubmitRequest submitReq = AssessmentDto.SubmitRequest.builder()
                .answers(List.of(AssessmentDto.AnswerRequest.builder()
                        .questionId(qId)
                        .language("JAVA")
                        .answerText("import java.util.*; public class Main { public static void main(String[] args){ Scanner sc = new Scanner(System.in); System.out.println(sc.nextInt() * 2); } }")
                        .build()))
                .build();

        mockMvc.perform(post("/api/assessments/{id}/submissions", assessId)
                        .header("Authorization", "Bearer " + recipientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(submitReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalScore").value(10))
                .andExpect(jsonPath("$.totalPossiblePoints").value(10))
                .andExpect(jsonPath("$.answers[0].aiVerdict").value("RIGHT"));
    }

    private User findOrCreate(String email, String name) {
        return userRepository.findByEmail(email).orElseGet(() -> userRepository.save(User.builder()
                .name(name)
                .email(email)
                .passwordHash("encoded_pw")
                .userRole(UserRole.STUDENT)
                .build()));
    }
}
