package com.fantasy.cricket.controller;

import com.fantasy.cricket.dto.MatchDtos;
import com.fantasy.cricket.model.Match;
import com.fantasy.cricket.service.MatchService;
import com.fantasy.cricket.service.MatchSyncService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Admin-only match endpoints. Admin no longer CREATES matches — they're
 * pulled from the scorecard service. The endpoints here let admin:
 *
 *   - Trigger a manual sync (in case the scheduler is slow)
 *   - List all matches (incl. UPCOMING / LIVE / COMPLETED / CANCELLED)
 *   - View one match's full document
 *
 * Contests are created against synced matches via {@link AdminController}.
 */
@RestController
@RequestMapping("/admin/matches")
public class AdminMatchController {

    private final MatchService matches;
    private final MatchSyncService sync;

    public AdminMatchController(MatchService matches, MatchSyncService sync) {
        this.matches = matches;
        this.sync = sync;
    }

    /** Pull the latest match list from the scorecard service. */
    @PostMapping("/sync")
    public ResponseEntity<MatchDtos.SyncResult> sync() {
        return ResponseEntity.ok(sync.syncAll());
    }

    /** List everything, no filter. Admin UI typically groups by status itself. */
    @GetMapping
    public ResponseEntity<List<Match>> list() {
        return ResponseEntity.ok(matches.listAll());
    }

    @GetMapping("/{id}")
    public ResponseEntity<Match> get(@PathVariable String id) {
        return ResponseEntity.ok(matches.getById(id));
    }
}
