package com.fantasy.cricket.repository;

import com.fantasy.cricket.model.ContestEntry;
import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ContestEntryRepository extends MongoRepository<ContestEntry, String> {

    Optional<ContestEntry> findByContestIdAndUserId(String contestId, String userId);

    boolean existsByContestIdAndUserId(String contestId, String userId);

    long countByContestId(String contestId);

    /** Leaderboard — sorted by points desc via the contest_points_idx. */
    List<ContestEntry> findByContestIdOrderByPointsDesc(String contestId, Pageable pageable);

    List<ContestEntry> findByContestId(String contestId);

    List<ContestEntry> findByUserId(String userId);
}
