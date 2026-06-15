package com.fantasy.cricket.controller;

import com.fantasy.cricket.dto.WalletDtos;
import com.fantasy.cricket.model.Wallet;
import com.fantasy.cricket.model.WalletTransaction;
import com.fantasy.cricket.service.WalletService;
import com.fantasy.cricket.util.SecurityUtils;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/wallet")
public class WalletController {

    private final WalletService wallet;

    public WalletController(WalletService wallet) {
        this.wallet = wallet;
    }

    @GetMapping
    public ResponseEntity<Wallet> getWallet() {
        return ResponseEntity.ok(wallet.getWallet(SecurityUtils.currentUserId()));
    }

    @GetMapping("/transactions")
    public ResponseEntity<List<WalletTransaction>> history() {
        return ResponseEntity.ok(wallet.history(SecurityUtils.currentUserId()));
    }

    @PostMapping("/convert")
    public ResponseEntity<Map<String, Object>> convert(@Valid @RequestBody WalletDtos.ConvertCoinsRequest req) {
        BigDecimal rupees = wallet.convertCoinsToRealMoney(SecurityUtils.currentUserId(), req.gameCoins());
        return ResponseEntity.ok(Map.of(
                "convertedCoins", req.gameCoins(),
                "creditedRupees", rupees
        ));
    }
}
