package com.codehub.backend.service;

import com.codehub.backend.dto.ProblemDto;
import com.codehub.backend.dto.ProblemRequest;
import com.codehub.backend.model.Difficulty;
import com.codehub.backend.model.Problem;
import com.codehub.backend.model.ProblemApprovalStatus;
import com.codehub.backend.model.ProblemCompanyRecord;
import com.codehub.backend.model.SubmissionStatus;
import com.codehub.backend.model.User;
import com.codehub.backend.model.UserRole;
import com.codehub.backend.repository.ProblemCompanyRecordRepository;
import com.codehub.backend.repository.ProblemRepository;
import com.codehub.backend.repository.SubmissionRepository;
import com.codehub.backend.repository.TestCaseRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ProblemService {

    public static final int MAX_COMPANIES_PER_PROBLEM = 7;

    private final ProblemRepository problemRepository;
    private final ProblemCompanyRecordRepository companyRecordRepository;
    private final TestCaseRepository testCaseRepository;
    private final SubmissionRepository submissionRepository;
    private final NotificationService notificationService;

    public Map<Long, Integer> getDisplayNumberMap() {
        List<Problem> allProblems = problemRepository.findAllApprovedOrderByIdAsc();
        Map<Long, Integer> map = new HashMap<>();
        int index = 1;
        for (Problem prob : allProblems) {
            map.put(prob.getId(), index++);
        }
        return map;
    }

    private ProblemApprovalStatus effectiveApprovalStatus(Problem p) {
        return p.getApprovalStatus() != null ? p.getApprovalStatus() : ProblemApprovalStatus.APPROVED;
    }

    private ProblemDto mapProblemToDto(
            Problem p,
            Map<Long, Integer> displayNumberMap,
            Set<Long> solvedProblemIds,
            Set<Long> attemptedProblemIds) {
        String status = "UNSOLVED";
        if (solvedProblemIds.contains(p.getId())) {
            status = "SOLVED";
        } else if (attemptedProblemIds.contains(p.getId())) {
            status = "ATTEMPTED";
        }

        int testCasesCount = (int) testCaseRepository.countByProblemId(p.getId());
        long totalSubs = submissionRepository.countByProblemId(p.getId());
        long acceptedSubs = submissionRepository.countByProblemIdAndSubmissionStatus(p.getId(), SubmissionStatus.ACCEPTED);
        long attemptedUsers = submissionRepository.countDistinctUsersByProblemId(p.getId());

        List<ProblemCompanyRecord> records = companyRecordRepository.findByProblemIdOrderByRecordedAtDesc(p.getId());
        List<String> cappedCompanies = buildCappedCompanyList(p.getCompanies(), records);
        String cappedCompaniesCsv = String.join(", ", cappedCompanies);
        List<ProblemDto.CompanyAskSummary> askHistory = summarizeCompanyRecords(records);

        return ProblemDto.builder()
                .id(p.getId())
                .displayNumber(displayNumberMap.getOrDefault(p.getId(), 0))
                .title(p.getTitle())
                .description(p.getDescription())
                .difficulty(p.getDifficulty())
                .topic(p.getTopic())
                .problemConstraints(p.getProblemConstraints())
                .sampleInput(p.getSampleInput())
                .sampleOutput(p.getSampleOutput())
                .hints(p.getHints())
                .solutionCode(p.getSolutionCode())
                .solutionApproach(p.getSolutionApproach())
                .editorial(p.getEditorial())
                .starterCode(p.getStarterCode())
                .companies(cappedCompaniesCsv)
                .companyList(cappedCompanies)
                .companyAskHistory(askHistory)
                .followUp(p.getFollowUp())
                .createdById(p.getCreatedBy() != null ? p.getCreatedBy().getId() : null)
                .createdByName(p.getCreatedBy() != null ? p.getCreatedBy().getName() : "Admin")
                .createdByEmail(p.getCreatedBy() != null ? p.getCreatedBy().getEmail() : null)
                .approvalStatus(effectiveApprovalStatus(p))
                .reviewNote(p.getReviewNote())
                .reviewedAt(p.getReviewedAt())
                .reviewedByName(p.getReviewedBy() != null ? p.getReviewedBy().getName() : null)
                .createdAt(p.getCreatedAt())
                .updatedAt(p.getUpdatedAt())
                .status(status)
                .testCasesCount(testCasesCount)
                .totalSubmissions(totalSubs)
                .acceptedSubmissions(acceptedSubs)
                .attemptedUsersCount(attemptedUsers)
                .build();
    }

    private List<ProblemDto> mapProblemsList(List<Problem> problems, User currentUser) {
        Map<Long, Integer> displayNumberMap = getDisplayNumberMap();
        Set<Long> solvedProblemIds = new HashSet<>();
        Set<Long> attemptedProblemIds = new HashSet<>();

        if (currentUser != null) {
            solvedProblemIds.addAll(submissionRepository.findSolvedProblemIdsByUser(currentUser.getId(), SubmissionStatus.ACCEPTED));
            attemptedProblemIds.addAll(submissionRepository.findAttemptedProblemIdsByUser(currentUser.getId()));
        }

        return problems.stream()
                .map(p -> mapProblemToDto(p, displayNumberMap, solvedProblemIds, attemptedProblemIds))
                .collect(Collectors.toList());
    }

    public List<ProblemDto> getProblems(String query, Difficulty difficulty, String topic, User currentUser) {
        return getProblems(query, difficulty, topic, null, currentUser);
    }

    @Transactional(readOnly = true)
    public List<ProblemDto> getProblems(String query, Difficulty difficulty, String topic, String company, User currentUser) {
        List<Problem> problems = problemRepository.searchProblems(
                (query != null && !query.trim().isEmpty()) ? query.trim() : null,
                difficulty,
                (topic != null && !topic.trim().isEmpty() && !topic.equalsIgnoreCase("all")) ? topic.trim() : null
        );

        String normalizedCompany = (company != null && !company.trim().isEmpty() && !company.equalsIgnoreCase("all"))
                ? company.trim().toLowerCase(Locale.ROOT)
                : null;
        if (normalizedCompany != null) {
            Set<Long> recordedMatches = new HashSet<>(companyRecordRepository.findProblemIdsByCompanyLike(normalizedCompany));
            problems = problems.stream()
                    .filter(p -> recordedMatches.contains(p.getId())
                            || parseCompanyList(p.getCompanies()).stream()
                            .anyMatch(c -> c.toLowerCase(Locale.ROOT).contains(normalizedCompany)))
                    .collect(Collectors.toList());
        }
        return mapProblemsList(problems, currentUser);
    }

    @Transactional(readOnly = true)
    public List<String> getAllCompanies() {
        TreeSet<String> names = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        for (Problem p : problemRepository.findAllApprovedOrderByIdAsc()) {
            names.addAll(parseCompanyList(p.getCompanies()));
        }
        names.addAll(companyRecordRepository.findDistinctCompanyNames());
        return new ArrayList<>(names);
    }

    @Transactional(readOnly = true)
    public List<ProblemDto> getMySubmittedProblems(User currentUser) {
        if (currentUser == null) {
            return List.of();
        }
        List<Problem> mine = problemRepository.findByCreatedByIdOrderByCreatedAtDesc(currentUser.getId());
        return mapProblemsList(mine, currentUser);
    }

    @Transactional(readOnly = true)
    public List<ProblemDto> getAdminProblems(ProblemApprovalStatus statusFilter, User adminUser) {
        List<Problem> all = problemRepository.findAll(Sort.by(Sort.Direction.DESC, "id"));
        List<Problem> filtered = all.stream()
                .filter(p -> statusFilter == null || effectiveApprovalStatus(p) == statusFilter)
                .sorted(Comparator
                        .comparing((Problem p) -> effectiveApprovalStatus(p) == ProblemApprovalStatus.PENDING ? 0 : 1)
                        .thenComparing(Problem::getId, Comparator.reverseOrder()))
                .collect(Collectors.toList());
        return mapProblemsList(filtered, adminUser);
    }

    @Transactional(readOnly = true)
    public long getPendingApprovalCount() {
        return problemRepository.countByApprovalStatus(ProblemApprovalStatus.PENDING);
    }

    @Transactional(readOnly = true)
    public ProblemDto getProblemById(Long id, User currentUser) {
        Problem p = problemRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Problem not found with ID: " + id));

        ProblemApprovalStatus statusEnum = effectiveApprovalStatus(p);
        if (statusEnum != ProblemApprovalStatus.APPROVED && !isAdminOrCreator(id, currentUser)) {
            throw new AccessDeniedException("This coding problem is awaiting admin approval before entering the Problem Catalog.");
        }

        Set<Long> solvedIds = new HashSet<>();
        Set<Long> attemptedIds = new HashSet<>();
        if (currentUser != null) {
            if (submissionRepository.existsByUserIdAndProblemIdAndSubmissionStatus(
                    currentUser.getId(), p.getId(), SubmissionStatus.ACCEPTED)) {
                solvedIds.add(p.getId());
            } else if (!submissionRepository.findByUserIdAndProblemIdOrderBySubmittedAtDesc(currentUser.getId(), p.getId()).isEmpty()) {
                attemptedIds.add(p.getId());
            }
        }

        return mapProblemToDto(p, getDisplayNumberMap(), solvedIds, attemptedIds);
    }

    @Transactional
    public ProblemDto createProblem(ProblemRequest req, User creator) {
        boolean isAdmin = creator != null && creator.getUserRole() == UserRole.ADMIN;
        ProblemApprovalStatus initialStatus = isAdmin
                ? ProblemApprovalStatus.APPROVED
                : ProblemApprovalStatus.PENDING;

        String cappedCompanies = mergeCompaniesCapped(null, parseCompanyList(req.getCompanies()), MAX_COMPANIES_PER_PROBLEM);

        Problem problem = Problem.builder()
                .title(req.getTitle())
                .description(req.getDescription())
                .difficulty(req.getDifficulty())
                .topic(req.getTopic())
                .problemConstraints(req.getProblemConstraints())
                .sampleInput(req.getSampleInput())
                .sampleOutput(req.getSampleOutput())
                .hints(req.getHints())
                .solutionCode(req.getSolutionCode())
                .solutionApproach(req.getSolutionApproach())
                .editorial(req.getEditorial())
                .starterCode(req.getStarterCode())
                .companies(cappedCompanies)
                .followUp(req.getFollowUp())
                .createdBy(creator)
                .approvalStatus(initialStatus)
                .build();

        Problem saved = problemRepository.save(problem);
        syncManualCompanyRecords(saved, parseCompanyList(req.getCompanies()));
        if (!isAdmin) {
            notificationService.notifyAdminsProblemSubmitted(saved, creator);
        }
        return getProblemById(saved.getId(), creator);
    }

    @Transactional
    public void recordAssessmentOrganizationsForProblem(
            Long problemId,
            List<String> organizations,
            Long assessmentId,
            String assessmentTitle) {
        if (problemId == null || organizations == null || organizations.isEmpty()) {
            return;
        }
        Problem problem = problemRepository.findById(problemId).orElse(null);
        if (problem == null) {
            return;
        }
        List<String> cleanOrgs = normalizeDistinctNames(organizations);
        if (cleanOrgs.isEmpty()) {
            return;
        }
        for (String orgName : cleanOrgs) {
            if (assessmentId != null && companyRecordRepository
                    .existsByProblemIdAndCompanyNameIgnoreCaseAndAssessmentId(problemId, orgName, assessmentId)) {
                continue;
            }
            companyRecordRepository.save(ProblemCompanyRecord.builder()
                    .problem(problem)
                    .companyName(orgName)
                    .assessmentId(assessmentId)
                    .assessmentTitle(assessmentTitle)
                    .build());
        }
        String mergedCapped = mergeCompaniesCapped(problem.getCompanies(), cleanOrgs, MAX_COMPANIES_PER_PROBLEM);
        problem.setCompanies(mergedCapped);
        problemRepository.save(problem);
    }

    @Transactional
    public void ensureCatalogCompaniesInitialized() {
        Map<String, String> defaultCompanyMap = Map.ofEntries(
                Map.entry("two sum", "Amazon, Google, Apple, Microsoft, Meta, Bloomberg"),
                Map.entry("reverse array", "Amazon, Microsoft, Bloomberg"),
                Map.entry("reverse string", "Amazon, Apple, Google, Microsoft, Adobe"),
                Map.entry("palindrome number", "Amazon, Bloomberg, Google, Microsoft, Adobe"),
                Map.entry("maximum subarray", "Amazon, Microsoft, Apple, Google, Meta, Cisco"),
                Map.entry("move zeroes", "Meta, Amazon, Apple, Microsoft, Bloomberg"),
                Map.entry("longest substring without repeating characters", "Amazon, Google, Apple, Microsoft, Bloomberg, Meta"),
                Map.entry("trapping rain water", "Amazon, Google, Meta, Goldman Sachs, Apple, Bloomberg"),
                Map.entry("valid anagram", "Bloomberg, Amazon, Apple, Google, Meta"),
                Map.entry("contains duplicate", "Apple, Microsoft, Bloomberg, Amazon, Meta"),
                Map.entry("climbing stairs", "Amazon, Google, Apple, Meta, Microsoft, Bloomberg"),
                Map.entry("3sum", "Amazon, Meta, Google, Microsoft, Apple, Bloomberg"),
                Map.entry("max consecutive ones iii", "Google, Meta, Amazon, Microsoft, Bloomberg")
        );

        for (Problem p : problemRepository.findAll()) {
            if (p.getCompanies() == null || p.getCompanies().isBlank()) {
                String key = p.getTitle() == null ? "" : p.getTitle().trim().toLowerCase(Locale.ROOT);
                String fallback = defaultCompanyMap.get(key);
                if (fallback != null && !fallback.isBlank()) {
                    String capped = mergeCompaniesCapped(null, parseCompanyList(fallback), MAX_COMPANIES_PER_PROBLEM);
                    p.setCompanies(capped);
                    problemRepository.save(p);
                }
            }
            List<String> existing = parseCompanyList(p.getCompanies());
            if (!existing.isEmpty()) {
                syncManualCompanyRecords(p, existing);
            }
        }
    }

    @Transactional
    public ProblemDto reviewProblem(Long id, ProblemApprovalStatus decision, String reviewNote, User admin) {
        Problem problem = problemRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Problem not found with ID: " + id));
        problem.setApprovalStatus(decision);
        problem.setReviewNote(reviewNote != null && !reviewNote.trim().isEmpty() ? reviewNote.trim() : null);
        problem.setReviewedAt(LocalDateTime.now());
        problem.setReviewedBy(admin);
        Problem saved = problemRepository.save(problem);

        notificationService.notifyUserProblemReviewed(saved, decision == ProblemApprovalStatus.APPROVED, reviewNote);
        return getProblemById(saved.getId(), admin);
    }

    public boolean isAdminOrCreator(Long problemId, User user) {
        if (user == null) {
            return false;
        }
        if (user.getUserRole() == UserRole.ADMIN) {
            return true;
        }
        return problemRepository.findById(problemId)
                .map(p -> p.getCreatedBy() != null && p.getCreatedBy().getId().equals(user.getId()))
                .orElse(false);
    }

    @Transactional
    public ProblemDto updateProblem(Long id, ProblemRequest req, User currentUser) {
        Problem problem = problemRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Problem not found with ID: " + id));

        problem.setTitle(req.getTitle());
        problem.setDescription(req.getDescription());
        problem.setDifficulty(req.getDifficulty());
        problem.setTopic(req.getTopic());
        problem.setProblemConstraints(req.getProblemConstraints());
        problem.setSampleInput(req.getSampleInput());
        problem.setSampleOutput(req.getSampleOutput());
        problem.setHints(req.getHints());
        problem.setSolutionCode(req.getSolutionCode());
        problem.setSolutionApproach(req.getSolutionApproach());
        problem.setEditorial(req.getEditorial());
        problem.setStarterCode(req.getStarterCode());
        problem.setCompanies(mergeCompaniesCapped(null, parseCompanyList(req.getCompanies()), MAX_COMPANIES_PER_PROBLEM));
        problem.setFollowUp(req.getFollowUp());

        boolean isAdmin = currentUser != null && currentUser.getUserRole() == UserRole.ADMIN;
        if (!isAdmin && effectiveApprovalStatus(problem) == ProblemApprovalStatus.REJECTED) {
            problem.setApprovalStatus(ProblemApprovalStatus.PENDING);
            problem.setReviewNote(null);
            problem.setReviewedAt(null);
            problem.setReviewedBy(null);
        }

        Problem saved = problemRepository.save(problem);
        syncManualCompanyRecords(saved, parseCompanyList(req.getCompanies()));
        if (!isAdmin && effectiveApprovalStatus(saved) == ProblemApprovalStatus.PENDING) {
            notificationService.notifyAdminsProblemSubmitted(saved, currentUser);
        }
        return getProblemById(saved.getId(), currentUser);
    }

    @Transactional
    public void deleteProblem(Long id) {
        if (!problemRepository.existsById(id)) {
            throw new RuntimeException("Problem not found with ID: " + id);
        }
        companyRecordRepository.deleteByProblemId(id);
        problemRepository.deleteById(id);
    }

    public List<String> getAllTopics() {
        return problemRepository.findDistinctTopics();
    }

    private void syncManualCompanyRecords(Problem problem, List<String> companies) {
        for (String name : companies) {
            if (!companyRecordRepository.existsByProblemIdAndCompanyNameIgnoreCaseAndAssessmentIdIsNull(problem.getId(), name)) {
                companyRecordRepository.save(ProblemCompanyRecord.builder()
                        .problem(problem)
                        .companyName(name)
                        .assessmentId(null)
                        .assessmentTitle(null)
                        .build());
            }
        }
    }

    private List<String> buildCappedCompanyList(String companiesCsv, List<ProblemCompanyRecord> records) {
        List<String> incomingFromRecords = records.stream()
                .map(ProblemCompanyRecord::getCompanyName)
                .toList();
        return mergeIntoListCapped(parseCompanyList(companiesCsv), incomingFromRecords, MAX_COMPANIES_PER_PROBLEM);
    }

    private List<ProblemDto.CompanyAskSummary> summarizeCompanyRecords(List<ProblemCompanyRecord> records) {
        if (records == null || records.isEmpty()) {
            return List.of();
        }
        Map<String, List<ProblemCompanyRecord>> byCompanyLower = new LinkedHashMap<>();
        for (ProblemCompanyRecord rec : records) {
            if (rec.getCompanyName() == null || rec.getCompanyName().isBlank()) continue;
            String key = rec.getCompanyName().trim().toLowerCase(Locale.ROOT);
            byCompanyLower.computeIfAbsent(key, k -> new ArrayList<>()).add(rec);
        }
        List<ProblemDto.CompanyAskSummary> summaries = new ArrayList<>();
        for (List<ProblemCompanyRecord> group : byCompanyLower.values()) {
            ProblemCompanyRecord latest = group.get(0);
            int assessmentCount = (int) group.stream()
                    .map(ProblemCompanyRecord::getAssessmentId)
                    .filter(id -> id != null)
                    .distinct()
                    .count();
            String latestTitle = group.stream()
                    .map(ProblemCompanyRecord::getAssessmentTitle)
                    .filter(t -> t != null && !t.isBlank())
                    .findFirst()
                    .orElse(null);
            summaries.add(ProblemDto.CompanyAskSummary.builder()
                    .companyName(latest.getCompanyName())
                    .assessmentCount(assessmentCount)
                    .totalRecords(group.size())
                    .latestAssessmentTitle(latestTitle)
                    .lastAskedAt(latest.getRecordedAt())
                    .build());
        }
        return summaries;
    }

    private List<String> parseCompanyList(String csv) {
        if (csv == null || csv.isBlank()) {
            return List.of();
        }
        return normalizeDistinctNames(List.of(csv.split("[,;\n]+")));
    }

    private List<String> normalizeDistinctNames(Collection<String> raw) {
        Map<String, String> unique = new LinkedHashMap<>();
        if (raw == null) return List.of();
        for (String item : raw) {
            if (item == null) continue;
            String trimmed = item.trim();
            if (trimmed.isEmpty()) continue;
            String key = trimmed.toLowerCase(Locale.ROOT);
            unique.putIfAbsent(key, trimmed);
        }
        return new ArrayList<>(unique.values());
    }

    private List<String> mergeIntoListCapped(Collection<String> existing, Collection<String> incoming, int maxCount) {
        Map<String, String> merged = new LinkedHashMap<>();
        for (String item : normalizeDistinctNames(existing)) {
            if (merged.size() >= maxCount) break;
            merged.putIfAbsent(item.toLowerCase(Locale.ROOT), item);
        }
        for (String item : normalizeDistinctNames(incoming)) {
            if (merged.size() >= maxCount) break;
            merged.putIfAbsent(item.toLowerCase(Locale.ROOT), item);
        }
        return new ArrayList<>(merged.values());
    }

    private String mergeCompaniesCapped(String existingCsv, Collection<String> incoming, int maxCount) {
        return String.join(", ", mergeIntoListCapped(parseCompanyList(existingCsv), incoming, maxCount));
    }
}
