package com.fantasy.cricket.service;

import com.fantasy.cricket.model.Contest;
import com.fantasy.cricket.model.ContestEntry;
import com.fantasy.cricket.repository.ContestEntryRepository;
import com.fantasy.cricket.repository.ContestRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * Distributes prizes once a match completes. Uses {@link PrizeBreakupService}
 * to figure out who gets what — the same service the user-facing preview
 * uses, so the leaderboard payout matches what users were shown.
 *
 * Trigger: called from PhaseScheduler when a match transitions to COMPLETED.
 * Idempotent: each contest is processed only once (guarded by
 * {@code prizesDistributed}).
 */
@Service
public class PrizeDistributionService {

    private static final Logger log = LoggerFactory.getLogger(PrizeDistributionService.class);

    private final ContestRepository contests;
    private final ContestEntryRepository entries;
    private final WalletService wallet;
    private final PrizeBreakupService breakup;

    public PrizeDistributionService(ContestRepository contests,
                                    ContestEntryRepository entries,
                                    WalletService wallet,
                                    PrizeBreakupService breakup) {
        this.contests = contests;
        this.entries = entries;
        this.wallet = wallet;
        this.breakup = breakup;
    }

    @Transactional
    public void distribute(String contestId) {
        Contest c = contests.findById(contestId).orElse(null);
        if (c == null) {
            log.warn("Contest {} not found", contestId);
            return;
        }
        if (c.isPrizesDistributed()) {
            log.info("Contest {} already distributed", contestId);
            return;
        }

        long n = entries.countByContestId(contestId);
        if (n == 0) {
            markCompleted(c);
            return;
        }

        // Prize math is run against the ACTUAL participant count (cap at
        // currentSize since size grows in lockstep, but use participantCount
        // for the prize math so empty slots don't get phantom payouts).
        int effectiveSize = (int) Math.min(n, c.getCurrentSize());
        PrizeBreakupService.Breakup b = breakup.compute(effectiveSize);
        log.info("Distributing contest {}: {} entries, prize breakup over {} slots",
                contestId, n, effectiveSize);

        // Process leaderboard in pages to keep memory bounded.
        int pageSize = 500;
        int processed = 0;
        int rank = 1;
        while (processed < n) {
            List<ContestEntry> page = entries.findByContestIdOrderByPointsDesc(
                    contestId, PageRequest.of(processed / pageSize, pageSize));
            if (page.isEmpty()) break;
            for (ContestEntry ce : page) {
                ce.setFinalRank(rank);
                PrizeBreakupService.Tier tier = findTier(b, rank);
                if (tier == null) {
                    // Outside any tier — shouldn't happen but guard anyway.
                    ce.setPrizeRealMoney(BigDecimal.ZERO);
                    ce.setPrizeGameCoins(0);
                } else if (tier.isConsolation()) {
                    ce.setPrizeRealMoney(BigDecimal.ZERO);
                    ce.setPrizeGameCoins(tier.getGameCoinAmount());
                    wallet.creditGameCoins(ce.getUserId(), tier.getGameCoinAmount(),
                            contestId, "Consolation runs (rank " + rank + ")");
                } else {
                    ce.setPrizeRealMoney(tier.getRealMoneyAmount());
                    ce.setPrizeGameCoins(0);
                    wallet.creditRealMoney(ce.getUserId(), tier.getRealMoneyAmount(),
                            contestId, "Contest prize (rank " + rank + ")");
                }
                ce.setPrizeCredited(true);
                rank++;
            }
            entries.saveAll(page);
            processed += page.size();
        }

        c.setPrizesDistributed(true);
        markCompleted(c);
        log.info("Distribution complete for contest {}", contestId);
    }

    private PrizeBreakupService.Tier findTier(PrizeBreakupService.Breakup b, int rank) {
        for (PrizeBreakupService.Tier t : b.getTiers()) {
            if (rank >= t.getFromRank() && rank <= t.getToRank()) return t;
        }
        return null;
    }

    private void markCompleted(Contest c) {
        c.setStatus(Contest.ContestStatus.COMPLETED);
        c.setUpdatedAt(Instant.now());
        contests.save(c);
    }
}
