package com.scorecard.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;

/**
 * Global player record. A player exists independent of any team — they can
 * be added to multiple teams' squads simultaneously.
 *
 * When a match is created, the relevant player attributes are SNAPSHOTTED
 * into the {@link Match} document (see {@code TeamSnapshot.squad}) so later
 * edits to this record don't mutate historical match data.
 *
 * Captaincy and wicket-keeper status are per-squad concerns (a player might
 * be captain for one team but not another), so those flags live on
 * {@link Squad.PlayerRef}, not here.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document(collection = "players")
public class Player {
    @Id
    private String id;

    @Indexed
    private String name;

    private Squad.PlayerRole role;

    /** URL to player photo. If null, the UI uses a default avatar. */
    private String photoUrl;

    private Squad.BattingStyle battingStyle;
    private Squad.BowlingStyle bowlingStyle;

    private Instant createdAt;
    private Instant updatedAt;
}
