package com.fantasy.cricket.config;

import com.fantasy.cricket.model.User;
import com.fantasy.cricket.model.Wallet;
import com.fantasy.cricket.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.HashSet;
import java.util.Set;

/**
 * On first boot, ensure there is at least one admin account so you can
 * log in and configure the system. Override credentials via env vars.
 */
@Component
public class DataInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

    private final UserRepository users;
    private final PasswordEncoder encoder;

    public DataInitializer(UserRepository users, PasswordEncoder encoder) {
        this.users = users;
        this.encoder = encoder;
    }

    @Override
    public void run(String... args) {
        String username = System.getenv().getOrDefault("ADMIN_USERNAME", "admin");
        String email    = System.getenv().getOrDefault("ADMIN_EMAIL", "admin@fantasy.local");
        String password = System.getenv().getOrDefault("ADMIN_PASSWORD", "admin123");

        if (users.findByUsername(username).isPresent()) return;

        Set<User.Role> roles = new HashSet<>();
        roles.add(User.Role.USER);
        roles.add(User.Role.ADMIN);

        User admin = User.builder()
                .username(username)
                .email(email)
                .passwordHash(encoder.encode(password))
                .roles(roles)
                .status(User.UserStatus.ACTIVE)
                .wallet(new Wallet())
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
        users.save(admin);
        log.info("Seeded admin user '{}' (change the password in prod!).", username);
    }
}
