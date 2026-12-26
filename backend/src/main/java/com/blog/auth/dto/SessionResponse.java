package com.blog.auth.dto;

import java.time.Instant;
import java.util.UUID;

/**
 * One signed-in session of an account.
 *
 * @param id                 names the session in {@code DELETE .../sessions/{id}}. It is derived from the session id of
 *                           the tokens and is not that id, which only the holder of a session knows
 * @param current            whether it is the session of this request
 * @param startedAt          when the person signed in
 * @param lastUsedAt         when the session last renewed its token (about every 15 minutes while it is used)
 * @param expiresAt          when it ends if it is not used again
 * @param secondStepVerified whether a second step was verified at sign-in
 */
public record SessionResponse(
        UUID id,
        boolean current,
        Instant startedAt,
        Instant lastUsedAt,
        Instant expiresAt,
        boolean secondStepVerified) {}
