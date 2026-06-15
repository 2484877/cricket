package com.fantasy.cricket.repository;

import com.fantasy.cricket.model.Match;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface MatchRepository extends MongoRepository<Match, String> {
    List<Match> findByStatus(Match.MatchStatus status);
    List<Match> findByStatusIn(List<Match.MatchStatus> statuses);
    Optional<Match> findByExternalId(String externalId);
}
