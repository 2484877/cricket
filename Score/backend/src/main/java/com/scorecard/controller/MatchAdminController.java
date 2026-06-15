package com.scorecard.controller;

import com.scorecard.dto.MatchDtos;
import com.scorecard.model.Match;
import com.scorecard.service.LiveScoringService;
import com.scorecard.service.MatchLifecycleService;
import com.scorecard.service.MatchService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Every match operation the admin needs, grouped by phase in this file
 * so the contract is easy to scan:
 *   Phase 1 - create/update/delete/list/get
 *   Phase 2 - toss + playing XI
 *   Phase 3 - start, ball, undo, new batter, new bowler
 *   Phase 4 - abandon, announcements, target override
 */
@RestController
@RequestMapping("/admin/matches")
public class MatchAdminController {

    private final MatchService matchService;
    private final MatchLifecycleService lifecycle;
    private final LiveScoringService scoring;

    public MatchAdminController(MatchService matchService,
                                MatchLifecycleService lifecycle,
                                LiveScoringService scoring) {
        this.matchService = matchService;
        this.lifecycle = lifecycle;
        this.scoring = scoring;
    }

    /* ----- Phase 1: UPCOMING ----- */

    @PostMapping
    public ResponseEntity<Match> create(@Valid @RequestBody MatchDtos.CreateMatchRequest req) {
        return ResponseEntity.ok(matchService.create(req));
    }

    @PutMapping("/{id}")
    public ResponseEntity<Match> update(@PathVariable String id,
                                        @Valid @RequestBody MatchDtos.UpdateMatchRequest req) {
        return ResponseEntity.ok(matchService.update(id, req));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, String>> delete(@PathVariable String id) {
        matchService.delete(id);
        return ResponseEntity.ok(Map.of("status", "deleted"));
    }

    @GetMapping
    public ResponseEntity<List<Match>> list(@RequestParam(required = false) Match.MatchPhase status) {
        return ResponseEntity.ok(status != null ? matchService.listByStatus(status) : matchService.listAll());
    }

    @GetMapping("/{id}")
    public ResponseEntity<Match> get(@PathVariable String id) {
        return ResponseEntity.ok(matchService.get(id));
    }

    /* ----- Phase 2: TOSS ----- */

    @PostMapping("/{id}/toss")
    public ResponseEntity<Match> toss(@PathVariable String id, @Valid @RequestBody MatchDtos.TossRequest req) {
        return ResponseEntity.ok(matchService.recordToss(id, req));
    }

    @PostMapping("/{id}/playing-xi")
    public ResponseEntity<Match> playingXi(@PathVariable String id,
                                           @Valid @RequestBody MatchDtos.PlayingXiRequest req) {
        return ResponseEntity.ok(matchService.setPlayingXi(id, req));
    }

    /* ----- Phase 3: LIVE ----- */

    @PostMapping("/{id}/start")
    public ResponseEntity<Match> start(@PathVariable String id) {
        return ResponseEntity.ok(lifecycle.startMatch(id));
    }

    @PostMapping("/{id}/bowler")
    public ResponseEntity<Match> setBowler(@PathVariable String id,
                                           @Valid @RequestBody MatchDtos.NewBowlerRequest req) {
        return ResponseEntity.ok(scoring.setNewBowler(id, req));
    }

    /**
     * Replace the current bowler mid-over (injury). The outgoing bowler keeps
     * the balls they already bowled this over; the new bowler takes over
     * for the remaining legal deliveries.
     */
    @PostMapping("/{id}/bowler/change")
    public ResponseEntity<Match> changeBowler(@PathVariable String id,
                                              @Valid @RequestBody MatchDtos.ChangeCurrentBowlerRequest req) {
        return ResponseEntity.ok(scoring.changeCurrentBowler(id, req));
    }

    @PostMapping("/{id}/batter")
    public ResponseEntity<Match> setBatter(@PathVariable String id,
                                           @Valid @RequestBody MatchDtos.NewBatterRequest req) {
        return ResponseEntity.ok(scoring.setNewBatter(id, req));
    }

    /**
     * Switch a batter without dismissing them — for opening-lineup changes
     * (no ball bowled yet) or retired-hurt (reason required mid-innings).
     */
    @PostMapping("/{id}/batter/switch")
    public ResponseEntity<Match> switchBatter(@PathVariable String id,
                                              @Valid @RequestBody MatchDtos.SwitchBatterRequest req) {
        return ResponseEntity.ok(scoring.switchBatter(id, req));
    }

    @PostMapping("/{id}/ball")
    public ResponseEntity<Match> ball(@PathVariable String id,
                                      @Valid @RequestBody MatchDtos.BallEventRequest req) {
        return ResponseEntity.ok(scoring.recordBall(id, req));
    }

    @PostMapping("/{id}/undo")
    public ResponseEntity<Match> undo(@PathVariable String id) {
        return ResponseEntity.ok(scoring.undoLastBall(id));
    }

    /**
     * Adjust overs-per-innings mid-match (e.g. DLS rain cut). Future
     * innings boundaries will respect the new number.
     */
    @PostMapping("/{id}/overs")
    public ResponseEntity<Match> setOvers(@PathVariable String id,
                                          @Valid @RequestBody MatchDtos.OversPerInningsRequest req) {
        return ResponseEntity.ok(scoring.setOversPerInnings(id, req));
    }

    /* ----- Phase 4: COMPLETED / ABANDONED + Misc ----- */

    /**
     * Unified "end match" endpoint. Admin picks an outcome (completed-with-
     * winner, tie, draw, abandoned) plus the supporting info. The previous
     * {@code /abandon} endpoint still works for backwards compatibility but
     * new UIs should call this.
     */
    @PostMapping("/{id}/end")
    public ResponseEntity<Match> endMatch(@PathVariable String id,
                                          @Valid @RequestBody MatchDtos.EndMatchRequest req) {
        return ResponseEntity.ok(lifecycle.endMatch(id, req));
    }

    /**
     * Start a Super Over after a tie. Admin nominates batters + bowler for
     * both teams. The match transitions back to LIVE with two new super-
     * over innings appended.
     */
    @PostMapping("/{id}/super-over")
    public ResponseEntity<Match> startSuperOver(@PathVariable String id,
                                                @Valid @RequestBody MatchDtos.StartSuperOverRequest req) {
        return ResponseEntity.ok(lifecycle.startSuperOver(id, req));
    }

    @PostMapping("/{id}/abandon")
    public ResponseEntity<Match> abandon(@PathVariable String id,
                                         @Valid @RequestBody MatchDtos.AbandonRequest req) {
        return ResponseEntity.ok(lifecycle.abandon(id, req));
    }

    @PostMapping("/{id}/announcements")
    public ResponseEntity<Match> announce(@PathVariable String id,
                                          @Valid @RequestBody MatchDtos.AnnouncementRequest req) {
        return ResponseEntity.ok(lifecycle.postAnnouncement(id, req));
    }

    @PostMapping("/{id}/target")
    public ResponseEntity<Match> setTarget(@PathVariable String id,
                                           @Valid @RequestBody MatchDtos.TargetOverrideRequest req) {
        return ResponseEntity.ok(lifecycle.setTargetOverride(id, req));
    }
}
