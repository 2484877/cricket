package com.fantasy.cricket.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Transient DTO used only inside the fantasy scoring path. Holds the
 * aggregated per-player stats we derive from the score-API match document
 * before handing them to {@link com.fantasy.cricket.service.FantasyPointsCalculator}.
 *
 * Not a Mongo document — we don't cache scorecards, the scorecard service
 * is the source of truth.
 */
public class Scorecard {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PlayerScore {
        private String playerId;
        private String name;
        /** Role: BATSMAN, BOWLER, ALL_ROUNDER, WICKET_KEEPER */
        private String role;

        // ── Appearance ─────────────────────────────────────────────────
        /** True if player was part of the starting XI (scored 4 pts). */
        @Builder.Default private boolean playedMatch = false;

        // ── Batting ────────────────────────────────────────────────────
        @Builder.Default private int runs        = 0;
        @Builder.Default private int ballsFaced  = 0;
        @Builder.Default private int fours       = 0;
        @Builder.Default private int sixes       = 0;
        /** True if the batter was dismissed (needed for duck check). */
        @Builder.Default private boolean out     = false;

        // ── Bowling ────────────────────────────────────────────────────
        @Builder.Default private int    wicketsTaken  = 0;
        /** Stored as overs.balls, e.g. 3.4 = 3 full overs + 4 balls. */
        @Builder.Default private double oversBowled   = 0.0;
        @Builder.Default private int    runsConceded  = 0;
        @Builder.Default private int    maidens       = 0;

        // ── Fielding ───────────────────────────────────────────────────
        @Builder.Default private int catches             = 0;
        @Builder.Default private int stumpings           = 0;
        /** Direct run-outs (same points as stumping = 12). */
        @Builder.Default private int directRunOuts       = 0;
        /** Thrower/catcher in a run-out (= 6 pts). */
        @Builder.Default private int throwerCatcherRunOuts = 0;
        /** Legacy field kept for compatibility — equals directRunOuts + throwerCatcherRunOuts. */
        @Builder.Default private int runOuts             = 0;
    }
}