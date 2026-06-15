package com.fantasy.cricket.service;

import com.fantasy.cricket.dto.TeamDtos;
import com.fantasy.cricket.exception.ApiException;
import com.fantasy.cricket.model.FantasyTeam;
import com.fantasy.cricket.model.Match;
import com.fantasy.cricket.repository.FantasyTeamRepository;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
public class FantasyTeamService {

    private final FantasyTeamRepository teams;
    private final MatchService matchService;

    public FantasyTeamService(FantasyTeamRepository teams, MatchService matchService) {
        this.teams = teams;
        this.matchService = matchService;
    }

    public FantasyTeam create(String userId, TeamDtos.CreateTeamRequest req) {
        Match m = matchService.getById(req.matchId());
        requireBeforeStart(m);
        validateSquad(m, req.playerIds(), req.captainId(), req.viceCaptainId());

        FantasyTeam team = FantasyTeam.builder()
                .userId(userId)
                .matchId(req.matchId())
                .teamName(req.teamName())
                .playerIds(req.playerIds())
                .captainId(req.captainId())
                .viceCaptainId(req.viceCaptainId())
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
        return teams.save(team);
    }

    public FantasyTeam update(String userId, String teamId, TeamDtos.UpdateTeamRequest req) {
        FantasyTeam t = teams.findByIdAndUserId(teamId, userId)
                .orElseThrow(() -> ApiException.notFound("Team not found"));
        Match m = matchService.getById(t.getMatchId());
        requireBeforeStart(m);

        if (req.teamName() != null) t.setTeamName(req.teamName());
        if (req.playerIds() != null && req.captainId() != null && req.viceCaptainId() != null) {
            validateSquad(m, req.playerIds(), req.captainId(), req.viceCaptainId());
            t.setPlayerIds(req.playerIds());
            t.setCaptainId(req.captainId());
            t.setViceCaptainId(req.viceCaptainId());
        }
        t.setUpdatedAt(Instant.now());
        return teams.save(t);
    }

    public List<FantasyTeam> listByUserAndMatch(String userId, String matchId) {
        return teams.findByUserIdAndMatchId(userId, matchId);
    }

    public List<FantasyTeam> listByMatch(String matchId) {
        return teams.findByMatchId(matchId);
    }

    public FantasyTeam getOwned(String userId, String teamId) {
        return teams.findByIdAndUserId(teamId, userId)
                .orElseThrow(() -> ApiException.notFound("Team not found"));
    }

    private void requireBeforeStart(Match m) {
        if (m.getStartsAt() != null && Instant.now().isAfter(m.getStartsAt())) {
            throw ApiException.badRequest("Cannot create or edit team after match starts");
        }
        if (m.getStatus() != Match.MatchStatus.UPCOMING) {
            throw ApiException.badRequest("Match is not open for team selection");
        }
    }

    private void validateSquad(Match m, List<String> playerIds, String captainId, String viceCaptainId) {
        if (playerIds == null || playerIds.size() != 11) {
            throw ApiException.badRequest("Must pick exactly 11 players");
        }
        Set<String> unique = new HashSet<>(playerIds);
        if (unique.size() != 11) {
            throw ApiException.badRequest("Duplicate players in team");
        }
        if (m.getSquad() == null || m.getSquad().isEmpty()) {
            throw ApiException.badRequest("Match has no squad configured");
        }

        // Index the squad by playerId for O(1) lookups.
        java.util.Map<String, Match.SquadPlayer> byId = new java.util.HashMap<>();
        for (Match.SquadPlayer sp : m.getSquad()) byId.put(sp.getPlayerId(), sp);

        // Every picked player must be in the squad.
        for (String pid : playerIds) {
            if (!byId.containsKey(pid)) {
                throw ApiException.badRequest("Player " + pid + " is not in this match's squad");
            }
        }

        // ---- Fantasy selection constraints ----
        // (i)  Min 1 player from each role: BATSMAN, BOWLER, ALL_ROUNDER, WICKET_KEEPER
        // (ii) Min 4 players from each side (A / B)
        java.util.Map<String, Integer> roleCounts = new java.util.HashMap<>();
        int sideA = 0, sideB = 0;
        for (String pid : playerIds) {
            Match.SquadPlayer sp = byId.get(pid);
            String role = sp.getRole() != null ? sp.getRole() : "BATSMAN";
            roleCounts.merge(role, 1, Integer::sum);
            if ("A".equals(sp.getTeamSide())) sideA++;
            else if ("B".equals(sp.getTeamSide())) sideB++;
        }
        for (String required : new String[] {"BATSMAN", "BOWLER", "ALL_ROUNDER", "WICKET_KEEPER"}) {
            if (roleCounts.getOrDefault(required, 0) < 1) {
                throw ApiException.badRequest("Must pick at least one " + readableRole(required));
            }
        }
        if (sideA < 4) throw ApiException.badRequest("Must pick at least 4 from " + m.getTeamAShortName());
        if (sideB < 4) throw ApiException.badRequest("Must pick at least 4 from " + m.getTeamBShortName());

        if (!unique.contains(captainId)) throw ApiException.badRequest("Captain must be in team");
        if (!unique.contains(viceCaptainId)) throw ApiException.badRequest("Vice-captain must be in team");
        if (captainId.equals(viceCaptainId)) throw ApiException.badRequest("Captain and vice-captain must differ");
    }

    private static String readableRole(String role) {
        return switch (role) {
            case "BATSMAN" -> "batter";
            case "BOWLER" -> "bowler";
            case "ALL_ROUNDER" -> "all-rounder";
            case "WICKET_KEEPER" -> "wicket-keeper";
            default -> role.toLowerCase();
        };
    }
}
