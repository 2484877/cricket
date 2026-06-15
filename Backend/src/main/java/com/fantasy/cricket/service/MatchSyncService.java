package com.fantasy.cricket.service;

import com.fantasy.cricket.dto.MatchDtos;
import com.fantasy.cricket.model.Match;
import com.fantasy.cricket.repository.MatchRepository;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * Pulls matches from the scorecard service and upserts them into the
 * fantasy database. Runs on a schedule (see PhaseScheduler) and also
 * on-demand from the admin "Import matches" button.
 *
 * Mapping summary:
 *   external Match.id         -> fantasy Match.externalId
 *   teamA.squad + playingXi   -> fantasy SquadPlayer entries with teamSide="A"
 *   teamB.squad + playingXi   -> fantasy SquadPlayer entries with teamSide="B"
 *   status                    -> MatchStatus (UPCOMING/TOSS->UPCOMING, LIVE,
 *                                COMPLETED, ABANDONED->CANCELLED)
 */
@Service
public class MatchSyncService {

    private static final Logger log = LoggerFactory.getLogger(MatchSyncService.class);

    private final ScoreApiClient scoreApi;
    private final MatchRepository matches;

    public MatchSyncService(ScoreApiClient scoreApi, MatchRepository matches) {
        this.scoreApi = scoreApi;
        this.matches = matches;
    }

    /**
     * Pull every match from the scorecard service, then upsert each into
     * the fantasy database. Called on a schedule and from the admin
     * "Import matches" button.
     */
    public MatchDtos.SyncResult syncAll() {
        List<JsonNode> list = scoreApi.listMatches();
        int created = 0, updated = 0;
        for (JsonNode node : list) {
            String externalId = textOrNull(node, "id");
            if (externalId == null) continue;
            boolean wasNew = matches.findByExternalId(externalId).isEmpty();
            upsertFromJson(externalId, node);
            if (wasNew) created++; else updated++;
        }
        log.info("Sync: fetched={}, created={}, updated={}", list.size(), created, updated);
        return new MatchDtos.SyncResult(list.size(), created, updated, Instant.now());
    }

    /**
     * Re-fetch a single match's full document and update the local copy.
     * The PhaseScheduler calls this on a tight loop while a match is LIVE
     * so the squad / status / players stay fresh.
     */
    public Match syncOne(String externalId) {
        JsonNode node = scoreApi.getMatch(externalId);
        if (node == null) return null;
        return upsertFromJson(externalId, node);
    }

    /* ============================================================
       JSON -> Match
       ============================================================ */

    private Match upsertFromJson(String externalId, JsonNode node) {
        Match existing = matches.findByExternalId(externalId).orElse(null);
        Match.MatchBuilder b = existing != null
                ? existing.toBuilder()
                : Match.builder().externalId(externalId).createdAt(Instant.now());

        // ----- Headline fields -----
        JsonNode tA = node.path("teamA");
        JsonNode tB = node.path("teamB");
        String teamAName = textOrNull(tA, "name");
        String teamBName = textOrNull(tB, "name");
        String teamAShort = textOrNull(tA, "shortName");
        String teamBShort = textOrNull(tB, "shortName");

        b.teamAId(textOrNull(tA, "teamId"))
                .teamAName(teamAName)
                .teamAShortName(teamAShort)
                .teamBId(textOrNull(tB, "teamId"))
                .teamBName(teamBName)
                .teamBShortName(teamBShort)
                .venue(textOrNull(node, "venue"))
                .format(textOrNull(node, "format"))
                .tournamentName(textOrNull(node, "tournamentName"))
                .startsAt(parseInstant(textOrNull(node, "startsAt")))
                .status(mapStatus(textOrNull(node, "status")))
                .resultSummary(textOrNull(node, "resultSummary"))
                .winnerTeamId(textOrNull(node, "winnerTeamId"))
                .lastSyncedAt(Instant.now())
                .updatedAt(Instant.now());

        // Display name e.g. "MI vs CSK · IPL 2026"
        String tn = textOrNull(node, "tournamentName");
        String name = (teamAShort != null ? teamAShort : teamAName) + " vs " +
                (teamBShort != null ? teamBShort : teamBName);
        if (tn != null) name = name + " · " + tn;
        b.name(name);

        // ----- Squad: prefer playing XI if locked, else fall back to full
        // squad snapshot. Either way we record teamSide so the frontend can
        // enforce "min 4 from each side". -----
        List<Match.SquadPlayer> squad = new ArrayList<>();
        squad.addAll(extractSquadFor(tA, "A"));
        squad.addAll(extractSquadFor(tB, "B"));
        b.squad(squad);

        return matches.save(b.build());
    }

    /**
     * Pull a side's player pool from the score-API team snapshot. If the
     * playing XI has been locked we use exactly those 11; otherwise we
     * include the full squad so users can still browse upcoming matches
     * that don't have a finalized XI yet.
     */
    private static List<Match.SquadPlayer> extractSquadFor(JsonNode teamNode, String side) {
        List<Match.SquadPlayer> out = new ArrayList<>();
        if (teamNode == null || teamNode.isMissingNode()) return out;

        String teamId = textOrNull(teamNode, "teamId");
        String teamShortName = textOrNull(teamNode, "shortName");
        JsonNode squadNode = teamNode.path("squad");
        if (!squadNode.isArray() || squadNode.size() == 0) return out;

        // Limit to playing XI if it's set
        JsonNode xiNode = teamNode.path("playingXi");
        final java.util.Set<String> xi;
        if (xiNode.isArray() && xiNode.size() > 0) {
            java.util.Set<String> tmp = new java.util.HashSet<>();
            xiNode.forEach(n -> tmp.add(n.asText()));
            xi = tmp;
        } else {
            xi = null;
        }

        for (JsonNode p : squadNode) {
            String pid = textOrNull(p, "playerId");
            if (pid == null) continue;
            if (xi != null && !xi.contains(pid)) continue;       // not in playing XI
            out.add(Match.SquadPlayer.builder()
                    .playerId(pid)
                    .name(textOrNull(p, "name"))
                    .role(textOrNull(p, "role"))
                    .teamSide(side)
                    .teamId(teamId)
                    .teamShortName(teamShortName)
                    .build());
        }
        return out;
    }

    private static Match.MatchStatus mapStatus(String s) {
        if (s == null) return Match.MatchStatus.UPCOMING;
        return switch (s) {
            case "LIVE" -> Match.MatchStatus.LIVE;
            case "COMPLETED" -> Match.MatchStatus.COMPLETED;
            case "ABANDONED" -> Match.MatchStatus.CANCELLED;
            // TOSS still counts as upcoming for the fantasy side — teams
            // haven't been locked yet, lineup may change.
            default -> Match.MatchStatus.UPCOMING;
        };
    }

    private static String textOrNull(JsonNode node, String field) {
        if (node == null) return null;
        JsonNode v = node.get(field);
        if (v == null || v.isNull()) return null;
        String s = v.asText();
        return s.isBlank() ? null : s;
    }

    private static Instant parseInstant(String s) {
        if (s == null) return null;
        try { return Instant.parse(s); } catch (Exception e) { return null; }
    }
}