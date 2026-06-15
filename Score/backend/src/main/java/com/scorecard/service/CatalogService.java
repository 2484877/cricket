package com.scorecard.service;

import com.scorecard.dto.CatalogDtos;
import com.scorecard.exception.ApiException;
import com.scorecard.model.Player;
import com.scorecard.model.Squad;
import com.scorecard.model.Team;
import com.scorecard.model.Tournament;
import com.scorecard.repository.PlayerRepository;
import com.scorecard.repository.SquadRepository;
import com.scorecard.repository.TeamRepository;
import com.scorecard.repository.TournamentRepository;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * CRUD over reference data: players, teams, squads, tournaments.
 *
 * Players are global. A squad references players by id, plus per-team flags
 * (captain/wicket-keeper on this team only). Reads of a squad join the two
 * collections so the frontend gets a fully resolved view in one call.
 */
@Service
public class CatalogService {

    private final TeamRepository teams;
    private final SquadRepository squads;
    private final TournamentRepository tournaments;
    private final PlayerRepository players;

    public CatalogService(TeamRepository teams,
                          SquadRepository squads,
                          TournamentRepository tournaments,
                          PlayerRepository players) {
        this.teams = teams;
        this.squads = squads;
        this.tournaments = tournaments;
        this.players = players;
    }

    /* ============================================================
       Players (global)
       ============================================================ */

    public Player createPlayer(CatalogDtos.PlayerRequest req) {
        Instant now = Instant.now();
        Player p = Player.builder()
                .name(req.name().trim())
                .role(req.role())
                .photoUrl(req.photoUrl())
                .battingStyle(req.battingStyle())
                .bowlingStyle(req.bowlingStyle())
                .createdAt(now).updatedAt(now)
                .build();
        return players.save(p);
    }

    public Player updatePlayer(String id, CatalogDtos.PlayerRequest req) {
        Player p = players.findById(id).orElseThrow(() -> ApiException.notFound("Player not found"));
        p.setName(req.name().trim());
        p.setRole(req.role());
        p.setPhotoUrl(req.photoUrl());
        p.setBattingStyle(req.battingStyle());
        p.setBowlingStyle(req.bowlingStyle());
        p.setUpdatedAt(Instant.now());
        return players.save(p);
    }

    public void deletePlayer(String id) {
        // Note: we don't cascade into squads — a player ref pointing at a
        // deleted player simply won't resolve and will show as "(unknown)"
        // in the squad list. The admin can clean it up by reopening the
        // squad editor and removing the orphaned row.
        players.deleteById(id);
    }

    /**
     * List or search players. If {@code q} is null/blank we return all
     * (sorted by name), otherwise a case-insensitive name-contains search.
     */
    public List<Player> listPlayers(String q) {
        if (q == null || q.isBlank()) return players.findAllByOrderByNameAsc();
        return players.findByNameContainingIgnoreCaseOrderByNameAsc(q.trim());
    }

    public Player getPlayer(String id) {
        return players.findById(id).orElseThrow(() -> ApiException.notFound("Player not found"));
    }

    /* ============================================================
       Teams
       ============================================================ */

    public Team createTeam(CatalogDtos.TeamRequest req) {
        if (teams.findByNameIgnoreCase(req.name()).isPresent()) {
            throw ApiException.conflict("Team name already exists");
        }
        Instant now = Instant.now();
        Team t = Team.builder()
                .name(req.name()).shortName(req.shortName())
                .country(req.country()).logoUrl(req.logoUrl())
                .createdAt(now).updatedAt(now)
                .build();
        return teams.save(t);
    }

    public Team updateTeam(String id, CatalogDtos.TeamRequest req) {
        Team t = teams.findById(id).orElseThrow(() -> ApiException.notFound("Team not found"));
        t.setName(req.name());
        t.setShortName(req.shortName());
        t.setCountry(req.country());
        t.setLogoUrl(req.logoUrl());
        t.setUpdatedAt(Instant.now());
        return teams.save(t);
    }

    public void deleteTeam(String id) {
        teams.deleteById(id);
        squads.findByTeamId(id).ifPresent(squads::delete);
    }

    public List<Team> listTeams() { return teams.findAll(); }

    public Team getTeam(String id) {
        return teams.findById(id).orElseThrow(() -> ApiException.notFound("Team not found"));
    }

    /* ============================================================
       Squads
       ============================================================ */

    /**
     * Upsert squad for a team. Validates every referenced playerId exists,
     * and that at most one player is marked captain.
     */
    public CatalogDtos.SquadResolved upsertSquad(CatalogDtos.SquadRequest req) {
        Team team = teams.findById(req.teamId())
                .orElseThrow(() -> ApiException.notFound("Team not found"));

        long captains = req.players().stream().filter(CatalogDtos.SquadEntryRequest::captain).count();
        if (captains > 1) throw ApiException.badRequest("Only one captain allowed per squad");

        // Validate each player id resolves.
        for (CatalogDtos.SquadEntryRequest e : req.players()) {
            if (!players.existsById(e.playerId())) {
                throw ApiException.badRequest("Unknown player id: " + e.playerId());
            }
        }

        Squad squad = squads.findByTeamId(team.getId()).orElseGet(() ->
                Squad.builder().teamId(team.getId()).players(new ArrayList<>()).build());
        squad.setPlayers(req.players().stream()
                .map(e -> Squad.PlayerRef.builder()
                        .playerId(e.playerId())
                        .captain(e.captain())
                        .wicketKeeper(e.wicketKeeper())
                        .build())
                .collect(Collectors.toList()));
        squad.setUpdatedAt(Instant.now());
        squads.save(squad);
        return resolve(team.getId(), squad);
    }

    /** Read squad joined with player data so the frontend gets a complete view. */
    public CatalogDtos.SquadResolved getSquad(String teamId) {
        Squad s = squads.findByTeamId(teamId).orElseGet(() ->
                Squad.builder().teamId(teamId).players(new ArrayList<>()).build());
        return resolve(teamId, s);
    }

    private CatalogDtos.SquadResolved resolve(String teamId, Squad s) {
        // Fetch all referenced players in one round-trip.
        List<String> ids = s.getPlayers().stream().map(Squad.PlayerRef::getPlayerId).toList();
        Map<String, Player> byId = new HashMap<>();
        if (!ids.isEmpty()) players.findAllById(ids).forEach(p -> byId.put(p.getId(), p));

        List<CatalogDtos.ResolvedPlayer> resolved = new ArrayList<>();
        for (Squad.PlayerRef ref : s.getPlayers()) {
            Player p = byId.get(ref.getPlayerId());
            if (p == null) {
                // Orphaned ref (player was deleted). Keep it visible with a
                // placeholder name so the admin can spot and remove it.
                resolved.add(new CatalogDtos.ResolvedPlayer(
                        ref.getPlayerId(), "(deleted player)",
                        null, null, null, null,
                        ref.isCaptain(), ref.isWicketKeeper()));
                continue;
            }
            resolved.add(new CatalogDtos.ResolvedPlayer(
                    p.getId(), p.getName(), p.getRole(), p.getPhotoUrl(),
                    p.getBattingStyle(), p.getBowlingStyle(),
                    ref.isCaptain(), ref.isWicketKeeper()));
        }
        return new CatalogDtos.SquadResolved(teamId, resolved);
    }

    /**
     * Build the Match-time snapshot for a team. Resolves the squad against
     * the live Player records and FREEZES every name/role/style/photo into
     * a list of {@link Squad.Player} for embedding in the Match document.
     */
    public List<Squad.Player> snapshotSquadForMatch(String teamId) {
        Squad s = squads.findByTeamId(teamId)
                .orElseThrow(() -> ApiException.badRequest("Team has no squad"));
        List<String> ids = s.getPlayers().stream().map(Squad.PlayerRef::getPlayerId).toList();
        Map<String, Player> byId = new HashMap<>();
        players.findAllById(ids).forEach(p -> byId.put(p.getId(), p));

        List<Squad.Player> snapshot = new ArrayList<>();
        for (Squad.PlayerRef ref : s.getPlayers()) {
            Player p = byId.get(ref.getPlayerId());
            if (p == null) continue;   // skip orphaned refs at snapshot time
            snapshot.add(Squad.Player.builder()
                    .playerId(p.getId())
                    .name(p.getName())
                    .role(p.getRole())
                    .battingStyle(p.getBattingStyle())
                    .bowlingStyle(p.getBowlingStyle())
                    .captain(ref.isCaptain())
                    .wicketKeeper(ref.isWicketKeeper())
                    .photoUrl(p.getPhotoUrl())
                    .build());
        }
        return snapshot;
    }

    /* ============================================================
       Tournaments
       ============================================================ */

    public Tournament createTournament(CatalogDtos.TournamentRequest req) {
        Tournament t = Tournament.builder()
                .name(req.name()).shortName(req.shortName())
                .startDate(req.startDate() != null ? Instant.parse(req.startDate()) : null)
                .endDate(req.endDate() != null ? Instant.parse(req.endDate()) : null)
                .createdAt(Instant.now())
                .build();
        return tournaments.save(t);
    }

    public List<Tournament> listTournaments() { return tournaments.findAll(); }

    public Tournament getTournament(String id) {
        return tournaments.findById(id).orElseThrow(() -> ApiException.notFound("Tournament not found"));
    }
}
