package com.fantasy.cricket.repository;

import com.fantasy.cricket.model.WithdrawalRequest;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface WithdrawalRepository extends MongoRepository<WithdrawalRequest, String> {
    List<WithdrawalRequest> findByUserIdOrderByCreatedAtDesc(String userId);
    List<WithdrawalRequest> findByStatusOrderByCreatedAtAsc(WithdrawalRequest.Status status);
}
