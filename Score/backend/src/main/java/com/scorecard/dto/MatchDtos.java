package com.scorecard.dto;

import com.scorecard.model.Ball;
import com.scorecard.model.Innings;
import com.scorecard.model.Match;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public class MatchDtos {

    /* ----- Phase 1: Upcoming ----- */

    public record CreateMatchRequest(
            String tournamentId,
            @NotNull Match.MatchFormat format,
            @Min(1) int oversPerInnings,
            @NotBlank String teamAId,
            @NotBlank String teamBId,
            String venue,
            @NotBlank String startsAt   // ISO-8601
    ) {}

    public record UpdateMatchRequest(
            String venue,
            String startsAt,
            String tournamentId
    ) {}

    /* ----- Phase 2: Toss + playing XI ----- */

    public record TossRequest(
            @NotBlank String winnerTeamId,
            @NotNull Match.TossInfo.TossDecision decision
    ) {}

    public record PlayingXiRequest(
            @NotBlank String teamId,
            @NotNull List<String> playerIds      // must be 11
    ) {}

    /* ----- Phase 3: Live scoring ----- */

    /**
     * The atomic "ball happened" input. Admin clicks "1", "4", "W" etc.
     * Server applies all side-effects: updates batter card, bowler card,
     * extras, fall of wickets, strike rotation, over completion.
     */
    /**
     * A single delivery. Three separate run buckets are tracked:
     *
     *   runsOffBat  — credited to the batter (e.g. drives, pulls, scoops)
     *   extraRuns   — penalty/wide/no-ball extras (goes to bowling figures)
     *   byeRuns     — byes or leg-byes on the same ball (NOT to batter or bowler)
     *
     * For a normal delivery these are: runsOffBat=N, extraRuns=0, byeRuns=0.
     * For a no-ball with batter scoring 2:  runsOffBat=2, extraRuns=1 (nb penalty), byeRuns=0.
     * For a no-ball + byes:                runsOffBat=0, extraRuns=1 (nb penalty), byeRuns=2.
     * For a no-ball + wide + byes:         runsOffBat=0, extraRuns=2 (nb+wd), byeRuns=N.
     * For a wide with byes running:        runsOffBat=0, extraRuns=1, byeRuns=N.
     *
     * Strike rotation is driven by (runsOffBat + byeRuns + totalExtrasThisBall) % 2
     * so that every odd-run ball correctly rotates the strike regardless of how
     * the runs are attributed.
     */
    public record BallEventRequest(
            @Min(0) int runsOffBat,
            @NotNull Ball.ExtraType extraType,
            @Min(0) int extraRuns,
            /** Byes/leg-byes scored on the same ball as a wide or no-ball. */
            @Min(0) int byeRuns,
            WicketRequest wicket
    ) {
        /** Backwards-compatible constructor for callers that don't supply byeRuns. */
        public BallEventRequest(int runsOffBat, Ball.ExtraType extraType, int extraRuns, WicketRequest wicket) {
            this(runsOffBat, extraType, extraRuns, 0, wicket);
        }
    }

    public record WicketRequest(
            @NotNull Innings.DismissalInfo.DismissalType type,
            String bowlerId,                           // null only for run-out where no bowler credit
            String fielderId,                          // catcher / runner-out / stumper
            String outBatterId                         // defaults to striker if null
    ) {}

    public record NewBatterRequest(
            @NotBlank String playerId
    ) {}

    public record NewBowlerRequest(
            @NotBlank String playerId
    ) {}

    /**
     * Swap a batter who is not out — for lineup changes (no balls faced yet)
     * or for retired-hurt mid-innings. The leaving batter stays eligible to
     * return later, so they're not marked out.
     */
    public record SwitchBatterRequest(
            @NotBlank String outgoingPlayerId,
            @NotBlank String incomingPlayerId,
            String reason                                 // free-form, e.g. "Retired hurt"
    ) {}

    /**
     * Replace the current bowler mid-over — typically because of injury.
     * The outgoing bowler's stats from this over are preserved (e.g. "2.3 ov").
     * The incoming bowler must NOT be the previous over's bowler.
     */
    public record ChangeCurrentBowlerRequest(
            @NotBlank String incomingPlayerId,
            String reason
    ) {}

    /**
     * Adjust the overs limit for a specific innings (or the match default).
     * Per-innings is the common DLS case — rain cuts only the chasing innings.
     *
     * If {@code inningsIdx} is null we update the match-level default (which
     * applies to any innings without its own override).
     */
    public record OversPerInningsRequest(
            @Min(1) int oversPerInnings,
            Integer inningsIdx
    ) {}

    public record UndoLastBallRequest() {}

    /* ----- Misc admin actions ----- */

    public record AnnouncementRequest(
            @NotBlank String message
    ) {}

    public record AbandonRequest(
            @NotBlank String reason
    ) {}

    public record TargetOverrideRequest(@Min(1) int target) {}

    /* ===== End-of-match flow ===== */

    /**
     * Unified "end match" request. Admin picks an outcome and provides the
     * supporting info for that outcome.
     */
    public record EndMatchRequest(
            @NotNull Outcome outcome,
            String winnerTeamId,    // required for COMPLETED-with-winner outcomes
            String summary,         // free-text; if null, the server fills in
            String reason           // required for ABANDONED
    ) {
        public enum Outcome {
            /** A team won (admin picks the winner). */
            COMPLETED_WIN,
            /**
             * Limited-overs match where both innings ended on the same total.
             * Admin will be prompted whether to start a Super Over.
             */
            COMPLETED_TIE,
            /**
             * Test-match draw (out of time, no result). Note: in limited
             * overs cricket this is essentially the same as no-result and is
             * rarely used here, but we keep it distinct for Tests / multi-day.
             */
            COMPLETED_DRAW,
            /** Match abandoned — reason required. No winner. */
            ABANDONED
        }
    }

    /**
     * Nominate the three batters and one bowler for one team's Super Over
     * innings. Submitted once per team per super over.
     */
    public record SuperOverNominateRequest(
            @NotBlank String teamId,
            @NotNull List<String> batterIds,   // exactly 3
            @NotBlank String bowlerId
    ) {}

    /**
     * Kick off a Super Over after a tie. Admin nominates batters + bowlers
     * for BOTH teams up front. The team that batted second in the previous
     * innings bats first in the super over (or in the case of a chained
     * super over, the team that bowled in the previous super over bats).
     */
    public record StartSuperOverRequest(
            @NotNull SuperOverNominateRequest teamA,
            @NotNull SuperOverNominateRequest teamB
    ) {}
}