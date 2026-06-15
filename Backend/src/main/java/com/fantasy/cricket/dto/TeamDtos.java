package com.fantasy.cricket.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

public class TeamDtos {

    public record CreateTeamRequest(
            @NotBlank String matchId,
            @NotBlank String teamName,
            @NotEmpty @Size(min = 11, max = 11, message = "Exactly 11 players required")
            List<String> playerIds,
            @NotBlank String captainId,
            @NotBlank String viceCaptainId
    ) {}

    public record UpdateTeamRequest(
            String teamName,
            @Size(min = 11, max = 11, message = "Exactly 11 players required")
            List<String> playerIds,
            String captainId,
            String viceCaptainId
    ) {}
}
