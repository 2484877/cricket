package com.fantasy.cricket.controller;

import com.fantasy.cricket.dto.WalletDtos;
import com.fantasy.cricket.model.WithdrawalRequest;
import com.fantasy.cricket.service.WithdrawalService;
import com.fantasy.cricket.util.SecurityUtils;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/withdrawals")
public class WithdrawalController {

    private final WithdrawalService withdrawals;

    public WithdrawalController(WithdrawalService withdrawals) {
        this.withdrawals = withdrawals;
    }

    @PostMapping
    public ResponseEntity<WithdrawalRequest> request(@Valid @RequestBody WalletDtos.WithdrawRequestBody body) {
        return ResponseEntity.ok(withdrawals.createRequest(SecurityUtils.currentUserId(), body));
    }

    @GetMapping
    public ResponseEntity<List<WithdrawalRequest>> mine() {
        return ResponseEntity.ok(withdrawals.listForUser(SecurityUtils.currentUserId()));
    }
}
