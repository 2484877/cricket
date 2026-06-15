package com.scorecard.controller;

import com.scorecard.dto.CatalogDtos;
import com.scorecard.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/auth")
public class AuthController {

    private final AuthService auth;

    public AuthController(AuthService auth) { this.auth = auth; }

    @PostMapping("/login")
    public ResponseEntity<CatalogDtos.AuthResponse> login(@Valid @RequestBody CatalogDtos.LoginRequest req) {
        return ResponseEntity.ok(auth.login(req));
    }
}
