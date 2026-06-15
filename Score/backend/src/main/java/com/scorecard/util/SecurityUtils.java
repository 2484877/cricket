package com.scorecard.util;

import com.scorecard.exception.ApiException;
import org.springframework.security.core.context.SecurityContextHolder;

public class SecurityUtils {
    public static String currentAdminId() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || auth.getPrincipal() == null) throw ApiException.forbidden("Not authenticated");
        return (String) auth.getPrincipal();
    }
}
