package com.scorecard.service;

import com.scorecard.dto.MatchDtos;
import com.scorecard.exception.ApiException;
import com.scorecard.model.*;
import com.scorecard.repository.MatchRepository;
import com.scorecard.repository.SquadRepository;
import com.scorecard.repository.TeamRepository;
import com.scorecard.repository.TournamentRepository;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * Matches in phases 1 (UPCOMING) and 2 (TOSS). Phase 3 (LIVE ball-by-ball)
 * lives in {@link LiveScoringService}, phase 4 (COMPLETED) lives in
 * {@link MatchLifecycleService}.
 */
@Service
public class MatchService {

    private final MatchRepository matches;
    private final TeamRepository teams;
    private final SquadRepository squads;
    private final TournamentRepository tournaments;
    private final CatalogService catalog;

    public MatchService(MatchRepository matches, TeamRepository teams,
                        SquadRepository squads, TournamentRepository tournaments,
                        CatalogService catalog) {
        this.matches = matches;
        this.teams = teams;
        this.squads = squads;
        this.tournaments = tournaments;
        this.catalog = catalog;
    }

    /* ---------- Phase 1: UPCOMING ---------- */

    public Match create(MatchDtos.CreateMatchRequest req) {
        Team a = teams.findById(req.teamAId()).orElseThrow(() -> ApiException.notFound("Team A not found"));
        Team b = teams.findById(req.teamBId()).orElseThrow(() -> ApiException.notFound("Team B not found"));
        if (a.getId().equals(b.getId())) throw ApiException.badRequest("Two teams must differ");

        // Validate both teams have a squad of >= 11 before snapshotting.
        Squad squadA = squads.findByTeamId(a.getId()).orElseThrow(() -> ApiException.badRequest("Team A has no squad"));
        Squad squadB = squads.findByTeamId(b.getId()).orElseThrow(() -> ApiException.badRequest("Team B has no squad"));
        if (squadA.getPlayers().size() < 11) throw ApiException.badRequest("Team A squad has fewer than 11 players");
        if (squadB.getPlayers().size() < 11) throw ApiException.badRequest("Team B squad has fewer than 11 players");

        Tournament t = req.tournamentId() != null ? tournaments.findById(req.tournamentId()).orElse(null) : null;

        Instant now = Instant.now();
        Match m = Match.builder()
                .tournamentId(t != null ? t.getId() : null)
                .tournamentName(t != null ? t.getName() : null)
                .format(req.format())
                .oversPerInnings(req.oversPerInnings())
                .teamA(snapshot(a))
                .teamB(snapshot(b))
                .venue(req.venue())
                .startsAt(Instant.parse(req.startsAt()))
                .status(Match.MatchPhase.UPCOMING)
                .announcements(new ArrayList<>())
                .innings(new ArrayList<>())
                .createdAt(now).updatedAt(now)
                .build();
        return matches.save(m);
    }

    public Match update(String matchId, MatchDtos.UpdateMatchRequest req) {
        Match m = mustFind(matchId);
        if (m.getStatus() != Match.MatchPhase.UPCOMING) {
            throw ApiException.badRequest("Only UPCOMING matches can be edited");
        }
        if (req.venue() != null) m.setVenue(req.venue());
        if (req.startsAt() != null) m.setStartsAt(Instant.parse(req.startsAt()));
        if (req.tournamentId() != null) {
            Tournament t = tournaments.findById(req.tournamentId()).orElseThrow(() -> ApiException.notFound("Tournament not found"));
            m.setTournamentId(t.getId());
            m.setTournamentName(t.getName());
        }
        m.setUpdatedAt(Instant.now());
        return matches.save(m);
    }

    public void delete(String matchId) {
        Match m = mustFind(matchId);
        if (m.getStatus() != Match.MatchPhase.UPCOMING) {
            throw ApiException.badRequest("Only UPCOMING matches can be deleted");
        }
        matches.deleteById(matchId);
    }

    /* ---------- Phase 2: TOSS ---------- */

    public Match recordToss(String matchId, MatchDtos.TossRequest req) {
        Match m = mustFind(matchId);
        if (m.getStatus() != Match.MatchPhase.UPCOMING && m.getStatus() != Match.MatchPhase.TOSS) {
            throw ApiException.badRequest("Toss can only be recorded before the match starts");
        }
        if (!req.winnerTeamId().equals(m.getTeamA().getTeamId())
                && !req.winnerTeamId().equals(m.getTeamB().getTeamId())) {
            throw ApiException.badRequest("Toss winner must be one of the two teams");
        }
        m.setToss(Match.TossInfo.builder()
                .winnerTeamId(req.winnerTeamId())
                .decision(req.decision())
                .tossAt(Instant.now())
                .build());
        m.setStatus(Match.MatchPhase.TOSS);
        m.setUpdatedAt(Instant.now());
        return matches.save(m);
    }

    /**
     * Filters the available squad down to the 11 playing today. Both teams
     * must lock in their XI before the match can transition to LIVE.
     */
    public Match setPlayingXi(String matchId, MatchDtos.PlayingXiRequest req) {
        Match m = mustFind(matchId);
        if (m.getStatus() != Match.MatchPhase.TOSS) {
            throw ApiException.badRequest("Playing XI can only be locked during the TOSS phase");
        }
        if (req.playerIds().size() != 11) throw ApiException.badRequest("Playing XI must have exactly 11 players");

        Match.TeamSnapshot side;
        if (req.teamId().equals(m.getTeamA().getTeamId())) side = m.getTeamA();
        else if (req.teamId().equals(m.getTeamB().getTeamId())) side = m.getTeamB();
        else throw ApiException.badRequest("Team not part of this match");

        // Every chosen id must exist in this team's snapshotted squad.
        var available = side.getSquad().stream().map(Squad.Player::getPlayerId).toList();
        for (String pid : req.playerIds()) {
            if (!available.contains(pid)) throw ApiException.badRequest("Player " + pid + " not in squad");
        }
        side.setPlayingXi(req.playerIds());
        m.setUpdatedAt(Instant.now());
        return matches.save(m);
    }

    /* ---------- Read helpers ---------- */

    public List<Match> listAll() { return matches.findAllByOrderByStartsAtDesc(); }

    public List<Match> listByStatus(Match.MatchPhase phase) { return matches.findByStatus(phase); }

    public Match get(String id) { return mustFind(id); }

    Match mustFind(String id) {
        return matches.findById(id).orElseThrow(() -> ApiException.notFound("Match not found"));
    }

    /* ---------- Internals ---------- */

    /**
     * Build a frozen snapshot of a team + its current squad (resolved against
     * the Player collection at snapshot time). The Match document then owns
     * its own immutable copy — later edits to the squad or to global Player
     * records do not retroactively change this match.
     */
    private Match.TeamSnapshot snapshot(Team t) {
        return Match.TeamSnapshot.builder()
                .teamId(t.getId())
                .name(t.getName())
                .shortName(t.getShortName())
                .logoUrl(t.getLogoUrl())
                .squad(catalog.snapshotSquadForMatch(t.getId()))
                .playingXi(new ArrayList<>())
                .build();
    }
}
