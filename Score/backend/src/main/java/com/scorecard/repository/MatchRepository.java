package com.scorecard.repository;

import com.scorecard.model.Match;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;

public interface MatchRepository extends MongoRepository<Match, String> {
    List<Match> findByStatus(Match.MatchPhase status);
    List<Match> findByStatusIn(List<Match.MatchPhase> statuses);
    List<Match> findAllByOrderByStartsAtDesc();
}
