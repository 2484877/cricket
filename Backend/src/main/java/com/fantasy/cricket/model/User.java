package com.fantasy.cricket.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;
import java.util.HashSet;
import java.util.Set;

@Document(collection = "users")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class User {

    @Id
    private String id;

    @Indexed(unique = true)
    private String username;

    @Indexed(unique = true)
    private String email;

    private String passwordHash;

    private String phone;

    @Builder.Default
    private Set<Role> roles = new HashSet<>(Set.of(Role.USER));

    @Builder.Default
    private UserStatus status = UserStatus.ACTIVE;

    /** Wallet — denormalised for fast reads. */
    @Builder.Default
    private Wallet wallet = new Wallet();

    @Builder.Default
    private Instant createdAt = Instant.now();

    private Instant updatedAt;

    public enum Role { USER, ADMIN }

    public enum UserStatus { ACTIVE, SUSPENDED, DELETED }
}
