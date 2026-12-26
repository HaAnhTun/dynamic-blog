package com.blog.user.service;

import com.blog.comment.service.CommentService;
import com.blog.common.exception.ApiException;
import com.blog.common.exception.ErrorCode;
import com.blog.common.security.SeedAdmin;
import com.blog.post.entity.PostStatus;
import com.blog.post.repository.PostRepository;
import com.blog.user.dto.UserProfileResponse;
import com.blog.user.entity.User;
import com.blog.user.entity.UserStatus;
import com.blog.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The public profile by slug. A profile exists only for somebody who already shows in public: the site owner, an account
 * with a published post, or one with a comment that readers can see. A slug follows from a GitHub login, so without this
 * the address alone would tell whether a GitHub user ever signed in here.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class UserProfileService {

    private final UserRepository userRepository;
    private final PostRepository postRepository;
    private final CommentService commentService;

    /**
     * The join date is given for the site owner and for authors (a published post) only.
     *
     * @throws ApiException 404 {@code USER_NOT_FOUND}, the same body for a malformed slug (no SQL run), an unknown slug,
     *                      a suspended account and an account that shows nowhere in public: the asker cannot tell them
     *                      apart
     */
    public UserProfileResponse get(String slug) {
        if (!PublicSlugs.isWellFormed(slug)) {
            throw notFound();
        }
        User user = userRepository
                .findByPublicSlugAndStatus(slug, UserStatus.ACTIVE)
                .filter(found -> found.getAnonymisedAt() == null)
                .orElseThrow(this::notFound);
        long published = postRepository.countByAuthorIdAndStatus(user.getId(), PostStatus.PUBLISHED);
        boolean siteOwner = SeedAdmin.ID.equals(user.getId());
        boolean author = siteOwner || published > 0;
        if (!author && !commentService.hasShownComment(user.getId())) {
            throw notFound();
        }
        return new UserProfileResponse(
                user.getPublicSlug(),
                user.getDisplayName(),
                user.getGithubLogin(),
                user.getAvatarUrl(),
                siteOwner,
                author ? user.getCreatedAt() : null,
                published);
    }

    private ApiException notFound() {
        return new ApiException(ErrorCode.USER_NOT_FOUND, HttpStatus.NOT_FOUND, "User not found");
    }
}
