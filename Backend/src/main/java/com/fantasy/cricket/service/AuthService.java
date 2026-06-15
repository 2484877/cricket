package com.fantasy.cricket.service;

import com.fantasy.cricket.dto.AuthDtos;
import com.fantasy.cricket.exception.ApiException;
import com.fantasy.cricket.model.User;
import com.fantasy.cricket.model.Wallet;
import com.fantasy.cricket.repository.UserRepository;
import com.fantasy.cricket.security.JwtService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class AuthService {

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final JwtService jwt;

    public AuthService(UserRepository users, PasswordEncoder encoder, JwtService jwt) {
        this.users = users;
        this.encoder = encoder;
        this.jwt = jwt;
    }

    public AuthDtos.AuthResponse signup(AuthDtos.SignupRequest req) {
        if (users.existsByUsername(req.username())) {
            throw ApiException.conflict("Username already taken");
        }
        if (users.existsByEmail(req.email())) {
            throw ApiException.conflict("Email already registered");
        }
        User u = User.builder()
                .username(req.username())
                .email(req.email())
                .passwordHash(encoder.encode(req.password()))
                .phone(req.phone())
                .wallet(new Wallet())
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
        u = users.save(u);
        return toAuthResponse(u);
    }

    public AuthDtos.AuthResponse login(AuthDtos.LoginRequest req) {
        User u = users.findByUsername(req.usernameOrEmail())
                .or(() -> users.findByEmail(req.usernameOrEmail()))
                .orElseThrow(() -> ApiException.unauthorized("Invalid credentials"));

        if (u.getStatus() == User.UserStatus.DELETED) {
            throw ApiException.unauthorized("Account deleted");
        }
        if (u.getStatus() == User.UserStatus.SUSPENDED) {
            throw ApiException.forbidden("Account suspended");
        }
        if (!encoder.matches(req.password(), u.getPasswordHash())) {
            throw ApiException.unauthorized("Invalid credentials");
        }
        return toAuthResponse(u);
    }

    private AuthDtos.AuthResponse toAuthResponse(User u) {
        Set<String> roleNames = u.getRoles().stream().map(Enum::name).collect(Collectors.toSet());
        String token = jwt.generateToken(u.getId(), u.getUsername(), roleNames);
        return new AuthDtos.AuthResponse(token, u.getId(), u.getUsername(), u.getEmail(), roleNames);
    }
}
