package com.fantasy.cricket.scheduler;

import com.fantasy.cricket.model.Contest;
import com.fantasy.cricket.model.Match;
import com.fantasy.cricket.repository.ContestRepository;
import com.fantasy.cricket.repository.MatchRepository;
import com.fantasy.cricket.service.ContestScoringService;
import com.fantasy.cricket.service.ContestService;
import com.fantasy.cricket.service.MatchSyncService;
import com.fantasy.cricket.service.PrizeDistributionService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Periodic sync with the scorecard service.
 *
 * Two cadences:
 *
 *   1. {@link #fullSync()} — every few minutes. Pulls the full match list
 *      and inserts any new matches the admin hasn't seen yet, plus refreshes
 *      every active match's squad/status.
 *
 *   2. {@link #liveTick()} — every 30 seconds. For UPCOMING + LIVE matches
 *      only: re-fetch the live state, recompute fantasy points, and react
 *      to status transitions (lock contests when match goes LIVE, distribute
 *      prizes when match goes COMPLETED).
 *
 * Idempotent — calling either tick multiple times has no side-effects
 * beyond an extra HTTP call.
 */
@Component
public class ScorecardScheduler {

    private static final Logger log = LoggerFactory.getLogger(ScorecardScheduler.class);

    private final MatchRepository matches;
    private final ContestRepository contests;
    private final MatchSyncService sync;
    private final ContestScoringService scoring;
    private final ContestService contestService;
    private final PrizeDistributionService prizes;

    public ScorecardScheduler(MatchRepository matches,
                              ContestRepository contests,
                              MatchSyncService sync,
                              ContestScoringService scoring,
                              ContestService contestService,
                              PrizeDistributionService prizes) {
        this.matches = matches;
        this.contests = contests;
        this.sync = sync;
        this.scoring = scoring;
        this.contestService = contestService;
        this.prizes = prizes;
    }

    /** Pull the full match list every ~5 minutes. */
    @Scheduled(fixedDelayString = "${score.poll.full-sync-ms:300000}", initialDelay = 10_000)
    public void fullSync() {
        try { sync.syncAll(); }
        catch (Exception e) { log.warn("Full sync failed: {}", e.getMessage()); }
    }

    /** For each active match, refresh state + recompute scoring. */
    @Scheduled(fixedDelayString = "${score.poll.interval-ms:30000}", initialDelay = 15_000)
    public void liveTick() {
        List<Match> active = matches.findByStatusIn(List.of(
                Match.MatchStatus.UPCOMING, Match.MatchStatus.LIVE));
        if (active.isEmpty()) return;

        for (Match m : active) {
            if (m.getExternalId() == null) continue;
            try {
                Match.MatchStatus prev = m.getStatus();
                Match updated = sync.syncOne(m.getExternalId());
                if (updated == null) continue;

                // React to status transitions
                onStatusTransition(prev, updated);

                if (updated.getStatus() == Match.MatchStatus.LIVE
                        || updated.getStatus() == Match.MatchStatus.COMPLETED) {
                    scoring.recomputeForMatch(updated.getId());
                }
            } catch (Exception e) {
                log.warn("Live tick failed for matchId={}: {}", m.getId(), e.getMessage());
            }
        }

        // Distribute prizes for any contest whose match just finished.
        for (Match m : matches.findByStatus(Match.MatchStatus.COMPLETED)) {
            for (Contest c : contests.findByMatchId(m.getId())) {
                if (c.isPrizesDistributed()) continue;
                if (c.getStatus() == Contest.ContestStatus.CANCELLED) continue;
                try { prizes.distribute(c.getId()); }
                catch (Exception e) { log.error("Prize distribution failed for contest {}: {}", c.getId(), e.getMessage()); }
            }
        }
    }

    /**
     * Watch for UPCOMING -> LIVE transitions. When a match goes LIVE, lock
     * all its OPEN contests so the prize breakup freezes at the actual
     * participant count.
     */
    private void onStatusTransition(Match.MatchStatus prev, Match updated) {
        if (prev != Match.MatchStatus.LIVE && updated.getStatus() == Match.MatchStatus.LIVE) {
            for (Contest c : contests.findByMatchId(updated.getId())) {
                if (c.getStatus() == Contest.ContestStatus.OPEN) {
                    try { contestService.lockSize(c.getId()); }
                    catch (Exception e) { log.warn("Lock contest failed {}: {}", c.getId(), e.getMessage()); }
                }
            }
        }
    }
}
