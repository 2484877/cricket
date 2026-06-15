package com.fantasy.cricket.repository;

import com.fantasy.cricket.model.FantasyTeam;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface FantasyTeamRepository extends MongoRepository<FantasyTeam, String> {
    List<FantasyTeam> findByUserIdAndMatchId(String userId, String matchId);
    List<FantasyTeam> findByMatchId(String matchId);
    Optional<FantasyTeam> findByIdAndUserId(String id, String userId);
}
