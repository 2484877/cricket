package com.scorecard.repository;

import com.scorecard.model.Team;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.Optional;

public interface TeamRepository extends MongoRepository<Team, String> {
    Optional<Team> findByNameIgnoreCase(String name);
}
