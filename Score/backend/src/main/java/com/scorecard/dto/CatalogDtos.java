package com.scorecard.dto;

import com.scorecard.model.Squad;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public class CatalogDtos {

    public record LoginRequest(@NotBlank String username, @NotBlank String password) {}
    public record AuthResponse(String token, String adminId, String username) {}

    public record TeamRequest(
            @NotBlank String name,
            String shortName,
            String country,
            String logoUrl
    ) {}

    public record TournamentRequest(
            @NotBlank String name,
            String shortName,
            String startDate,
            String endDate
    ) {}

    /* ===== Global Player (top-level resource) ===== */

    public record PlayerRequest(
            @NotBlank String name,
            @NotNull Squad.PlayerRole role,
            String photoUrl,
            Squad.BattingStyle battingStyle,
            Squad.BowlingStyle bowlingStyle
    ) {}

    /* ===== Squad ===== */

    /**
     * One entry in a squad — a reference to a global player plus the two
     * per-team flags (a player might be captain for one team only).
     */
    public record SquadEntryRequest(
            @NotBlank String playerId,
            boolean captain,
            boolean wicketKeeper
    ) {}

    public record SquadRequest(
            @NotBlank String teamId,
            @NotNull List<SquadEntryRequest> players
    ) {}

    /**
     * Read-side shape: the squad joined with the global Player records so
     * the frontend doesn't have to do N round-trips. Returned by
     * {@code GET /admin/squads/{teamId}}.
     */
    public record SquadResolved(
            String teamId,
            List<ResolvedPlayer> players
    ) {}

    public record ResolvedPlayer(
            String playerId,
            String name,
            Squad.PlayerRole role,
            String photoUrl,
            Squad.BattingStyle battingStyle,
            Squad.BowlingStyle bowlingStyle,
            boolean captain,
            boolean wicketKeeper
    ) {}
}
