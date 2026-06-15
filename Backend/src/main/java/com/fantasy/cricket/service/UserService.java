package com.fantasy.cricket.service;

import com.fantasy.cricket.exception.ApiException;
import com.fantasy.cricket.model.User;
import com.fantasy.cricket.repository.UserRepository;
import org.springframework.stereotype.Service;

import java.time.Instant;

@Service
public class UserService {

    private final UserRepository users;

    public UserService(UserRepository users) {
        this.users = users;
    }

    public User getById(String id) {
        return users.findById(id).orElseThrow(() -> ApiException.notFound("User not found"));
    }

    /** Soft-delete: marks status DELETED so we keep the audit trail. */
    public void softDelete(String userId) {
        User u = getById(userId);
        u.setStatus(User.UserStatus.DELETED);
        u.setUpdatedAt(Instant.now());
        users.save(u);
    }

    public void setStatus(String userId, User.UserStatus status) {
        User u = getById(userId);
        u.setStatus(status);
        u.setUpdatedAt(Instant.now());
        users.save(u);
    }

    public void grantAdmin(String userId) {
        User u = getById(userId);
        u.getRoles().add(User.Role.ADMIN);
        u.setUpdatedAt(Instant.now());
        users.save(u);
    }
}
