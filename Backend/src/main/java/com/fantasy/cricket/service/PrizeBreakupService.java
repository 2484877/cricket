package com.fantasy.cricket.service;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;

/**
 * Single source of truth for prize math. Used both for displaying the
 * breakup to users BEFORE the match (preview) and for actually crediting
 * wallets AFTER the match (PrizeDistributionService).
 *
 * Rules:
 *   The 1000-user template defines four tiers:
 *     - top 5%  (ranks 1-50)     → ₹9 each
 *     - next 5% (ranks 51-100)   → ₹4.5 each
 *     - next 10% (ranks 101-200) → ₹1 each
 *     - bottom 80% (201-1000)    → 10 game-coins each
 *
 *   For any other contest size, ranks are scaled proportionally to keep
 *   the percentage bands the same.
 *
 *   Special-cased: a contest of EXACTLY 10 users uses an explicit overide
 *   tuned for local testing per the product spec:
 *      Rank 1     → ₹4.5
 *      Rank 2     → ₹1
 *      Ranks 3-10 → 10 game-coins each
 *   Without this small-N override, the proportional math would assign no
 *   real-money prizes at very small sizes (0.5 of a slot rounds down to 0).
 */
@Service
public class PrizeBreakupService {

    /** Reference template — percentages and amounts the spec is anchored on. */
    private static final int TPL_SIZE = 1000;
    private static final int TPL_TIER1 = 50;
    private static final int TPL_TIER2 = 50;
    private static final int TPL_TIER3 = 100;
    private static final BigDecimal AMT_TIER1 = new BigDecimal("9.00");
    private static final BigDecimal AMT_TIER2 = new BigDecimal("4.50");
    private static final BigDecimal AMT_TIER3 = new BigDecimal("1.00");
    private static final long       AMT_CONSO_COINS = 10L;

    public Breakup compute(int contestSize) {
        // Special case: testing with 10 users — explicit breakup
        if (contestSize == 10) {
            return Breakup.builder()
                    .size(10)
                    .tiers(List.of(
                            tier(1, 1, AMT_TIER2, false),
                            tier(2, 2, AMT_TIER3, false),
                            consolation(3, 10)
                    ))
                    .build();
        }

        // Otherwise: scale tier slot counts proportionally with size.
        double scale = (double) contestSize / TPL_SIZE;
        int slot1 = Math.max(0, (int) Math.round(TPL_TIER1 * scale));
        int slot2 = Math.max(0, (int) Math.round(TPL_TIER2 * scale));
        int slot3 = Math.max(0, (int) Math.round(TPL_TIER3 * scale));

        // Clamp so the tiers don't exceed the contest size.
        if (slot1 > contestSize) { slot1 = contestSize; slot2 = 0; slot3 = 0; }
        if (slot1 + slot2 > contestSize) slot2 = contestSize - slot1;
        if (slot1 + slot2 + slot3 > contestSize) slot3 = contestSize - slot1 - slot2;

        List<Tier> tiers = new ArrayList<>();
        int cursor = 1;
        if (slot1 > 0) {
            tiers.add(tier(cursor, cursor + slot1 - 1, AMT_TIER1, false));
            cursor += slot1;
        }
        if (slot2 > 0) {
            tiers.add(tier(cursor, cursor + slot2 - 1, AMT_TIER2, false));
            cursor += slot2;
        }
        if (slot3 > 0) {
            tiers.add(tier(cursor, cursor + slot3 - 1, AMT_TIER3, false));
            cursor += slot3;
        }
        if (cursor <= contestSize) {
            tiers.add(consolation(cursor, contestSize));
        }
        return Breakup.builder().size(contestSize).tiers(tiers).build();
    }

    /**
     * What tier the given rank falls into for a contest of {@code size}.
     * Returns null if outside any tier (shouldn't happen for valid input).
     */
    public Tier tierForRank(int contestSize, int rank) {
        Breakup b = compute(contestSize);
        for (Tier t : b.getTiers()) {
            if (rank >= t.getFromRank() && rank <= t.getToRank()) return t;
        }
        return null;
    }

    private static Tier tier(int from, int to, BigDecimal amount, boolean coins) {
        return Tier.builder()
                .fromRank(from).toRank(to)
                .realMoneyAmount(amount.setScale(2, RoundingMode.HALF_UP))
                .gameCoinAmount(0)
                .consolation(coins)
                .build();
    }

    private static Tier consolation(int from, int to) {
        return Tier.builder()
                .fromRank(from).toRank(to)
                .realMoneyAmount(BigDecimal.ZERO)
                .gameCoinAmount(AMT_CONSO_COINS)
                .consolation(true)
                .build();
    }

    /* ---------- DTOs returned by this service ---------- */

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Breakup {
        private int size;
        private List<Tier> tiers;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Tier {
        private int fromRank;
        private int toRank;
        /** Real-money rupees per rank in this tier (0 for consolation). */
        private BigDecimal realMoneyAmount;
        /** Game-coin runs per rank in this tier (0 for cash tiers). */
        private long gameCoinAmount;
        private boolean consolation;
    }
}
