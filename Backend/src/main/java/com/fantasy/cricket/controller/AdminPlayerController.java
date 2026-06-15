package com.fantasy.cricket.controller;

import com.fantasy.cricket.dto.AdminDtos;
import com.fantasy.cricket.exception.ApiException;
import com.fantasy.cricket.model.CricketPlayer;
import com.fantasy.cricket.repository.CricketPlayerRepository;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * CRUD over the master list of real cricket players. Admin uses this list
 * when configuring a match's squad.
 */
@RestController
@RequestMapping("/admin/players")
public class AdminPlayerController {

    private final CricketPlayerRepository players;

    public AdminPlayerController(CricketPlayerRepository players) {
        this.players = players;
    }

    @GetMapping
    public ResponseEntity<List<CricketPlayer>> list() {
        return ResponseEntity.ok(players.findAll());
    }

    @PostMapping
    public ResponseEntity<CricketPlayer> create(@Valid @RequestBody AdminDtos.CricketPlayerRequest req) {
        CricketPlayer p = CricketPlayer.builder()
                .name(req.name())
                .country(req.country())
                .role(req.role())
                .credits(req.credits())
                .active(req.active() == null ? true : req.active())
                .build();
        return ResponseEntity.ok(players.save(p));
    }

    @PutMapping("/{id}")
    public ResponseEntity<CricketPlayer> update(@PathVariable String id,
                                                @RequestBody AdminDtos.CricketPlayerRequest req) {
        CricketPlayer p = players.findById(id)
                .orElseThrow(() -> ApiException.notFound("Player not found"));
        if (req.name() != null)    p.setName(req.name());
        if (req.country() != null) p.setCountry(req.country());
        if (req.role() != null)    p.setRole(req.role());
        if (req.credits() > 0)     p.setCredits(req.credits());
        if (req.active() != null)  p.setActive(req.active());
        return ResponseEntity.ok(players.save(p));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, String>> delete(@PathVariable String id) {
        players.deleteById(id);
        return ResponseEntity.ok(Map.of("status", "deleted"));
    }
}
