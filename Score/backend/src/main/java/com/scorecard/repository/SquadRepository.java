package com.scorecard.repository;

import com.scorecard.model.Squad;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.Optional;

public interface SquadRepository extends MongoRepository<Squad, String> {
    Optional<Squad> findByTeamId(String teamId);
}
