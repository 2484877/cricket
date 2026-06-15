package com.scorecard.service;

import com.scorecard.dto.CatalogDtos;
import com.scorecard.exception.ApiException;
import com.scorecard.model.AdminUser;
import com.scorecard.repository.AdminRepository;
import com.scorecard.security.JwtService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AuthService {

    private final AdminRepository admins;
    private final PasswordEncoder encoder;
    private final JwtService jwt;

    public AuthService(AdminRepository admins, PasswordEncoder encoder, JwtService jwt) {
        this.admins = admins;
        this.encoder = encoder;
        this.jwt = jwt;
    }

    public CatalogDtos.AuthResponse login(CatalogDtos.LoginRequest req) {
        AdminUser u = admins.findByUsername(req.username())
                .orElseThrow(() -> ApiException.forbidden("Invalid credentials"));
        if (!encoder.matches(req.password(), u.getPasswordHash())) {
            throw ApiException.forbidden("Invalid credentials");
        }
        String token = jwt.issue(u.getId(), u.getUsername());
        return new CatalogDtos.AuthResponse(token, u.getId(), u.getUsername());
    }
}
