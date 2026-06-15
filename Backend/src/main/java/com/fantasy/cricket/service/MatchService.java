package com.fantasy.cricket.service;

import com.fantasy.cricket.exception.ApiException;
import com.fantasy.cricket.model.Match;
import com.fantasy.cricket.repository.MatchRepository;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Read-only access over the synced match catalog. Admin no longer creates
 * matches — they're pulled from the scorecard service by
 * {@link MatchSyncService}. This service just provides the read API for
 * controllers.
 */
@Service
public class MatchService {

    private final MatchRepository matches;

    public MatchService(MatchRepository matches) {
        this.matches = matches;
    }

    public List<Match> listVisible() {
        return matches.findByStatusIn(List.of(
                Match.MatchStatus.UPCOMING,
                Match.MatchStatus.LIVE,
                Match.MatchStatus.COMPLETED));
    }

    public List<Match> listByStatus(Match.MatchStatus status) {
        return matches.findByStatus(status);
    }

    public List<Match> listAll() {
        return matches.findAll();
    }

    public Match getById(String id) {
        return matches.findById(id).orElseThrow(() -> ApiException.notFound("Match not found"));
    }
}
