package com.fantasy.cricket.controller;

import com.fantasy.cricket.model.User;
import com.fantasy.cricket.service.UserService;
import com.fantasy.cricket.util.SecurityUtils;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/users")
public class UserController {

    private final UserService users;

    public UserController(UserService users) {
        this.users = users;
    }

    /** Return the caller's profile (used by the React app to hydrate on load). */
    @GetMapping("/me")
    public ResponseEntity<User> me() {
        User u = users.getById(SecurityUtils.currentUserId());
        // Hide password hash on the wire.
        u.setPasswordHash(null);
        return ResponseEntity.ok(u);
    }

    /** Soft-delete the caller's own account. */
    @DeleteMapping("/me")
    public ResponseEntity<Map<String, String>> deleteMe() {
        users.softDelete(SecurityUtils.currentUserId());
        return ResponseEntity.ok(Map.of("status", "deleted"));
    }
}
