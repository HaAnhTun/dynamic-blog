package com.blog.user.service;

import com.blog.common.exception.ApiException;
import com.blog.common.exception.ErrorCode;
import com.blog.common.security.SeedAdmin;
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
 * at it; what else says who the person is or what they did goes: name, GitHub identity, picture, public handle, sessions,
 * likes, saved posts, their own notifications and the ones about their likes, author applications, any two-step data, and
 * the text of the comments that no reader sees (hidden or deleted). Visible comments keep their text, and the posts of a
 * former author stay: those are checked by hand. Notifications other people have about the person's comments and replies
 * stay, under the neutral name. The row is set ACTIVE, so a former author's posts are found by search. There is no way
 * back, and no way to sign in to the row: a later GitHub sign-in of the same person is a new, empty account.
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
    /** What a hidden or deleted comment holds afterwards: no words of any language, within the column's length check. */
    static final String ERASED_TEXT = "[\u2026]";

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
            "DELETE FROM author_applications WHERE user_id = ?",
            "DELETE FROM notifications WHERE recipient_id = ?",
            // The ones about their likes, which are gone; the ones about their comments and replies stay.
            "DELETE FROM notifications WHERE actor_id = ? AND type IN ('POST_LIKED', 'COMMENT_LIKED')");

    private final UserRepository userRepository;
    private final JdbcTemplate jdbcTemplate;
    private final SearchOutbox searchOutbox;
    private final RoleChangeService roleChangeService;

    /**
     * Anonymises a reader. Doing it again keeps the neutral name and handle and removes again whatever is there.
     *
     * @param actorId the administrator calling
     * @throws ApiException 403 {@code FORBIDDEN} when the caller is no longer an active ADMIN; 404 {@code USER_NOT_FOUND};
     *                      409 {@code SITE_OWNER_PROTECTED} for the site owner's account, whatever its role; 409
     *                      {@code USER_NOT_ANONYMISABLE} for an ADMIN or AUTHOR (make them a reader first)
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
        // Decided now, not when the request arrived: an administrator demoted while it waited for the lock does
        // nothing.
        roleChangeService.requireActiveAdmin(actorId);
        if (SeedAdmin.ID.equals(userId)) {
            throw new ApiException(
                    ErrorCode.SITE_OWNER_PROTECTED,
                    HttpStatus.CONFLICT,
                    "The site owner's account cannot be anonymised");
        }
        userRepository.lockById(userId);
        UserRole role = userRepository.findRoleById(userId).orElseThrow(() -> notFound(userId));
        if (role != UserRole.USER) {
            throw new ApiException(
                    ErrorCode.USER_NOT_ANONYMISABLE,
                    HttpStatus.CONFLICT,
                    "Only reader accounts (role USER) can be anonymised: change the role first");
        }
        if (!userRepository.isAnonymised(userId)) {
            // The row first: from here a write of this account waits for this transaction and is then refused
            // (CurrentUserService.requireActive), and one that was already running has ended.
            markAnonymised(userId);
            log.info("user anonymised actor={} target={}", actorId, userId);
        }
        removeTraces(userId);
        return userRepository.findById(userId).map(UserAdminResponse::from).orElseThrow(() -> notFound(userId));
    }

    private void markAnonymised(UUID userId) {
        Instant now = Instant.now();
        String slug = "deleted-" + UUID.randomUUID().toString().replace("-", "");
        jdbcTemplate.update(
                "UPDATE users SET display_name = ?, email = NULL, password_hash = NULL, github_id = NULL, "
                        + "github_login = NULL, avatar_url = NULL, public_slug = ?, last_login_at = NULL, "
                        + "mfa_enrollment_open_until = NULL, status = 'ACTIVE', anonymised_at = ?, updated_at = now() "
                        + "WHERE id = ?",
                NEUTRAL_NAME,
                slug,
                now.atOffset(ZoneOffset.UTC),
                userId);
        // Every access token issued so far stops working, like a sign out everywhere.
        userRepository.bumpTokensValidAfter(userId, now);
    }

    private void removeTraces(UUID userId) {
        DELETE_STATEMENTS.forEach(statement -> jdbcTemplate.update(statement, userId));
        // The only copy of a comment's text: comments keep no history, and neither notifications nor the search index
        // hold it.
        jdbcTemplate.update(
                "UPDATE comments SET content = ? WHERE user_id = ? AND status IN ('HIDDEN', 'DELETED')",
                ERASED_TEXT,
                userId);
        // A former author's posts carry the name in the search index too.
        searchOutbox.authorAndPublishedPosts(userId);
    }

    private static ApiException notFound(UUID userId) {
        return new ApiException(ErrorCode.USER_NOT_FOUND, HttpStatus.NOT_FOUND, "User not found: " + userId);
    }
}
