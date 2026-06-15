package com.fantasy.cricket.controller;

import com.fantasy.cricket.dto.ContestDtos;
import com.fantasy.cricket.model.Contest;
import com.fantasy.cricket.model.ContestEntry;
import com.fantasy.cricket.service.AdViewTokenService;
import com.fantasy.cricket.service.ContestService;
import com.fantasy.cricket.service.PrizeBreakupService;
import com.fantasy.cricket.util.SecurityUtils;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/contests")
public class ContestController {

    private final ContestService contests;
    private final AdViewTokenService adTokens;
    private final PrizeBreakupService breakup;

    public ContestController(ContestService contests,
                             AdViewTokenService adTokens,
                             PrizeBreakupService breakup) {
        this.contests = contests;
        this.adTokens = adTokens;
        this.breakup = breakup;
    }

    @GetMapping
    public ResponseEntity<List<Contest>> listForMatch(@RequestParam String matchId) {
        return ResponseEntity.ok(contests.listForMatch(matchId));
    }

    @GetMapping("/{id}")
    public ResponseEntity<Contest> get(@PathVariable String id) {
        return ResponseEntity.ok(contests.get(id));
    }

    /**
     * Prize breakup for this contest right now. Returns the bands keyed off
     * the contest's {@code currentSize} (which doubles as more users join
     * and freezes when the match starts).
     */
    @GetMapping("/{id}/prize-breakup")
    public ResponseEntity<PrizeBreakupService.Breakup> prizeBreakup(@PathVariable String id) {
        Contest c = contests.get(id);
        return ResponseEntity.ok(breakup.compute(c.getCurrentSize()));
    }

    /**
     * Step 1 of the contest-join flow. Frontend calls this only AFTER its ad
     * SDK has confirmed an ad was viewed by the user. Returns a single-use
     * token that the join endpoint requires.
     */
    @PostMapping("/{id}/ad-token")
    public ResponseEntity<Map<String, String>> issueAdToken(@PathVariable String id) {
        contests.get(id); // existence check
        String token = adTokens.issue(SecurityUtils.currentUserId(), id);
        return ResponseEntity.ok(Map.of("adViewToken", token));
    }

    /** Step 2 of join flow: token + chosen team. */
    @PostMapping("/join")
    public ResponseEntity<ContestEntry> join(@Valid @RequestBody ContestDtos.JoinContestRequest req) {
        return ResponseEntity.ok(contests.join(SecurityUtils.currentUserId(), req));
    }

    @GetMapping("/{id}/leaderboard")
    public ResponseEntity<List<ContestDtos.LeaderboardEntry>> leaderboard(
            @PathVariable String id,
            @RequestParam(defaultValue = "100") int limit) {
        return ResponseEntity.ok(contests.leaderboard(id, limit));
    }

    @GetMapping("/me")
    public ResponseEntity<List<ContestEntry>> myEntries() {
        return ResponseEntity.ok(contests.myEntries(SecurityUtils.currentUserId()));
    }
}
