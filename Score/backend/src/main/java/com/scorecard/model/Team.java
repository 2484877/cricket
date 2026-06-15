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
 * A cricket team — IND, MI, RCB, etc. Squads (players) live in a separate
 * collection and reference the team by id, so a team's roster can be edited
 * over time without affecting historical match snapshots.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document(collection = "teams")
public class Team {
    @Id
    private String id;

    @Indexed(unique = true)
    private String name;            // "Mumbai Indians"

    private String shortName;       // "MI"
    private String country;         // optional
    private String logoUrl;         // optional

    private Instant createdAt;
    private Instant updatedAt;
}
