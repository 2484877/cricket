package com.scorecard.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;

/**
 * One innings of a match. Embedded inside {@link Match}.
 *
 * The two index pointers ({@code strikerIdx} / {@code nonStrikerIdx}) hold
 * the positions inside {@link #batters} of the two players currently at the
 * crease. Strike rotation just swaps these two ints.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Innings {

    private int inningsNumber;            // 1 or 2 (or 3/4 for tests)
    private String battingTeamId;
    private String bowlingTeamId;
    private String battingTeamName;       // denormalized for read-only consumers
    private String bowlingTeamName;

    private int totalRuns;
    private int wickets;
    @Builder.Default
    private List<BatterCard> batters = new ArrayList<>();
    @Builder.Default
    private List<BowlerCard> bowlers = new ArrayList<>();
    @Builder.Default
    private List<Over> overs = new ArrayList<>();
    @Builder.Default
    private Extras extras = new Extras();
    @Builder.Default
    private List<FallOfWicket> fallOfWickets = new ArrayList<>();

    // Crease pointers
    private Integer strikerIdx;            // index into batters[]
    private Integer nonStrikerIdx;
    private String currentBowlerId;        // playerId of bowler bowling the current over
    private String previousBowlerId;       // to prevent same bowler bowling consecutive overs

    private boolean closed;                // true when innings ends (all out / overs done / declared)
    private String closedReason;

    /**
     * Set true when a no-ball was just bowled — the very next LEGAL delivery
     * is a free hit. Cleared automatically after that delivery is recorded.
     * Wide/no-ball deliveries don't clear it (still waiting for a legal one).
     */
    private boolean freeHitNext;

    /**
     * Optional per-innings overs limit (overrides the match-level value).
     * Useful for DLS-style cuts that only affect the chasing innings.
     */
    private Integer oversLimitOverride;

    /* ----- Super-over specific fields ----- */

    /** True if this innings is part of a Super Over. */
    private boolean superOver;

    /**
     * Per-innings wicket cap. Null = normal cricket (innings closes at 10
     * wickets). For a Super Over this is 2 — innings ends after 2 wickets
     * fall regardless of how many balls have been bowled.
     */
    private Integer wicketLimit;

    /**
     * For Super Over innings: the three nominated batters (in batting order)
     * and the single nominated bowler. Only these players may participate
     * in this Super Over.
     */
    @Builder.Default
    private java.util.List<String> nominatedBatterIds = new ArrayList<>();
    private String nominatedBowlerId;

    /* ===== Embedded structures ===== */

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class BatterCard {
        private String playerId;
        private String playerName;
        private int runs;
        private int ballsFaced;
        private int fours;
        private int sixes;
        private boolean out;
        private DismissalInfo dismissal;        // null when not out

        /**
         * Retired / temporarily-off-the-field state. A retired batter is NOT
         * out and can return later. We track this so the scorecard can show
         * "retired hurt" without flipping {@link #out} to true.
         */
        private boolean retired;
        private String retiredReason;
        // Strike rate is derived (runs * 100 / balls) — computed on read.
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class BowlerCard {
        private String playerId;
        private String playerName;
        private int ballsBowled;                // legal deliveries only
        private int runsConceded;
        private int wickets;
        private int maidens;
        // Overs = ballsBowled/6 + .ballsBowled%6, economy derived on read.
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Extras {
        @Builder.Default private int wides = 0;
        @Builder.Default private int noBalls = 0;
        @Builder.Default private int byes = 0;
        @Builder.Default private int legByes = 0;
        @Builder.Default private int penalty = 0;
        public int total() { return wides + noBalls + byes + legByes + penalty; }
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class FallOfWicket {
        private int wicketNumber;               // 1st, 2nd...
        private int teamScoreAtFall;
        private double oversAtFall;             // e.g. 12.3
        private String outBatterId;
        private String outBatterName;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class DismissalInfo {
        private DismissalType type;
        private String bowlerId;                // null for run out (unless bowler-credited)
        private String bowlerName;
        private String fielderId;               // catcher / runner-out / stumper
        private String fielderName;
        private String description;             // "c Kohli b Bumrah"

        public enum DismissalType {
            BOWLED, CAUGHT, LBW, RUN_OUT, STUMPED, HIT_WICKET, CAUGHT_AND_BOWLED
        }
    }
}
