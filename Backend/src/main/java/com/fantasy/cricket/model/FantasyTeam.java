package com.fantasy.cricket.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;
import java.util.List;

@Document(collection = "fantasy_teams")
@CompoundIndex(name = "user_match_idx", def = "{'userId': 1, 'matchId': 1}")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FantasyTeam {

    @Id
    private String id;

    @Indexed
    private String userId;

    @Indexed
    private String matchId;

    private String teamName;

    /** 11 selected playerIds from the match squad. */
    private List<String> playerIds;

    /** Captain gets 2x points, vice-captain 1.5x. */
    private String captainId;
    private String viceCaptainId;

    /** Running total once match starts. */
    @Builder.Default
    private double points = 0.0;

    private Instant createdAt;
    private Instant updatedAt;
}
