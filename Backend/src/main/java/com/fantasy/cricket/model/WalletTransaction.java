package com.fantasy.cricket.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.math.BigDecimal;
import java.time.Instant;

@Document(collection = "wallet_transactions")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WalletTransaction {

    @Id
    private String id;

    @Indexed
    private String userId;

    private Type type;
    private Currency currency;

    /** Always non-negative; sign is implied by Type. */
    private BigDecimal amount;
    private long gameCoinAmount;

    private String referenceId;   // contestId, withdrawalId, conversionId, etc.
    private String note;

    @Builder.Default
    private Instant createdAt = Instant.now();

    public enum Type { CREDIT, DEBIT }
    public enum Currency { REAL, GAME_COIN }
}
