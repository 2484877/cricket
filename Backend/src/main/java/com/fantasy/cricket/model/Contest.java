package com.fantasy.cricket.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * A contest is the user-facing tournament pool attached to a match. Users
 * join it for free, build a fantasy XI, and earn prizes based on rank.
 *
 * Slot model:
 *   - Each contest starts at {@link #initialSize} slots (default 1000).
 *   - When the slots fill, {@link #currentSize} doubles, prize breakdown
 *     re-scales accordingly, and new users join the expanded pool.
 *   - Once the match starts the {@code currentSize} is FROZEN at the
 *     final participant count — late prize math is computed off that.
 */
@Document(collection = "contests")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Contest {

    @Id
    private String id;

    @Indexed
    private String matchId;

    private String name;
    private String description;

    /** Entry is always free (per spec). */
    @Builder.Default
    private BigDecimal entryFee = BigDecimal.ZERO;

    /** Starting slot count when the contest is created (default 1000). */
    @Builder.Default
    private int initialSize = 1000;

    /**
     * Current slot count — doubles every time the pool fills up. Frozen
     * to the actual participant count once the match starts.
     */
    @Builder.Default
    private int currentSize = 1000;

    /** Number of users who have joined so far. */
    @Builder.Default
    private int participantCount = 0;

    /**
     * Once the match starts we lock the size, prize breakdown is computed
     * off the actual participant count.
     */
    @Builder.Default
    private boolean sizeLocked = false;

    @Builder.Default
    private ContestStatus status = ContestStatus.OPEN;

    /** Set true once leaderboard freezes and prizes are credited. */
    @Builder.Default
    private boolean prizesDistributed = false;

    /**
     * Free-text admin announcements about the contest (rule clarifications,
     * weather updates, etc). Visible to users on the contest detail page.
     */
    @Builder.Default
    private List<Announcement> announcements = new ArrayList<>();

    private Instant createdAt;
    private Instant updatedAt;

    public enum ContestStatus { OPEN, LOCKED, COMPLETED, CANCELLED }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Announcement {
        private String message;
        private Instant postedAt;
    }
}
