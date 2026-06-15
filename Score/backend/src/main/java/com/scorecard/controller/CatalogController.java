package com.scorecard.controller;

import com.scorecard.dto.CatalogDtos;
import com.scorecard.model.Player;
import com.scorecard.model.Team;
import com.scorecard.model.Tournament;
import com.scorecard.service.CatalogService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/admin")
public class CatalogController {

    private final CatalogService catalog;

    public CatalogController(CatalogService catalog) { this.catalog = catalog; }

    /* ----- Players (global, top-level resource) ----- */

    @GetMapping("/players")
    public ResponseEntity<List<Player>> listPlayers(@RequestParam(required = false) String q) {
        return ResponseEntity.ok(catalog.listPlayers(q));
    }

    @PostMapping("/players")
    public ResponseEntity<Player> createPlayer(@Valid @RequestBody CatalogDtos.PlayerRequest req) {
        return ResponseEntity.ok(catalog.createPlayer(req));
    }

    @PutMapping("/players/{id}")
    public ResponseEntity<Player> updatePlayer(@PathVariable String id,
                                               @Valid @RequestBody CatalogDtos.PlayerRequest req) {
        return ResponseEntity.ok(catalog.updatePlayer(id, req));
    }

    @DeleteMapping("/players/{id}")
    public ResponseEntity<Map<String, String>> deletePlayer(@PathVariable String id) {
        catalog.deletePlayer(id);
        return ResponseEntity.ok(Map.of("status", "deleted"));
    }

    /* ----- Teams ----- */

    @GetMapping("/teams")
    public ResponseEntity<List<Team>> listTeams() { return ResponseEntity.ok(catalog.listTeams()); }

    @PostMapping("/teams")
    public ResponseEntity<Team> createTeam(@Valid @RequestBody CatalogDtos.TeamRequest req) {
        return ResponseEntity.ok(catalog.createTeam(req));
    }

    @PutMapping("/teams/{id}")
    public ResponseEntity<Team> updateTeam(@PathVariable String id, @Valid @RequestBody CatalogDtos.TeamRequest req) {
        return ResponseEntity.ok(catalog.updateTeam(id, req));
    }

    @DeleteMapping("/teams/{id}")
    public ResponseEntity<Map<String, String>> deleteTeam(@PathVariable String id) {
        catalog.deleteTeam(id);
        return ResponseEntity.ok(Map.of("status", "deleted"));
    }

    /* ----- Squads ----- */

    @GetMapping("/squads/{teamId}")
    public ResponseEntity<CatalogDtos.SquadResolved> getSquad(@PathVariable String teamId) {
        return ResponseEntity.ok(catalog.getSquad(teamId));
    }

    @PostMapping("/squads")
    public ResponseEntity<CatalogDtos.SquadResolved> upsertSquad(@Valid @RequestBody CatalogDtos.SquadRequest req) {
        return ResponseEntity.ok(catalog.upsertSquad(req));
    }

    /* ----- Tournaments ----- */

    @GetMapping("/tournaments")
    public ResponseEntity<List<Tournament>> listTournaments() {
        return ResponseEntity.ok(catalog.listTournaments());
    }

    @PostMapping("/tournaments")
    public ResponseEntity<Tournament> createTournament(@Valid @RequestBody CatalogDtos.TournamentRequest req) {
        return ResponseEntity.ok(catalog.createTournament(req));
    }
}
