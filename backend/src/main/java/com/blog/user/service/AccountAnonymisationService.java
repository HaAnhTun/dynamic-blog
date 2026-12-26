package com.blog.user.service;

import com.blog.common.exception.ApiException;
import com.blog.common.exception.ErrorCode;
import com.blog.search.sync.SearchOutbox;
import com.blog.user.dto.UserAdminResponse;
import com.blog.user.entity.UserRole;
import com.blog.user.repository.UserRepository;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Removes the personal data of a reader account on request. The row stays, under a neutral name, because the comments point
 * at it; everything else that says who the person is or what they did goes: name, GitHub identity, picture, public handle,
 * sessions, likes, saved posts, notifications in both directions, author applications and any two-step data. What the
 * person wrote stays. There is no way back, and no way to sign in to the row: a later GitHub sign-in of the same person is
 * a new, empty account.
 *
 * <p>The statements are written here and not spread over the features, like the merge of {@code AdminGithubLink}: one
 * transaction, one place that says what "personal data of an account" is. A table with a new column or row about a reader
 * belongs in this list.
 */
@Service
@RequiredArgsConstructor
public class AccountAnonymisationService {

    /** The stored name; the pages that have the {@code anonymised} flag show their own translated label instead. */
    static final String NEUTRAL_NAME = "Deleted account";

    private static final Logger log = LoggerFactory.getLogger(AccountAnonymisationService.class);

    /** Rows that exist only because of the account. Each statement takes the account id once per placeholder. */
    private static final List<String> DELETE_STATEMENTS = List.of(
            "DELETE FROM refresh_tokens WHERE user_id = ?",
            "DELETE FROM mfa_challenge WHERE user_id = ?",
            "DELETE FROM user_mfa_recovery_code WHERE user_id = ?",
            "DELETE FROM user_mfa WHERE user_id = ?",
            "DELETE FROM post_likes WHERE user_id = ?",
            "DELETE FROM comment_likes WHERE user_id = ?",
            "DELETE FROM post_bookmarks WHERE user_id = ?",
            "DELETE FROM author_applications WHERE user_id = ?");

    private final UserRepository userRepository;
    private final JdbcTemplate jdbcTemplate;
    private final SearchOutbox searchOutbox;

    /**
     * Anonymises a reader; doing it again changes nothing.
     *
     * @param actorId the administrator, for the log line
     * @throws ApiException 404 {@code USER_NOT_FOUND}; 409 {@code USER_NOT_ANONYMISABLE} for an ADMIN or AUTHOR (make them
     *                      a reader first)
     */
    @Transactional
    public UserAdminResponse anonymise(UUID actorId, UUID userId) {
        // The lock of the GitHub id first, so that a sign-in with it is entirely before this (and its data goes) or
        // after
        // it (a new account). Then the roster lock of the role changes, so the role read below cannot change, then the
        // row.
        jdbcTemplate
                .queryForList("SELECT github_id FROM users WHERE id = ? AND github_id IS NOT NULL", Long.class, userId)
                .forEach(githubId -> GithubAccountService.lockGithubId(jdbcTemplate, githubId));
        userRepository.lockAdminRoster();
        userRepository.lockById(userId);
        UserRole role = userRepository.findRoleById(userId).orElseThrow(() -> notFound(userId));
        if (role != UserRole.USER) {
            throw new ApiException(
                    ErrorCode.USER_NOT_ANONYMISABLE,
                    HttpStatus.CONFLICT,
                    "Only reader accounts (role USER) can be anonymised: change the role first");
        }
        if (!userRepository.isAnonymised(userId)) {
            erase(userId);
            log.info("user anonymised actor={} target={}", actorId, userId);
        }
        return userRepository.findById(userId).map(UserAdminResponse::from).orElseThrow(() -> notFound(userId));
    }

    private void erase(UUID userId) {
        Instant now = Instant.now();
        String slug = "deleted-" + UUID.randomUUID().toString().replace("-", "");
        jdbcTemplate.update(
                "UPDATE users SET display_name = ?, email = NULL, password_hash = NULL, github_id = NULL, "
                        + "github_login = NULL, avatar_url = NULL, public_slug = ?, last_login_at = NULL, "
                        + "mfa_enrollment_open_until = NULL, anonymised_at = ?, updated_at = now() WHERE id = ?",
                NEUTRAL_NAME,
                slug,
                now.atOffset(ZoneOffset.UTC),
                userId);
        // Every access token issued so far stops working, like a sign out everywhere.
        userRepository.bumpTokensValidAfter(userId, now);
        DELETE_STATEMENTS.forEach(statement -> jdbcTemplate.update(statement, userId));
        jdbcTemplate.update("DELETE FROM notifications WHERE recipient_id = ? OR actor_id = ?", userId, userId);
        // A former author's posts carry the name in the search index too.
        searchOutbox.authorAndPublishedPosts(userId);
    }

    private static ApiException notFound(UUID userId) {
        return new ApiException(ErrorCode.USER_NOT_FOUND, HttpStatus.NOT_FOUND, "User not found: " + userId);
    }
}
