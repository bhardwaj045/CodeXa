package com.codehub.backend.service;

import com.codehub.backend.dto.CourseDto;
import com.codehub.backend.model.*;
import com.codehub.backend.repository.*;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class RazorpayPaymentService {

    private final CourseRepository courseRepository;
    private final CourseEnrollmentRepository enrollmentRepository;
    private final PaymentOrderRepository paymentOrderRepository;
    private final PaymentRepository paymentRepository;
    private final PaymentWebhookEventRepository webhookEventRepository;
    private final CourseActivityLogRepository activityLogRepository;

    private final ObjectMapper objectMapper = JsonMapper.builder().build();
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(15))
            .build();

    @Value("${razorpay.key.id:}")
    private String razorpayKeyId;

    @Value("${razorpay.key.secret:}")
    private String razorpayKeySecret;

    @Value("${razorpay.webhook.secret:}")
    private String razorpayWebhookSecret;

    @Transactional
    public CourseDto.CheckoutOrderResponse createCheckoutOrder(Long courseId, User user) {
        if (user == null) {
            throw new IllegalArgumentException("Please sign in to purchase a course.");
        }

        Course course = courseRepository.findById(courseId)
                .orElseThrow(() -> new RuntimeException("Course not found with ID: " + courseId));

        if (!course.isPublished() || course.isArchived() || course.getStatus() != CourseStatus.PUBLISHED) {
            throw new IllegalArgumentException("This course is not available for purchase.");
        }

        if (course.getCourseType() != CourseType.PAID) {
            throw new IllegalArgumentException("Free courses do not require payment checkout. Use Enroll for Free.");
        }

        if (enrollmentRepository.existsByUserIdAndCourseIdAndStatus(user.getId(), courseId, "ACTIVE")) {
            throw new IllegalArgumentException("You are already enrolled in this course.");
        }

        long amountPaise = resolveEffectivePricePaise(course);
        if (amountPaise <= 0) {
            throw new IllegalArgumentException("Course price configuration is invalid.");
        }

        if (razorpayKeyId == null || razorpayKeyId.isBlank() || razorpayKeySecret == null || razorpayKeySecret.isBlank()) {
            throw new IllegalStateException("Razorpay payment gateway credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server.");
        }

        String receipt = "CX-" + courseId + "-" + user.getId() + "-" + System.currentTimeMillis();
        if (receipt.length() > 40) {
            receipt = receipt.substring(0, 40);
        }

        String razorpayOrderId = callRazorpayCreateOrder(amountPaise, receipt, course, user);

        PaymentOrder order = paymentOrderRepository.save(PaymentOrder.builder()
                .user(user)
                .course(course)
                .receiptNumber(receipt)
                .razorpayOrderId(razorpayOrderId)
                .amountPaise(amountPaise)
                .currency("INR")
                .status(PaymentOrderStatus.PENDING)
                .build());

        return CourseDto.CheckoutOrderResponse.builder()
                .orderId(order.getId())
                .razorpayOrderId(razorpayOrderId)
                .keyId(razorpayKeyId)
                .amountPaise(amountPaise)
                .currency("INR")
                .courseTitle(course.getTitle())
                .studentName(user.getName())
                .studentEmail(user.getEmail())
                .receiptNumber(receipt)
                .build();
    }

    @Transactional
    public CourseDto.AdminEnrollmentResponse verifyPayment(CourseDto.PaymentVerifyRequest req, User user) {
        if (user == null) {
            throw new IllegalArgumentException("Please sign in to verify payment.");
        }
        if (req.getRazorpayOrderId() == null || req.getRazorpayPaymentId() == null || req.getRazorpaySignature() == null) {
            throw new IllegalArgumentException("Incomplete payment verification payload.");
        }

        PaymentOrder order = paymentOrderRepository.findByRazorpayOrderId(req.getRazorpayOrderId())
                .orElseThrow(() -> new RuntimeException("Payment order not found."));

        if (!order.getUser().getId().equals(user.getId())) {
            throw new SecurityException("You are not authorized to verify this payment order.");
        }

        if (!"INR".equalsIgnoreCase(order.getCurrency()) || order.getAmountPaise() <= 0) {
            throw new SecurityException("Invalid currency or amount on payment order.");
        }

        if (order.getStatus() == PaymentOrderStatus.PAID &&
                paymentRepository.findByRazorpayPaymentId(req.getRazorpayPaymentId()).isPresent()) {
            CourseEnrollment existing = activatePaidEnrollment(order);
            return mapEnrollment(existing);
        }

        if (razorpayKeySecret == null || razorpayKeySecret.isBlank()) {
            throw new IllegalStateException("Razorpay secret key is not configured.");
        }

        String signedPayload = req.getRazorpayOrderId() + "|" + req.getRazorpayPaymentId();
        if (!verifyHmacSha256(signedPayload, razorpayKeySecret, req.getRazorpaySignature())) {
            order.setStatus(PaymentOrderStatus.FAILED);
            order.setFailureReason("Invalid Razorpay payment signature.");
            paymentOrderRepository.save(order);
            throw new SecurityException("Payment signature verification failed.");
        }

        order.setStatus(PaymentOrderStatus.PAID);
        paymentOrderRepository.save(order);

        if (paymentRepository.findByRazorpayPaymentId(req.getRazorpayPaymentId()).isEmpty()) {
            paymentRepository.save(Payment.builder()
                    .paymentOrder(order)
                    .user(order.getUser())
                    .course(order.getCourse())
                    .razorpayPaymentId(req.getRazorpayPaymentId())
                    .razorpayOrderId(req.getRazorpayOrderId())
                    .razorpaySignature(req.getRazorpaySignature())
                    .amountPaise(order.getAmountPaise())
                    .currency(order.getCurrency())
                    .status("CAPTURED")
                    .method("razorpay")
                    .build());
        }

        CourseEnrollment enrollment = activatePaidEnrollment(order);
        return mapEnrollment(enrollment);
    }

    @Transactional
    public Map<String, Object> handleWebhook(String rawBody, String signatureHeader) {
        if (razorpayWebhookSecret == null || razorpayWebhookSecret.isBlank()) {
            throw new IllegalStateException("Razorpay webhook secret is not configured.");
        }
        if (rawBody == null || signatureHeader == null || signatureHeader.isBlank()) {
            throw new SecurityException("Missing webhook payload or signature.");
        }

        boolean signatureValid = verifyHmacSha256(rawBody, razorpayWebhookSecret, signatureHeader);
        String eventHash = sha256Hex(rawBody);

        Map<String, Object> payloadMap;
        try {
            payloadMap = objectMapper.readValue(rawBody, new TypeReference<>() {});
        } catch (Exception e) {
            throw new IllegalArgumentException("Malformed webhook JSON payload.");
        }

        String eventType = String.valueOf(payloadMap.getOrDefault("event", "unknown"));
        String eventId = payloadMap.get("id") != null ? String.valueOf(payloadMap.get("id")) : eventType + ":" + eventHash;

        if (webhookEventRepository.existsByEventId(eventId)) {
            return Map.of("status", "already_processed", "eventId", eventId);
        }

        Map<String, Object> paymentEntity = extractPaymentEntity(payloadMap);
        String rpPaymentId = paymentEntity != null && paymentEntity.get("id") != null ? String.valueOf(paymentEntity.get("id")) : null;
        String rpOrderId = paymentEntity != null && paymentEntity.get("order_id") != null ? String.valueOf(paymentEntity.get("order_id")) : null;

        PaymentWebhookEvent eventRecord = webhookEventRepository.save(PaymentWebhookEvent.builder()
                .eventId(eventId)
                .eventType(eventType)
                .razorpayOrderId(rpOrderId)
                .razorpayPaymentId(rpPaymentId)
                .payload(rawBody)
                .signatureValid(signatureValid)
                .processed(false)
                .build());

        if (!signatureValid) {
            eventRecord.setProcessingNote("Rejected due to invalid webhook signature.");
            webhookEventRepository.save(eventRecord);
            throw new SecurityException("Invalid Razorpay webhook signature.");
        }

        if (("payment.captured".equals(eventType) || "order.paid".equals(eventType)) && rpOrderId != null) {
            paymentOrderRepository.findByRazorpayOrderId(rpOrderId).ifPresent(order -> {
                long paidAmount = paymentEntity != null && paymentEntity.get("amount") instanceof Number n ? n.longValue() : order.getAmountPaise();
                String paidCurrency = paymentEntity != null && paymentEntity.get("currency") != null ? String.valueOf(paymentEntity.get("currency")) : "INR";

                if (paidAmount == order.getAmountPaise() && "INR".equalsIgnoreCase(paidCurrency)) {
                    order.setStatus(PaymentOrderStatus.PAID);
                    paymentOrderRepository.save(order);

                    if (rpPaymentId != null && paymentRepository.findByRazorpayPaymentId(rpPaymentId).isEmpty()) {
                        paymentRepository.save(Payment.builder()
                                .paymentOrder(order)
                                .user(order.getUser())
                                .course(order.getCourse())
                                .razorpayPaymentId(rpPaymentId)
                                .razorpayOrderId(rpOrderId)
                                .amountPaise(order.getAmountPaise())
                                .currency(order.getCurrency())
                                .status("CAPTURED")
                                .method(paymentEntity != null && paymentEntity.get("method") != null ? String.valueOf(paymentEntity.get("method")) : "razorpay")
                                .build());
                    }
                    activatePaidEnrollment(order);
                    eventRecord.setProcessed(true);
                    eventRecord.setProcessingNote("Order marked PAID and enrollment activated.");
                } else {
                    order.setStatus(PaymentOrderStatus.FAILED);
                    order.setFailureReason("Webhook amount/currency mismatch.");
                    paymentOrderRepository.save(order);
                    eventRecord.setProcessingNote("Amount/currency mismatch.");
                }
            });
        } else if ("payment.failed".equals(eventType) && rpOrderId != null) {
            paymentOrderRepository.findByRazorpayOrderId(rpOrderId).ifPresent(order -> {
                if (order.getStatus() != PaymentOrderStatus.PAID) {
                    order.setStatus(PaymentOrderStatus.FAILED);
                    order.setFailureReason("Payment failed via webhook notification.");
                    paymentOrderRepository.save(order);
                }
            });
            eventRecord.setProcessed(true);
            eventRecord.setProcessingNote("Payment failure recorded; enrollment not granted.");
        } else {
            eventRecord.setProcessed(true);
            eventRecord.setProcessingNote("Event acknowledged.");
        }

        webhookEventRepository.save(eventRecord);
        return Map.of("status", "ok", "eventId", eventId);
    }

    private CourseEnrollment activatePaidEnrollment(PaymentOrder order) {
        CourseEnrollment enrollment = enrollmentRepository.findByUserIdAndCourseId(order.getUser().getId(), order.getCourse().getId())
                .orElseGet(() -> CourseEnrollment.builder()
                        .user(order.getUser())
                        .course(order.getCourse())
                        .enrollmentType("PAID")
                        .status("ACTIVE")
                        .paymentOrderId(order.getId())
                        .progressPercent(0)
                        .completed(false)
                        .build());

        enrollment.setStatus("ACTIVE");
        enrollment.setEnrollmentType("PAID");
        enrollment.setPaymentOrderId(order.getId());
        CourseEnrollment saved = enrollmentRepository.save(enrollment);

        activityLogRepository.save(CourseActivityLog.builder()
                .user(order.getUser())
                .course(order.getCourse())
                .actionType("PAID_ENROLLMENT")
                .details("Enrolled via verified Razorpay order " + order.getRazorpayOrderId())
                .build());
        return saved;
    }

    private String callRazorpayCreateOrder(long amountPaise, String receipt, Course course, User user) {
        try {
            Map<String, Object> bodyMap = new LinkedHashMap<>();
            bodyMap.put("amount", amountPaise);
            bodyMap.put("currency", "INR");
            bodyMap.put("receipt", receipt);
            bodyMap.put("notes", Map.of(
                    "courseId", String.valueOf(course.getId()),
                    "courseTitle", course.getTitle(),
                    "userId", String.valueOf(user.getId())
            ));

            String jsonBody = objectMapper.writeValueAsString(bodyMap);
            String basicAuth = Base64.getEncoder().encodeToString((razorpayKeyId + ":" + razorpayKeySecret).getBytes(StandardCharsets.UTF_8));

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.razorpay.com/v1/orders"))
                    .timeout(Duration.ofSeconds(15))
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Basic " + basicAuth)
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.error("Razorpay order API failed ({}): {}", response.statusCode(), response.body());
                throw new RuntimeException("Razorpay order creation failed with status " + response.statusCode());
            }

            Map<String, Object> parsed = objectMapper.readValue(response.body(), new TypeReference<>() {});
            Object idObj = parsed.get("id");
            if (idObj == null) {
                throw new RuntimeException("Razorpay API did not return an order ID.");
            }
            return String.valueOf(idObj);
        } catch (RuntimeException re) {
            throw re;
        } catch (Exception e) {
            throw new RuntimeException("Unable to communicate with Razorpay order API: " + e.getMessage(), e);
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> extractPaymentEntity(Map<String, Object> payloadMap) {
        Object payloadObj = payloadMap.get("payload");
        if (!(payloadObj instanceof Map<?, ?> payload)) return null;
        Object paymentWrap = payload.get("payment");
        if (paymentWrap instanceof Map<?, ?> pw && pw.get("entity") instanceof Map<?, ?> entity) {
            return (Map<String, Object>) entity;
        }
        Object orderWrap = payload.get("order");
        if (orderWrap instanceof Map<?, ?> ow && ow.get("entity") instanceof Map<?, ?> entity) {
            return (Map<String, Object>) entity;
        }
        return null;
    }

    public static long resolveEffectivePricePaise(Course course) {
        if (course.getCourseType() != CourseType.PAID) return 0L;
        long orig = course.getOriginalPricePaise() != null ? course.getOriginalPricePaise() : 0L;
        long disc = course.getDiscountedPricePaise() != null ? course.getDiscountedPricePaise() : 0L;
        if (disc > 0 && disc <= orig) return disc;
        return orig;
    }

    public static boolean verifyHmacSha256(String data, String secret, String providedSignature) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] digest = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                hex.append(String.format("%02x", b));
            }
            return MessageDigest.isEqual(
                    hex.toString().getBytes(StandardCharsets.UTF_8),
                    providedSignature.trim().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8)
            );
        } catch (Exception e) {
            return false;
        }
    }

    private String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (Exception e) {
            return UUID.randomUUID().toString();
        }
    }

    private CourseDto.AdminEnrollmentResponse mapEnrollment(CourseEnrollment e) {
        return CourseDto.AdminEnrollmentResponse.builder()
                .id(e.getId())
                .userId(e.getUser().getId())
                .studentName(e.getUser().getName())
                .studentEmail(e.getUser().getEmail())
                .courseId(e.getCourse().getId())
                .courseTitle(e.getCourse().getTitle())
                .enrollmentType(e.getEnrollmentType())
                .status(e.getStatus())
                .progressPercent(e.getProgressPercent())
                .completed(e.isCompleted())
                .enrolledAt(e.getEnrolledAt())
                .completedAt(e.getCompletedAt())
                .build();
    }
}
