package com.blog.user.controller;

import com.blog.auth.dto.MeMfaCodeRequest;
import com.blog.auth.dto.SessionResponse;
import com.blog.auth.service.AccountSecurityService;
import com.blog.auth.service.SessionService;
import com.blog.auth.support.AuthenticatedUser;
import com.blog.common.response.ApiResponse;
import com.blog.common.response.PageMeta;
import com.blog.common.response.PagedResponse;
import com.blog.user.dto.UserAdminResponse;
import com.blog.user.dto.UserRoleRequest;
import com.blog.user.dto.UserStatusRequest;
import com.blog.user.service.AccountAnonymisationService;
import com.blog.user.service.AdminUserService;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Minimal user management: list accounts, suspend and reactivate readers. ADMIN only, decided by the URL rule
 * {@code /api/v1/admin/users/**} in SecurityConfig: there is no "my users" for an AUTHOR to manage.
 */
@RestController
@RequestMapping("/api/v1/admin/users")
@RequiredArgsConstructor
public class AdminUserController {

    private final AdminUserService adminUserService;
    private final AccountSecurityService accountSecurityService;
    private final SessionService sessionService;
    private final AccountAnonymisationService anonymisationService;

    /** Newest first. An empty {@code role} or {@code status} means no filter; an unknown value is 400. */
    @GetMapping
    public PagedResponse<UserAdminResponse> list(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) @Schema(allowableValues = {"ADMIN", "AUTHOR", "USER"}) String role,
            @RequestParam(required = false) @Schema(allowableValues = {"ACTIVE", "SUSPENDED"}) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        Page<UserAdminResponse> result = adminUserService.list(q, role, status, page, size);
        return new PagedResponse<>(
                result.getContent(),
                new PageMeta(result.getNumber(), result.getSize(), result.getTotalElements(), result.getTotalPages()));
    }

    /** Suspends or reactivates a reader. The caller is taken from the token, never from the request body. */
    @PatchMapping("/{id}/status")
    public ApiResponse<UserAdminResponse> setStatus(
            @PathVariable UUID id, @Valid @RequestBody UserStatusRequest request) {
        return ApiResponse.of(adminUserService.setStatus(AuthenticatedUser.requireUserId(), id, request.status()));
    }

    /**
     * Resets the two-step verification of an AUTHOR who lost the device: the enrollment and the recovery codes go, and the
     * author's sessions end. Needs the administrator's own code (and a recent sign-in). Never for an administrator: that is
     * the server owner's job (docs/SECURITY.md).
     */
    @PostMapping("/{id}/mfa/reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resetMfa(@PathVariable UUID id, @Valid @RequestBody MeMfaCodeRequest request) {
        accountSecurityService.resetAuthorEnrollment(id, request.code());
    }

    /** The live sessions of one account; 404 {@code USER_NOT_FOUND}. */
    @GetMapping("/{id}/sessions")
    public ApiResponse<List<SessionResponse>> sessions(@PathVariable UUID id) {
        return ApiResponse.of(sessionService.listOf(id));
    }

    /** Ends one session of that account; 404 {@code SESSION_NOT_FOUND}. */
    @DeleteMapping("/{id}/sessions/{sessionId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void endSession(@PathVariable UUID id, @PathVariable UUID sessionId) {
        sessionService.endOf(id, sessionId);
    }

    /**
     * Removes the personal data of a reader account and keeps its comments, for good. 409 {@code USER_NOT_ANONYMISABLE}
     * for an ADMIN or AUTHOR. The caller is taken from the token.
     */
    @PostMapping("/{id}/anonymise")
    public ApiResponse<UserAdminResponse> anonymise(@PathVariable UUID id) {
        return ApiResponse.of(anonymisationService.anonymise(AuthenticatedUser.requireUserId(), id));
    }

    /**
     * Changes a role. A change to or from ADMIN, or one that makes a reader an author, also needs the caller's own {@code code} in
     * the body and a sign-in from the last minutes (401 {@code REAUTHENTICATION_REQUIRED}, 401 {@code MFA_CODE_INVALID}...).
     */
    @PatchMapping("/{id}/role")
    public ApiResponse<UserAdminResponse> setRole(@PathVariable UUID id, @Valid @RequestBody UserRoleRequest request) {
        return ApiResponse.of(
                adminUserService.setRole(AuthenticatedUser.requireUserId(), id, request.role(), request.code()));
    }
}
