package com.fantasy.cricket.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * A fantasy match. Mirrors a single match from the scorecard service —
 * we synchronize from {@code GET /api/public/matches/{id}} and cache the
 * relevant fields here so the fantasy backend can run with a normal
 * database query path (and so admin can attach contests/announcements
 * that don't belong on the scorer side).
 *
 * The squad is split into two team-aware lists because the fantasy rules
 * need to enforce "min 4 from each side" when a user picks 11. Each player
 * carries a {@code teamSide} of "A" or "B" so frontend can render them in
 * two columns without an extra lookup.
 */
@Document(collection = "matches")
@Data
@Builder(toBuilder = true)
@NoArgsConstructor
@AllArgsConstructor
public class Match {

    @Id
    private String id;

    /** External id from the scorecard service. Used to look up live state. */
    @Indexed(unique = true)
    private String externalId;

    private String name;          // e.g. "MI vs CSK · IPL 2026"
    private String teamAId;
    private String teamAName;
    private String teamAShortName;
    private String teamBId;
    private String teamBName;
    private String teamBShortName;
    private String venue;
    private String format;        // T20, ODI, TEST
    private String tournamentName;

    /** When the match starts — used to enforce team-edit cutoff. */
    private Instant startsAt;

    @Indexed
    @Builder.Default
    private MatchStatus status = MatchStatus.UPCOMING;

    /** All eligible players for fantasy selection, both sides combined. */
    @Builder.Default
    private List<SquadPlayer> squad = new ArrayList<>();

    /** Result summary copied from scorecard service once completed. */
    private String resultSummary;
    private String winnerTeamId;

    private Instant createdAt;
    private Instant updatedAt;

    /** Last time we synced from the scorecard service. */
    private Instant lastSyncedAt;

    public enum MatchStatus { UPCOMING, LIVE, COMPLETED, CANCELLED }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SquadPlayer {
        private String playerId;        // global player id from scorecard service
        private String name;
        /** "A" or "B" — which side of THIS match the player is on. */
        private String teamSide;
        private String teamId;          // for cross-reference
        private String teamShortName;   // display convenience
        private String role;            // BATSMAN, BOWLER, ALL_ROUNDER, WICKET_KEEPER
        /** Budget used for old credits-based selection. Defaulted; rules
         *  no longer require it but we keep the field for compatibility. */
        @Builder.Default
        private double credits = 8.5;
    }
}
