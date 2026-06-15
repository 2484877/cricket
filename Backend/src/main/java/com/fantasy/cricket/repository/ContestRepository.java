package com.fantasy.cricket.repository;

import com.fantasy.cricket.model.Contest;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ContestRepository extends MongoRepository<Contest, String> {
    List<Contest> findByMatchId(String matchId);
    List<Contest> findByMatchIdAndStatus(String matchId, Contest.ContestStatus status);
    List<Contest> findByStatus(Contest.ContestStatus status);
}
