package com.fantasy.cricket.controller;

import com.fantasy.cricket.model.Match;
import com.fantasy.cricket.service.MatchService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/matches")
public class MatchController {

    private final MatchService matchService;

    public MatchController(MatchService matchService) {
        this.matchService = matchService;
    }

    /** Home page listing — all upcoming/live/completed matches. */
    @GetMapping
    public ResponseEntity<List<Match>> list() {
        return ResponseEntity.ok(matchService.listVisible());
    }

    @GetMapping("/{id}")
    public ResponseEntity<Match> get(@PathVariable String id) {
        return ResponseEntity.ok(matchService.getById(id));
    }
}
