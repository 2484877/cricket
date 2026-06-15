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

@Document(collection = "withdrawals")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WithdrawalRequest {

    @Id
    private String id;

    @Indexed
    private String userId;

    private BigDecimal amount;

    /** Where money is going — UPI id, bank acct, etc. (kept simple). */
    private String payoutMethod;
    private String payoutDestination;

    @Indexed
    @Builder.Default
    private Status status = Status.PENDING;

    /** Admin's note when rejecting or flagging. */
    private String adminNote;

    private String reviewedBy;     // admin userId
    private Instant reviewedAt;

    private Instant createdAt;

    public enum Status { PENDING, APPROVED, REJECTED, PAID }
}
