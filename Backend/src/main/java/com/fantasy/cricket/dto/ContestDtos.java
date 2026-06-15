package com.fantasy.cricket.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

public class ContestDtos {

    public record CreateContestRequest(
            @NotBlank String matchId,
            @NotBlank String name,
            String description,
            /** Optional override of the starting size; defaults to 1000. */
            @Min(1) Integer initialSize
    ) {}

    public record UpdateContestRequest(
            String name,
            String description
    ) {}

    public record AnnouncementRequest(
            @NotBlank String message
    ) {}

    public record JoinContestRequest(
            @NotBlank String contestId,
            @NotBlank String teamId,
            /** Ad-view receipt token issued client-side after ad SDK confirms view. */
            @NotBlank String adViewToken
    ) {}

    public record LeaderboardEntry(
            int rank,
            String userId,
            String username,
            String teamName,
            double points
    ) {}
}
