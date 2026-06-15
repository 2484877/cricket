package com.fantasy.cricket.service;

import com.fantasy.cricket.dto.WalletDtos;
import com.fantasy.cricket.exception.ApiException;
import com.fantasy.cricket.model.User;
import com.fantasy.cricket.model.WithdrawalRequest;
import com.fantasy.cricket.repository.UserRepository;
import com.fantasy.cricket.repository.WithdrawalRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

@Service
public class WithdrawalService {

    private final WithdrawalRepository repo;
    private final UserRepository users;
    private final WalletService wallet;

    public WithdrawalService(WithdrawalRepository repo, UserRepository users, WalletService wallet) {
        this.repo = repo;
        this.users = users;
        this.wallet = wallet;
    }

    /**
     * The user's real-money is debited the moment they file the request — this
     * prevents double-spend (placing a withdrawal then immediately joining a paid
     * flow). If the admin rejects later, the funds are refunded.
     */
    @Transactional
    public WithdrawalRequest createRequest(String userId, WalletDtos.WithdrawRequestBody req) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User not found"));
        if (u.getStatus() != User.UserStatus.ACTIVE) {
            throw ApiException.forbidden("Account not active");
        }
        BigDecimal amount = req.amount();
        if (u.getWallet().getRealMoney().compareTo(amount) < 0) {
            throw ApiException.badRequest("Insufficient balance");
        }

        WithdrawalRequest w = WithdrawalRequest.builder()
                .userId(userId)
                .amount(amount)
                .payoutMethod(req.payoutMethod())
                .payoutDestination(req.payoutDestination())
                .status(WithdrawalRequest.Status.PENDING)
                .createdAt(Instant.now())
                .build();
        w = repo.save(w);

        wallet.debitRealMoney(userId, amount, w.getId(), "Withdrawal requested");
        return w;
    }

    public List<WithdrawalRequest> listForUser(String userId) {
        return repo.findByUserIdOrderByCreatedAtDesc(userId);
    }

    public List<WithdrawalRequest> listPending() {
        return repo.findByStatusOrderByCreatedAtAsc(WithdrawalRequest.Status.PENDING);
    }

    /**
     * Admin decision. Currently supported decisions:
     *   APPROVE   -> status PENDING -> APPROVED (still owed money, awaiting payment)
     *   MARK_PAID -> status APPROVED -> PAID (after payout actually settles)
     *   REJECT    -> refund the previously debited amount
     */
    @Transactional
    public WithdrawalRequest review(String adminUserId, String withdrawalId,
                                    WalletDtos.WithdrawalReviewRequest req) {
        WithdrawalRequest w = repo.findById(withdrawalId)
                .orElseThrow(() -> ApiException.notFound("Withdrawal not found"));

        switch (req.decision().toUpperCase()) {
            case "APPROVE" -> {
                if (w.getStatus() != WithdrawalRequest.Status.PENDING)
                    throw ApiException.badRequest("Only PENDING requests can be approved");
                w.setStatus(WithdrawalRequest.Status.APPROVED);
            }
            case "MARK_PAID" -> {
                if (w.getStatus() != WithdrawalRequest.Status.APPROVED)
                    throw ApiException.badRequest("Only APPROVED requests can be marked paid");
                w.setStatus(WithdrawalRequest.Status.PAID);
            }
            case "REJECT" -> {
                if (w.getStatus() == WithdrawalRequest.Status.PAID)
                    throw ApiException.badRequest("Cannot reject a paid withdrawal");
                if (w.getStatus() == WithdrawalRequest.Status.PENDING ||
                        w.getStatus() == WithdrawalRequest.Status.APPROVED) {
                    wallet.creditRealMoney(w.getUserId(), w.getAmount(),
                            w.getId(), "Refund: rejected withdrawal");
                }
                w.setStatus(WithdrawalRequest.Status.REJECTED);
            }
            default -> throw ApiException.badRequest("Unknown decision: " + req.decision());
        }
        w.setAdminNote(req.note());
        w.setReviewedBy(adminUserId);
        w.setReviewedAt(Instant.now());
        return repo.save(w);
    }
}
