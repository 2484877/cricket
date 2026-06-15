package com.fantasy.cricket.dto;

import jakarta.validation.constraints.NotBlank;

public class AdminDtos {

    public record CricketPlayerRequest(
            @NotBlank String name,
            String country,
            @NotBlank String role,        // BATSMAN/BOWLER/ALL_ROUNDER/WICKET_KEEPER
            double credits,
            Boolean active
    ) {}

    public record UserStatusChangeRequest(
            @NotBlank String status,      // ACTIVE / SUSPENDED / DELETED
            String reason
    ) {}
}
