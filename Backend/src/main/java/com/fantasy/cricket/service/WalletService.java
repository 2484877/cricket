package com.fantasy.cricket.service;

import com.fantasy.cricket.exception.ApiException;
import com.fantasy.cricket.model.User;
import com.fantasy.cricket.model.Wallet;
import com.fantasy.cricket.model.WalletTransaction;
import com.fantasy.cricket.repository.UserRepository;
import com.fantasy.cricket.repository.WalletTransactionRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.List;

/**
 * All wallet mutations go through this service so we can record an audit trail
 * in wallet_transactions for every change. Nothing else should mutate
 * {@link Wallet} directly.
 */
@Service
public class WalletService {

    private final UserRepository users;
    private final WalletTransactionRepository txRepo;

    @Value("${prize.conversion.game-coins-per-rupee}")
    private long coinsPerRupee;

    public WalletService(UserRepository users, WalletTransactionRepository txRepo) {
        this.users = users;
        this.txRepo = txRepo;
    }

    public Wallet getWallet(String userId) {
        return users.findById(userId)
                .orElseThrow(() -> ApiException.notFound("User not found"))
                .getWallet();
    }

    @Transactional
    public void creditRealMoney(String userId, BigDecimal amount, String referenceId, String note) {
        if (amount.signum() <= 0) return;
        User u = mustGet(userId);
        u.getWallet().setRealMoney(u.getWallet().getRealMoney().add(amount));
        u.setUpdatedAt(Instant.now());
        users.save(u);
        log(userId, WalletTransaction.Type.CREDIT, WalletTransaction.Currency.REAL, amount, 0, referenceId, note);
    }

    @Transactional
    public void debitRealMoney(String userId, BigDecimal amount, String referenceId, String note) {
        if (amount.signum() <= 0) return;
        User u = mustGet(userId);
        BigDecimal bal = u.getWallet().getRealMoney();
        if (bal.compareTo(amount) < 0) {
            throw ApiException.badRequest("Insufficient real money balance");
        }
        u.getWallet().setRealMoney(bal.subtract(amount));
        u.setUpdatedAt(Instant.now());
        users.save(u);
        log(userId, WalletTransaction.Type.DEBIT, WalletTransaction.Currency.REAL, amount, 0, referenceId, note);
    }

    @Transactional
    public void creditGameCoins(String userId, long coins, String referenceId, String note) {
        if (coins <= 0) return;
        User u = mustGet(userId);
        u.getWallet().setGameCoins(u.getWallet().getGameCoins() + coins);
        u.setUpdatedAt(Instant.now());
        users.save(u);
        log(userId, WalletTransaction.Type.CREDIT, WalletTransaction.Currency.GAME_COIN,
                BigDecimal.ZERO, coins, referenceId, note);
    }

    @Transactional
    public void debitGameCoins(String userId, long coins, String referenceId, String note) {
        if (coins <= 0) return;
        User u = mustGet(userId);
        if (u.getWallet().getGameCoins() < coins) {
            throw ApiException.badRequest("Insufficient game coins");
        }
        u.getWallet().setGameCoins(u.getWallet().getGameCoins() - coins);
        u.setUpdatedAt(Instant.now());
        users.save(u);
        log(userId, WalletTransaction.Type.DEBIT, WalletTransaction.Currency.GAME_COIN,
                BigDecimal.ZERO, coins, referenceId, note);
    }

    /** Convert game coins -> real money. Rate from config (default 100 coins = ₹1). */
    @Transactional
    public BigDecimal convertCoinsToRealMoney(String userId, long coins) {
        if (coins < coinsPerRupee) {
            throw ApiException.badRequest("Minimum " + coinsPerRupee + " coins to convert");
        }
        // Only convert whole-rupee blocks; leave the remainder as coins.
        long convertible = (coins / coinsPerRupee) * coinsPerRupee;
        BigDecimal rupees = BigDecimal.valueOf(convertible)
                .divide(BigDecimal.valueOf(coinsPerRupee), 2, RoundingMode.HALF_UP);

        debitGameCoins(userId, convertible, "conversion", "Coins -> real money");
        creditRealMoney(userId, rupees, "conversion", convertible + " coins converted");
        return rupees;
    }

    public List<WalletTransaction> history(String userId) {
        return txRepo.findByUserIdOrderByCreatedAtDesc(userId);
    }

    private User mustGet(String userId) {
        return users.findById(userId).orElseThrow(() -> ApiException.notFound("User not found"));
    }

    private void log(String userId, WalletTransaction.Type type, WalletTransaction.Currency cur,
                     BigDecimal amount, long coins, String ref, String note) {
        txRepo.save(WalletTransaction.builder()
                .userId(userId)
                .type(type)
                .currency(cur)
                .amount(amount)
                .gameCoinAmount(coins)
                .referenceId(ref)
                .note(note)
                .createdAt(Instant.now())
                .build());
    }
}
