package com.fantasy.cricket.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Wallet {

    /** Real money balance in INR. */
    @Builder.Default
    private BigDecimal realMoney = BigDecimal.ZERO;

    /** Game coins balance. 100 game coins = 1 real rupee on conversion. */
    @Builder.Default
    private long gameCoins = 0L;
}
