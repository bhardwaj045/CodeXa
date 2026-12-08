package com.codehub.backend.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;

@Component
public class SupabaseAuthClient {

    private static final Logger log = LoggerFactory.getLogger(SupabaseAuthClient.class);

    private final String supabaseUrl;
    private final String publishableKey;
    private final HttpClient httpClient;
    private final ObjectMapper objectMapper = JsonMapper.builder().build();

    public SupabaseAuthClient(
            @Value("${app.supabase.url:}") String supabaseUrl,
            @Value("${app.supabase.publishable-key:}") String publishableKey) {
        this.supabaseUrl = supabaseUrl != null ? trimTrailingSlash(supabaseUrl.trim()) : "";
        this.publishableKey = publishableKey != null ? publishableKey.trim() : "";
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    public boolean isConfigured() {
        return !supabaseUrl.isBlank() && !publishableKey.isBlank();
    }

    public void sendEmailOtp(String email) {
        postAuth("/auth/v1/otp", Map.of(
                "email", email,
                "create_user", true
        ));
    }

    public void verifyEmailOtp(String email, String token) {
        postAuth("/auth/v1/verify", Map.of(
                "email", email,
                "token", token,
                "type", "email"
        ));
    }

    protected HttpResponse<String> executePost(String path, String jsonBody) throws IOException, InterruptedException {
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(supabaseUrl + path))
                .timeout(Duration.ofSeconds(15))
                .header("apikey", publishableKey)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(jsonBody))
                .build();
        return httpClient.send(request, HttpResponse.BodyHandlers.ofString());
    }

    private void postAuth(String path, Map<String, Object> payload) {
        if (!isConfigured()) {
            throw new IllegalStateException("Supabase Auth is not configured.");
        }
        try {
            String jsonBody = objectMapper.writeValueAsString(payload);
            HttpResponse<String> response = executePost(path, jsonBody);
            int status = response.statusCode();
            if (status >= 200 && status < 300) {
                return;
            }
            String errMsg = extractErrorMessage(response.body(), status);
            log.warn("[SupabaseAuth] {} failed with HTTP {}: {}", path, status, errMsg);
            throw new RuntimeException(errMsg);
        } catch (RuntimeException ex) {
            throw ex;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new RuntimeException("Supabase email verification request was interrupted. Please try again.");
        } catch (IOException ex) {
            log.warn("[SupabaseAuth] Network error calling {}: {}", path, ex.getMessage());
            throw new RuntimeException("Could not reach Supabase Auth service. Please check internet connection and try again.");
        }
    }

    private String extractErrorMessage(String responseBody, int status) {
        if (responseBody != null && !responseBody.isBlank()) {
            try {
                JsonNode node = objectMapper.readTree(responseBody);
                for (String field : new String[]{"msg", "error_description", "message", "error"}) {
                    if (node.hasNonNull(field)) {
                        String val = node.get(field).asText("").trim();
                        if (!val.isBlank()) {
                            return val;
                        }
                    }
                }
            } catch (Exception ignored) {
                // Fallback to HTTP status text below
            }
        }
        return "Supabase email verification failed (HTTP " + status + ").";
    }

    private static String trimTrailingSlash(String value) {
        while (value.endsWith("/")) {
            value = value.substring(0, value.length() - 1);
        }
        return value;
    }
}
