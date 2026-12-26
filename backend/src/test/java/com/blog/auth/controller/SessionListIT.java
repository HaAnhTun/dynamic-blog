package com.blog.auth.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.blog.auth.dto.RefreshRequest;
import com.blog.auth.dto.TokenResponse;
import com.blog.support.AbstractIntegrationTest;
import com.blog.support.AuthTestSupport;
import com.blog.user.entity.User;
import com.blog.user.entity.UserRole;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Listing the sessions of an account and ending one of them, for yourself and as an administrator (ASVS 7.4.5, 7.5.2).
 * Every test uses its own accounts, because the database is shared by the whole suite.
 */
@AutoConfigureMockMvc
class SessionListIT extends AbstractIntegrationTest {

    private static final String OWN = "/api/v1/auth/sessions";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AuthTestSupport auth;

    private User account(UserRole role) {
        return auth.createAccount("phien-" + UUID.randomUUID() + "@blog.local", role);
    }

    private static String bearer(TokenResponse session) {
        return "Bearer " + session.accessToken();
    }

    private static String adminPath(User target) {
        return "/api/v1/admin/users/" + target.getId() + "/sessions";
    }

    private MockHttpServletResponse call(MockHttpServletRequestBuilder request, String authorization) throws Exception {
        if (authorization != null) {
            request.header(HttpHeaders.AUTHORIZATION, authorization);
        }
        return mockMvc.perform(request).andReturn().getResponse();
    }

    private List<JsonNode> list(String path, String authorization) throws Exception {
        MockHttpServletResponse response = call(get(path), authorization);
        assertThat(response.getStatus()).isEqualTo(200);
        List<JsonNode> sessions = new ArrayList<>();
        objectMapper
                .readTree(response.getContentAsString(StandardCharsets.UTF_8))
                .path("data")
                .forEach(sessions::add);
        return sessions;
    }

    private String errorCode(MockHttpServletResponse response) throws Exception {
        return objectMapper
                .readTree(response.getContentAsString(StandardCharsets.UTF_8))
                .path("error")
                .path("code")
                .asString();
    }

    private int refresh(TokenResponse session) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RefreshRequest(session.refreshToken()))))
                .andReturn()
                .getResponse()
                .getStatus();
    }

    /** The id the list gives to the session that {@code session} belongs to: the one its own list marks as current. */
    private String idOf(TokenResponse session) throws Exception {
        return list(OWN, bearer(session)).stream()
                .filter(entry -> entry.path("current").asBoolean())
                .findFirst()
                .orElseThrow()
                .path("id")
                .asString();
    }

    @Test
    void a_reader_lists_the_own_sessions_and_ends_one_which_then_is_signed_out() throws Exception {
        User reader = account(UserRole.USER);
        TokenResponse kept = auth.unverifiedSession(reader);
        TokenResponse ended = auth.unverifiedSession(reader);
        auth.unverifiedSession(account(UserRole.USER));

        List<JsonNode> sessions = list(OWN, bearer(kept));

        assertThat(sessions).hasSize(2);
        assertThat(sessions)
                .filteredOn(entry -> entry.path("current").asBoolean())
                .hasSize(1);
        assertThat(sessions).allSatisfy(entry -> {
            assertThat(entry.propertyNames())
                    .containsExactlyInAnyOrder(
                            "id", "current", "startedAt", "lastUsedAt", "expiresAt", "secondStepVerified");
            assertThat(Instant.parse(entry.path("expiresAt").asString())).isAfter(Instant.now());
            assertThat(entry.path("secondStepVerified").asBoolean()).isFalse();
        });
        // The id given out is not the session id of the tokens: only the holder of a session knows that one.
        assertThat(sessions)
                .extracting(entry -> entry.path("id").asString())
                .doesNotContain(
                        auth.sessionIdOf(kept).toString(),
                        auth.sessionIdOf(ended).toString());

        assertThat(call(delete(OWN + "/" + idOf(ended)), bearer(kept)).getStatus())
                .isEqualTo(204);

        assertThat(call(get("/api/v1/auth/me"), bearer(ended)).getStatus()).isEqualTo(401);
        assertThat(refresh(ended)).isEqualTo(401);
        assertThat(call(get("/api/v1/auth/me"), bearer(kept)).getStatus()).isEqualTo(200);
        assertThat(list(OWN, bearer(kept))).hasSize(1);
    }

    @Test
    void nobody_ends_a_session_of_another_account_through_the_own_route() throws Exception {
        TokenResponse mine = auth.unverifiedSession(account(UserRole.USER));
        TokenResponse theirs = auth.unverifiedSession(account(UserRole.USER));

        MockHttpServletResponse refused = call(delete(OWN + "/" + idOf(theirs)), bearer(mine));

        assertThat(refused.getStatus()).isEqualTo(404);
        assertThat(errorCode(refused)).isEqualTo("SESSION_NOT_FOUND");
        assertThat(call(delete(OWN + "/" + auth.sessionIdOf(theirs)), bearer(mine))
                        .getStatus())
                .isEqualTo(404);
        assertThat(call(get("/api/v1/auth/me"), bearer(theirs)).getStatus()).isEqualTo(200);
    }

    @Test
    void ending_the_current_session_signs_the_caller_out() throws Exception {
        TokenResponse session = auth.unverifiedSession(account(UserRole.USER));

        assertThat(call(delete(OWN + "/" + idOf(session)), bearer(session)).getStatus())
                .isEqualTo(204);

        assertThat(call(get(OWN), bearer(session)).getStatus()).isEqualTo(401);
    }

    @Test
    void the_list_and_the_end_need_a_token() throws Exception {
        assertThat(call(get(OWN), null).getStatus()).isEqualTo(401);
        assertThat(call(delete(OWN + "/" + UUID.randomUUID()), null).getStatus())
                .isEqualTo(401);
    }

    @Test
    void an_administrator_lists_and_ends_a_session_of_another_account() throws Exception {
        User author = account(UserRole.AUTHOR);
        TokenResponse kept = auth.verifiedSession(author);
        TokenResponse ended = auth.verifiedSession(author);
        String endedId = idOf(ended);
        String admin = auth.bearerForAdmin();

        List<JsonNode> sessions = list(adminPath(author), admin);
        assertThat(sessions).hasSize(2);
        assertThat(sessions).noneMatch(entry -> entry.path("current").asBoolean());
        assertThat(sessions).allMatch(entry -> entry.path("secondStepVerified").asBoolean());

        assertThat(call(delete(adminPath(author) + "/" + endedId), admin).getStatus())
                .isEqualTo(204);

        assertThat(call(get("/api/v1/auth/me"), bearer(ended)).getStatus()).isEqualTo(401);
        assertThat(refresh(ended)).isEqualTo(401);
        assertThat(call(get("/api/v1/auth/me"), bearer(kept)).getStatus()).isEqualTo(200);
        // Already ended: there is nothing left to end.
        assertThat(errorCode(call(delete(adminPath(author) + "/" + endedId), admin)))
                .isEqualTo("SESSION_NOT_FOUND");
    }

    @Test
    void the_administrator_route_names_the_account_and_its_own_session() throws Exception {
        User author = account(UserRole.AUTHOR);
        TokenResponse session = auth.verifiedSession(author);
        String admin = auth.bearerForAdmin();

        // The session of one account cannot be ended under the name of another.
        MockHttpServletResponse wrongAccount =
                call(delete(adminPath(account(UserRole.USER)) + "/" + idOf(session)), admin);
        assertThat(errorCode(wrongAccount)).isEqualTo("SESSION_NOT_FOUND");
        assertThat(call(get("/api/v1/auth/me"), bearer(session)).getStatus()).isEqualTo(200);

        MockHttpServletResponse unknown = call(get("/api/v1/admin/users/" + UUID.randomUUID() + "/sessions"), admin);
        assertThat(unknown.getStatus()).isEqualTo(404);
        assertThat(errorCode(unknown)).isEqualTo("USER_NOT_FOUND");
    }

    @Test
    void an_author_and_a_reader_cannot_reach_the_sessions_of_another_account() throws Exception {
        User target = account(UserRole.USER);
        TokenResponse session = auth.unverifiedSession(target);
        String id = idOf(session);

        for (User caller : new User[] {account(UserRole.AUTHOR), account(UserRole.USER)}) {
            String authorization = auth.bearerFor(caller);
            assertThat(call(get(adminPath(target)), authorization).getStatus()).isEqualTo(403);
            assertThat(call(delete(adminPath(target) + "/" + id), authorization).getStatus())
                    .isEqualTo(403);
        }
        assertThat(call(get(adminPath(target)), null).getStatus()).isEqualTo(401);
        assertThat(call(get("/api/v1/auth/me"), bearer(session)).getStatus()).isEqualTo(200);
    }
}
