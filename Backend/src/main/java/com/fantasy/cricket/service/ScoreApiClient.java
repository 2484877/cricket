package com.fantasy.cricket.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;

import java.util.List;

/**
 * Thin client over the scorecard service's public read API.
 *
 * Replaces the old {@code CricketApiClient} that talked to CricAPI. The
 * scorecard service is now our source of truth — matches, squads, live
 * state, results, all of it.
 *
 * Endpoints used:
 *   - {@code GET /api/public/matches}              — full list
 *   - {@code GET /api/public/matches?status=…}     — filtered
 *   - {@code GET /api/public/matches/{id}}         — full document
 *
 * The full document includes the embedded innings, batter/bowler cards
 * and the team-snapshot squads, so we can derive both the fantasy player
 * pool and the player-level scoring stats from a single fetch.
 */
@Service
public class ScoreApiClient {

    private static final Logger log = LoggerFactory.getLogger(ScoreApiClient.class);

    private final WebClient client;
    private final ObjectMapper mapper = new ObjectMapper();

    public ScoreApiClient(@Value("${score.api.base-url:http://localhost:8081/api}") String baseUrl) {
        this.client = WebClient.builder()
                .baseUrl(baseUrl)
                .codecs(cfg -> cfg.defaultCodecs().maxInMemorySize(8 * 1024 * 1024))
                .build();
    }

    /** Fetch the full list of matches (UPCOMING + LIVE + COMPLETED). */
    public List<JsonNode> listMatches() {
        try {
            JsonNode arr = client.get()
                    .uri("/public/matches")
                    .retrieve()
                    .bodyToMono(JsonNode.class)
                    .block();
            if (arr == null || !arr.isArray()) return List.of();
            return mapper.convertValue(arr, mapper.getTypeFactory()
                    .constructCollectionType(List.class, JsonNode.class));
        } catch (Exception e) {
            log.warn("ScoreApiClient.listMatches failed: {}", e.getMessage());
            return List.of();
        }
    }

    /**
     * Fetch one match by its scorecard-service id. Returns null on error
     * (so callers can skip cleanly without blowing up the whole sync).
     */
    public JsonNode getMatch(String externalId) {
        try {
            return client.get()
                    .uri("/public/matches/{id}", externalId)
                    .retrieve()
                    .bodyToMono(JsonNode.class)
                    .block();
        } catch (Exception e) {
            log.warn("ScoreApiClient.getMatch({}) failed: {}", externalId, e.getMessage());
            return null;
        }
    }
}
