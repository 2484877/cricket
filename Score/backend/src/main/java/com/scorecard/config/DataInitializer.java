package com.scorecard.config;

import com.scorecard.model.AdminUser;
import com.scorecard.repository.AdminRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.time.Instant;

@Component
public class DataInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

    @Value("${admin.default.username}")
    private String defaultUsername;

    @Value("${admin.default.password}")
    private String defaultPassword;

    private final AdminRepository admins;
    private final PasswordEncoder encoder;

    public DataInitializer(AdminRepository admins, PasswordEncoder encoder) {
        this.admins = admins;
        this.encoder = encoder;
    }

    @Override
    public void run(String... args) {
        if (admins.findByUsername(defaultUsername).isPresent()) return;
        AdminUser u = AdminUser.builder()
                .username(defaultUsername)
                .passwordHash(encoder.encode(defaultPassword))
                .displayName("Scorer Admin")
                .createdAt(Instant.now())
                .build();
        admins.save(u);
        log.info("Seeded scorecard admin '{}' (change the password in prod!).", defaultUsername);
    }
}
