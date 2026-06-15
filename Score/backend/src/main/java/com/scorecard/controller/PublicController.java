package com.scorecard.controller;

import com.scorecard.model.Match;
import com.scorecard.service.MatchService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Public read API — what the fantasy backend and any other consumer call.
 * Mirrors what an external scorecard provider would offer.
 */
@RestController
@RequestMapping("/public")
public class PublicController {

    private final MatchService matchService;

    public PublicController(MatchService matchService) { this.matchService = matchService; }

    @GetMapping("/health")
    public ResponseEntity<Map<String, Object>> health() {
        return ResponseEntity.ok(Map.of("status", "ok", "time", Instant.now().toString()));
    }

    @GetMapping("/matches")
    public ResponseEntity<List<Match>> matches(@RequestParam(required = false) Match.MatchPhase status) {
        return ResponseEntity.ok(status != null ? matchService.listByStatus(status) : matchService.listAll());
    }

    @GetMapping("/matches/{id}")
    public ResponseEntity<Match> match(@PathVariable String id) {
        return ResponseEntity.ok(matchService.get(id));
    }
}
