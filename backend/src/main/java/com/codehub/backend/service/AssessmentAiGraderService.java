package com.codehub.backend.service;

import com.codehub.backend.model.AssessmentQuestion;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class AssessmentAiGraderService {

    private static final Logger log = LoggerFactory.getLogger(AssessmentAiGraderService.class);
    private static final Set<String> STOP_WORDS = Set.of(
            "the", "is", "are", "was", "were", "a", "an", "and", "or", "in", "on", "at", "to", "for",
            "of", "with", "by", "from", "as", "that", "this", "it", "be", "have", "has", "had", "do",
            "does", "did", "can", "could", "will", "would", "should", "what", "which", "who", "how",
            "why", "when", "where", "into", "about", "explain", "describe", "write", "define", "give",
            "short", "long", "answer", "question", "using", "between", "difference", "example"
    );
    private static final Pattern NON_CONTENT_PHRASES = Pattern.compile(
            "\\b(i don'?t know|dont know|no idea|not sure|none|nothing|asdf|qwerty|idk|na|n/a|skip)\\b",
            Pattern.CASE_INSENSITIVE
    );

    private final ObjectMapper objectMapper = JsonMapper.builder()
            .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .build();

    @Value("${app.ai.gemini-api-key:}")
    private String geminiApiKey;

    public record AiGradeResult(boolean correct, int awardedPoints, String verdict, String feedback) {}

    public AiGradeResult gradeWrittenAnswer(AssessmentQuestion question, String studentAnswer) {
        int maxPoints = Math.max(1, question.getPoints());
        String trimmed = studentAnswer == null ? "" : studentAnswer.trim();

        if (trimmed.isBlank() || NON_CONTENT_PHRASES.matcher(trimmed).matches()) {
            return new AiGradeResult(false, 0, "WRONG",
                    "AI Evaluation: Answer is missing substantive content or states uncertainty.");
        }

        if (geminiApiKey != null && !geminiApiKey.isBlank()) {
            try {
                AiGradeResult llmResult = callGeminiGrader(question, trimmed, maxPoints);
                if (llmResult != null) {
                    return llmResult;
                }
            } catch (Exception ex) {
                log.warn("Gemini AI grading failed, falling back to semantic grader: {}", ex.getMessage());
            }
        }

        return gradeDeterministically(question, trimmed, maxPoints);
    }

    private AiGradeResult callGeminiGrader(AssessmentQuestion question, String studentAnswer, int maxPoints) throws Exception {
        String rubric = (question.getExpectedAnswer() != null && !question.getExpectedAnswer().isBlank())
                ? question.getExpectedAnswer().trim()
                : "Evaluate technical accuracy, completeness, and relevance directly against the question.";

        String promptText = "You are a strict, fair exam grader. Grade the student's written answer.\n"
                + "Question: " + question.getPrompt() + "\n"
                + "Expected Answer / Key Points: " + rubric + "\n"
                + "Maximum Marks: " + maxPoints + "\n"
                + "Student Answer: " + studentAnswer + "\n\n"
                + "Return ONLY raw JSON with keys: "
                + "{\"verdict\":\"RIGHT|PARTIAL|WRONG\",\"correct\":true/false,\"awardedPoints\":integer_0_to_" + maxPoints + ",\"feedback\":\"concise 1-2 sentence explanation\"}.";

        Map<String, Object> body = Map.of(
                "contents", List.of(Map.of(
                        "parts", List.of(Map.of("text", promptText))
                ))
        );

        HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(6)).build();
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=" + geminiApiKey.trim()))
                .header("Content-Type", "application/json")
                .timeout(Duration.ofSeconds(12))
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)))
                .build();

        HttpResponse<String> resp = client.send(req, HttpResponse.BodyHandlers.ofString());
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new IllegalStateException("Gemini HTTP " + resp.statusCode());
        }

        Map<String, Object> root = objectMapper.readValue(resp.body(), new TypeReference<>() {});
        List<Map<String, Object>> candidates = (List<Map<String, Object>>) root.get("candidates");
        if (candidates == null || candidates.isEmpty()) return null;
        Map<String, Object> content = (Map<String, Object>) candidates.get(0).get("content");
        List<Map<String, Object>> parts = (List<Map<String, Object>>) content.get("parts");
        String text = String.valueOf(parts.get(0).get("text"));

        Matcher m = Pattern.compile("\\{[\\s\\S]*\\}").matcher(text);
        if (!m.find()) return null;
        Map<String, Object> parsed = objectMapper.readValue(m.group(), new TypeReference<>() {});

        String verdict = String.valueOf(parsed.getOrDefault("verdict", "WRONG")).toUpperCase(Locale.ROOT);
        int pts = parsed.get("awardedPoints") instanceof Number n
                ? Math.max(0, Math.min(maxPoints, n.intValue()))
                : 0;
        boolean correct = Boolean.TRUE.equals(parsed.get("correct")) || "RIGHT".equals(verdict);
        String feedback = String.valueOf(parsed.getOrDefault("feedback", "AI graded."));
        if (!Set.of("RIGHT", "PARTIAL", "WRONG").contains(verdict)) {
            verdict = correct ? "RIGHT" : (pts > 0 ? "PARTIAL" : "WRONG");
        }
        return new AiGradeResult(correct, pts, verdict, feedback);
    }

    private AiGradeResult gradeDeterministically(AssessmentQuestion question, String studentAnswer, int maxPoints) {
        String normPrompt = normalizeText(question.getPrompt());
        String normAns = normalizeText(studentAnswer);
        if (normAns.equals(normPrompt)) {
            return new AiGradeResult(false, 0, "WRONG",
                    "AI Evaluation: Answer repeats the question prompt instead of providing an explanation.");
        }

        List<String> ansWords = tokenize(studentAnswer, false);
        if (ansWords.size() < 3) {
            return new AiGradeResult(false, 0, "WRONG",
                    "AI Evaluation: Response is too brief (" + ansWords.size() + " words) to demonstrate understanding.");
        }

        String reference = (question.getExpectedAnswer() != null && !question.getExpectedAnswer().isBlank())
                ? question.getExpectedAnswer()
                : question.getPrompt();

        Set<String> refTerms = new LinkedHashSet<>(tokenize(reference, true));
        Set<String> ansTerms = new LinkedHashSet<>(tokenize(studentAnswer, true));

        double matched = 0.0;
        List<String> covered = new ArrayList<>();
        List<String> missing = new ArrayList<>();
        for (String term : refTerms) {
            if (ansTerms.stream().anyMatch(at -> at.equals(term) || (at.length() >= 4 && term.length() >= 4 && (at.startsWith(term.substring(0, 4)) || term.startsWith(at.substring(0, 4)))))) {
                matched += 1.0;
                covered.add(term);
            } else {
                missing.add(term);
            }
        }

        double coverage = refTerms.isEmpty() ? 0.5 : (matched / refTerms.size());
        double depthBonus = Math.min(0.2, ansWords.size() >= 15 ? 0.2 : (ansWords.size() >= 8 ? 0.1 : 0.0));
        boolean hasExpectedAnswer = question.getExpectedAnswer() != null && !question.getExpectedAnswer().isBlank();

        // Check contradiction when an expected answer is given
        boolean explicitlyNegated = NON_CONTENT_PHRASES.matcher(studentAnswer).find();
        if (explicitlyNegated) {
            coverage *= 0.4;
        }

        double scoreRatio = hasExpectedAnswer
                ? Math.min(1.0, coverage + (coverage > 0.25 ? depthBonus : 0.0))
                : Math.min(1.0, (coverage * 0.7) + (ansWords.size() >= 12 ? 0.35 : (ansWords.size() >= 6 ? 0.2 : 0.0)));

        if (scoreRatio >= 0.6) {
            int awarded = scoreRatio >= 0.78 ? maxPoints : Math.max(1, (int) Math.round(maxPoints * scoreRatio));
            return new AiGradeResult(true, Math.min(maxPoints, awarded), "RIGHT",
                    "AI Evaluation: Correct answer. Covers key concepts"
                            + (covered.isEmpty() ? "." : " (" + String.join(", ", covered.subList(0, Math.min(5, covered.size()))) + ")."));
        }

        if (scoreRatio >= 0.32 && maxPoints > 1) {
            int awarded = Math.max(1, (int) Math.floor(maxPoints * scoreRatio));
            return new AiGradeResult(false, awarded, "PARTIAL",
                    "AI Evaluation: Partially correct (" + awarded + "/" + maxPoints + " marks)."
                            + (missing.isEmpty() ? "" : " Consider addressing: " + String.join(", ", missing.subList(0, Math.min(4, missing.size()))) + "."));
        }

        return new AiGradeResult(false, 0, "WRONG",
                "AI Evaluation: Incorrect or insufficient explanation."
                        + (missing.isEmpty() ? "" : " Missing key concepts: " + String.join(", ", missing.subList(0, Math.min(5, missing.size()))) + "."));
    }

    private String normalizeText(String s) {
        return s == null ? "" : s.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9\\s]", " ").replaceAll("\\s+", " ").trim();
    }

    private List<String> tokenize(String s, boolean filterStopwords) {
        String norm = normalizeText(s);
        if (norm.isBlank()) return List.of();
        List<String> out = new ArrayList<>();
        for (String w : norm.split(" ")) {
            if (w.isBlank()) continue;
            if (filterStopwords && (STOP_WORDS.contains(w) || w.length() <= 2)) continue;
            out.add(w);
        }
        return out;
    }
}
