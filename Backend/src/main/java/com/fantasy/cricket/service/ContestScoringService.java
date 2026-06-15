package com.fantasy.cricket.service;

import com.fantasy.cricket.model.Contest;
import com.fantasy.cricket.model.ContestEntry;
import com.fantasy.cricket.model.FantasyTeam;
import com.fantasy.cricket.model.Match;
import com.fantasy.cricket.model.Scorecard;
import com.fantasy.cricket.repository.ContestEntryRepository;
import com.fantasy.cricket.repository.ContestRepository;
import com.fantasy.cricket.repository.FantasyTeamRepository;
import com.fantasy.cricket.repository.MatchRepository;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.HashSet;

/**
 * Recomputes fantasy team and contest-entry points from the score-API
 * scorecard. Called by the scheduler after every poll.
 *
 * Full Dream11 points system implemented — see {@link FantasyPointsCalculator}
 * for all rules. Notable extra fields aggregated here vs the old version:
 *   - playedMatch (starting XI appearance = +4)
 *   - isOut + role (duck penalty)
 *   - maidens (bowling economy)
 *   - directRunOuts vs throwerCatcherRunOuts (12 vs 6 pts)
 *   - oversBowled in X.Y format for economy calculation
 *   - Super Over innings are EXCLUDED from points per Dream11 rules
 */
@Service
public class ContestScoringService {

    private static final Logger log = LoggerFactory.getLogger(ContestScoringService.class);

    private final MatchRepository matches;
    private final FantasyTeamRepository teams;
    private final ContestRepository contests;
    private final ContestEntryRepository entries;
    private final FantasyPointsCalculator calculator;
    private final ScoreApiClient scoreApi;

    public ContestScoringService(MatchRepository matches,
                                 FantasyTeamRepository teams,
                                 ContestRepository contests,
                                 ContestEntryRepository entries,
                                 FantasyPointsCalculator calculator,
                                 ScoreApiClient scoreApi) {
        this.matches   = matches;
        this.teams     = teams;
        this.contests  = contests;
        this.entries   = entries;
        this.calculator = calculator;
        this.scoreApi  = scoreApi;
    }

    public void recomputeForMatch(String matchId) {
        Match m = matches.findById(matchId).orElse(null);
        if (m == null || m.getExternalId() == null) return;

        JsonNode doc = scoreApi.getMatch(m.getExternalId());
        if (doc == null) return;

        // Determine format for the points table
        String fmt = doc.path("format").asText("T20").toUpperCase();
        FantasyPointsCalculator.Format format = mapFormat(fmt);

        Map<String, Scorecard.PlayerScore> agg = aggregatePlayerStats(doc);
        Map<String, Double> playerPts = new HashMap<>();
        for (Map.Entry<String, Scorecard.PlayerScore> e : agg.entrySet()) {
            playerPts.put(e.getKey(), calculator.pointsFor(e.getValue(), format));
        }

        // 1. Update each fantasy team's total points
        List<FantasyTeam> matchTeams = teams.findByMatchId(matchId);
        Map<String, Double> teamPointsById = new HashMap<>();
        for (FantasyTeam t : matchTeams) {
            double total = 0;
            for (String pid : t.getPlayerIds()) {
                double base = playerPts.getOrDefault(pid, 0.0);
                double mult = 1.0;
                if (pid.equals(t.getCaptainId()))          mult = 2.0;
                else if (pid.equals(t.getViceCaptainId())) mult = 1.5;
                total += base * mult;
            }
            t.setPoints(total);
            teamPointsById.put(t.getId(), total);
        }
        if (!matchTeams.isEmpty()) teams.saveAll(matchTeams);

        // 2. Propagate to contest entries
        for (Contest c : contests.findByMatchId(matchId)) {
            List<ContestEntry> ces = entries.findByContestId(c.getId());
            for (ContestEntry ce : ces) {
                Double pts = teamPointsById.get(ce.getTeamId());
                if (pts != null) ce.setPoints(pts);
            }
            if (!ces.isEmpty()) entries.saveAll(ces);
        }

        log.info("Recomputed scoring for matchId={} ({} teams, {} players with stats)",
                matchId, matchTeams.size(), agg.size());
    }

    /* =====================================================================
       JSON -> PlayerScore aggregation

       Dream11 rule: NO points from Super Over innings.
       Each innings has a "superOver": true/false field we check before
       processing.
       ===================================================================== */

    private static Map<String, Scorecard.PlayerScore> aggregatePlayerStats(JsonNode matchDoc) {
        Map<String, Scorecard.PlayerScore> out = new HashMap<>();

        // Build the set of players in the starting XI for appearance points
        Set<String> startingXi = new HashSet<>();
        for (String side : new String[]{"teamA", "teamB"}) {
            JsonNode xi = matchDoc.path(side).path("playingXi");
            if (xi.isArray()) xi.forEach(n -> startingXi.add(n.asText()));
        }

        JsonNode innArr = matchDoc.path("innings");
        if (!innArr.isArray()) return out;

        // Mark all XI players as having played (before iterating innings)
        startingXi.forEach(pid -> {
            Scorecard.PlayerScore ps = ensure(out, pid, null);
            ps.setPlayedMatch(true);
        });

        for (JsonNode inn : innArr) {
            // SKIP super-over innings — Dream11 rules say no points from super overs
            if (inn.path("superOver").asBoolean(false)) continue;

            // Batters
            JsonNode batters = inn.path("batters");
            if (batters.isArray()) {
                for (JsonNode b : batters) {
                    Scorecard.PlayerScore p = ensure(out, b.path("playerId").asText(null),
                            b.path("playerName").asText(null));
                    if (p == null) continue;
                    p.setRuns(p.getRuns()             + b.path("runs").asInt(0));
                    p.setBallsFaced(p.getBallsFaced() + b.path("ballsFaced").asInt(0));
                    p.setFours(p.getFours()           + b.path("fours").asInt(0));
                    p.setSixes(p.getSixes()           + b.path("sixes").asInt(0));
                    // Mark dismissed
                    if (!b.path("dismissal").isMissingNode() && !b.path("dismissal").isNull()) {
                        p.setOut(true);
                    }
                }
            }

            // Bowlers
            JsonNode bowlers = inn.path("bowlers");
            if (bowlers.isArray()) {
                for (JsonNode b : bowlers) {
                    Scorecard.PlayerScore p = ensure(out, b.path("playerId").asText(null),
                            b.path("playerName").asText(null));
                    if (p == null) continue;
                    p.setWicketsTaken(p.getWicketsTaken() + b.path("wickets").asInt(0));
                    p.setRunsConceded(p.getRunsConceded() + b.path("runsConceded").asInt(0));
                    p.setMaidens(p.getMaidens()           + b.path("maidens").asInt(0));

                    // overs bowled — stored as X.Y where Y is balls in partial over
                    double ob = parseOvers(b.path("oversBowled").asText("0"));
                    p.setOversBowled(p.getOversBowled() + ob);
                }
            }

            // Fielding credits from each batter's dismissal record
            if (batters.isArray()) {
                for (JsonNode b : batters) {
                    JsonNode dis = b.path("dismissal");
                    if (dis.isMissingNode() || dis.isNull()) continue;

                    String type = dis.path("type").asText("");
                    String fielderId = dis.path("fielderId").asText(null);
                    String fielderId2 = dis.path("fielderId2").asText(null); // thrower in run-out

                    if (fielderId == null || fielderId.isEmpty()) continue;

                    Scorecard.PlayerScore fp = ensure(out, fielderId, dis.path("fielderName").asText(null));
                    if (fp == null) continue;

                    switch (type) {
                        case "CAUGHT" -> fp.setCatches(fp.getCatches() + 1);
                        case "STUMPED" -> fp.setStumpings(fp.getStumpings() + 1);
                        case "RUN_OUT" -> {
                            // If there's a second fielder (fielderId2), fielderId is the
                            // thrower/catcher (+6) and fielderId2 is the direct run-out (+12).
                            if (fielderId2 != null && !fielderId2.isEmpty()) {
                                fp.setThrowerCatcherRunOuts(fp.getThrowerCatcherRunOuts() + 1);
                                Scorecard.PlayerScore fp2 = ensure(out, fielderId2,
                                        dis.path("fielderName2").asText(null));
                                if (fp2 != null) fp2.setDirectRunOuts(fp2.getDirectRunOuts() + 1);
                            } else {
                                // Single fielder = direct run-out
                                fp.setDirectRunOuts(fp.getDirectRunOuts() + 1);
                            }
                            fp.setRunOuts(fp.getRunOuts() + 1);
                        }
                        default -> { /* no fielding credit */ }
                    }
                }
            }
        }

        // Set role on each player from the match squad if available
        JsonNode teamA = matchDoc.path("teamA");
        JsonNode teamB = matchDoc.path("teamB");
        setRolesFromSquad(out, teamA.path("squad"));
        setRolesFromSquad(out, teamB.path("squad"));

        return out;
    }

    /** Pull role (BATSMAN etc.) from the squad node into each PlayerScore. */
    private static void setRolesFromSquad(Map<String, Scorecard.PlayerScore> out, JsonNode squad) {
        if (!squad.isArray()) return;
        for (JsonNode p : squad) {
            String pid  = p.path("playerId").asText(null);
            String role = p.path("role").asText(null);
            if (pid != null && role != null && out.containsKey(pid)) {
                out.get(pid).setRole(role);
            }
        }
    }

    /** Parse "3.4" as 3 full overs + 4 balls = 3 + 4/6 completed overs. */
    private static double parseOvers(String s) {
        if (s == null || s.isEmpty()) return 0;
        try {
            double v = Double.parseDouble(s);
            int full  = (int) v;
            int balls = (int) Math.round((v - full) * 10);
            return full + balls / 6.0;
        } catch (NumberFormatException e) { return 0; }
    }

    private static Scorecard.PlayerScore ensure(Map<String, Scorecard.PlayerScore> map,
                                                String playerId, String name) {
        if (playerId == null || playerId.isEmpty()) return null;
        return map.computeIfAbsent(playerId, k -> Scorecard.PlayerScore.builder()
                .playerId(playerId).name(name).build());
    }

    private static FantasyPointsCalculator.Format mapFormat(String fmt) {
        return switch (fmt) {
            case "ODI"       -> FantasyPointsCalculator.Format.ODI;
            case "TEST"      -> FantasyPointsCalculator.Format.TEST;
            case "T10"       -> FantasyPointsCalculator.Format.T10;
            default          -> FantasyPointsCalculator.Format.T20;
        };
    }
}