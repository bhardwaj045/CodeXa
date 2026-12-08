package com.codehub.backend.repository;

import com.codehub.backend.model.Payment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {
    Optional<Payment> findByRazorpayPaymentId(String razorpayPaymentId);
    List<Payment> findAllByOrderByCapturedAtDesc();
    List<Payment> findByStatusOrderByCapturedAtDesc(String status);
    List<Payment> findByCourseIdAndStatus(Long courseId, String status);
}
