package com.fantasy.cricket.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public class WalletDtos {

    public record WithdrawRequestBody(
            @NotNull @DecimalMin(value = "1.00", message = "Minimum withdrawal is ₹1") BigDecimal amount,
            @NotBlank String payoutMethod,        // e.g. "UPI", "BANK"
            @NotBlank String payoutDestination    // e.g. "user@upi"
    ) {}

    public record ConvertCoinsRequest(
            @Min(value = 100, message = "Minimum 100 game coins to convert") long gameCoins
    ) {}

    public record WithdrawalReviewRequest(
            @NotBlank String decision,   // APPROVE / REJECT / MARK_PAID
            String note
    ) {}
}
