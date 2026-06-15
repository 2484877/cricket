package com.fantasy.cricket.util;

import com.fantasy.cricket.exception.ApiException;
import com.fantasy.cricket.security.AuthPrincipal;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

public final class SecurityUtils {
    private SecurityUtils() {}

    public static AuthPrincipal currentPrincipal() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof AuthPrincipal p)) {
            throw ApiException.unauthorized("Not authenticated");
        }
        return p;
    }

    public static String currentUserId() {
        return currentPrincipal().getUserId();
    }
}
