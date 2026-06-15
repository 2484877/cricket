package com.scorecard.repository;

import com.scorecard.model.Player;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;

public interface PlayerRepository extends MongoRepository<Player, String> {
    List<Player> findByNameContainingIgnoreCaseOrderByNameAsc(String name);
    List<Player> findAllByOrderByNameAsc();
}
