package com.scorecard.service;

import com.scorecard.dto.MatchDtos;
import com.scorecard.exception.ApiException;
import com.scorecard.model.*;
import com.scorecard.repository.MatchRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * The cricket rules engine. Every ball goes through {@link #recordBall}.
 *
 * Responsibilities:
 *   - Apply runs to the right place (batter card vs extras)
 *   - Distinguish legal vs illegal deliveries
 *   - Rotate strike on odd runs and end-of-over
 *   - Open a new over when the previous one closes (6 legal balls)
 *   - Apply wickets: mark batter out, increment bowler wicket count,
 *     append fall-of-wickets entry, prompt admin for next batter
 *   - Close innings on all-out / overs done
 *   - Start second innings automatically when the first ends
 *   - End the match when target chased
 *
 * Things that REQUIRE follow-up admin input (returned via exceptions or
 * status fields on the Match for the UI to react to):
 *   - When a batter is out, admin must call {@link #setNewBatter}
 *   - At the start of each over, admin must call {@link #setNewBowler}
 *     (a bowler cannot bowl two consecutive overs)
 */
@Service
public class LiveScoringService {

    private static final Logger log = LoggerFactory.getLogger(LiveScoringService.class);

    private final MatchRepository matches;

    public LiveScoringService(MatchRepository matches) { this.matches = matches; }

    /* =============================================================
       BOWLER SELECTION — must happen before each over
       ============================================================= */

    public Match setNewBowler(String matchId, MatchDtos.NewBowlerRequest req) {
        Match m = mustLive(matchId);
        Innings inn = currentInnings(m);

        // In a super over, the bowler is pre-nominated. setNewBowler is only
        // valid for super-over innings 2 (innings 1's bowler is primed at
        // start-super-over time).
        if (inn.isSuperOver()) {
            if (!req.playerId().equals(inn.getNominatedBowlerId()))
                throw ApiException.badRequest("Super-over bowler must be the nominated bowler");
            // If we've already opened an over for this bowler, nothing to do.
            if (inn.getCurrentBowlerId() != null) return m;
            inn.setCurrentBowlerId(req.playerId());
            ensureBowlerCard(m, inn, req.playerId());
            String bowlerName = lookupName(m, inn.getBowlingTeamId(), req.playerId());
            Over over = Over.builder()
                    .overNumber(1)
                    .bowlerId(req.playerId()).bowlerName(bowlerName)
                    .balls(new ArrayList<>())
                    .build();
            inn.getOvers().add(over);
            m.setUpdatedAt(Instant.now());
            return matches.save(m);
        }

        if (inn.getCurrentBowlerId() != null && !lastOverClosed(inn)) {
            throw ApiException.badRequest("Current over is still in progress");
        }
        if (req.playerId().equals(inn.getPreviousBowlerId())) {
            throw ApiException.badRequest("A bowler cannot bowl two consecutive overs");
        }
        if (!isOnBowlingTeam(m, inn, req.playerId())) {
            throw ApiException.badRequest("Bowler must be on the bowling team's Playing XI");
        }
        inn.setCurrentBowlerId(req.playerId());
        ensureBowlerCard(m, inn, req.playerId());

        // Start a new over container.
        String bowlerName = lookupName(m, inn.getBowlingTeamId(), req.playerId());
        Over over = Over.builder()
                .overNumber(inn.getOvers().size() + 1)
                .bowlerId(req.playerId()).bowlerName(bowlerName)
                .balls(new ArrayList<>())
                .build();
        inn.getOvers().add(over);
        m.setUpdatedAt(Instant.now());
        return matches.save(m);
    }

    /* =============================================================
       BATTER SELECTION — after a fall of wicket OR retired player returning
       ============================================================= */

    public Match setNewBatter(String matchId, MatchDtos.NewBatterRequest req) {
        Match m = mustLive(matchId);
        Innings inn = currentInnings(m);

        // Validate the incoming batter
        int idx = batterIdx(inn, req.playerId());
        if (idx < 0) throw ApiException.badRequest("Player not in this team's Playing XI for this innings");
        // In a super over only the 3 nominated batters can come in.
        if (inn.isSuperOver() && !inn.getNominatedBatterIds().contains(req.playerId())) {
            throw ApiException.badRequest("Only nominated super-over batters can come in");
        }
        Innings.BatterCard target = inn.getBatters().get(idx);
        if (target.isOut()) throw ApiException.badRequest("That batter is already out");
        // Null-safe comparison — getStrikerIdx()/getNonStrikerIdx() can be null
        // right after a wicket falls (slot vacated waiting for next batter).
        if (eq(idx, inn.getStrikerIdx()) || eq(idx, inn.getNonStrikerIdx()))
            throw ApiException.badRequest("That batter is already at the crease");

        // Find an empty slot. A slot is empty when its idx is null OR when
        // the batter at that slot is out (legacy state). Retired players
        // returning use this too — their old slot was vacated.
        Integer striker = inn.getStrikerIdx(), nonStriker = inn.getNonStrikerIdx();
        if (striker == null || isOut(inn, striker)) inn.setStrikerIdx(idx);
        else if (nonStriker == null || isOut(inn, nonStriker)) inn.setNonStrikerIdx(idx);
        else throw ApiException.badRequest("Both crease slots are occupied");

        // If this batter was retired earlier, clear the retired flag —
        // they're back in the match.
        if (target.isRetired()) {
            target.setRetired(false);
            target.setRetiredReason(null);
        }

        m.setUpdatedAt(Instant.now());
        return matches.save(m);
    }

    /** Null-safe primitive-int equality. {@code null == anything} returns false. */
    private static boolean eq(int a, Integer b) { return b != null && a == b.intValue(); }

    /* =============================================================
       SWITCH BATTER — change a batter without dismissing them
       =============================================================
       Two scenarios covered:
         1. Opening lineup change (before any ball is bowled in the innings)
         2. Retired hurt (or otherwise leaving the crease mid-innings)
       In both cases the outgoing batter stays eligible to return.

       The reason is required ONLY when balls have already been bowled to
       differentiate from a lineup change. Lineup changes (before first ball)
       don't need a reason.
       ============================================================= */
    public Match switchBatter(String matchId, MatchDtos.SwitchBatterRequest req) {
        Match m = mustLive(matchId);
        Innings inn = currentInnings(m);

        int outgoingIdx = batterIdx(inn, req.outgoingPlayerId());
        if (outgoingIdx < 0) throw ApiException.badRequest("Outgoing batter not in Playing XI");
        if (!eq(outgoingIdx, inn.getStrikerIdx()) && !eq(outgoingIdx, inn.getNonStrikerIdx()))
            throw ApiException.badRequest("Outgoing batter is not currently at the crease");

        int incomingIdx = batterIdx(inn, req.incomingPlayerId());
        if (incomingIdx < 0) throw ApiException.badRequest("Incoming batter not in Playing XI");
        if (eq(incomingIdx, inn.getStrikerIdx()) || eq(incomingIdx, inn.getNonStrikerIdx()))
            throw ApiException.badRequest("Incoming batter is already at the crease");
        Innings.BatterCard incoming = inn.getBatters().get(incomingIdx);
        if (incoming.isOut()) throw ApiException.badRequest("Cannot bring back an out batter");

        // Has any ball been bowled this innings? Mid-innings switches need a reason.
        int legalSoFar = inningsLegalBallsCount(inn);
        if (legalSoFar > 0 && (req.reason() == null || req.reason().isBlank())) {
            throw ApiException.badRequest("Reason is required for a mid-innings batter switch");
        }

        Innings.BatterCard outgoing = inn.getBatters().get(outgoingIdx);
        // Mark the outgoing batter as retired (eligible to return) only if
        // any ball was bowled — pre-first-ball lineup swap is a clean rotation.
        if (legalSoFar > 0) {
            outgoing.setRetired(true);
            outgoing.setRetiredReason(req.reason());
        }

        // Replace the slot pointer (null-safe).
        if (eq(outgoingIdx, inn.getStrikerIdx())) inn.setStrikerIdx(incomingIdx);
        else                                       inn.setNonStrikerIdx(incomingIdx);

        // Clear incoming's retired flag if they were retired earlier.
        if (incoming.isRetired()) {
            incoming.setRetired(false);
            incoming.setRetiredReason(null);
        }

        m.setUpdatedAt(Instant.now());
        return matches.save(m);
    }

    /* =============================================================
       CHANGE CURRENT BOWLER — mid-over substitution (injury etc.)
       =============================================================
       Preserves the partial over: the outgoing bowler's card retains the
       balls they already bowled this over, and the over object keeps its
       existing balls. The new bowler picks up from where the outgoing
       bowler left off and finishes the remainder of the 6 legal balls.
       ============================================================= */
    public Match changeCurrentBowler(String matchId, MatchDtos.ChangeCurrentBowlerRequest req) {
        Match m = mustLive(matchId);
        Innings inn = currentInnings(m);

        if (inn.getCurrentBowlerId() == null) {
            throw ApiException.badRequest("No current bowler — pick the next bowler via /bowler instead");
        }
        if (lastOverClosed(inn)) {
            throw ApiException.badRequest("Current over is already closed — pick the next bowler via /bowler instead");
        }
        if (req.incomingPlayerId().equals(inn.getCurrentBowlerId())) {
            throw ApiException.badRequest("Same bowler — nothing to change");
        }
        if (req.incomingPlayerId().equals(inn.getPreviousBowlerId())) {
            throw ApiException.badRequest("This bowler bowled the previous over (cannot bowl consecutive overs)");
        }
        if (!isOnBowlingTeam(m, inn, req.incomingPlayerId())) {
            throw ApiException.badRequest("Bowler must be on the bowling team's Playing XI");
        }

        // Flip the current bowler. The Over.bowlerId stays as it was for the
        // existing balls (they "belong" to whoever bowled them); only the
        // _next_ ball will be attributed to the new bowler.
        inn.setCurrentBowlerId(req.incomingPlayerId());
        // Ensure the new bowler has a card.
        ensureBowlerCard(m, inn, req.incomingPlayerId());

        // Re-tag the current over so future balls go to the new bowler.
        Over over = currentOver(inn);
        if (over != null) {
            over.setBowlerId(req.incomingPlayerId());
            over.setBowlerName(lookupName(m, inn.getBowlingTeamId(), req.incomingPlayerId()));
        }

        m.setUpdatedAt(Instant.now());
        return matches.save(m);
    }

    /* =============================================================
       OVERS-PER-INNINGS — DLS-style revision
       =============================================================
       If {@code inningsIdx} is provided we set a per-innings override on
       that innings only — the typical DLS case where the chase target is
       cut but the first innings stays as bowled. Without inningsIdx we
       update the match-level default (which only affects innings without
       their own override).
       ============================================================= */
    public Match setOversPerInnings(String matchId, MatchDtos.OversPerInningsRequest req) {
        Match m = mustLive(matchId);
        if (req.oversPerInnings() < 1) throw ApiException.badRequest("Overs must be >= 1");

        if (req.inningsIdx() != null) {
            int idx = req.inningsIdx();
            if (idx < 0 || idx >= m.getInnings().size())
                throw ApiException.badRequest("Innings index out of range");
            m.getInnings().get(idx).setOversLimitOverride(req.oversPerInnings());
        } else {
            m.setOversPerInnings(req.oversPerInnings());
        }
        m.setUpdatedAt(Instant.now());
        // Re-check innings close in case the new limit means we're already past it.
        for (Innings inn : m.getInnings()) checkInningsClose(m, inn);
        checkMatchEnd(m);
        return matches.save(m);
    }

    /* =============================================================
       BALL — the meat of the system
       ============================================================= */

    public Match recordBall(String matchId, MatchDtos.BallEventRequest req) {
        Match m = mustLive(matchId);
        Innings inn = currentInnings(m);

        if (inn.getCurrentBowlerId() == null) {
            throw ApiException.badRequest("Set a bowler before the over starts");
        }
        Over over = currentOver(inn);
        if (over == null || over.isClosed()) {
            throw ApiException.badRequest("Current over has ended — select next bowler");
        }
        if (inn.getStrikerIdx() == null || isOut(inn, inn.getStrikerIdx())) {
            throw ApiException.badRequest("Striker slot is empty — bring in next batter");
        }

        // Determine legality of the ball.
        Ball.ExtraType ext = req.extraType();
        boolean isNoBall  = (ext == Ball.ExtraType.NO_BALL || ext == Ball.ExtraType.NO_BALL_WIDE);
        boolean isWide    = (ext == Ball.ExtraType.WIDE    || ext == Ball.ExtraType.NO_BALL_WIDE);
        boolean legal     = !isNoBall && !isWide;

        // ----- Dismissal validity (ICC playing conditions) -----
        if (req.wicket() != null) {
            validateDismissalForDelivery(req.wicket().type(), ext, inn.isFreeHitNext());
        }

        // Apply runs.
        Innings.BatterCard striker = inn.getBatters().get(inn.getStrikerIdx());
        int runsOffBat = req.runsOffBat();
        int extraRuns  = req.extraRuns();   // nb penalty / wide penalty already encoded here
        int byeRuns    = req.byeRuns();     // byes scored concurrently on a wide/no-ball

        Innings.Extras x = inn.getExtras();
        switch (ext) {
            case NONE       -> { /* no extras */ }
            case WIDE       -> x.setWides(x.getWides()       + Math.max(1, extraRuns));
            case NO_BALL    -> x.setNoBalls(x.getNoBalls()    + Math.max(1, extraRuns));
            case NO_BALL_WIDE -> {
                // Both no-ball AND wide: 2 penalty runs minimum, plus any byes
                x.setNoBalls(x.getNoBalls() + 1);
                x.setWides(x.getWides()     + 1);
                if (byeRuns > 0) x.setByes(x.getByes() + byeRuns);
            }
            case BYE        -> x.setByes(x.getByes()          + extraRuns);
            case LEG_BYE    -> x.setLegByes(x.getLegByes()    + extraRuns);
            case PENALTY    -> x.setPenalty(x.getPenalty()     + extraRuns);
        }
        // For a wide/no-ball that also has byes (but not NO_BALL_WIDE which already handled it)
        if ((ext == Ball.ExtraType.WIDE || ext == Ball.ExtraType.NO_BALL) && byeRuns > 0) {
            x.setByes(x.getByes() + byeRuns);
        }

        // ── Batter credit ────────────────────────────────────────────────
        // Batter is credited only for runsOffBat (what they actually hit).
        // On a no-ball, runsOffBat is passed correctly by the UI (the 1 nb
        // penalty is in extraRuns, not here). On a wide, runsOffBat = 0.
        // Byes/leg-byes never credit the batter.
        if (runsOffBat > 0) {
            striker.setRuns(striker.getRuns() + runsOffBat);
            if (runsOffBat == 4) striker.setFours(striker.getFours() + 1);
            else if (runsOffBat == 6) striker.setSixes(striker.getSixes() + 1);
        }

        // ── Balls faced ──────────────────────────────────────────────────
        // ICC Law 24: a no-ball counts as a ball faced ONLY if the batter
        // made contact with their bat. We use runsOffBat > 0 as the signal
        // for bat contact on a no-ball (the UI sends runsOffBat=0 for byes/
        // no-bat contact). Wides NEVER count as balls faced. Legal balls
        // ALWAYS count.
        boolean batterMadeContact = (ext == Ball.ExtraType.NO_BALL) && runsOffBat > 0;
        if (legal || batterMadeContact) {
            striker.setBallsFaced(striker.getBallsFaced() + 1);
        }

        // ── Bowler accounting ────────────────────────────────────────────
        // Runs off bat + no-ball/wide penalties are charged to the bowler.
        // Byes/leg-byes are NOT charged to the bowler.
        int bowlerRuns = runsOffBat;
        if (isNoBall) bowlerRuns += 1;          // 1 nb penalty
        if (isWide)   bowlerRuns += Math.max(1, extraRuns) - (isNoBall ? 1 : 0); // wide penalty
        // But not byeRuns — those go to team total only

        Innings.BowlerCard bc = ensureBowlerCard(m, inn, inn.getCurrentBowlerId());
        bc.setRunsConceded(bc.getRunsConceded() + bowlerRuns);
        if (legal) bc.setBallsBowled(bc.getBallsBowled() + 1);

        // Wicket handling
        boolean wicketHappened = false;
        Innings.DismissalInfo dismissal = null;
        if (req.wicket() != null) {
            dismissal = applyWicket(m, inn, req.wicket(), bc);
            wicketHappened = true;
        }

        // ── Innings total ────────────────────────────────────────────────
        // Total = runs off bat + all extras (nb/wd penalties + byes + leg-byes)
        int totalRunsThisBall = runsOffBat + perBallExtras(ext, extraRuns) + byeRuns;
        // For NO_BALL_WIDE, perBallExtras gives 2 (1 nb + 1 wd) — byeRuns is extra
        inn.setTotalRuns(inn.getTotalRuns() + totalRunsThisBall);
        if (wicketHappened) inn.setWickets(inn.getWickets() + 1);

        // Build the Ball record
        Ball ball = Ball.builder()
                .ballNumberInOver(over.getBalls().size() + 1)
                .strikerId(striker.getPlayerId())
                .nonStrikerId(inn.getBatters().get(inn.getNonStrikerIdx()).getPlayerId())
                .bowlerId(inn.getCurrentBowlerId())
                .runsOffBat(runsOffBat)
                .extraRuns(extraRuns)
                .extraType(ext)
                .legal(legal)
                .wicket(dismissal)
                .outBatterId(wicketHappened ? striker.getPlayerId() : null)
                .label(buildLabel(runsOffBat, ext, extraRuns, wicketHappened))
                .timestamp(Instant.now())
                .build();
        over.getBalls().add(ball);
        over.setRuns(over.getRuns() + totalRunsThisBall);
        if (wicketHappened) over.setWickets(over.getWickets() + 1);
        if (legal) over.setLegalBalls(over.getLegalBalls() + 1);

        // ── Strike rotation ──────────────────────────────────────────────
        //
        // ICC rules:
        //   Normal ball     → rotate on odd runsOffBat
        //   Bye / Leg-bye   → rotate on odd extraRuns (the bye runs taken)
        //   Wide            → rotate on odd (extraRuns - 1) because the auto
        //                     penalty run isn't a "run between wickets"
        //   No-ball + bat   → rotate on odd runsOffBat (batter ran)
        //   No-ball + bye   → rotate on odd byeRuns
        //   No-ball + wide  → rotate on odd byeRuns (only byes are running)
        //
        // Wicket: no rotation — new batter comes to correct end by convention.
        if (!wicketHappened) {
            int runningRuns;
            switch (ext) {
                case BYE, LEG_BYE ->
                    // Legal ball: extraRuns = bye runs taken between wickets
                        runningRuns = extraRuns;
                case WIDE ->
                    // extraRuns includes the automatic +1 penalty; subtract it
                    // because the penalty doesn't represent batters crossing
                        runningRuns = Math.max(0, extraRuns - 1);
                case NO_BALL ->
                    // byeRuns = byes on the no-ball; runsOffBat = batter runs
                        runningRuns = runsOffBat + byeRuns;
                case NO_BALL_WIDE ->
                    // Only byes count as running; nb+wd penalties don't
                        runningRuns = byeRuns;
                default ->
                    // Normal legal ball
                        runningRuns = runsOffBat;
            }
            if (runningRuns % 2 == 1) {
                swapStrike(inn);
            }
        }

        // Close the over if 6 legal balls bowled
        if (over.getLegalBalls() >= 6) {
            over.setClosed(true);
            over.setMaiden(over.getRuns() == 0);
            inn.setPreviousBowlerId(inn.getCurrentBowlerId());
            inn.setCurrentBowlerId(null);
            // End-of-over: batters swap ends (auto-rotate)
            swapStrike(inn);
        }

        // ── Free-hit flag transitions ─────────────────────────────────────
        if (isNoBall) {
            inn.setFreeHitNext(true);
        } else if (legal) {
            inn.setFreeHitNext(false);
        }
        // Wides don't clear the free-hit flag (a wide during a free hit still
        // leaves the free hit pending on the next legal delivery).

        m.setLastBallAt(Instant.now());
        m.setUpdatedAt(Instant.now());

        // Check innings end conditions
        checkInningsClose(m, inn);

        // Check if chase finished
        checkMatchEnd(m);

        return matches.save(m);
    }

    /**
     * Validate that the requested dismissal type is legal for this delivery.
     *
     * ICC playing conditions:
     *   - No-ball  → Run out, Obstructing field, Hit the ball twice only
     *   - Free hit → same restrictions as no-ball
     *   - Wide     → Run out, Stumped, Hit wicket, Obstructing field, Handled
     *   - Legal    → any type
     */
    private static void validateDismissalForDelivery(Innings.DismissalInfo.DismissalType type,
                                                     Ball.ExtraType ext,
                                                     boolean freeHit) {
        boolean isNoBall = ext == Ball.ExtraType.NO_BALL || ext == Ball.ExtraType.NO_BALL_WIDE;
        boolean isWide   = ext == Ball.ExtraType.WIDE    || ext == Ball.ExtraType.NO_BALL_WIDE;

        // No-ball or free hit: only run-out allowed.
        if (isNoBall || freeHit) {
            if (type != Innings.DismissalInfo.DismissalType.RUN_OUT) {
                String situation = freeHit ? "free hit" : "no-ball";
                throw ApiException.badRequest(
                        "On a " + situation + " the only valid dismissal is Run out " +
                                "(Obstructing the field / hit-the-ball-twice are also allowed but not tracked here).");
            }
            return;
        }
        // Wide (not also a no-ball): limited set.
        if (isWide) {
            switch (type) {
                case RUN_OUT, STUMPED, HIT_WICKET -> { /* allowed */ }
                default -> throw ApiException.badRequest(
                        "On a wide ball, only Run out, Stumped, or Hit wicket are valid dismissals.");
            }
        }
        // Otherwise (legal ball) anything goes.
    }

    /* =============================================================
       UNDO — pop the last ball, recompute deltas
       ============================================================= */

    /**
     * Undo the most recent ball in the current innings. We don't try to be
     * fully symmetrical — we just re-derive the innings counters from scratch
     * by replaying all remaining balls. Inefficient but safe.
     */
    public Match undoLastBall(String matchId) {
        Match m = mustLive(matchId);
        Innings inn = currentInnings(m);
        if (inn.getOvers().isEmpty()) throw ApiException.badRequest("No ball to undo");

        Over over = inn.getOvers().get(inn.getOvers().size() - 1);
        if (over.getBalls().isEmpty()) throw ApiException.badRequest("No ball in current over to undo");

        // For simplicity: drop the last ball, then re-initialise the innings
        // counters by walking through all remaining balls. This is O(N) which
        // is fine for a typical innings (~250 deliveries max).
        over.getBalls().remove(over.getBalls().size() - 1);
        rebuildInningsFromBalls(m, inn);

        m.setUpdatedAt(Instant.now());
        return matches.save(m);
    }

    /* =============================================================
       Internal helpers
       ============================================================= */

    private Innings.DismissalInfo applyWicket(Match m, Innings inn, MatchDtos.WicketRequest w,
                                              Innings.BowlerCard bc) {
        // Who got out? Defaults to striker; only run-outs can specify a non-striker.
        int outIdx = inn.getStrikerIdx();
        if (w.outBatterId() != null && !w.outBatterId().equals(inn.getBatters().get(outIdx).getPlayerId())) {
            int alt = batterIdx(inn, w.outBatterId());
            if (alt < 0) throw ApiException.badRequest("Out batter not in playing XI");
            outIdx = alt;
        }
        Innings.BatterCard out = inn.getBatters().get(outIdx);
        out.setOut(true);

        String bowlerName = w.bowlerId() != null ? lookupName(m, inn.getBowlingTeamId(), w.bowlerId()) : null;
        String fielderName = w.fielderId() != null ? lookupName(m, inn.getBowlingTeamId(), w.fielderId()) : null;

        Innings.DismissalInfo d = Innings.DismissalInfo.builder()
                .type(w.type())
                .bowlerId(w.bowlerId()).bowlerName(bowlerName)
                .fielderId(w.fielderId()).fielderName(fielderName)
                .description(formatDismissal(w.type(), bowlerName, fielderName))
                .build();
        out.setDismissal(d);

        // Credit the bowler unless it was a run-out (run-outs are not bowler-credited).
        if (w.type() != Innings.DismissalInfo.DismissalType.RUN_OUT && w.bowlerId() != null) {
            Innings.BowlerCard credited = ensureBowlerCard(m, inn, w.bowlerId());
            credited.setWickets(credited.getWickets() + 1);
        }

        // Fall of wicket
        double oversAtFall = inningsOversAsDouble(inn);
        inn.getFallOfWickets().add(Innings.FallOfWicket.builder()
                .wicketNumber(inn.getWickets() + 1)
                .teamScoreAtFall(inn.getTotalRuns())
                .oversAtFall(oversAtFall)
                .outBatterId(out.getPlayerId())
                .outBatterName(out.getPlayerName())
                .build());

        // Mark crease slot as vacant. The admin must call setNewBatter next.
        if (eq(outIdx, inn.getStrikerIdx())) inn.setStrikerIdx(null);
        else if (eq(outIdx, inn.getNonStrikerIdx())) inn.setNonStrikerIdx(null);

        return d;
    }

    private void checkInningsClose(Match m, Innings inn) {
        if (inn.isClosed()) return;
        // Wicket limit: super over uses 2; normal cricket uses 10.
        int wktLimit = inn.getWicketLimit() != null ? inn.getWicketLimit() : 10;
        boolean allOut = inn.getWickets() >= wktLimit;
        // Honor per-innings override if set; otherwise fall back to the match limit.
        int limit = inn.getOversLimitOverride() != null ? inn.getOversLimitOverride() : m.getOversPerInnings();
        boolean oversDone = inn.getOvers().stream().filter(Over::isClosed).count() >= limit;
        if (!allOut && !oversDone) return;

        inn.setClosed(true);
        inn.setClosedReason(allOut ? (inn.isSuperOver() ? "Two wickets down" : "All out")
                : "Overs completed");

        // If this is a super-over innings closing, record dismissed batters
        // and the used bowler so they're ineligible for any subsequent
        // super over (chained tie-break case).
        if (inn.isSuperOver()) {
            recordSuperOverIneligibility(m, inn);
        }

        // Advance to the next innings if we're still in the regular match
        // and only innings 1 has been played.
        if (!inn.isSuperOver() && m.getInnings().size() == 1 && m.getStatus() == Match.MatchPhase.LIVE) {
            Match.TeamSnapshot newBatting = MatchLifecycleService.sideById(m, inn.getBowlingTeamId());
            Match.TeamSnapshot newBowling = MatchLifecycleService.sideById(m, inn.getBattingTeamId());
            Innings i2 = MatchLifecycleService.buildInnings(2, newBatting, newBowling);
            m.getInnings().add(i2);
            m.setCurrentInningsIdx(1);
        }
        // If the FIRST super-over innings closed, switch to the second one
        // and prime the bowler from its nomination so admin can score
        // immediately.
        else if (inn.isSuperOver() && m.getCurrentInningsIdx() + 1 < m.getInnings().size()
                && m.getInnings().get(m.getCurrentInningsIdx() + 1).isSuperOver()) {
            m.setCurrentInningsIdx(m.getCurrentInningsIdx() + 1);
            Innings next = m.getInnings().get(m.getCurrentInningsIdx());
            if (next.getCurrentBowlerId() == null && next.getNominatedBowlerId() != null) {
                String bowlerId = next.getNominatedBowlerId();
                String bowlerName = lookupName(m, next.getBowlingTeamId(), bowlerId);
                next.setCurrentBowlerId(bowlerId);
                next.getBowlers().add(Innings.BowlerCard.builder()
                        .playerId(bowlerId).playerName(bowlerName).build());
                Over over = Over.builder()
                        .overNumber(1)
                        .bowlerId(bowlerId).bowlerName(bowlerName)
                        .balls(new ArrayList<>())
                        .build();
                next.getOvers().add(over);
            }
        }
    }

    /**
     * After a super-over innings closes, add each dismissed batter to the
     * team's {@code superOverDismissed} list and the bowler to the team's
     * {@code superOverBowlersUsed} list so they can't be re-nominated for
     * a chained super over.
     */
    private void recordSuperOverIneligibility(Match m, Innings inn) {
        m.getSuperOverDismissed()
                .computeIfAbsent(inn.getBattingTeamId(), k -> new java.util.ArrayList<>());
        for (Innings.BatterCard bc : inn.getBatters()) {
            if (bc.isOut()) {
                java.util.List<String> ineligible = m.getSuperOverDismissed().get(inn.getBattingTeamId());
                if (!ineligible.contains(bc.getPlayerId())) ineligible.add(bc.getPlayerId());
            }
        }
        if (inn.getNominatedBowlerId() != null) {
            m.getSuperOverBowlersUsed()
                    .computeIfAbsent(inn.getBowlingTeamId(), k -> new java.util.ArrayList<>())
                    .add(inn.getNominatedBowlerId());
        }
    }

    private void checkMatchEnd(Match m) {
        if (m.getInnings().size() < 2) return;

        // ----- Super-over completion branch -----
        // We're in a super over if the LAST innings is a super-over innings.
        Innings last = m.getInnings().get(m.getInnings().size() - 1);
        if (last.isSuperOver()) {
            checkSuperOverEnd(m);
            return;
        }

        // ----- Regulation completion branch -----
        Innings i1 = m.getInnings().get(0);
        Innings i2 = m.getInnings().get(1);

        int target = m.getTargetOverride() != null ? m.getTargetOverride() : i1.getTotalRuns() + 1;

        // Chase succeeded?
        if (i2.getTotalRuns() >= target) {
            int wktsInHand = 10 - i2.getWickets();
            String summary = i2.getBattingTeamName() + " won by " + wktsInHand + " wickets";
            forceComplete(m, summary, i2.getBattingTeamId());
            return;
        }
        // Innings 2 closed without chasing?
        if (i2.isClosed()) {
            int margin = (target - 1) - i2.getTotalRuns();
            if (margin > 0) {
                String summary = i1.getBattingTeamName() + " won by " + margin + " runs";
                forceComplete(m, summary, i1.getBattingTeamId());
            } else {
                // Match tied — leave decision to admin (super over or not).
                // We mark the match COMPLETED with no winner so the lifecycle
                // service's startSuperOver() check passes if admin chooses to.
                forceComplete(m, "Match tied", null);
            }
        }
    }

    /**
     * Evaluate whether a super over has produced a winner.
     *
     * Both super-over innings closed and the totals differ → match completed
     * with the higher-scoring team as winner. Totals equal → match is still
     * tied and admin is prompted (via the same end-match flow) to start
     * another super over.
     */
    private void checkSuperOverEnd(Match m) {
        // Find the most recent super-over pair (the last two innings).
        int n = m.getInnings().size();
        if (n < 2) return;
        Innings so1 = m.getInnings().get(n - 2);
        Innings so2 = m.getInnings().get(n - 1);
        if (!so1.isSuperOver() || !so2.isSuperOver()) return;

        // Chase succeeded in super over? Super-over chase target is so1+1.
        int target = so1.getTotalRuns() + 1;
        if (so2.getTotalRuns() >= target) {
            String summary = so2.getBattingTeamName() + " won the Super Over";
            forceComplete(m, summary, so2.getBattingTeamId());
            m.setSuperOverActive(false);
            m.setSuperOverCount(m.getSuperOverCount() + 1);
            return;
        }
        if (so2.isClosed()) {
            int margin = so1.getTotalRuns() - so2.getTotalRuns();
            if (margin > 0) {
                String summary = so1.getBattingTeamName() + " won the Super Over";
                forceComplete(m, summary, so1.getBattingTeamId());
                m.setSuperOverActive(false);
                m.setSuperOverCount(m.getSuperOverCount() + 1);
            } else {
                // Super over also tied — admin can start another one.
                forceComplete(m, "Super Over tied", null);
                m.setSuperOverActive(false);
                m.setSuperOverCount(m.getSuperOverCount() + 1);
            }
        }
    }

    private void forceComplete(Match m, String summary, String winnerTeamId) {
        m.setStatus(Match.MatchPhase.COMPLETED);
        m.setResultSummary(summary);
        m.setWinnerTeamId(winnerTeamId);
        m.setCompletedAt(Instant.now());
    }

    /* ---- Replay logic for undo ---- */

    private void rebuildInningsFromBalls(Match m, Innings inn) {
        // Snapshot all balls in order, then reset and re-apply.
        List<Ball> all = new ArrayList<>();
        for (Over o : inn.getOvers()) all.addAll(o.getBalls());

        // Reset counters & cards
        inn.setTotalRuns(0);
        inn.setWickets(0);
        inn.setExtras(new Innings.Extras());
        inn.setFallOfWickets(new ArrayList<>());
        for (Innings.BatterCard bc : inn.getBatters()) {
            bc.setRuns(0); bc.setBallsFaced(0); bc.setFours(0); bc.setSixes(0);
            bc.setOut(false); bc.setDismissal(null);
        }
        inn.setBowlers(new ArrayList<>());
        inn.setStrikerIdx(0); inn.setNonStrikerIdx(1);
        // Clear over runs/wickets/legal counts; we'll re-derive
        for (Over o : inn.getOvers()) {
            o.setRuns(0); o.setWickets(0); o.setLegalBalls(0); o.setClosed(false); o.setMaiden(false);
            o.setBalls(new ArrayList<>());
        }
        // Drop empty overs at the end
        while (!inn.getOvers().isEmpty()
                && inn.getOvers().get(inn.getOvers().size() - 1).getBalls().isEmpty()
                && all.isEmpty()) {
            inn.getOvers().remove(inn.getOvers().size() - 1);
        }

        // Replay
        int overCursor = 0;
        for (Ball b : all) {
            // Find the right over container by bowler id
            Over o = overCursor < inn.getOvers().size() ? inn.getOvers().get(overCursor) : null;
            if (o == null) break;
            inn.setCurrentBowlerId(b.getBowlerId());
            // Build a synthetic request
            MatchDtos.WicketRequest wr = b.getWicket() != null
                    ? new MatchDtos.WicketRequest(b.getWicket().getType(),
                    b.getWicket().getBowlerId(), b.getWicket().getFielderId(), b.getOutBatterId())
                    : null;
            // (Simplified replay: directly update counters)
            replayBall(m, inn, o, b, wr);
            if (o.isClosed()) overCursor++;
        }
    }

    private void replayBall(Match m, Innings inn, Over over, Ball b, MatchDtos.WicketRequest w) {
        Innings.BatterCard striker = inn.getBatters().get(inn.getStrikerIdx());
        striker.setRuns(striker.getRuns() + b.getRunsOffBat());
        if (b.getRunsOffBat() == 4) striker.setFours(striker.getFours() + 1);
        else if (b.getRunsOffBat() == 6) striker.setSixes(striker.getSixes() + 1);
        // Balls faced: legal ball always counts; no-ball counts only if batter
        // made contact (runsOffBat > 0); wide never counts.
        boolean replayContact = (b.getExtraType() == Ball.ExtraType.NO_BALL) && b.getRunsOffBat() > 0;
        if (b.isLegal() || replayContact) striker.setBallsFaced(striker.getBallsFaced() + 1);

        Innings.Extras x = inn.getExtras();
        switch (b.getExtraType()) {
            case WIDE        -> x.setWides(x.getWides()       + Math.max(1, b.getExtraRuns()));
            case NO_BALL     -> x.setNoBalls(x.getNoBalls()   + Math.max(1, b.getExtraRuns()));
            case NO_BALL_WIDE -> {
                x.setNoBalls(x.getNoBalls() + 1);
                x.setWides(x.getWides()     + 1);
            }
            case BYE         -> x.setByes(x.getByes()         + b.getExtraRuns());
            case LEG_BYE     -> x.setLegByes(x.getLegByes()   + b.getExtraRuns());
            case PENALTY     -> x.setPenalty(x.getPenalty()   + b.getExtraRuns());
            default          -> {}
        }
        inn.setTotalRuns(inn.getTotalRuns() + b.getRunsOffBat() + perBallExtras(b.getExtraType(), b.getExtraRuns()));

        Innings.BowlerCard bc = ensureBowlerCard(m, inn, b.getBowlerId());
        int bowlerRuns = b.getRunsOffBat()
                + (b.getExtraType() == Ball.ExtraType.WIDE || b.getExtraType() == Ball.ExtraType.NO_BALL
                ? Math.max(1, b.getExtraRuns()) : 0);
        bc.setRunsConceded(bc.getRunsConceded() + bowlerRuns);
        if (b.isLegal()) bc.setBallsBowled(bc.getBallsBowled() + 1);

        if (w != null) {
            int outIdx = batterIdx(inn, b.getOutBatterId());
            if (outIdx >= 0) {
                Innings.BatterCard out = inn.getBatters().get(outIdx);
                out.setOut(true);
                out.setDismissal(b.getWicket());
                inn.setWickets(inn.getWickets() + 1);
                if (w.type() != Innings.DismissalInfo.DismissalType.RUN_OUT && w.bowlerId() != null) {
                    Innings.BowlerCard cb = ensureBowlerCard(m, inn, w.bowlerId());
                    cb.setWickets(cb.getWickets() + 1);
                }
                if (eq(outIdx, inn.getStrikerIdx())) inn.setStrikerIdx(null);
                else if (eq(outIdx, inn.getNonStrikerIdx())) inn.setNonStrikerIdx(null);
            }
        }

        over.getBalls().add(b);
        over.setRuns(over.getRuns() + b.getRunsOffBat() + perBallExtras(b.getExtraType(), b.getExtraRuns()));
        if (b.getWicket() != null) over.setWickets(over.getWickets() + 1);
        if (b.isLegal()) over.setLegalBalls(over.getLegalBalls() + 1);

        // Strike rotation — same ICC logic as recordBall
        if (b.getWicket() == null) {
            Ball.ExtraType rExt = b.getExtraType();
            boolean rIsNoBall = rExt == Ball.ExtraType.NO_BALL || rExt == Ball.ExtraType.NO_BALL_WIDE;
            boolean rIsWide   = rExt == Ball.ExtraType.WIDE    || rExt == Ball.ExtraType.NO_BALL_WIDE;
            int runningRuns;
            if (rExt == Ball.ExtraType.BYE || rExt == Ball.ExtraType.LEG_BYE) {
                runningRuns = b.getExtraRuns();
            } else if (rIsWide && !rIsNoBall) {
                runningRuns = Math.max(0, b.getExtraRuns() - 1);
            } else if (rIsNoBall) {
                // byeRuns not stored on Ball model — use runsOffBat + (extraRuns minus nb penalty)
                int byeOnBall = Math.max(0, b.getExtraRuns() - 1);
                runningRuns = b.getRunsOffBat() + byeOnBall;
            } else {
                runningRuns = b.getRunsOffBat();
            }
            if (runningRuns % 2 == 1) swapStrike(inn);
        }
        if (over.getLegalBalls() >= 6) {
            over.setClosed(true);
            over.setMaiden(over.getRuns() == 0);
            inn.setPreviousBowlerId(inn.getCurrentBowlerId());
            inn.setCurrentBowlerId(null);
            swapStrike(inn);
        }
    }

    /* ---- Small util ---- */

    private Match mustLive(String matchId) {
        Match m = matches.findById(matchId).orElseThrow(() -> ApiException.notFound("Match not found"));
        if (m.getStatus() != Match.MatchPhase.LIVE)
            throw ApiException.badRequest("Match is not LIVE (status=" + m.getStatus() + ")");
        return m;
    }

    private Innings currentInnings(Match m) {
        if (m.getInnings() == null || m.getInnings().isEmpty()) throw ApiException.badRequest("No innings started");
        return m.getInnings().get(m.getCurrentInningsIdx());
    }

    private Over currentOver(Innings inn) {
        if (inn.getOvers().isEmpty()) return null;
        return inn.getOvers().get(inn.getOvers().size() - 1);
    }

    private boolean lastOverClosed(Innings inn) {
        Over o = currentOver(inn);
        return o == null || o.isClosed();
    }

    private boolean isOut(Innings inn, int idx) {
        return idx >= 0 && idx < inn.getBatters().size() && inn.getBatters().get(idx).isOut();
    }

    private int batterIdx(Innings inn, String playerId) {
        for (int i = 0; i < inn.getBatters().size(); i++) {
            if (inn.getBatters().get(i).getPlayerId().equals(playerId)) return i;
        }
        return -1;
    }

    private void swapStrike(Innings inn) {
        Integer s = inn.getStrikerIdx(), ns = inn.getNonStrikerIdx();
        inn.setStrikerIdx(ns);
        inn.setNonStrikerIdx(s);
    }

    private Innings.BowlerCard ensureBowlerCard(Match m, Innings inn, String playerId) {
        for (Innings.BowlerCard bc : inn.getBowlers()) {
            if (bc.getPlayerId().equals(playerId)) return bc;
        }
        Innings.BowlerCard bc = Innings.BowlerCard.builder()
                .playerId(playerId)
                .playerName(lookupName(m, inn.getBowlingTeamId(), playerId))
                .build();
        inn.getBowlers().add(bc);
        return bc;
    }

    private boolean isOnBowlingTeam(Match m, Innings inn, String playerId) {
        Match.TeamSnapshot side = MatchLifecycleService.sideById(m, inn.getBowlingTeamId());
        return side.getPlayingXi().contains(playerId);
    }

    private String lookupName(Match m, String teamId, String playerId) {
        Match.TeamSnapshot side = MatchLifecycleService.sideById(m, teamId);
        return side.getSquad().stream()
                .filter(p -> p.getPlayerId().equals(playerId))
                .findFirst().map(Squad.Player::getName).orElse(playerId);
    }

    private static int perBallExtras(Ball.ExtraType ext, int extraRuns) {
        return switch (ext) {
            case WIDE, NO_BALL -> Math.max(1, extraRuns);
            case NO_BALL_WIDE  -> 2;  // 1 no-ball + 1 wide, minimum 2 extras
            case BYE, LEG_BYE, PENALTY -> extraRuns;
            case NONE -> 0;
        };
    }

    private static String buildLabel(int runs, Ball.ExtraType ext, int extraRuns, boolean wicket) {
        if (wicket) return "W";
        return switch (ext) {
            case WIDE         -> "wd" + (extraRuns > 1 ? "+" + (extraRuns - 1) : "");
            case NO_BALL      -> "nb" + (runs > 0 || extraRuns > 1 ? "+" + (runs + Math.max(0, extraRuns - 1)) : "");
            case NO_BALL_WIDE -> "nb+wd" + (runs > 0 ? "+" + runs : "");
            case BYE          -> "b"  + extraRuns;
            case LEG_BYE      -> "lb" + extraRuns;
            case PENALTY      -> "p"  + extraRuns;
            case NONE         -> runs == 0 ? "•" : String.valueOf(runs);
        };
    }

    private static String formatDismissal(Innings.DismissalInfo.DismissalType type, String bowler, String fielder) {
        return switch (type) {
            case BOWLED -> "b " + (bowler != null ? bowler : "");
            case LBW -> "lbw b " + (bowler != null ? bowler : "");
            case CAUGHT -> "c " + (fielder != null ? fielder : "?") + " b " + (bowler != null ? bowler : "?");
            case CAUGHT_AND_BOWLED -> "c & b " + (bowler != null ? bowler : "?");
            case STUMPED -> "st " + (fielder != null ? fielder : "?") + " b " + (bowler != null ? bowler : "?");
            case RUN_OUT -> "run out" + (fielder != null ? " (" + fielder + ")" : "");
            case HIT_WICKET -> "hit wicket b " + (bowler != null ? bowler : "?");
        };
    }

    private static double inningsOversAsDouble(Innings inn) {
        int legalSoFar = inningsLegalBallsCount(inn);
        int completedOvers = legalSoFar / 6;
        int balls = legalSoFar % 6;
        return completedOvers + (balls / 10.0);
    }

    private static int inningsLegalBallsCount(Innings inn) {
        int legalSoFar = 0;
        for (Over o : inn.getOvers()) legalSoFar += o.getLegalBalls();
        return legalSoFar;
    }
}