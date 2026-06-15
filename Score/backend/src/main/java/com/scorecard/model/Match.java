package com.scorecard.model;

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
 * The central document of the scorecard service. Embeds the entire live
 * state so {@code GET /api/public/matches/{id}} returns the full scorecard
 * in a single read — exactly what a Cricbuzz-style consumer needs.
 *
 * Design notes:
 *
 *  - Phases are explicit ({@link MatchPhase}). The status field maps to
 *    the four user-facing phases requested in the spec.
 *
 *  - Player rosters are SNAPSHOTTED here at match-create / toss time. Later
 *    edits to {@link Squad} do not retroactively change this document.
 *
 *  - Innings, overs, balls live nested in this document. A T20 has ~250
 *    balls per innings, so the document stays well under Mongo's 16MB limit
 *    even with a 50-over format.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document(collection = "matches")
public class Match {
    @Id
    private String id;

    private String tournamentId;
    private String tournamentName;       // denormalized for fast reads

    // Format & rules
    private MatchFormat format;          // T20 / ODI / TEST
    private int oversPerInnings;         // 20 / 50 / 0 (test)

    // Teams (snapshotted)
    private TeamSnapshot teamA;
    private TeamSnapshot teamB;

    private String venue;
    private Instant startsAt;
    private Instant actualStartAt;       // when status -> LIVE
    private Instant lastBallAt;          // updated on every ball
    private Instant completedAt;

    @Indexed
    private MatchPhase status;           // UPCOMING / TOSS / LIVE / COMPLETED / ABANDONED

    // Toss
    private TossInfo toss;

    // Innings (max 2 for limited overs; tests can have up to 4 — same shape)
    @Builder.Default
    private List<Innings> innings = new ArrayList<>();

    /** Current innings pointer for the writer. 0-indexed. */
    private int currentInningsIdx;

    // Result
    private String resultSummary;        // "India won by 5 wickets"
    private String winnerTeamId;

    // Live commentary-light: short admin announcements (rain, delays).
    @Builder.Default
    private List<Announcement> announcements = new ArrayList<>();

    // For rain-affected matches: admin can override the target.
    private Integer targetOverride;

    /**
     * Set true when the regulation match ended in a tie AND admin elected
     * to play a Super Over. The next two innings are the super over;
     * subsequent ties append more pairs (innings 5/6, 7/8, ...).
     */
    private boolean superOverActive;

    /** Count of completed super overs (for chained tie-breakers). */
    private int superOverCount;

    /**
     * Player IDs marked ineligible to bat in further super overs for each
     * team. A player dismissed (or retired-out) in any super over for team
     * X cannot bat in subsequent super overs for team X.
     */
    @Builder.Default
    private java.util.Map<String, java.util.List<String>> superOverDismissed = new java.util.HashMap<>();

    /**
     * Bowlers who have already bowled a super over for each team. Cannot
     * bowl again in subsequent super overs.
     */
    @Builder.Default
    private java.util.Map<String, java.util.List<String>> superOverBowlersUsed = new java.util.HashMap<>();

    private Instant createdAt;
    private Instant updatedAt;

    public enum MatchFormat { T20, ODI, TEST }

    public enum MatchPhase { UPCOMING, TOSS, LIVE, COMPLETED, ABANDONED }

    /* ---------- Embedded sub-documents ---------- */

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class TeamSnapshot {
        private String teamId;
        private String name;
        private String shortName;
        private String logoUrl;
        @Builder.Default
        private List<Squad.Player> squad = new ArrayList<>();   // full available pool
        @Builder.Default
        private List<String> playingXi = new ArrayList<>();     // 11 playerIds chosen at toss
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class TossInfo {
        private String winnerTeamId;
        private TossDecision decision;       // BAT or BOWL
        private Instant tossAt;
        public enum TossDecision { BAT, BOWL }
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Announcement {
        private String message;
        private Instant postedAt;
    }
}
