package com.blog.auth.service;

import com.blog.auth.dto.SessionResponse;
import com.blog.auth.entity.RefreshToken;
import com.blog.auth.repository.RefreshTokenRepository;
import com.blog.auth.support.AuthenticatedUser;
import com.blog.common.exception.ApiException;
import com.blog.common.exception.ErrorCode;
import com.blog.user.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The sessions of an account, one per sign-in that still has a live refresh token: listed, and ended one at a time, by
 * the person and by an administrator. Ending one ends its access token too (the {@code sid} claim has no live token left)
 * and leaves the other sessions alone; ending them all is {@code RefreshTokenService.revokeAllSessions}.
 *
 * <p>The id that leaves the backend is a hash of the session id, never the session id itself: a token must name a live
 * session of its account (audit 112), so only the holder of a session should know that one.
 */
@Service
@RequiredArgsConstructor
public class SessionService {

    private static final Logger log = LoggerFactory.getLogger(SessionService.class);

    private final RefreshTokenRepository refreshTokenRepository;
    private final UserRepository userRepository;

    /** The caller's own sessions, the one renewed last first. */
    @Transactional(readOnly = true)
    public List<SessionResponse> listOwn() {
        return sessionsOf(AuthenticatedUser.requireUserId());
    }

    /** @throws ApiException 404 {@code USER_NOT_FOUND} */
    @Transactional(readOnly = true)
    public List<SessionResponse> listOf(UUID userId) {
        if (!userRepository.existsById(userId)) {
            throw new ApiException(ErrorCode.USER_NOT_FOUND, HttpStatus.NOT_FOUND, "User not found: " + userId);
        }
        return sessionsOf(userId);
    }

    /** @throws ApiException 404 {@code SESSION_NOT_FOUND} when the caller has no such live session */
    @Transactional
    public void endOwn(UUID id) {
        UUID caller = AuthenticatedUser.requireUserId();
        end(caller, id, caller);
    }

    /** @throws ApiException 404 {@code SESSION_NOT_FOUND} when that account has no such live session */
    @Transactional
    public void endOf(UUID userId, UUID id) {
        end(userId, id, AuthenticatedUser.requireUserId());
    }

    private void end(UUID userId, UUID id, UUID actor) {
        // The account row first, like every revocation: a rotation of the same session is then either before this (its
        // successor is revoked here) or after it (the token is already revoked and nothing is issued).
        userRepository.lockById(userId);
        Instant now = Instant.now();
        Optional<UUID> sessionId = refreshTokenRepository.findLiveForUser(userId, now).stream()
                .map(RefreshToken::getSessionId)
                .filter(candidate -> publicId(candidate).equals(id))
                .findFirst();
        if (sessionId.isEmpty()) {
            throw new ApiException(ErrorCode.SESSION_NOT_FOUND, HttpStatus.NOT_FOUND, "Session not found");
        }
        refreshTokenRepository.revokeAllLiveForSession(sessionId.get(), now);
        log.info("session ended actor={} target={}", actor, userId);
    }

    private List<SessionResponse> sessionsOf(UUID userId) {
        UUID current = AuthenticatedUser.sessionId().orElse(null);
        return refreshTokenRepository.findLiveForUser(userId, Instant.now()).stream()
                .map(token -> new SessionResponse(
                        publicId(token.getSessionId()),
                        token.getSessionId().equals(current),
                        token.getAuthenticatedAt(),
                        token.getCreatedAt(),
                        token.getExpiresAt(),
                        token.getMfaVerifiedAt() != null))
                .toList();
    }

    private static UUID publicId(UUID sessionId) {
        return UUID.nameUUIDFromBytes(("session:" + sessionId).getBytes(StandardCharsets.US_ASCII));
    }
}
