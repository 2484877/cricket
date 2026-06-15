package com.fantasy.cricket.dto;

import java.time.Instant;
import java.util.List;

/**
 * DTOs around match data. Admin no longer creates matches — they're synced
 * from the scorecard service. What's left is the sync trigger and a
 * client-facing summary record.
 */
public class MatchDtos {

    /** Trigger a manual sync from the scorecard service. No body needed. */
    public record SyncMatchesRequest() {}

    /** Sync result summary returned to admin UI. */
    public record SyncResult(
            int fetched,
            int created,
            int updated,
            Instant syncedAt
    ) {}

    /**
     * Lightweight summary used in lists. Full {@code Match} is returned
     * when admin opens a specific match (with full squad).
     */
    public record MatchSummary(
            String id,
            String externalId,
            String name,
            String teamAName,
            String teamBName,
            String teamAShortName,
            String teamBShortName,
            String venue,
            String format,
            String tournamentName,
            Instant startsAt,
            String status,
            String resultSummary,
            int contestCount,
            int upcomingContestCount,
            List<String> tournamentTagsUnused      // placeholder; kept for forward compatibility
    ) {}
}
