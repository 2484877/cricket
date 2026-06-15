package com.fantasy.cricket.service;

import com.fantasy.cricket.exception.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * The spec says: when a user joins a contest they must watch an ad first.
 * The frontend ad SDK (e.g. Google AdSense / IMA SDK) signals "ad watched";
 * the frontend then asks the backend for an ad-view token and includes it
 * in the join-contest call. This service issues and validates those tokens.
 *
 * In production replace the in-memory store with Redis so the token survives
 * pod restarts and is cluster-shared.
 */
@Service
public class AdViewTokenService {

    private static final Logger log = LoggerFactory.getLogger(AdViewTokenService.class);
    private static final long TOKEN_TTL_MS = 5 * 60_000L; // 5 minutes

    private final Map<String, TokenMeta> store = new ConcurrentHashMap<>();

    public String issue(String userId, String contestId) {
        String token = java.util.UUID.randomUUID().toString();
        store.put(token, new TokenMeta(userId, contestId, Instant.now().plusMillis(TOKEN_TTL_MS)));
        log.debug("Issued ad-view token for user={} contest={}", userId, contestId);
        return token;
    }

    /** Single-use; consumed on success so the same ad can't be reused. */
    public void verifyAndConsume(String token, String userId, String contestId) {
        TokenMeta meta = store.remove(token);
        if (meta == null) {
            throw ApiException.badRequest("Ad view not verified — please watch the ad first");
        }
        if (Instant.now().isAfter(meta.expiresAt)) {
            throw ApiException.badRequest("Ad view token expired");
        }
        if (!meta.userId.equals(userId) || !meta.contestId.equals(contestId)) {
            throw ApiException.badRequest("Ad view token does not match this request");
        }
    }

    private record TokenMeta(String userId, String contestId, Instant expiresAt) {}
}
