package com.fantasy.cricket.controller;

import com.fantasy.cricket.exception.ApiException;
import com.fantasy.cricket.model.Match;
import com.fantasy.cricket.repository.MatchRepository;
import com.fantasy.cricket.service.ScoreApiClient;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/**
 * User-facing scorecard endpoint. Proxies through to the scorecard service.
 * We could redirect the frontend straight at the score API, but proxying
 * here means: (a) auth & rate limits stay consistent, (b) we don't expose
 * the internal scorer URL to browsers.
 */
@RestController
@RequestMapping("/scorecards")
public class ScorecardController {

    private final ScoreApiClient scoreApi;
    private final MatchRepository matches;

    public ScorecardController(ScoreApiClient scoreApi, MatchRepository matches) {
        this.scoreApi = scoreApi;
        this.matches = matches;
    }

    /**
     * Return the live scorecard for a fantasy match id by looking up its
     * external id and proxying to the score API.
     */
    @GetMapping("/{matchId}")
    public ResponseEntity<JsonNode> getForMatch(@PathVariable String matchId) {
        Match m = matches.findById(matchId)
                .orElseThrow(() -> ApiException.notFound("Match not found"));
        if (m.getExternalId() == null) throw ApiException.badRequest("Match has no scorecard source");
        JsonNode doc = scoreApi.getMatch(m.getExternalId());
        if (doc == null) throw ApiException.notFound("Scorecard unavailable");
        return ResponseEntity.ok(doc);
    }
}
