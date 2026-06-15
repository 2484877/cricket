package com.scorecard.service;

import com.scorecard.dto.MatchDtos;
import com.scorecard.exception.ApiException;
import com.scorecard.model.Innings;
import com.scorecard.model.Match;
import com.scorecard.model.Over;
import com.scorecard.repository.MatchRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * Phase transitions outside of ball-by-ball scoring:
 *
 *  - UPCOMING/TOSS -> LIVE:  triggered by admin (or scheduler at startsAt
 *    if XI is set and toss is done)
 *  - LIVE -> COMPLETED:      auto, 15 min after last legal ball with no
 *    further updates, OR immediately when chasing side hits target
 *  - any -> ABANDONED:       admin-only, with confirmation
 *  - Announcements:          admin posts a free-text message visible to users
 */
@Service
public class MatchLifecycleService {

    private final MatchRepository matches;

    @Value("${match.auto-complete-after-ms}")
    private long autoCompleteAfterMs;

    public MatchLifecycleService(MatchRepository matches) { this.matches = matches; }

    /**
     * Manually start a match. Requires toss done and both XIs set.
     * Initializes innings 1 based on the toss decision.
     */
    public Match startMatch(String matchId) {
        Match m = mustFind(matchId);
        if (m.getStatus() == Match.MatchPhase.LIVE) return m;
        if (m.getStatus() != Match.MatchPhase.TOSS) {
            throw ApiException.badRequest("Match must be in TOSS phase to start");
        }
        if (m.getToss() == null) throw ApiException.badRequest("Record toss before starting");
        if (m.getTeamA().getPlayingXi().size() != 11 || m.getTeamB().getPlayingXi().size() != 11) {
            throw ApiException.badRequest("Both teams must have a Playing XI of 11");
        }

        Match.TossInfo toss = m.getToss();
        // Whoever won the toss + their decision determines who bats first.
        String battingId, bowlingId;
        boolean tossWinnerIsA = toss.getWinnerTeamId().equals(m.getTeamA().getTeamId());
        boolean tossWinnerBats = toss.getDecision() == Match.TossInfo.TossDecision.BAT;

        if (tossWinnerIsA == tossWinnerBats) {
            // Either (A won & chose bat) or (B won & chose bowl) -> A bats first
            battingId = m.getTeamA().getTeamId();
            bowlingId = m.getTeamB().getTeamId();
        } else {
            battingId = m.getTeamB().getTeamId();
            bowlingId = m.getTeamA().getTeamId();
        }
        Match.TeamSnapshot batting = sideById(m, battingId);
        Match.TeamSnapshot bowling = sideById(m, bowlingId);

        Innings i1 = buildInnings(1, batting, bowling);
        m.setInnings(new ArrayList<>(List.of(i1)));
        m.setCurrentInningsIdx(0);
        m.setStatus(Match.MatchPhase.LIVE);
        m.setActualStartAt(Instant.now());
        m.setUpdatedAt(Instant.now());
        return matches.save(m);
    }

    /** Admin-only, requires explicit confirmation from the UI. */
    public Match abandon(String matchId, MatchDtos.AbandonRequest req) {
        Match m = mustFind(matchId);
        if (m.getStatus() == Match.MatchPhase.ABANDONED) return m;
        m.setStatus(Match.MatchPhase.ABANDONED);
        m.setResultSummary("Match abandoned: " + req.reason());
        m.setCompletedAt(Instant.now());
        m.setUpdatedAt(Instant.now());
        return matches.save(m);
    }

    /** Force-mark a match COMPLETED with a custom summary. */
    public Match completeWithResult(String matchId, String summary, String winnerTeamId) {
        Match m = mustFind(matchId);
        m.setStatus(Match.MatchPhase.COMPLETED);
        m.setResultSummary(summary);
        m.setWinnerTeamId(winnerTeamId);
        m.setCompletedAt(Instant.now());
        m.setUpdatedAt(Instant.now());
        return matches.save(m);
    }

    /**
     * Unified "end the match" entry point. Routes to the right outcome:
     *
     * - COMPLETED_WIN: admin picked a winning team. The match is marked
     *   completed with that team as winner.
     * - COMPLETED_TIE: both sides finished level. The match is marked
     *   completed as a tie with no winner; the UI then offers a Super
     *   Over (handled by a separate {@code startSuperOver} call).
     * - COMPLETED_DRAW: rare for limited-overs (Test out-of-time case).
     *   Same shape as tie but reported as "Match drawn".
     * - ABANDONED: reason required, no winner.
     */
    public Match endMatch(String matchId, MatchDtos.EndMatchRequest req) {
        Match m = mustFind(matchId);
        if (m.getStatus() == Match.MatchPhase.COMPLETED || m.getStatus() == Match.MatchPhase.ABANDONED) {
            throw ApiException.badRequest("Match is already ended");
        }

        switch (req.outcome()) {
            case COMPLETED_WIN -> {
                if (req.winnerTeamId() == null || req.winnerTeamId().isBlank())
                    throw ApiException.badRequest("Winner team is required");
                if (!req.winnerTeamId().equals(m.getTeamA().getTeamId())
                        && !req.winnerTeamId().equals(m.getTeamB().getTeamId()))
                    throw ApiException.badRequest("Winner must be one of the two teams");
                m.setWinnerTeamId(req.winnerTeamId());
                String winnerName = req.winnerTeamId().equals(m.getTeamA().getTeamId())
                        ? m.getTeamA().getName() : m.getTeamB().getName();
                m.setResultSummary(req.summary() != null && !req.summary().isBlank()
                        ? req.summary() : winnerName + " won");
                m.setStatus(Match.MatchPhase.COMPLETED);
            }
            case COMPLETED_TIE -> {
                m.setWinnerTeamId(null);
                m.setResultSummary(req.summary() != null && !req.summary().isBlank()
                        ? req.summary() : "Match tied");
                m.setStatus(Match.MatchPhase.COMPLETED);
            }
            case COMPLETED_DRAW -> {
                m.setWinnerTeamId(null);
                m.setResultSummary(req.summary() != null && !req.summary().isBlank()
                        ? req.summary() : "Match drawn");
                m.setStatus(Match.MatchPhase.COMPLETED);
            }
            case ABANDONED -> {
                if (req.reason() == null || req.reason().isBlank())
                    throw ApiException.badRequest("Reason is required to abandon a match");
                m.setStatus(Match.MatchPhase.ABANDONED);
                m.setResultSummary("Match abandoned: " + req.reason());
            }
        }
        m.setCompletedAt(Instant.now());
        m.setUpdatedAt(Instant.now());
        return matches.save(m);
    }

    /* =============================================================
       SUPER OVER — tie-break flow
       =============================================================

       Triggered after admin marks the match as a tie and confirms they want
       a super over. We reopen the match (status -> LIVE) and append two new
       innings:

         - inningsNumber = N+1, N+2 where N is the current count
         - superOver = true
         - wicketLimit = 2 (innings ends after 2 wickets)
         - oversLimitOverride = 1 (one over per side)

       ICC rules enforced:
         - Each team nominates exactly 3 batters + 1 bowler up front
         - A batter dismissed in a prior super over (same team) is ineligible
         - The bowler who bowled a prior super over (same team) is ineligible
         - The team that bowled second in the previous (super) over bats
           first in the next super over. For the very first super over,
           that's the team that batted SECOND in the regulation match.
       ============================================================= */
    public Match startSuperOver(String matchId, MatchDtos.StartSuperOverRequest req) {
        Match m = mustFind(matchId);
        if (m.getStatus() != Match.MatchPhase.COMPLETED) {
            throw ApiException.badRequest("Super Over can only follow a completed (tied) match");
        }
        if (m.getWinnerTeamId() != null) {
            throw ApiException.badRequest("Match has a winner — super over not applicable");
        }
        if (m.getInnings() == null || m.getInnings().size() < 2) {
            throw ApiException.badRequest("Need two completed innings before a super over");
        }

        // Validate nominations
        validateNominations(m, req.teamA());
        validateNominations(m, req.teamB());

        // Determine who bats first in this super over.
        // For the FIRST super over: team that batted SECOND in the regulation
        // match bats first. We figure out from the latest non-super-over innings.
        // For SUBSEQUENT super overs: team that bowled in the previous super
        // over bats first (== team that batted SECOND in the previous SO pair).
        Innings lastInn = m.getInnings().get(m.getInnings().size() - 1);
        String battingFirstId = lastInn.getBowlingTeamId();   // i.e., the team that bowled in the last innings
        String bowlingFirstId = lastInn.getBattingTeamId();

        MatchDtos.SuperOverNominateRequest battingFirstNom =
                req.teamA().teamId().equals(battingFirstId) ? req.teamA() : req.teamB();
        MatchDtos.SuperOverNominateRequest bowlingFirstNom =
                req.teamA().teamId().equals(bowlingFirstId) ? req.teamA() : req.teamB();

        Match.TeamSnapshot battingFirstSide = sideById(m, battingFirstId);
        Match.TeamSnapshot bowlingFirstSide = sideById(m, bowlingFirstId);

        int baseNumber = m.getInnings().size();
        Innings so1 = buildSuperOverInnings(baseNumber + 1, battingFirstSide, bowlingFirstSide, battingFirstNom);
        Innings so2 = buildSuperOverInnings(baseNumber + 2, bowlingFirstSide, battingFirstSide, bowlingFirstNom);

        // Tie-state: bowler for innings 1 of the super over is pre-set; we
        // also create the over-1 container so admin can start scoring
        // immediately without a separate "set bowler" call.
        primeSuperOverBowler(so1, battingFirstNom.bowlerId(), bowlingFirstSide);

        m.getInnings().add(so1);
        m.getInnings().add(so2);
        m.setCurrentInningsIdx(m.getInnings().size() - 2);    // first SO innings
        m.setStatus(Match.MatchPhase.LIVE);
        m.setSuperOverActive(true);
        m.setCompletedAt(null);
        m.setResultSummary("Super Over in progress");
        m.setWinnerTeamId(null);
        m.setUpdatedAt(Instant.now());
        return matches.save(m);
    }

    private void validateNominations(Match m, MatchDtos.SuperOverNominateRequest n) {
        if (n.batterIds() == null || n.batterIds().size() != 3)
            throw ApiException.badRequest("Each team must nominate exactly 3 batters");
        if (n.bowlerId() == null || n.bowlerId().isBlank())
            throw ApiException.badRequest("Each team must nominate a bowler");

        Match.TeamSnapshot side = sideById(m, n.teamId());
        // Every nominated player must be in the playing XI (the same XI for
        // the whole match — ICC doesn't allow substitutions outside concussion).
        for (String pid : n.batterIds()) {
            if (!side.getPlayingXi().contains(pid))
                throw ApiException.badRequest("Nominated batter not in playing XI: " + pid);
        }
        if (!side.getPlayingXi().contains(n.bowlerId()))
            throw ApiException.badRequest("Nominated bowler not in playing XI: " + n.bowlerId());

        // ICC rule: a batter dismissed in any prior super over for the same
        // team is ineligible.
        java.util.List<String> alreadyOut = m.getSuperOverDismissed().get(n.teamId());
        if (alreadyOut != null) {
            for (String pid : n.batterIds()) {
                if (alreadyOut.contains(pid)) {
                    String name = side.getSquad().stream()
                            .filter(p -> p.getPlayerId().equals(pid))
                            .findFirst().map(p -> p.getName()).orElse(pid);
                    throw ApiException.badRequest(name + " was dismissed in a prior super over and cannot bat again");
                }
            }
        }
        // Bowlers who bowled a prior super over (same team) cannot bowl again.
        java.util.List<String> usedBowlers = m.getSuperOverBowlersUsed().get(n.teamId());
        if (usedBowlers != null && usedBowlers.contains(n.bowlerId())) {
            String name = side.getSquad().stream()
                    .filter(p -> p.getPlayerId().equals(n.bowlerId()))
                    .findFirst().map(p -> p.getName()).orElse(n.bowlerId());
            throw ApiException.badRequest(name + " bowled a prior super over and cannot bowl again");
        }
    }

    private static Innings buildSuperOverInnings(int n, Match.TeamSnapshot batting, Match.TeamSnapshot bowling,
                                                 MatchDtos.SuperOverNominateRequest nom) {
        // Only the 3 nominated batters appear in the innings — none of the
        // other XI batters can come in.
        List<Innings.BatterCard> batters = new ArrayList<>();
        for (String pid : nom.batterIds()) {
            String name = batting.getSquad().stream()
                    .filter(p -> p.getPlayerId().equals(pid))
                    .findFirst().map(p -> p.getName())
                    .orElse(pid);
            batters.add(Innings.BatterCard.builder()
                    .playerId(pid).playerName(name)
                    .runs(0).ballsFaced(0).fours(0).sixes(0)
                    .out(false)
                    .build());
        }
        return Innings.builder()
                .inningsNumber(n)
                .battingTeamId(batting.getTeamId())
                .battingTeamName(batting.getName())
                .bowlingTeamId(bowling.getTeamId())
                .bowlingTeamName(bowling.getName())
                .batters(batters)
                .bowlers(new ArrayList<>())
                .overs(new ArrayList<>())
                .extras(new Innings.Extras())
                .fallOfWickets(new ArrayList<>())
                .strikerIdx(0)
                .nonStrikerIdx(1)
                .superOver(true)
                .wicketLimit(2)
                .oversLimitOverride(1)
                .nominatedBatterIds(new ArrayList<>(nom.batterIds()))
                .nominatedBowlerId(nom.bowlerId())
                .build();
    }

    /**
     * Pre-fill the first super-over innings with the chosen bowler so the
     * very first ball can be recorded immediately, without an extra "set
     * bowler" round-trip. We create the over-1 container and a bowler card.
     */
    private void primeSuperOverBowler(Innings inn, String bowlerId, Match.TeamSnapshot bowlingSide) {
        String bowlerName = bowlingSide.getSquad().stream()
                .filter(p -> p.getPlayerId().equals(bowlerId))
                .findFirst().map(p -> p.getName()).orElse(bowlerId);
        inn.setCurrentBowlerId(bowlerId);
        inn.getBowlers().add(Innings.BowlerCard.builder()
                .playerId(bowlerId).playerName(bowlerName).build());
        com.scorecard.model.Over over = Over.builder()
                .overNumber(1)
                .bowlerId(bowlerId).bowlerName(bowlerName)
                .balls(new ArrayList<>())
                .build();
        inn.getOvers().add(over);
    }

    public Match postAnnouncement(String matchId, MatchDtos.AnnouncementRequest req) {
        Match m = mustFind(matchId);
        m.getAnnouncements().add(Match.Announcement.builder()
                .message(req.message())
                .postedAt(Instant.now())
                .build());
        m.setUpdatedAt(Instant.now());
        return matches.save(m);
    }

    public Match setTargetOverride(String matchId, MatchDtos.TargetOverrideRequest req) {
        Match m = mustFind(matchId);
        m.setTargetOverride(req.target());
        m.setUpdatedAt(Instant.now());
        return matches.save(m);
    }

    /**
     * Used by the scheduler — true if we're past the second innings' final
     * ball window and the match still hasn't been declared complete by the
     * scoring engine. We deliberately do NOT auto-complete on innings 1:
     * the gap between innings is real, not a stuck game.
     */
    public boolean shouldAutoComplete(Match m) {
        if (m.getStatus() != Match.MatchPhase.LIVE) return false;
        if (m.getLastBallAt() == null) return false;
        // Only fire when innings 2 is in progress or finished.
        if (m.getInnings() == null || m.getInnings().size() < 2) return false;
        // The current innings pointer must be on innings 2 (idx 1+).
        if (m.getCurrentInningsIdx() < 1) return false;
        return System.currentTimeMillis() - m.getLastBallAt().toEpochMilli() >= autoCompleteAfterMs;
    }

    public long autoCompleteAfterMs() { return autoCompleteAfterMs; }

    /* ---------- Internals ---------- */

    Match mustFind(String id) {
        return matches.findById(id).orElseThrow(() -> ApiException.notFound("Match not found"));
    }

    static Match.TeamSnapshot sideById(Match m, String teamId) {
        if (teamId.equals(m.getTeamA().getTeamId())) return m.getTeamA();
        if (teamId.equals(m.getTeamB().getTeamId())) return m.getTeamB();
        throw ApiException.badRequest("Team not part of this match");
    }

    /**
     * Build a fresh innings with empty batter/bowler cards for the playing XI.
     * The first two batters take the crease; admin nominates the bowler with
     * the first ball-of-the-over.
     */
    static Innings buildInnings(int n, Match.TeamSnapshot batting, Match.TeamSnapshot bowling) {
        List<Innings.BatterCard> batters = new ArrayList<>();
        for (String pid : batting.getPlayingXi()) {
            String name = batting.getSquad().stream()
                    .filter(p -> p.getPlayerId().equals(pid))
                    .findFirst().map(p -> p.getName())
                    .orElse(pid);
            batters.add(Innings.BatterCard.builder()
                    .playerId(pid).playerName(name)
                    .runs(0).ballsFaced(0).fours(0).sixes(0)
                    .out(false)
                    .build());
        }
        // First two go to the crease.
        return Innings.builder()
                .inningsNumber(n)
                .battingTeamId(batting.getTeamId())
                .battingTeamName(batting.getName())
                .bowlingTeamId(bowling.getTeamId())
                .bowlingTeamName(bowling.getName())
                .batters(batters)
                .bowlers(new ArrayList<>())
                .overs(new ArrayList<>())
                .extras(new Innings.Extras())
                .fallOfWickets(new ArrayList<>())
                .strikerIdx(0)
                .nonStrikerIdx(1)
                .build();
    }
}
