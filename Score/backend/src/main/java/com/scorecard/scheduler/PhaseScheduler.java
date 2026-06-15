package com.scorecard.scheduler;

import com.scorecard.model.Match;
import com.scorecard.repository.MatchRepository;
import com.scorecard.service.MatchLifecycleService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;

/**
 * Two automated transitions:
 *
 *   1. TOSS -> LIVE: If the toss is done, both XIs are set, and we've passed
 *      startsAt, flip the match to LIVE. Admin can still manually start
 *      earlier.
 *
 *   2. LIVE -> COMPLETED: 15 minutes after the last ball with no further
 *      updates, auto-complete the match with a generic summary if the rules
 *      engine hasn't already declared a result.
 *
 * Per-match polling interval comes from application.yml.
 */
@Component
public class PhaseScheduler {

    private static final Logger log = LoggerFactory.getLogger(PhaseScheduler.class);

    private final MatchRepository matches;
    private final MatchLifecycleService lifecycle;

    public PhaseScheduler(MatchRepository matches, MatchLifecycleService lifecycle) {
        this.matches = matches;
        this.lifecycle = lifecycle;
    }

    @Scheduled(fixedDelayString = "${match.status-check-interval-ms}", initialDelay = 10_000)
    public void tick() {
        Instant now = Instant.now();

        // 1) UPCOMING/TOSS at startsAt with toss + XI set -> LIVE
        for (Match m : matches.findByStatusIn(java.util.List.of(
                Match.MatchPhase.UPCOMING, Match.MatchPhase.TOSS))) {
            if (m.getStartsAt() != null && !now.isBefore(m.getStartsAt())) {
                boolean ready = m.getStatus() == Match.MatchPhase.TOSS
                        && m.getToss() != null
                        && m.getTeamA().getPlayingXi().size() == 11
                        && m.getTeamB().getPlayingXi().size() == 11;
                if (ready) {
                    try { lifecycle.startMatch(m.getId()); log.info("Auto-started match {}", m.getId()); }
                    catch (Exception e) { log.warn("Auto-start failed for {}: {}", m.getId(), e.getMessage()); }
                }
            }
        }

        // 2) LIVE with last ball too long ago -> COMPLETED
        for (Match m : matches.findByStatus(Match.MatchPhase.LIVE)) {
            if (lifecycle.shouldAutoComplete(m)) {
                String summary = m.getResultSummary();
                if (summary == null || summary.isBlank()) summary = "Match completed (timed out)";
                try {
                    lifecycle.completeWithResult(m.getId(), summary, m.getWinnerTeamId());
                    log.info("Auto-completed match {}", m.getId());
                } catch (Exception e) {
                    log.warn("Auto-complete failed for {}: {}", m.getId(), e.getMessage());
                }
            }
        }
    }
}
