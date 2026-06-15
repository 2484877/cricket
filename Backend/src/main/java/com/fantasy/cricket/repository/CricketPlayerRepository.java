package com.fantasy.cricket.repository;

import com.fantasy.cricket.model.CricketPlayer;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CricketPlayerRepository extends MongoRepository<CricketPlayer, String> {
    List<CricketPlayer> findByActiveTrue();
    List<CricketPlayer> findByNameContainingIgnoreCase(String name);
}
