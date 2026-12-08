package com.codehub.backend;

import com.codehub.backend.dto.CourseDto;
import com.codehub.backend.model.*;
import com.codehub.backend.repository.*;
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
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.time.LocalDateTime;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:course_test_db;DB_CLOSE_DELAY=-1;MODE=MySQL",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.flyway.enabled=false",
        "app.course.upload-dir=./target/course-management-test-uploads",
        "razorpay.key.id=rzp_test_key123",
        "razorpay.key.secret=rzp_test_secret_abc",
        "razorpay.webhook.secret=whsec_test_xyz"
})
class CourseManagementIntegrationTest {

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private JwtTokenProvider jwtTokenProvider;
    @Autowired private CourseRepository courseRepository;
    @Autowired private CourseModuleRepository moduleRepository;
    @Autowired private CourseLessonRepository lessonRepository;
    @Autowired private LessonProgressRepository lessonProgressRepository;
    @Autowired private CourseQuizRepository quizRepository;
    @Autowired private QuizAttemptRepository attemptRepository;
    @Autowired private CourseEnrollmentRepository enrollmentRepository;
    @Autowired private PaymentOrderRepository paymentOrderRepository;
    @Autowired private StoredCertificateRepository storedCertificateRepository;

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = JsonMapper.builder().build();

    private String adminToken;
    private String studentToken;
    private User adminUser;
    private User studentUser;

    @BeforeEach
    void setup() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();

        adminUser = userRepository.findByEmail("admin_test@codexa.dev").orElseGet(() ->
                userRepository.save(User.builder()
                        .name("Admin Tester")
                        .email("admin_test@codexa.dev")
                        .passwordHash("encoded_pw")
                        .userRole(UserRole.ADMIN)
                        .build()));

        studentUser = userRepository.findByEmail("student_test@codexa.dev").orElseGet(() ->
                userRepository.save(User.builder()
                        .name("Student Tester")
                        .email("student_test@codexa.dev")
                        .passwordHash("encoded_pw")
                        .userRole(UserRole.STUDENT)
                        .build()));

        adminToken = jwtTokenProvider.generateToken(adminUser.getEmail(), adminUser.getUserRole().name());
        studentToken = jwtTokenProvider.generateToken(studentUser.getEmail(), studentUser.getUserRole().name());
    }

    @Test
    void studentCannotAccessAdminEndpoints_andPaidPricingRulesEnforced() throws Exception {
        // Student blocked from admin courses endpoint
        mockMvc.perform(get("/api/admin/courses")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());

        // Paid course with 0 price rejected
        CourseDto.CreateCourseRequest badPaid = CourseDto.CreateCourseRequest.builder()
                .title("Zero Price Paid Course")
                .courseType(CourseType.PAID)
                .originalPricePaise(0L)
                .build();
        mockMvc.perform(post("/api/admin/courses")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(badPaid)))
                .andExpect(status().isBadRequest());

        // Paid course with discounted > original rejected
        CourseDto.CreateCourseRequest badDiscount = CourseDto.CreateCourseRequest.builder()
                .title("Bad Discount Course")
                .courseType(CourseType.PAID)
                .originalPricePaise(50000L)
                .discountedPricePaise(60000L)
                .build();
        mockMvc.perform(post("/api/admin/courses")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(badDiscount)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void freeCourseLifecycle_enrollQuizGradeProgressAndUniqueCertificate() throws Exception {
        // 1. Admin creates published FREE course
        CourseDto.CreateCourseRequest req = CourseDto.CreateCourseRequest.builder()
                .title("Test Free Algorithms Course")
                .shortDescription("Learn core algorithms")
                .description("Detailed description")
                .category("Algorithms")
                .level("Beginner")
                .courseLanguage("Java")
                .durationLabel("4 Hours")
                .courseType(CourseType.FREE)
                .originalPricePaise(0L)
                .status(CourseStatus.PUBLISHED)
                .published(true)
                .build();

        String createdJson = mockMvc.perform(post("/api/admin/courses")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.courseType").value("FREE"))
                .andReturn().getResponse().getContentAsString();

        Long courseId = ((Number) objectMapper.readValue(createdJson, Map.class).get("id")).longValue();

        // 2. Admin creates module & lesson & required quiz
        String modJson = mockMvc.perform(post("/api/admin/courses/" + courseId + "/modules")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.ModuleRequest.builder()
                                .title("Module 1: Complexity")
                                .description("Big O notation")
                                .build())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Long modId = ((Number) objectMapper.readValue(modJson, Map.class).get("id")).longValue();

        String lesJson = mockMvc.perform(post("/api/admin/modules/" + modId + "/lessons")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.LessonRequest.builder()
                                .title("Lesson 1: Time Complexity")
                                .isRequired(true)
                                .published(true)
                                .durationMinutes(10)
                                .build())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Long lessonId = ((Number) objectMapper.readValue(lesJson, Map.class).get("id")).longValue();

        String quizJson = mockMvc.perform(post("/api/admin/courses/" + courseId + "/quizzes")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.QuizRequest.builder()
                                .lessonId(lessonId)
                                .title("Complexity Quiz")
                                .passingPercentage(50)
                                .requiredForCompletion(true)
                                .published(true)
                                .questions(List.of(CourseDto.QuizQuestionRequest.builder()
                                        .questionText("What is binary search complexity?")
                                        .options(List.of("O(n)", "O(log n)", "O(n^2)", "O(1)"))
                                        .correctOptionIndex(1)
                                        .explanation("Halving search space each step yields O(log n).")
                                        .marks(10)
                                        .build()))
                                .build())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Map<String, Object> quizMap = objectMapper.readValue(quizJson, Map.class);
        Long quizId = ((Number) quizMap.get("id")).longValue();
        List<Map<String, Object>> qList = (List<Map<String, Object>>) quizMap.get("questions");
        Long questionId = ((Number) qList.get(0).get("id")).longValue();

        // 3. Student enrolls for free (and idempotent duplicate enroll)
        mockMvc.perform(post("/api/courses/" + courseId + "/enroll")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enrolled").value(true));

        mockMvc.perform(post("/api/courses/" + courseId + "/enroll")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk());

        assertEquals(1, enrollmentRepository.findByUserIdOrderByEnrolledAtDesc(studentUser.getId())
                .stream().filter(e -> e.getCourse().getId().equals(courseId)).count());

        // 4. Student fetches lesson — verify correctOptionIndex is NULL (hidden before submission!)
        mockMvc.perform(get("/api/lessons/" + lessonId)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quizzes[0].questions[0].correctOptionIndex").doesNotExist());

        // 5. Complete lesson BEFORE passing quiz -> course NOT completed yet!
        mockMvc.perform(post("/api/courses/" + courseId + "/lessons/" + lessonId + "/complete")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.progressPercent").value(100))
                .andExpect(jsonPath("$.completed").value(false));

        // 6. Submit quiz correctly -> backend evaluates -> triggers certificate issuance!
        mockMvc.perform(post("/api/quizzes/" + quizId + "/attempt")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.QuizAttemptRequest.builder()
                                .answers(List.of(CourseDto.QuizAnswerItem.builder()
                                        .questionId(questionId)
                                        .selectedOptionIndex(1)
                                        .build()))
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passed").value(true))
                .andExpect(jsonPath("$.percentage").value(100.0));

        // 7. Verify Stored Certificate created exactly once and retrievable
        mockMvc.perform(get("/api/my-certificates")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.courseId == " + courseId + ")]", hasSize(1)));
    }

    @Test
    void paidCourseAccessProtection_andRazorpaySignatureAndWebhookVerification() throws Exception {
        // 1. Create PAID course with 1 preview lesson and 1 locked paid lesson
        Course paidCourse = courseRepository.save(Course.builder()
                .title("Paid System Design")
                .slug("paid-system-design")
                .shortDescription("HLD & LLD")
                .description("Deep dive")
                .category("Architecture")
                .level("Intermediate")
                .courseLanguage("English")
                .durationLabel("10 Hours")
                .courseType(CourseType.PAID)
                .originalPricePaise(99900L)
                .discountedPricePaise(49900L)
                .status(CourseStatus.PUBLISHED)
                .published(true)
                .createdBy(adminUser)
                .build());

        CourseModule mod = moduleRepository.save(CourseModule.builder()
                .course(paidCourse)
                .moduleOrder(1)
                .title("Fundamentals")
                .build());

        CourseLesson previewLesson = lessonRepository.save(CourseLesson.builder()
                .course(paidCourse)
                .module(mod)
                .lessonOrder(1)
                .title("Intro Preview")
                .content("Free preview content")
                .isPreview(true)
                .isRequired(true)
                .published(true)
                .build());

        CourseLesson lockedLesson = lessonRepository.save(CourseLesson.builder()
                .course(paidCourse)
                .module(mod)
                .lessonOrder(2)
                .title("Sharding & Replication")
                .content("Premium secret lesson")
                .isPreview(false)
                .isRequired(true)
                .published(true)
                .build());

        // Student can view preview lesson, CANNOT view locked lesson or my-learning workspace
        mockMvc.perform(get("/api/lessons/" + previewLesson.getId())
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").value("Free preview content"));

        mockMvc.perform(get("/api/lessons/" + lockedLesson.getId())
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/my-learning/" + paidCourse.getId())
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());

        // Create a real PENDING PaymentOrder directly in DB (simulating Razorpay order creation)
        String rpOrderId = "order_TestRazorpay001";
        paymentOrderRepository.save(PaymentOrder.builder()
                .user(studentUser)
                .course(paidCourse)
                .razorpayOrderId(rpOrderId)
                .receiptNumber("cx_test_receipt_1")
                .amountPaise(49900L)
                .currency("INR")
                .status(PaymentOrderStatus.PENDING)
                .build());

        // Fake / forged payment signature MUST fail with 403 and NOT grant enrollment
        mockMvc.perform(post("/api/payments/verify")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.PaymentVerifyRequest.builder()
                                .razorpayOrderId(rpOrderId)
                                .razorpayPaymentId("pay_Fake001")
                                .razorpaySignature("invalid_signature_hex")
                                .build())))
                .andExpect(status().isForbidden());

        assertFalse(enrollmentRepository.existsByUserIdAndCourseIdAndStatus(studentUser.getId(), paidCourse.getId(), "ACTIVE"));

        // Tampered webhook signature MUST be rejected with 401
        String webhookPayload = "{\"id\":\"evt_test_001\",\"event\":\"payment.captured\",\"payload\":{\"payment\":{\"entity\":{\"id\":\"pay_ValidWebhook001\",\"order_id\":\"" + rpOrderId + "\",\"amount\":49900,\"currency\":\"INR\",\"method\":\"upi\"}}}}";
        mockMvc.perform(post("/api/webhooks/razorpay")
                        .header("X-Razorpay-Signature", "tampered_sig")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(webhookPayload))
                .andExpect(status().isUnauthorized());

        // Valid HMAC-SHA256 webhook signature unlocks PAID enrollment & is idempotent!
        String validWebhookSig = hmacSha256Hex(webhookPayload, "whsec_test_xyz");
        mockMvc.perform(post("/api/webhooks/razorpay")
                        .header("X-Razorpay-Signature", validWebhookSig)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(webhookPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ok"));

        // Duplicate webhook retry returns already_processed
        mockMvc.perform(post("/api/webhooks/razorpay")
                        .header("X-Razorpay-Signature", validWebhookSig)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(webhookPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("already_processed"));

        // Valid /api/payments/verify HMAC-SHA256 callback verification also succeeds idempotently
        String rpPaymentId2 = "pay_ValidClientCallback002";
        String validClientSig = hmacSha256Hex(rpOrderId + "|" + rpPaymentId2, "rzp_test_secret_abc");
        mockMvc.perform(post("/api/payments/verify")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.PaymentVerifyRequest.builder()
                                .razorpayOrderId(rpOrderId)
                                .razorpayPaymentId(rpPaymentId2)
                                .razorpaySignature(validClientSig)
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enrollmentType").value("PAID"))
                .andExpect(jsonPath("$.status").value("ACTIVE"));

        // Now student HAS access to locked paid lesson!
        mockMvc.perform(get("/api/lessons/" + lockedLesson.getId())
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").value("Premium secret lesson"));
    }

    @Test
    void structuredCourse_enforces100PercentVideoQuizAndSequentialModuleUnlock() throws Exception {
        // 1. Admin creates course with 2 modules: Module 1 (Topic 1, Topic 2) and Module 2 (Topic 3)
        CourseDto.CreateCourseRequest req = CourseDto.CreateCourseRequest.builder()
                .title("Structured DSA in C")
                .shortDescription("Hierarchical modules & topics")
                .description("Full structured course")
                .category("Data Structures")
                .level("Beginner")
                .courseLanguage("C")
                .courseType(CourseType.FREE)
                .status(CourseStatus.PUBLISHED)
                .published(true)
                .build();

        String createdJson = mockMvc.perform(post("/api/admin/courses")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Long courseId = ((Number) objectMapper.readValue(createdJson, Map.class).get("id")).longValue();

        Long mod1Id = ((Number) objectMapper.readValue(
                mockMvc.perform(post("/api/admin/courses/" + courseId + "/modules")
                                .header("Authorization", "Bearer " + adminToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(CourseDto.ModuleRequest.builder().title("Module 1").published(true).build())))
                        .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), Map.class).get("id")).longValue();

        Long mod2Id = ((Number) objectMapper.readValue(
                mockMvc.perform(post("/api/admin/courses/" + courseId + "/modules")
                                .header("Authorization", "Bearer " + adminToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(CourseDto.ModuleRequest.builder().title("Module 2").published(true).build())))
                        .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), Map.class).get("id")).longValue();

        Long topic1Id = ((Number) objectMapper.readValue(
                mockMvc.perform(post("/api/admin/modules/" + mod1Id + "/lessons")
                                .header("Authorization", "Bearer " + adminToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(CourseDto.LessonRequest.builder().title("Topic 1").published(true).build())))
                        .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), Map.class).get("id")).longValue();

        Long topic2Id = ((Number) objectMapper.readValue(
                mockMvc.perform(post("/api/admin/modules/" + mod1Id + "/lessons")
                                .header("Authorization", "Bearer " + adminToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(CourseDto.LessonRequest.builder().title("Topic 2").published(true).build())))
                        .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), Map.class).get("id")).longValue();

        Long topic3Id = ((Number) objectMapper.readValue(
                mockMvc.perform(post("/api/admin/modules/" + mod2Id + "/lessons")
                                .header("Authorization", "Bearer " + adminToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(CourseDto.LessonRequest.builder().title("Topic 3").published(true).build())))
                        .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), Map.class).get("id")).longValue();

        // 2. Admin sets primary videos; player metadata is reported during progress updates.
        mockMvc.perform(put("/api/admin/lessons/" + topic1Id + "/primary-video")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.PrimaryVideoRequest.builder()
                                .title("Topic 1 Video")
                                .videoUrl("https://cdn.example.com/t1.mp4")
                                .videoDurationSeconds(100)
                                .build())))
                .andExpect(status().isOk());

        // Replacing keeps one VIDEO block; the stored duration is stale versus player metadata.
        mockMvc.perform(put("/api/admin/lessons/" + topic1Id + "/primary-video")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.PrimaryVideoRequest.builder()
                                .title("Topic 1 Video v2")
                                .videoUrl("https://cdn.example.com/t1-v2.mp4")
                                .videoDurationSeconds(120)
                                .build())))
                .andExpect(status().isOk());

        String t1QuizJson = mockMvc.perform(post("/api/admin/courses/" + courseId + "/quizzes")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.QuizRequest.builder()
                                .lessonId(topic1Id)
                                .title("Topic 1 Quiz")
                                .passingPercentage(60)
                                .timeLimitMinutes(10)
                                .maxAttempts(3)
                                .questions(List.of(
                                        CourseDto.QuizQuestionRequest.builder()
                                                .questionText("Size of int on 64-bit LP64/LLP64?")
                                                .options(List.of("1 byte", "2 bytes", "4 bytes", "16 bytes"))
                                                .correctOptionIndex(2)
                                                .explanation("Standard int is 4 bytes.")
                                                .marks(1)
                                                .build(),
                                        CourseDto.QuizQuestionRequest.builder()
                                                .questionText("Time complexity of binary search?")
                                                .options(List.of("O(1)", "O(log n)", "O(n)", "O(n^2)"))
                                                .correctOptionIndex(1)
                                                .explanation("Binary search halves the array each step.")
                                                .marks(1)
                                                .build()))
                                .build())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Map<String, Object> t1QuizMap = objectMapper.readValue(t1QuizJson, Map.class);
        Long t1QuizId = ((Number) t1QuizMap.get("id")).longValue();
        List<Map<String, Object>> t1Qs = (List<Map<String, Object>>) t1QuizMap.get("questions");
        Long t1QuestionId = ((Number) t1Qs.get(0).get("id")).longValue();
        Long t1Question2Id = ((Number) t1Qs.get(1).get("id")).longValue();

        mockMvc.perform(put("/api/admin/lessons/" + topic2Id + "/primary-video")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.PrimaryVideoRequest.builder()
                                .title("Topic 2 Video").videoUrl("https://cdn.example.com/t2.mp4").videoDurationSeconds(40).build())))
                .andExpect(status().isOk());
        mockMvc.perform(put("/api/admin/lessons/" + topic3Id + "/primary-video")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.PrimaryVideoRequest.builder()
                                .title("Topic 3 Video").videoUrl("https://cdn.example.com/t3.mp4").videoDurationSeconds(40).build())))
                .andExpect(status().isOk());

        // 3. Student enrolls
        mockMvc.perform(post("/api/courses/" + courseId + "/enroll")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk());

        // Topic 2 and Topic 3 MUST be locked initially
        mockMvc.perform(get("/api/lessons/" + topic2Id)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/lessons/" + topic3Id)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/lessons/" + topic2Id)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());

        // Quiz on Topic 1 stays unavailable until playback reaches the final 30 seconds
        mockMvc.perform(get("/api/lessons/" + topic1Id)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quizUnlocked").value(false))
                .andExpect(jsonPath("$.quizzes", hasSize(0)));
        mockMvc.perform(get("/api/lessons/" + topic1Id)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quizUnlocked").value(false))
                .andExpect(jsonPath("$.quizzes", hasSize(0)));
        mockMvc.perform(post("/api/quizzes/" + t1QuizId + "/attempt")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.QuizAttemptRequest.builder()
                                .answers(List.of(CourseDto.QuizAnswerItem.builder()
                                        .questionId(t1QuestionId)
                                        .selectedOptionIndex(2)
                                        .build()))
                                .build())))
                .andExpect(status().isForbidden());

        Course structuredCourse = courseRepository.findById(courseId).orElseThrow();
        LessonProgress staleVideoCompletion = lessonProgressRepository.save(LessonProgress.builder()
                .user(studentUser)
                .course(structuredCourse)
                .lesson(lessonRepository.findById(topic1Id).orElseThrow())
                .lastVideoPositionSeconds(16)
                .watchedSeconds(16)
                .videoDurationSeconds(13_550)
                .videoCompleted(true)
                .build());
        mockMvc.perform(get("/api/lessons/" + topic1Id)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.videoCompleted").value(false))
                .andExpect(jsonPath("$.quizUnlocked").value(false));
        mockMvc.perform(get("/api/lessons/" + topic2Id)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/lessons/" + topic3Id)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());
        lessonProgressRepository.delete(staleVideoCompletion);

        // Skipping straight to 95s (from 0s) MUST NOT unlock the quiz
        mockMvc.perform(post("/api/lessons/" + topic1Id + "/progress")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.LessonProgressRequest.builder()
                                .lastVideoPositionSeconds(95).videoDurationSeconds(100).videoCompleted(true).build())))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/lessons/" + topic1Id)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.watchedSeconds").value(0))
                .andExpect(jsonPath("$.lastVideoPositionSeconds").value(0));

        mockMvc.perform(post("/api/quizzes/" + t1QuizId + "/attempt")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.QuizAttemptRequest.builder()
                                .answers(List.of(CourseDto.QuizAnswerItem.builder().questionId(t1QuestionId).selectedOptionIndex(2).build()))
                                .build())))
                .andExpect(status().isForbidden());

        // Continuous watching reaches 69 seconds; the final 30 seconds are still required
        for (int pos : List.of(0, 20, 40, 60, 69)) {
            mockMvc.perform(post("/api/lessons/" + topic1Id + "/progress")
                            .header("Authorization", "Bearer " + studentToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(CourseDto.LessonProgressRequest.builder()
                                    .lastVideoPositionSeconds(pos).videoDurationSeconds(100).build())))
                    .andExpect(status().isOk());
        }

        mockMvc.perform(get("/api/lessons/" + topic1Id)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.videoCompleted").value(false))
                .andExpect(jsonPath("$.quizUnlocked").value(false));

        mockMvc.perform(post("/api/lessons/" + topic1Id + "/progress")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.LessonProgressRequest.builder()
                                .lastVideoPositionSeconds(70).videoDurationSeconds(100).completed(true).build())))
                .andExpect(status().isOk());

        // Now Topic 1 quiz IS unlocked
        mockMvc.perform(get("/api/lessons/" + topic1Id)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completed").value(false))
                .andExpect(jsonPath("$.quizUnlocked").value(true))
                .andExpect(jsonPath("$.quizzes", hasSize(1)));

        LessonProgress progress = lessonProgressRepository
                .findByUserIdAndLessonId(studentUser.getId(), topic1Id)
                .orElseThrow();
        LocalDateTime rejectedPingTime = LocalDateTime.now().minusSeconds(1).withNano(0);
        progress.setLastPingAt(rejectedPingTime);
        lessonProgressRepository.saveAndFlush(progress);

        mockMvc.perform(post("/api/lessons/" + topic1Id + "/progress")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.LessonProgressRequest.builder()
                                .lastVideoPositionSeconds(96).videoDurationSeconds(100).build())))
                .andExpect(status().isOk());

        progress = lessonProgressRepository
                .findByUserIdAndLessonId(studentUser.getId(), topic1Id)
                .orElseThrow();
        assertEquals(rejectedPingTime, progress.getLastPingAt());
        assertEquals(70, progress.getLastVideoPositionSeconds());

        progress.setLastPingAt(LocalDateTime.now().minusSeconds(10));
        lessonProgressRepository.saveAndFlush(progress);
        mockMvc.perform(post("/api/lessons/" + topic1Id + "/progress")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.LessonProgressRequest.builder()
                                .lastVideoPositionSeconds(96).videoDurationSeconds(100).build())))
                .andExpect(status().isOk());

        // Attempt 1: Q1 right, Q2 wrong -> 50% -> NOT passed (100% required), Topic 2 stays locked!
        mockMvc.perform(post("/api/quizzes/" + t1QuizId + "/attempt")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.QuizAttemptRequest.builder()
                                .answers(List.of(
                                        CourseDto.QuizAnswerItem.builder().questionId(t1QuestionId).selectedOptionIndex(2).build(),
                                        CourseDto.QuizAnswerItem.builder().questionId(t1Question2Id).selectedOptionIndex(0).build()))
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passed").value(false))
                .andExpect(jsonPath("$.questionFeedback[0].status").value("CORRECT"))
                .andExpect(jsonPath("$.questionFeedback[1].status").value("WRONG"));

        mockMvc.perform(get("/api/lessons/" + topic2Id)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());

        // Attempt 2: Student only fixes wrong Q2 -> Q1 stays CORRECT -> 100% passed -> unlocks Topic 2!
        mockMvc.perform(post("/api/quizzes/" + t1QuizId + "/attempt")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.QuizAttemptRequest.builder()
                                .answers(List.of(
                                        CourseDto.QuizAnswerItem.builder().questionId(t1Question2Id).selectedOptionIndex(1).build()))
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passed").value(true))
                .andExpect(jsonPath("$.percentage").value(100.0))
                .andExpect(jsonPath("$.questionFeedback[0].status").value("CORRECT"))
                .andExpect(jsonPath("$.questionFeedback[1].status").value("CORRECT"));

        mockMvc.perform(get("/api/lessons/" + topic2Id)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/lessons/" + topic3Id)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());

        // Watch Topic 2 (100%) -> completes Module 1 -> unlocks Module 2 Topic 3
        for (int pos : List.of(20, 40)) {
            mockMvc.perform(post("/api/lessons/" + topic2Id + "/progress")
                            .header("Authorization", "Bearer " + studentToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(CourseDto.LessonProgressRequest.builder()
                                    .lastVideoPositionSeconds(pos).videoDurationSeconds(40).build())))
                    .andExpect(status().isOk());
        }
        mockMvc.perform(get("/api/lessons/" + topic3Id)
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk());

        // Watch Topic 3 (100%) -> marks course completed!
        mockMvc.perform(post("/api/lessons/" + topic3Id + "/progress")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.LessonProgressRequest.builder()
                                .lastVideoPositionSeconds(40).videoDurationSeconds(40).build())))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/lessons/" + topic3Id + "/progress")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.LessonProgressRequest.builder()
                                .lastVideoPositionSeconds(38).videoDurationSeconds(40).build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completed").value(true));

        String updatedQuizJson = mockMvc.perform(put("/api/admin/quizzes/" + t1QuizId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.QuizRequest.builder()
                                .lessonId(topic1Id)
                                .title("Topic 1 Quiz")
                                .passingPercentage(100)
                                .published(true)
                                .questions(List.of(CourseDto.QuizQuestionRequest.builder()
                                        .id(t1QuestionId)
                                        .questionText("Size of int on 64-bit LP64/LLP64?")
                                        .options(List.of("1 byte", "2 bytes", "4 bytes", "16 bytes"))
                                        .correctOptionIndex(2)
                                        .explanation("Standard int is 4 bytes.")
                                        .marks(1)
                                        .questionOrder(1)
                                        .build()))
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.questions", hasSize(1)))
                .andReturn().getResponse().getContentAsString();
        assertEquals(0, attemptRepository.countByQuizId(t1QuizId));

        Long updatedQuestionId = ((Number) ((List<Map<String, Object>>) objectMapper
                .readValue(updatedQuizJson, Map.class).get("questions")).get(0).get("id")).longValue();
        mockMvc.perform(post("/api/quizzes/" + t1QuizId + "/attempt")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.QuizAttemptRequest.builder()
                                .answers(List.of(CourseDto.QuizAnswerItem.builder()
                                        .questionId(updatedQuestionId)
                                        .selectedOptionIndex(2)
                                        .build()))
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passed").value(true));
        mockMvc.perform(delete("/api/admin/quizzes/" + t1QuizId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
    }

    @Test
    void uploadedVideoSupportsFullAndByteRangePlaybackResponses() throws Exception {
        String courseJson = mockMvc.perform(post("/api/admin/courses")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.CreateCourseRequest.builder()
                                .title("Video Media Test " + System.nanoTime())
                                .courseType(CourseType.FREE)
                                .originalPricePaise(0L)
                                .status(CourseStatus.PUBLISHED)
                                .published(true)
                                .build())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Long courseId = ((Number) objectMapper.readValue(courseJson, Map.class).get("id")).longValue();

        String moduleJson = mockMvc.perform(post("/api/admin/courses/" + courseId + "/modules")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.ModuleRequest.builder()
                                .title("Video Media Test Module")
                                .build())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Long moduleId = ((Number) objectMapper.readValue(moduleJson, Map.class).get("id")).longValue();

        String lessonJson = mockMvc.perform(post("/api/admin/modules/" + moduleId + "/lessons")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.LessonRequest.builder()
                                .title("Video Media Test Topic")
                                .published(true)
                                .build())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Long lessonId = ((Number) objectMapper.readValue(lessonJson, Map.class).get("id")).longValue();

        byte[] videoBytes = new byte[]{0, 1, 2, 3, 4, 5, 6, 7};
        MockMultipartFile videoFile = new MockMultipartFile(
                "file", "sample.mp4", MediaType.APPLICATION_OCTET_STREAM_VALUE, videoBytes);
        String resourceJson = mockMvc.perform(multipart("/api/admin/lessons/" + lessonId + "/resources")
                        .file(videoFile)
                        .param("title", "sample.mp4")
                        .param("resourceType", "VIDEO")
                        .param("downloadable", "false")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Long resourceId = ((Number) objectMapper.readValue(resourceJson, Map.class).get("id")).longValue();

        mockMvc.perform(get("/api/media/resources/" + resourceId)
                        .param("token", adminToken))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.valueOf("video/mp4")))
                .andExpect(header().string("Accept-Ranges", "bytes"))
                .andExpect(content().bytes(videoBytes));

        var openEndedRangeResponse = mockMvc.perform(get("/api/media/resources/" + resourceId)
                        .param("token", adminToken)
                        .header("Range", "bytes=0-"))
                .andReturn();
        assertEquals(206, openEndedRangeResponse.getResponse().getStatus(),
                openEndedRangeResponse.getResponse().getContentAsString());
        assertEquals("bytes 0-7/8", openEndedRangeResponse.getResponse().getHeader("Content-Range"));
        assertArrayEquals(videoBytes, openEndedRangeResponse.getResponse().getContentAsByteArray());

        var rangeResponse = mockMvc.perform(get("/api/media/resources/" + resourceId)
                        .param("token", adminToken)
                        .header("Range", "bytes=2-5"))
                .andReturn();
        assertEquals(206, rangeResponse.getResponse().getStatus(), rangeResponse.getResponse().getContentAsString());
        assertEquals("bytes 2-5/8", rangeResponse.getResponse().getHeader("Content-Range"));
        assertArrayEquals(new byte[]{2, 3, 4, 5}, rangeResponse.getResponse().getContentAsByteArray());
    }

    @Test
    void publishedCourseEdits_doNotAffectCompletedTopicOrCompletedCourseUsers() throws Exception {
        User student2 = userRepository.save(User.builder()
                .email("student2_snapshot@codexa.com")
                .passwordHash("encoded_pw")
                .name("Student Two")
                .userRole(UserRole.STUDENT)
                .build());
        String student2Token = jwtTokenProvider.generateToken(student2.getEmail(), student2.getUserRole().name());

        String courseJson = mockMvc.perform(post("/api/admin/courses")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.CreateCourseRequest.builder()
                                .title("Snapshot Isolation Course")
                                .shortDescription("Original short description")
                                .description("Original description")
                                .category("Algorithms")
                                .courseType(CourseType.FREE)
                                .published(false)
                                .build())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Long courseId = ((Number) objectMapper.readValue(courseJson, Map.class).get("id")).longValue();

        String m1Json = mockMvc.perform(post("/api/admin/courses/" + courseId + "/modules")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.ModuleRequest.builder()
                                .title("Module 1").moduleOrder(1).published(true).build())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Long m1Id = ((Number) objectMapper.readValue(m1Json, Map.class).get("id")).longValue();

        String t1Json = mockMvc.perform(post("/api/admin/modules/" + m1Id + "/lessons")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.LessonRequest.builder()
                                .title("Topic 1 Original").shortDescription("Topic 1 v1").lessonOrder(1).published(true).build())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Long t1Id = ((Number) objectMapper.readValue(t1Json, Map.class).get("id")).longValue();

        String t2Json = mockMvc.perform(post("/api/admin/modules/" + m1Id + "/lessons")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.LessonRequest.builder()
                                .title("Topic 2 Original").shortDescription("Topic 2 v1").lessonOrder(2).published(true).build())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Long t2Id = ((Number) objectMapper.readValue(t2Json, Map.class).get("id")).longValue();

        mockMvc.perform(put("/api/admin/lessons/" + t1Id + "/primary-video")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.PrimaryVideoRequest.builder()
                                .title("V1 Video").videoUrl("https://cdn.example.com/v1.mp4").videoDurationSeconds(40).build())))
                .andExpect(status().isOk());

        String t1QuizJson = mockMvc.perform(post("/api/admin/courses/" + courseId + "/quizzes")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.QuizRequest.builder()
                                .moduleId(m1Id).lessonId(t1Id).title("T1 Quiz v1").passingPercentage(100)
                                .requiredForCompletion(true).published(true)
                                .questions(List.of(CourseDto.QuizQuestionRequest.builder()
                                        .questionText("Old Q1?")
                                        .options(List.of("A1", "B1", "C1", "D1"))
                                        .correctOptionIndex(0)
                                        .marks(1)
                                        .build()))
                                .build())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Map<String, Object> t1QuizMap = objectMapper.readValue(t1QuizJson, Map.class);
        Long t1QuizId = ((Number) t1QuizMap.get("id")).longValue();
        Long t1QId = ((Number) ((List<Map<String, Object>>) t1QuizMap.get("questions")).get(0).get("id")).longValue();

        // Publish course
        mockMvc.perform(post("/api/admin/courses/" + courseId + "/publish").param("publish", "true")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        // Student 1 and Student 2 both enroll; Student 1 completes Topic 1 ONLY
        mockMvc.perform(post("/api/courses/" + courseId + "/enroll").header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/courses/" + courseId + "/enroll").header("Authorization", "Bearer " + student2Token))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/lessons/" + t1Id + "/progress")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.LessonProgressRequest.builder()
                                .lastVideoPositionSeconds(15).videoDurationSeconds(40).videoCompleted(true).build())))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/quizzes/" + t1QuizId + "/attempt")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.QuizAttemptRequest.builder()
                                .answers(List.of(CourseDto.QuizAnswerItem.builder()
                                        .questionId(t1QId).selectedOptionIndex(0).build()))
                                .build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passed").value(true));

        // Admin edits Topic 1 video (longer duration & new URL) AND changes Topic 1 quiz question
        mockMvc.perform(put("/api/admin/lessons/" + t1Id + "/primary-video")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.PrimaryVideoRequest.builder()
                                .title("V2 Video Updated").videoUrl("https://cdn.example.com/v2-updated.mp4").videoDurationSeconds(300).build())))
                .andExpect(status().isOk());

        mockMvc.perform(put("/api/admin/quizzes/" + t1QuizId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.QuizRequest.builder()
                                .moduleId(m1Id).lessonId(t1Id).title("T1 Quiz v2 Updated").passingPercentage(100)
                                .requiredForCompletion(true).published(true)
                                .questions(List.of(CourseDto.QuizQuestionRequest.builder()
                                        .questionText("New Q1 Updated?")
                                        .options(List.of("X1", "X2", "X3", "X4"))
                                        .correctOptionIndex(2)
                                        .marks(1)
                                        .build()))
                                .build())))
                .andExpect(status().isOk());

        // Student 1 (who already completed Topic 1) MUST still see V1 video + Old Q1 + completed=true, and Topic 2 unlocked
        mockMvc.perform(get("/api/lessons/" + t1Id).header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completed").value(true))
                .andExpect(jsonPath("$.quizPassed").value(true))
                .andExpect(jsonPath("$.contentBlocks[0].videoUrl").value("https://cdn.example.com/v1.mp4"))
                .andExpect(jsonPath("$.quizzes[0].questions[0].questionText").value("Old Q1?"));
        mockMvc.perform(get("/api/lessons/" + t2Id).header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.locked").value(false));

        // Student 2 (who has NOT completed Topic 1) sees V2 updated video & New Q1
        mockMvc.perform(get("/api/lessons/" + t1Id).header("Authorization", "Bearer " + student2Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completed").value(false))
                .andExpect(jsonPath("$.contentBlocks[0].videoUrl").value("https://cdn.example.com/v2-updated.mp4"));

        // Now Student 1 completes Topic 2 -> finishes the entire Course (100% + completed=true)
        mockMvc.perform(post("/api/lessons/" + t2Id + "/progress")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.LessonProgressRequest.builder()
                                .completed(true).build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completed").value(true))
                .andExpect(jsonPath("$.progressPercent").value(100));

        // Admin now adds a new Topic 3 after Student 1 completed the course
        mockMvc.perform(post("/api/admin/modules/" + m1Id + "/lessons")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(CourseDto.LessonRequest.builder()
                                .title("Topic 3 Post-Completion").lessonOrder(3).published(true).build())))
                .andExpect(status().isOk());

        // Student 1's course remains 100% completed with original 2 topics (Topic 3 does not reflect on Student 1)
        mockMvc.perform(get("/api/courses/" + courseId).header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completed").value(true))
                .andExpect(jsonPath("$.progressPercent").value(100))
                .andExpect(jsonPath("$.modules[0].lessons", hasSize(2)));

        // Student 2 (course not yet completed) sees the new Topic 3
        mockMvc.perform(get("/api/courses/" + courseId).header("Authorization", "Bearer " + student2Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completed").value(false))
                .andExpect(jsonPath("$.modules[0].lessons", hasSize(3)));
    }

    private String hmacSha256Hex(String data, String secret) throws Exception {
        Mac sha256Hmac = Mac.getInstance("HmacSHA256");
        SecretKeySpec secretKey = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        sha256Hmac.init(secretKey);
        byte[] bytes = sha256Hmac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder();
        for (byte b : bytes) sb.append(String.format("%02x", b));
        return sb.toString();
    }
}
