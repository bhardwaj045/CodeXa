package com.codehub.backend.service;

import com.codehub.backend.dto.SubmissionDto;
import com.codehub.backend.model.*;
import com.codehub.backend.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class SubmissionService {

    private final SubmissionRepository submissionRepository;
    private final SubmissionResultRepository submissionResultRepository;
    private final ProblemRepository problemRepository;
    private final ProblemService problemService;
    private final TestCaseRepository testCaseRepository;
    private final LeaderboardService leaderboardService;
    private final JudgeEngine judgeEngine;
    private final ContestService contestService;

    public SubmissionDto.RunResponse runCode(SubmissionDto.RunRequest req) {
        Problem problem = problemRepository.findById(req.getProblemId())
                .orElseThrow(() -> new RuntimeException("Problem not found with ID: " + req.getProblemId()));

        List<SubmissionDto.ResultDetail> details = new ArrayList<>();
        boolean allPassed = true;
        long totalTime = 0;
        long maxMemory = 0;
        SubmissionStatus overallStatus = SubmissionStatus.ACCEPTED;
        String combinedStdout = "";
        String combinedStderr = "";

        // If custom input provided
        if (req.getCustomInput() != null && !req.getCustomInput().trim().isEmpty()) {
            JudgeEngine.ExecutionResult exec = judgeEngine.execute(
                    req.getProgrammingLanguage(), req.getSourceCode(), req.getCustomInput().trim()
            );

            boolean hasExpected = req.getExpectedOutput() != null && !req.getExpectedOutput().trim().isEmpty();
            boolean matches = true;
            if (hasExpected) {
                matches = judgeEngine.compareOutputs(exec.getStdout(), req.getExpectedOutput().trim());
            }

            SubmissionStatus status;
            if (exec.getStatus() == ResultStatus.COMPILATION_ERROR) {
                status = SubmissionStatus.COMPILATION_ERROR;
            } else if (exec.getStatus() == ResultStatus.RUNTIME_ERROR) {
                status = SubmissionStatus.RUNTIME_ERROR;
            } else if (exec.getStatus() == ResultStatus.TIME_LIMIT_EXCEEDED) {
                status = SubmissionStatus.TIME_LIMIT_EXCEEDED;
            } else if (hasExpected && !matches) {
                status = SubmissionStatus.WRONG_ANSWER;
            } else {
                status = SubmissionStatus.ACCEPTED;
            }

            details.add(SubmissionDto.ResultDetail.builder()
                    .testCaseId(0L)
                    .testCaseOrder(1)
                    .status(status == SubmissionStatus.ACCEPTED ? ResultStatus.PASSED : exec.getStatus() != ResultStatus.PASSED ? exec.getStatus() : ResultStatus.FAILED)
                    .input(req.getCustomInput().trim())
                    .actualOutput(exec.getStdout())
                    .expectedOutput(hasExpected ? req.getExpectedOutput().trim() : "Custom Input Execution")
                    .executionTimeMs(exec.getExecutionTimeMs())
                    .memoryUsedKb(exec.getMemoryUsedKb())
                    .isHidden(false)
                    .build());

            return SubmissionDto.RunResponse.builder()
                    .status(status)
                    .stdout(exec.getStdout())
                    .stderr(exec.getStderr())
                    .executionTimeMs(exec.getExecutionTimeMs())
                    .memoryUsedKb(exec.getMemoryUsedKb())
                    .passed(status == SubmissionStatus.ACCEPTED)
                    .actualOutput(exec.getStdout())
                    .expectedOutput(hasExpected ? req.getExpectedOutput().trim() : "")
                    .testCaseResults(details)
                    .build();
        }

        // Run against visible sample test cases
        List<TestCase> sampleCases = testCaseRepository.findByProblemIdAndIsHiddenFalseOrderByTestCaseOrderAsc(problem.getId());
        if (sampleCases.isEmpty()) {
            sampleCases = testCaseRepository.findByProblemIdOrderByTestCaseOrderAsc(problem.getId());
        }

        for (TestCase tc : sampleCases) {
            JudgeEngine.ExecutionResult exec = judgeEngine.execute(
                    req.getProgrammingLanguage(), req.getSourceCode(), tc.getInputData()
            );

            totalTime += exec.getExecutionTimeMs();
            maxMemory = Math.max(maxMemory, exec.getMemoryUsedKb());

            boolean matches = judgeEngine.compareOutputs(exec.getStdout(), tc.getExpectedOutput());
            ResultStatus caseStatus;

            if (exec.getStatus() == ResultStatus.COMPILATION_ERROR) {
                caseStatus = ResultStatus.COMPILATION_ERROR;
                overallStatus = SubmissionStatus.COMPILATION_ERROR;
                allPassed = false;
                combinedStderr = exec.getStderr();
            } else if (exec.getStatus() == ResultStatus.TIME_LIMIT_EXCEEDED) {
                caseStatus = ResultStatus.TIME_LIMIT_EXCEEDED;
                overallStatus = SubmissionStatus.TIME_LIMIT_EXCEEDED;
                allPassed = false;
            } else if (exec.getStatus() == ResultStatus.RUNTIME_ERROR) {
                caseStatus = ResultStatus.RUNTIME_ERROR;
                overallStatus = SubmissionStatus.RUNTIME_ERROR;
                allPassed = false;
                combinedStderr = exec.getStderr();
            } else if (matches) {
                caseStatus = ResultStatus.PASSED;
            } else {
                caseStatus = ResultStatus.FAILED;
                if (overallStatus == SubmissionStatus.ACCEPTED) {
                    overallStatus = SubmissionStatus.WRONG_ANSWER;
                }
                allPassed = false;
            }

            details.add(SubmissionDto.ResultDetail.builder()
                    .testCaseId(tc.getId())
                    .testCaseOrder(tc.getTestCaseOrder())
                    .status(caseStatus)
                    .input(tc.getInputData())
                    .expectedOutput(tc.getExpectedOutput())
                    .actualOutput(exec.getStdout())
                    .executionTimeMs(exec.getExecutionTimeMs())
                    .memoryUsedKb(exec.getMemoryUsedKb())
                    .isHidden(tc.isHidden())
                    .build());

            if (exec.getStdout() != null && !exec.getStdout().isEmpty()) {
                combinedStdout += exec.getStdout() + "\n";
            }
        }

        return SubmissionDto.RunResponse.builder()
                .status(overallStatus)
                .stdout(combinedStdout.trim())
                .stderr(combinedStderr.trim())
                .executionTimeMs(sampleCases.isEmpty() ? 0 : totalTime / sampleCases.size())
                .memoryUsedKb(maxMemory)
                .passed(allPassed)
                .testCaseResults(details)
                .build();
    }

    @Transactional
    public SubmissionDto.Response submit(SubmissionDto.SubmitRequest req, User user) {
        Problem problem = problemRepository.findById(req.getProblemId())
                .orElseThrow(() -> new RuntimeException("Problem not found with ID: " + req.getProblemId()));

        if (req.getContestId() != null && user != null && user.getUserRole() != UserRole.ADMIN) {
            if (!contestService.isUserRegisteredForContest(req.getContestId(), user.getId())) {
                throw new RuntimeException("You are not registered for this contest. Please register in the Contest Arena before submitting solutions.");
            }
            if (contestService.isUserFinishedContest(req.getContestId(), user.getId())) {
                throw new RuntimeException("You have already submitted and finished this contest.");
            }
        }

        String codeToSave = (req.getUserSourceCode() != null && !req.getUserSourceCode().isBlank())
                ? req.getUserSourceCode().trim()
                : req.getSourceCode();

        Submission submission = Submission.builder()
                .user(user)
                .problem(problem)
                .programmingLanguage(req.getProgrammingLanguage())
                .sourceCode(codeToSave)
                .contestId(req.getContestId())
                .submissionStatus(SubmissionStatus.RUNNING)
                .build();

        Submission savedSubmission = submissionRepository.save(submission);

        List<TestCase> allCases = testCaseRepository.findByProblemIdOrderByTestCaseOrderAsc(problem.getId());
        List<SubmissionResult> resultsToSave = new ArrayList<>();
        List<SubmissionDto.ResultDetail> details = new ArrayList<>();

        SubmissionStatus finalStatus = SubmissionStatus.ACCEPTED;
        long totalExecutionTime = 0;
        long maxMemoryUsed = 0;
        int passedCount = 0;
        String firstErrorMessage = null;
        String firstStderr = null;

        for (TestCase tc : allCases) {
            JudgeEngine.ExecutionResult exec = judgeEngine.execute(
                    req.getProgrammingLanguage(), req.getSourceCode(), tc.getInputData()
            );

            totalExecutionTime += exec.getExecutionTimeMs();
            maxMemoryUsed = Math.max(maxMemoryUsed, exec.getMemoryUsedKb());

            boolean matches = judgeEngine.compareOutputs(exec.getStdout(), tc.getExpectedOutput());
            ResultStatus resultStatus;

            if (exec.getStatus() == ResultStatus.COMPILATION_ERROR) {
                resultStatus = ResultStatus.COMPILATION_ERROR;
                if (finalStatus == SubmissionStatus.ACCEPTED) {
                    finalStatus = SubmissionStatus.COMPILATION_ERROR;
                    firstErrorMessage = "Compilation Error: Please check compiler output below.";
                    firstStderr = exec.getStderr();
                }
            } else if (exec.getStatus() == ResultStatus.TIME_LIMIT_EXCEEDED) {
                resultStatus = ResultStatus.TIME_LIMIT_EXCEEDED;
                if (finalStatus == SubmissionStatus.ACCEPTED) {
                    finalStatus = SubmissionStatus.TIME_LIMIT_EXCEEDED;
                    firstErrorMessage = "Time Limit Exceeded (> 5.0 seconds).";
                    firstStderr = exec.getStderr();
                }
            } else if (exec.getStatus() == ResultStatus.RUNTIME_ERROR) {
                resultStatus = ResultStatus.RUNTIME_ERROR;
                if (finalStatus == SubmissionStatus.ACCEPTED) {
                    finalStatus = SubmissionStatus.RUNTIME_ERROR;
                    firstErrorMessage = "Runtime Error: An unhandled exception occurred.";
                    firstStderr = exec.getStderr();
                }
            } else if (matches) {
                resultStatus = ResultStatus.PASSED;
                passedCount++;
            } else {
                resultStatus = ResultStatus.FAILED;
                if (finalStatus == SubmissionStatus.ACCEPTED) {
                    finalStatus = SubmissionStatus.WRONG_ANSWER;
                    firstErrorMessage = "Wrong Answer on test case #" + tc.getTestCaseOrder() + ".";
                }
            }

            SubmissionResult sr = SubmissionResult.builder()
                    .submission(savedSubmission)
                    .testCase(tc)
                    .resultStatus(resultStatus)
                    .actualOutput(exec.getStdout())
                    .executionTimeMs(exec.getExecutionTimeMs())
                    .memoryUsedKb(exec.getMemoryUsedKb())
                    .build();

            resultsToSave.add(sr);

            details.add(SubmissionDto.ResultDetail.builder()
                    .testCaseId(tc.getId())
                    .testCaseOrder(tc.getTestCaseOrder())
                    .status(resultStatus)
                    .input(tc.isHidden() ? "[Hidden Test Case]" : tc.getInputData())
                    .expectedOutput(tc.isHidden() ? "[Hidden Test Case]" : tc.getExpectedOutput())
                    .actualOutput(tc.isHidden() && resultStatus != ResultStatus.PASSED ? "[Hidden Output]" : exec.getStdout())
                    .executionTimeMs(exec.getExecutionTimeMs())
                    .memoryUsedKb(exec.getMemoryUsedKb())
                    .isHidden(tc.isHidden())
                    .stderr(exec.getStderr())
                    .build());

            if (exec.getStatus() == ResultStatus.COMPILATION_ERROR) {
                // Subsequent test cases will hit the exact same compilation error; skip them
                break;
            }
        }

        submissionResultRepository.saveAll(resultsToSave);

        long avgTime = allCases.isEmpty() ? 0 : totalExecutionTime / allCases.size();
        savedSubmission.setSubmissionStatus(finalStatus);
        savedSubmission.setExecutionTimeMs(avgTime);
        savedSubmission.setMemoryUsedKb(maxMemoryUsed);

        Submission finishedSubmission = submissionRepository.save(savedSubmission);

        // Update leaderboard if solved
        if (finalStatus == SubmissionStatus.ACCEPTED) {
            leaderboardService.updateUserProgress(user, problem);
        }

        // Update contest stats if submission belongs to a contest
        if (finishedSubmission.getContestId() != null) {
            contestService.handleContestSubmission(finishedSubmission);
        }

        Map<Long, Integer> displayNumberMap = problemService.getDisplayNumberMap();
        return mapToDto(finishedSubmission, allCases.size(), passedCount, details, firstErrorMessage, firstStderr, displayNumberMap);
    }

    public List<SubmissionDto.Response> getUserSubmissions(Long userId) {
        Map<Long, Integer> displayNumberMap = problemService.getDisplayNumberMap();
        return submissionRepository.findByUserIdOrderBySubmittedAtDesc(userId).stream()
                .map(s -> mapToDto(s, 0, 0, null, null, null, displayNumberMap))
                .collect(Collectors.toList());
    }

    public List<SubmissionDto.Response> getProblemSubmissions(Long problemId, User user) {
        List<Submission> list = user != null
                ? submissionRepository.findByUserIdAndProblemIdOrderBySubmittedAtDesc(user.getId(), problemId)
                : submissionRepository.findByProblemIdOrderBySubmittedAtDesc(problemId);
        Map<Long, Integer> displayNumberMap = problemService.getDisplayNumberMap();

        return list.stream()
                .map(s -> mapToDto(s, 0, 0, null, null, null, displayNumberMap))
                .collect(Collectors.toList());
    }

    public List<SubmissionDto.Response> getAllSubmissions() {
        Map<Long, Integer> displayNumberMap = problemService.getDisplayNumberMap();
        return submissionRepository.findAllByOrderBySubmittedAtDesc().stream()
                .limit(50)
                .map(s -> mapToDto(s, 0, 0, null, null, null, displayNumberMap))
                .collect(Collectors.toList());
    }

    private SubmissionDto.Response mapToDto(Submission s, int totalCases, int passedCases, List<SubmissionDto.ResultDetail> details, String errorMessage, String stderr, Map<Long, Integer> displayNumberMap) {
        Long pid = s.getProblem().getId();
        return SubmissionDto.Response.builder()
                .id(s.getId())
                .userId(s.getUser().getId())
                .userName(s.getUser().getName())
                .problemId(pid)
                .problemNumber(displayNumberMap.getOrDefault(pid, pid.intValue()))
                .problemTitle(s.getProblem().getTitle())
                .programmingLanguage(s.getProgrammingLanguage())
                .submissionStatus(s.getSubmissionStatus())
                .executionTimeMs(s.getExecutionTimeMs())
                .memoryUsedKb(s.getMemoryUsedKb())
                .submittedAt(s.getSubmittedAt())
                .contestId(s.getContestId())
                .sourceCode(s.getSourceCode())
                .totalTestCases(totalCases)
                .passedTestCases(passedCases)
                .errorMessage(errorMessage)
                .stderr(stderr)
                .results(details)
                .build();
    }
}
