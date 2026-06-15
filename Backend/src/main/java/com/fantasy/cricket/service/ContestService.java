package com.fantasy.cricket.service;

import com.fantasy.cricket.dto.ContestDtos;
import com.fantasy.cricket.exception.ApiException;
import com.fantasy.cricket.model.Contest;
import com.fantasy.cricket.model.ContestEntry;
import com.fantasy.cricket.model.FantasyTeam;
import com.fantasy.cricket.model.Match;
import com.fantasy.cricket.model.User;
import com.fantasy.cricket.repository.ContestEntryRepository;
import com.fantasy.cricket.repository.ContestRepository;
import com.fantasy.cricket.repository.FantasyTeamRepository;
import com.fantasy.cricket.repository.UserRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class ContestService {

    private final ContestRepository contests;
    private final ContestEntryRepository entries;
    private final FantasyTeamRepository teams;
    private final UserRepository users;
    private final MatchService matchService;
    private final AdViewTokenService adTokens;

    public ContestService(ContestRepository contests,
                          ContestEntryRepository entries,
                          FantasyTeamRepository teams,
                          UserRepository users,
                          MatchService matchService,
                          AdViewTokenService adTokens) {
        this.contests = contests;
        this.entries = entries;
        this.teams = teams;
        this.users = users;
        this.matchService = matchService;
        this.adTokens = adTokens;
    }

    public Contest create(ContestDtos.CreateContestRequest req) {
        matchService.getById(req.matchId());        // validate match exists
        int size = req.initialSize() != null ? req.initialSize() : 1000;
        Contest c = Contest.builder()
                .matchId(req.matchId())
                .name(req.name())
                .description(req.description())
                .initialSize(size)
                .currentSize(size)
                .participantCount(0)
                .status(Contest.ContestStatus.OPEN)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
        return contests.save(c);
    }

    public Contest update(String contestId, ContestDtos.UpdateContestRequest req) {
        Contest c = get(contestId);
        if (req.name() != null) c.setName(req.name());
        if (req.description() != null) c.setDescription(req.description());
        c.setUpdatedAt(Instant.now());
        return contests.save(c);
    }

    /** Append an admin announcement to the contest. */
    public Contest addAnnouncement(String contestId, ContestDtos.AnnouncementRequest req) {
        Contest c = get(contestId);
        c.getAnnouncements().add(Contest.Announcement.builder()
                .message(req.message())
                .postedAt(Instant.now())
                .build());
        c.setUpdatedAt(Instant.now());
        return contests.save(c);
    }

    public List<Contest> listForMatch(String matchId) {
        return contests.findByMatchId(matchId);
    }

    public Contest get(String id) {
        return contests.findById(id).orElseThrow(() -> ApiException.notFound("Contest not found"));
    }

    @Transactional
    public ContestEntry join(String userId, ContestDtos.JoinContestRequest req) {
        Contest c = get(req.contestId());
        if (c.getStatus() != Contest.ContestStatus.OPEN) {
            throw ApiException.badRequest("Contest is not open");
        }

        Match m = matchService.getById(c.getMatchId());
        if (m.getStartsAt() != null && Instant.now().isAfter(m.getStartsAt())) {
            throw ApiException.badRequest("Match has already started");
        }

        FantasyTeam t = teams.findByIdAndUserId(req.teamId(), userId)
                .orElseThrow(() -> ApiException.notFound("Team not found for user"));
        if (!t.getMatchId().equals(c.getMatchId())) {
            throw ApiException.badRequest("Team belongs to a different match");
        }

        if (entries.existsByContestIdAndUserId(c.getId(), userId)) {
            throw ApiException.conflict("Already joined this contest");
        }

        // Verify the user actually watched the ad before joining (spec).
        adTokens.verifyAndConsume(req.adViewToken(), userId, c.getId());

        ContestEntry entry = ContestEntry.builder()
                .contestId(c.getId())
                .userId(userId)
                .teamId(t.getId())
                .joinedAt(Instant.now())
                .build();
        entry = entries.save(entry);

        // ---- Dynamic slot growth ----
        // Bump the participant count. If we've reached currentSize (and the
        // size isn't locked yet because the match hasn't started), double
        // the size so new users keep flowing in and the prize breakup
        // re-scales for everyone.
        int newCount = c.getParticipantCount() + 1;
        c.setParticipantCount(newCount);
        if (!c.isSizeLocked() && newCount >= c.getCurrentSize()) {
            c.setCurrentSize(c.getCurrentSize() * 2);
        }
        c.setUpdatedAt(Instant.now());
        contests.save(c);

        return entry;
    }

    /**
     * Freeze the contest size at the actual participant count. Called when
     * the parent match transitions to LIVE — from that moment on the prize
     * breakup is computed off this frozen count.
     */
    @Transactional
    public void lockSize(String contestId) {
        Contest c = get(contestId);
        if (c.isSizeLocked()) return;
        // Set currentSize to the actual count (or keep at least the initial
        // template size so the table still shows the expected tiers if
        // hardly anyone joined).
        int finalSize = Math.max(c.getParticipantCount(), 1);
        c.setCurrentSize(finalSize);
        c.setSizeLocked(true);
        c.setStatus(Contest.ContestStatus.LOCKED);
        c.setUpdatedAt(Instant.now());
        contests.save(c);
    }

    public List<ContestDtos.LeaderboardEntry> leaderboard(String contestId, int limit) {
        get(contestId);
        List<ContestEntry> top = entries.findByContestIdOrderByPointsDesc(
                contestId, PageRequest.of(0, Math.min(limit, 500)));
        if (top.isEmpty()) return List.of();

        // Bulk-fetch users and teams so we don't make N queries.
        List<String> userIds = top.stream().map(ContestEntry::getUserId).toList();
        List<String> teamIds = top.stream().map(ContestEntry::getTeamId).toList();
        Map<String, User> usersById = users.findAllById(userIds).stream()
                .collect(Collectors.toMap(User::getId, u -> u));
        Map<String, FantasyTeam> teamsById = teams.findAllById(teamIds).stream()
                .collect(Collectors.toMap(FantasyTeam::getId, ft -> ft));

        List<ContestDtos.LeaderboardEntry> out = new ArrayList<>(top.size());
        int rank = 1;
        for (ContestEntry ce : top) {
            User u = usersById.get(ce.getUserId());
            FantasyTeam ft = teamsById.get(ce.getTeamId());
            out.add(new ContestDtos.LeaderboardEntry(
                    rank++,
                    ce.getUserId(),
                    u == null ? "unknown" : u.getUsername(),
                    ft == null ? "team" : ft.getTeamName(),
                    ce.getPoints()
            ));
        }
        return out;
    }

    public List<ContestEntry> myEntries(String userId) {
        return entries.findByUserId(userId);
    }
}
