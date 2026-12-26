package com.blog.user.dto;

import java.util.UUID;

/**
 * The stored password hash of one account, for the startup checks of the administrator password. {@code passwordHash} is
 * null for an account without a password (GitHub only).
 */
public record StoredPassword(UUID userId, String passwordHash) {

    @Override
    public String toString() {
        return "StoredPassword[userId=" + userId + "]";
    }
}
