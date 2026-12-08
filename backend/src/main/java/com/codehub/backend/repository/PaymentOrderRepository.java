package com.codehub.backend.repository;

import com.codehub.backend.model.PaymentOrder;
import com.codehub.backend.model.PaymentOrderStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PaymentOrderRepository extends JpaRepository<PaymentOrder, Long> {
    Optional<PaymentOrder> findByRazorpayOrderId(String razorpayOrderId);
    Optional<PaymentOrder> findTopByUserIdAndCourseIdOrderByCreatedAtDesc(Long userId, Long courseId);
    List<PaymentOrder> findAllByOrderByCreatedAtDesc();
    List<PaymentOrder> findByUserIdOrderByCreatedAtDesc(Long userId);
    boolean existsByUserIdAndCourseIdAndStatus(Long userId, Long courseId, PaymentOrderStatus status);
    long countByCourseId(Long courseId);
}
