package com.scorecard.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

/**
 * A single delivery. All admin "ball click" inputs land here.
 *
 * Encoding:
 *   - {@code runsOffBat}: runs the batter gets credited for (0..6 usually).
 *     For extras like wides where no ball is faced, this stays 0; the runs
 *     go into {@link #extraRuns}.
 *   - {@code extraType}: NONE / WIDE / NO_BALL / BYE / LEG_BYE. WIDE and
 *     NO_BALL do NOT count as a legal ball; BYE and LEG_BYE do.
 *   - {@code wicket}: null if no dismissal. Non-null wicket means a player
 *     went out on this delivery.
 *
 * The {@code label} field is the compact display string used by the
 * admin UI's over strip ("1", "4", "•", "W", "wd", "nb+1", "6").
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Ball {
    private int ballNumberInOver;           // 1..6+ (extras push beyond 6)
    private String strikerId;               // who faced this ball
    private String nonStrikerId;
    private String bowlerId;

    private int runsOffBat;                 // batter-credited runs
    private int extraRuns;                  // extras-credited runs
    @Builder.Default
    private ExtraType extraType = ExtraType.NONE;

    private boolean legal;                  // false for wides & no-balls

    // Wicket info — null if not a wicket ball.
    private Innings.DismissalInfo wicket;
    private String outBatterId;             // who got out

    private String label;                   // pre-formatted display label
    private Instant timestamp;

    public enum ExtraType {
        NONE,
        WIDE,
        NO_BALL,
        /**
         * A delivery that is simultaneously a no-ball AND a wide.
         * Rare but valid (e.g. bowler oversteps + ball goes down leg).
         * Counts as 2 penalty runs minimum (1 no-ball + 1 wide), plus
         * any byes the batters ran. Not a legal ball. Batter faces 0 balls.
         */
        NO_BALL_WIDE,
        BYE,
        LEG_BYE,
        PENALTY
    }
}