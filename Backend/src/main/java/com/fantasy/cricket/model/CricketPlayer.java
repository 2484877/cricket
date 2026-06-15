package com.fantasy.cricket.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "cricket_players")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CricketPlayer {

    @Id
    private String id;

    @Indexed
    private String name;

    private String country;
    private String role;          // BATSMAN / BOWLER / ALL_ROUNDER / WICKET_KEEPER
    private double credits;       // default credits for team building
    private boolean active;
}
