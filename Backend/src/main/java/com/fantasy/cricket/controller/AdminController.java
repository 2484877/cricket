package com.fantasy.cricket.controller;

import com.fantasy.cricket.dto.AdminDtos;
import com.fantasy.cricket.dto.ContestDtos;
import com.fantasy.cricket.dto.WalletDtos;
import com.fantasy.cricket.exception.ApiException;
import com.fantasy.cricket.model.Contest;
import com.fantasy.cricket.model.User;
import com.fantasy.cricket.model.WithdrawalRequest;
import com.fantasy.cricket.repository.UserRepository;
import com.fantasy.cricket.service.ContestService;
import com.fantasy.cricket.service.PrizeDistributionService;
import com.fantasy.cricket.service.UserService;
import com.fantasy.cricket.service.WithdrawalService;
import com.fantasy.cricket.util.SecurityUtils;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Admin operations that aren't match/player CRUD: contest creation,
 * user moderation, withdrawal review, manual prize trigger.
 */
@RestController
@RequestMapping("/admin")
public class AdminController {

    private final ContestService contests;
    private final PrizeDistributionService prizes;
    private final WithdrawalService withdrawals;
    private final UserRepository users;
    private final UserService userService;

    public AdminController(ContestService contests,
                           PrizeDistributionService prizes,
                           WithdrawalService withdrawals,
                           UserRepository users,
                           UserService userService) {
        this.contests = contests;
        this.prizes = prizes;
        this.withdrawals = withdrawals;
        this.users = users;
        this.userService = userService;
    }

    // ---------- Contests ----------

    @PostMapping("/contests")
    public ResponseEntity<Contest> createContest(@Valid @RequestBody ContestDtos.CreateContestRequest req) {
        return ResponseEntity.ok(contests.create(req));
    }

    @PutMapping("/contests/{id}")
    public ResponseEntity<Contest> updateContest(@PathVariable String id,
                                                 @Valid @RequestBody ContestDtos.UpdateContestRequest req) {
        return ResponseEntity.ok(contests.update(id, req));
    }

    /** Append an announcement visible to all users on the contest page. */
    @PostMapping("/contests/{id}/announcements")
    public ResponseEntity<Contest> addAnnouncement(@PathVariable String id,
                                                   @Valid @RequestBody ContestDtos.AnnouncementRequest req) {
        return ResponseEntity.ok(contests.addAnnouncement(id, req));
    }

    /**
     * Force prize distribution. Normally happens automatically when the
     * scheduler detects the match is COMPLETED — this is for edge cases.
     */
    @PostMapping("/contests/{id}/distribute")
    public ResponseEntity<Map<String, String>> distribute(@PathVariable String id) {
        prizes.distribute(id);
        return ResponseEntity.ok(Map.of("status", "distributed"));
    }

    // ---------- Users ----------

    @GetMapping("/users")
    public ResponseEntity<List<User>> listUsers() {
        List<User> all = users.findAll();
        all.forEach(u -> u.setPasswordHash(null));
        return ResponseEntity.ok(all);
    }

    /**
     * Suspend or reinstate a user who's violating the rules.
     * Pass status = ACTIVE | SUSPENDED | DELETED in the body.
     */
    @PostMapping("/users/{id}/status")
    public ResponseEntity<Map<String, String>> changeStatus(@PathVariable String id,
                                                            @Valid @RequestBody AdminDtos.UserStatusChangeRequest req) {
        User.UserStatus status;
        try {
            status = User.UserStatus.valueOf(req.status().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw ApiException.badRequest("Unknown status: " + req.status());
        }
        userService.setStatus(id, status);
        return ResponseEntity.ok(Map.of("status", status.name()));
    }

    /** Promote a user to admin. */
    @PostMapping("/users/{id}/grant-admin")
    public ResponseEntity<Map<String, String>> grantAdmin(@PathVariable String id) {
        userService.grantAdmin(id);
        return ResponseEntity.ok(Map.of("status", "ok"));
    }

    // ---------- Withdrawals ----------

    @GetMapping("/withdrawals/pending")
    public ResponseEntity<List<WithdrawalRequest>> pending() {
        return ResponseEntity.ok(withdrawals.listPending());
    }

    /**
     * Decision = APPROVE | MARK_PAID | REJECT.
     * REJECT refunds the previously-debited amount automatically.
     */
    @PostMapping("/withdrawals/{id}/review")
    public ResponseEntity<WithdrawalRequest> review(@PathVariable String id,
                                                    @Valid @RequestBody WalletDtos.WithdrawalReviewRequest req) {
        return ResponseEntity.ok(withdrawals.review(SecurityUtils.currentUserId(), id, req));
    }
}
