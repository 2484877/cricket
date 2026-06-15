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
 * The roster of a {@link Team} — a thin list of references to global
 * {@link Player} records, plus per-team flags (who's captain on THIS team,
 * who keeps wicket on THIS team). A single player can appear in multiple
 * squads.
 *
 * When a match is created the relevant data is snapshotted into the Match
 * document so later squad edits don't rewrite history.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document(collection = "squads")
public class Squad {
    @Id
    private String id;

    @Indexed(unique = true)
    private String teamId;

    @Builder.Default
    private List<PlayerRef> players = new ArrayList<>();

    private Instant updatedAt;

    /* ----- Enums (referenced throughout the code) ----- */

    public enum PlayerRole { BATSMAN, BOWLER, ALL_ROUNDER, WICKET_KEEPER }

    public enum BattingStyle { RIGHT_HAND, LEFT_HAND }

    public enum BowlingStyle {
        RIGHT_FAST, LEFT_FAST,
        RIGHT_MEDIUM, LEFT_MEDIUM,
        RIGHT_OFF_SPIN, LEFT_ORTHODOX,
        RIGHT_LEG_SPIN, LEFT_CHINAMAN,
        NONE
    }

    /**
     * Reference to a global Player + per-team flags. Name/role/styles are
     * resolved from the Player collection at read time. Captain/wicket-keeper
     * are per-squad so a player can be captain on one team and a regular
     * player on another.
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PlayerRef {
        private String playerId;
        private boolean captain;
        private boolean wicketKeeper;
    }

    /**
     * Embedded player snapshot used inside the {@link Match} document. Lives
     * here (not in Player.java) so existing match code that references
     * {@code Squad.Player} keeps compiling. This is the FROZEN copy: a match's
     * historical scorecard never changes when the global Player record is
     * edited later.
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Player {
        private String playerId;
        private String name;
        private PlayerRole role;
        private BattingStyle battingStyle;
        private BowlingStyle bowlingStyle;
        private boolean captain;
        private boolean wicketKeeper;
        private String photoUrl;
    }
}
