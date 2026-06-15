package com.fantasy.cricket.controller;

import com.fantasy.cricket.dto.TeamDtos;
import com.fantasy.cricket.model.FantasyTeam;
import com.fantasy.cricket.service.FantasyTeamService;
import com.fantasy.cricket.util.SecurityUtils;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/teams")
public class TeamController {

    private final FantasyTeamService teams;

    public TeamController(FantasyTeamService teams) {
        this.teams = teams;
    }

    @PostMapping
    public ResponseEntity<FantasyTeam> create(@Valid @RequestBody TeamDtos.CreateTeamRequest req) {
        return ResponseEntity.ok(teams.create(SecurityUtils.currentUserId(), req));
    }

    @PutMapping("/{id}")
    public ResponseEntity<FantasyTeam> update(@PathVariable String id,
                                              @Valid @RequestBody TeamDtos.UpdateTeamRequest req) {
        return ResponseEntity.ok(teams.update(SecurityUtils.currentUserId(), id, req));
    }

    @GetMapping("/{id}")
    public ResponseEntity<FantasyTeam> get(@PathVariable String id) {
        return ResponseEntity.ok(teams.getOwned(SecurityUtils.currentUserId(), id));
    }

    /** All teams the caller has built for a given match. */
    @GetMapping
    public ResponseEntity<List<FantasyTeam>> listForMatch(@RequestParam String matchId) {
        return ResponseEntity.ok(teams.listByUserAndMatch(SecurityUtils.currentUserId(), matchId));
    }
}
