package com.blog.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.blog.auth.dto.RefreshRequest;
import com.blog.auth.dto.TokenResponse;
import com.blog.auth.entity.FirstFactor;
import com.blog.auth.oauth.GithubProfile;
import com.blog.auth.service.AuthService;
import com.blog.comment.CommentFixtures;
import com.blog.comment.CommentFixtures.Post;
import com.blog.comment.CommentFixtures.Reader;
import com.blog.common.exception.ApiException;
import com.blog.common.exception.ErrorCode;
import com.blog.common.security.SeedAdmin;
import com.blog.support.AbstractIntegrationTest;
import com.blog.support.AuthTestSupport;
import com.blog.user.entity.User;
import com.blog.user.entity.UserRole;
import com.blog.user.entity.UserStatus;
import com.blog.user.repository.UserRepository;
import com.blog.user.service.AccountAnonymisationService;
import com.blog.user.service.GithubAccountService;
import com.blog.user.service.GithubAccountService.UserLogin;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * {@code POST /api/v1/admin/users/{id}/anonymise}: the personal data of a reader goes, the comments stay under a neutral
 * label, and only an ADMIN can do it. Each test uses its own accounts.
 */
@AutoConfigureMockMvc
class AccountAnonymisationIT extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private AuthTestSupport auth;

    @Autowired
    private GithubAccountService githubAccountService;

    @Autowired
    private AuthService authService;

    @Autowired
    private PlatformTransactionManager transactions;

    @Autowired
    private AccountAnonymisationService service;

    @Autowired
    private UserRepository users;

    private CommentFixtures f;
    private String admin;

    @BeforeEach
    void setUp() {
        f = new CommentFixtures(mockMvc, objectMapper, jdbcTemplate, auth);
        admin = auth.bearerForAdmin();
    }

    private static String path(UUID id) {
        return "/api/v1/admin/users/" + id + "/anonymise";
    }

    private MockHttpServletResponse call(MockHttpServletRequestBuilder request, String authorization) throws Exception {
        if (authorization != null) {
            request.header(HttpHeaders.AUTHORIZATION, authorization);
        }
        return mockMvc.perform(request).andReturn().getResponse();
    }

    private JsonNode body(MockHttpServletResponse response) throws Exception {
        return objectMapper.readTree(response.getContentAsString(StandardCharsets.UTF_8));
    }

    private int count(String table, String column, UUID id) {
        return jdbcTemplate.queryForObject(
                "SELECT count(*) FROM " + table + " WHERE " + column + " = ?", Integer.class, id);
    }

    private Map<String, Object> row(UUID id) {
        return jdbcTemplate.queryForMap("SELECT * FROM users WHERE id = ?", id);
    }

    private Reader asReader(User user) {
        return new Reader(user.getId(), auth.bearerFor(user), user.getGithubLogin(), user.getDisplayName());
    }

    /** The result groups of an author search; the answer itself repeats the query. */
    private JsonNode authorsFound(String words) throws Exception {
        return body(call(get("/api/v1/search").param("q", words).param("type", "author"), null))
                .path("data")
                .path("groups");
    }

    @Test
    void the_personal_data_is_gone_and_the_comments_stay_under_a_neutral_name() throws Exception {
        Post post = f.publishedPost("Post of the anonymised reader");
        long githubId = auth.nextGithubId();
        String login = "xoa-du-lieu-" + f.suffix;
        User user = auth.createReader(githubId, login);
        Reader reader = asReader(user);
        Reader other = f.reader("xoa-du-lieu-nguoi-khac");
        UUID comment = f.createdId(f.create(reader, post, "A comment that stays"));
        UUID reply = f.createdId(f.reply(other, comment, "A reply of somebody else"));
        // What the reader did and received: a like on the post and on a comment, a saved post, a notification each way,
        // an author application.
        call(put("/api/v1/posts/" + post.slug() + "/like"), reader.bearer());
        call(put("/api/v1/comments/" + reply + "/like"), reader.bearer());
        call(put("/api/v1/me/bookmarks/" + post.slug()), reader.bearer());
        call(
                post("/api/v1/me/author-application")
                        .contentType(APPLICATION_JSON)
                        .content("{\"motivation\":\"I write about my own life\"}"),
                reader.bearer());
        assertThat(count("post_likes", "user_id", user.getId())).isEqualTo(1);
        assertThat(count("comment_likes", "user_id", user.getId())).isEqualTo(1);
        assertThat(count("post_bookmarks", "user_id", user.getId())).isEqualTo(1);
        assertThat(count("notifications", "recipient_id", user.getId())).isPositive();
        assertThat(likeNotificationsBy(user.getId())).isPositive();
        assertThat(commentNotificationsBy(user.getId())).isPositive();
        assertThat(count("author_applications", "user_id", user.getId())).isEqualTo(1);
        TokenResponse session = auth.unverifiedSession(user);
        String slug = user.getPublicSlug();

        MockHttpServletResponse response = call(post(path(user.getId())), admin);

        assertThat(response.getStatus()).isEqualTo(200);
        JsonNode account = body(response).path("data");
        assertThat(account.path("anonymised").asBoolean()).isTrue();
        assertThat(account.path("githubLogin").isNull()).isTrue();
        assertThat(account.path("displayName").asString()).isEqualTo("Deleted account");

        Map<String, Object> row = row(user.getId());
        for (String column :
                new String[] {"email", "password_hash", "github_id", "github_login", "avatar_url", "last_login_at"}) {
            assertThat(row.get(column)).as(column).isNull();
        }
        assertThat(row.get("display_name")).isEqualTo("Deleted account");
        assertThat((String) row.get("public_slug")).startsWith("deleted-").isNotEqualTo(slug);
        assertThat(row.get("anonymised_at")).isNotNull();
        for (String[] gone : new String[][] {
            {"refresh_tokens", "user_id"},
            {"post_likes", "user_id"},
            {"comment_likes", "user_id"},
            {"post_bookmarks", "user_id"},
            {"notifications", "recipient_id"},
            {"author_applications", "user_id"}
        }) {
            assertThat(count(gone[0], gone[1], user.getId()))
                    .as(gone[0] + "." + gone[1])
                    .isZero();
        }
        assertThat(likeNotificationsBy(user.getId())).isZero();
        assertThat(commentNotificationsBy(user.getId())).isPositive();

        // The session is over, the old address is nobody's, and both comments are still there.
        assertThat(call(get("/api/v1/auth/me"), "Bearer " + session.accessToken())
                        .getStatus())
                .isEqualTo(401);
        assertThat(call(get("/api/v1/auth/me"), reader.bearer()).getStatus()).isEqualTo(401);
        assertThat(call(
                                post("/api/v1/auth/refresh")
                                        .contentType(APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(
                                                new RefreshRequest(session.refreshToken()))),
                                null)
                        .getStatus())
                .isEqualTo(401);
        assertThat(call(get("/api/v1/users/" + slug), null).getStatus()).isEqualTo(404);
        assertThat(call(get("/api/v1/users/" + row.get("public_slug")), null).getStatus())
                .isEqualTo(404);
        String thread = call(get("/api/v1/posts/" + post.slug() + "/comments"), null)
                .getContentAsString(StandardCharsets.UTF_8);
        assertThat(thread)
                .contains("A comment that stays", "A reply of somebody else")
                .doesNotContain(login, user.getDisplayName(), slug);
        JsonNode author = objectMapper
                .readTree(thread)
                .path("data")
                .path("threads")
                .get(0)
                .path("comment")
                .path("author");
        assertThat(author.path("anonymised").asBoolean()).isTrue();
        assertThat(author.path("displayName").asString()).isEqualTo("Deleted account");
        assertThat(author.path("githubLogin").isNull()).isTrue();
        assertThat(author.path("avatarUrl").isNull()).isTrue();
        assertThat(author.path("profileSlug").isNull()).isTrue();

        // Signing in with GitHub again is a new, empty account.
        UserLogin again = githubAccountService.recordLogin(new GithubProfile(githubId, login, "Person " + login, null));
        assertThat(again.created()).isTrue();
        assertThat(again.userId()).isNotEqualTo(user.getId());
        assertThat(count("comments", "user_id", again.userId())).isZero();
    }

    @Test
    void the_posts_of_a_former_author_stay_under_the_neutral_name_and_lead_nowhere() throws Exception {
        Reader author = f.author("xoa-tac-gia-cu");
        Post post = f.publishedPostBy(author.bearer(), "Post of a former author");
        auth.setRole(author.id(), UserRole.USER);
        String name = (String) row(author.id()).get("display_name");
        assertThat(authorsFound(name)).as("control: an author is found by name").isNotEmpty();

        assertThat(call(post(path(author.id())), admin).getStatus()).isEqualTo(200);

        JsonNode byline = body(call(get("/api/v1/posts/" + post.slug()), null))
                .path("data")
                .path("author");
        assertThat(byline.path("displayName").asString()).isEqualTo("Deleted account");
        assertThat(byline.path("profileSlug").isNull()).isTrue();
        assertThat(authorsFound(name)).isEmpty();
        assertThat(authorsFound("Deleted account")).isEmpty();
    }

    @Test
    void only_an_administrator_can_do_it() throws Exception {
        User target = auth.createReader(auth.nextGithubId(), "xoa-bi-tu-choi-" + f.suffix);
        String author = f.author("xoa-tac-gia-goi").bearer();
        String reader = f.reader("xoa-doc-gia-goi").bearer();

        assertThat(call(post(path(target.getId())), author).getStatus()).isEqualTo(403);
        assertThat(call(post(path(target.getId())), reader).getStatus()).isEqualTo(403);
        assertThat(call(post(path(target.getId())), auth.bearerFor(target)).getStatus())
                .isEqualTo(403);
        assertThat(call(post(path(target.getId())), null).getStatus()).isEqualTo(401);

        assertThat(row(target.getId()).get("github_login")).isEqualTo(target.getGithubLogin());
    }

    @Test
    void only_a_reader_account_can_be_anonymised_and_doing_it_twice_changes_nothing() throws Exception {
        Reader author = f.author("xoa-tac-gia");
        MockHttpServletResponse refused = call(post(path(author.id())), admin);
        assertThat(refused.getStatus()).isEqualTo(409);
        assertThat(body(refused).path("error").path("code").asString()).isEqualTo("USER_NOT_ANONYMISABLE");
        assertThat(row(author.id()).get("anonymised_at")).isNull();

        MockHttpServletResponse unknown = call(post(path(UUID.randomUUID())), admin);
        assertThat(unknown.getStatus()).isEqualTo(404);
        assertThat(body(unknown).path("error").path("code").asString()).isEqualTo("USER_NOT_FOUND");

        // A suspended reader too.
        User suspended = auth.createReader(auth.nextGithubId(), "xoa-bi-khoa-" + f.suffix, UserStatus.SUSPENDED);
        assertThat(call(post(path(suspended.getId())), admin).getStatus()).isEqualTo(200);
        Object first = row(suspended.getId()).get("public_slug");
        assertThat(call(post(path(suspended.getId())), admin).getStatus()).isEqualTo(200);
        assertThat(row(suspended.getId()).get("public_slug")).isEqualTo(first);
    }

    @Test
    void an_anonymised_account_cannot_be_given_a_role_or_suspended() throws Exception {
        User user = auth.createReader(auth.nextGithubId(), "xoa-doi-vai-" + f.suffix);
        assertThat(call(post(path(user.getId())), admin).getStatus()).isEqualTo(200);

        MockHttpServletResponse role = call(
                patch("/api/v1/admin/users/" + user.getId() + "/role")
                        .contentType(APPLICATION_JSON)
                        .content("{\"role\":\"AUTHOR\",\"code\":\"" + auth.freshCodeForBearer(admin) + "\"}"),
                admin);
        assertThat(role.getStatus()).isEqualTo(409);
        assertThat(body(role).path("error").path("code").asString()).isEqualTo("RESOURCE_CONFLICT");
        MockHttpServletResponse status = call(
                patch("/api/v1/admin/users/" + user.getId() + "/status")
                        .contentType(APPLICATION_JSON)
                        .content("{\"status\":\"SUSPENDED\"}"),
                admin);
        assertThat(status.getStatus()).isEqualTo(409);

        Map<String, Object> row = row(user.getId());
        assertThat(row.get("role")).isEqualTo("USER");
        assertThat(row.get("status")).isEqualTo("ACTIVE");
    }

    @Test
    void a_sign_in_that_was_under_way_gets_no_session() throws Exception {
        User user = auth.createReader(auth.nextGithubId(), "xoa-dang-nhap-do-" + f.suffix);
        assertThat(call(post(path(user.getId())), admin).getStatus()).isEqualTo(200);

        // What the sign-in does with the account it loaded a moment before.
        assertThatThrownBy(() -> authService.completeFirstFactor(user, FirstFactor.GITHUB))
                .isInstanceOfSatisfying(
                        ApiException.class, e -> assertThat(e.getCode()).isEqualTo(ErrorCode.INVALID_CREDENTIALS));
        assertThat(count("refresh_tokens", "user_id", user.getId())).isZero();
    }

    private int likeNotificationsBy(UUID actor) {
        return jdbcTemplate.queryForObject(
                "SELECT count(*) FROM notifications WHERE actor_id = ? AND type IN ('POST_LIKED', 'COMMENT_LIKED')",
                Integer.class,
                actor);
    }

    private int commentNotificationsBy(UUID actor) {
        return jdbcTemplate.queryForObject(
                "SELECT count(*) FROM notifications WHERE actor_id = ? AND type IN ('POST_COMMENTED', 'COMMENT_REPLIED')",
                Integer.class,
                actor);
    }

    private TransactionTemplate tx() {
        return new TransactionTemplate(transactions);
    }

    /** Runs the call while the anonymisation is written but not committed, and returns its answer after the commit. */
    private int whileErasing(UUID id, Callable<Integer> request) throws Exception {
        ExecutorService pool = Executors.newSingleThreadExecutor();
        try {
            Future<Integer> answer = tx().execute(status -> {
                service.anonymise(SeedAdmin.ID, id);
                Future<Integer> running = pool.submit(request);
                pause();
                return running;
            });
            return answer.get(60, TimeUnit.SECONDS);
        } finally {
            pool.shutdownNow();
        }
    }

    /** Long enough for a request on another thread to reach the lock it has to wait for. */
    private static void pause() {
        try {
            Thread.sleep(1200);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }

    private JsonNode postsFound(String words) throws Exception {
        return body(call(get("/api/v1/search").param("q", words).param("type", "post"), null))
                .path("data")
                .path("groups");
    }

    private String contentOf(UUID comment) {
        return jdbcTemplate.queryForObject("SELECT content FROM comments WHERE id = ?", String.class, comment);
    }

    @Test
    void the_site_owner_is_protected_from_another_administrator_whatever_its_role() {
        User second = auth.createAccount("xoa-chu-site-" + f.suffix + "@blog.local", UserRole.ADMIN);
        // Rolled back: the owner's row is shared by the whole suite.
        tx().executeWithoutResult(status -> {
            status.setRollbackOnly();
            jdbcTemplate.update("UPDATE users SET role = 'USER' WHERE id = ?", SeedAdmin.ID);

            assertThatThrownBy(() -> service.anonymise(second.getId(), SeedAdmin.ID))
                    .isInstanceOfSatisfying(
                            ApiException.class, e -> assertThat(e.getCode()).isEqualTo(ErrorCode.SITE_OWNER_PROTECTED));
        });
    }

    @Test
    void the_posts_of_a_suspended_former_author_are_found_by_search_again() throws Exception {
        Reader author = f.author("xoa-tac-gia-bi-khoa");
        String word = "zebrafinch" + f.suffix;
        f.publishedPostBy(author.bearer(), word);
        auth.setRole(author.id(), UserRole.USER);
        assertThat(postsFound(word)).as("control").isNotEmpty();
        auth.setStatus(author.id(), UserStatus.SUSPENDED);
        assertThat(postsFound(word)).as("control: suspended").isEmpty();

        assertThat(call(post(path(author.id())), admin).getStatus()).isEqualTo(200);

        assertThat(row(author.id()).get("status")).isEqualTo("ACTIVE");
        assertThat(postsFound(word)).isNotEmpty();
    }

    @Test
    void an_administrator_demoted_while_waiting_for_the_roster_erases_nothing() throws Exception {
        User second = auth.createAccount("xoa-bi-ha-quyen-" + f.suffix + "@blog.local", UserRole.ADMIN);
        String bearer = auth.bearerFor(second);
        User target = auth.createReader(auth.nextGithubId(), "xoa-doi-cho-" + f.suffix);
        ExecutorService pool = Executors.newSingleThreadExecutor();
        try {
            Future<Integer> answer = tx().execute(status -> {
                users.lockAdminRoster();
                Future<Integer> running = pool.submit(
                        () -> call(post(path(target.getId())), bearer).getStatus());
                pause();
                jdbcTemplate.update("UPDATE users SET role = 'USER' WHERE id = ?", second.getId());
                return running;
            });
            assertThat(answer.get(60, TimeUnit.SECONDS)).isEqualTo(403);
        } finally {
            pool.shutdownNow();
        }
        assertThat(row(target.getId()).get("anonymised_at")).isNull();
    }

    @Test
    void an_application_sent_while_the_account_is_erased_leaves_no_text() throws Exception {
        User user = auth.createReader(auth.nextGithubId(), "xoa-don-cung-luc-" + f.suffix);
        String bearer = auth.bearerFor(user);

        int answer = whileErasing(
                user.getId(),
                () -> call(
                                post("/api/v1/me/author-application")
                                        .contentType(APPLICATION_JSON)
                                        .content("{\"motivation\":\"I am Jane and this is my life\"}"),
                                bearer)
                        .getStatus());

        assertThat(answer).isEqualTo(401);
        assertThat(count("author_applications", "user_id", user.getId())).isZero();
    }

    @Test
    void a_saved_post_a_like_or_a_comment_sent_while_the_account_is_erased_leaves_nothing() throws Exception {
        Post post = f.publishedPost("Post written to while the account is erased");
        Map<String, Supplier<MockHttpServletRequestBuilder>> writes = Map.of(
                "post_bookmarks", () -> put("/api/v1/me/bookmarks/" + post.slug()),
                "post_likes", () -> put("/api/v1/posts/" + post.slug() + "/like"),
                "comments",
                        () -> post("/api/v1/posts/" + post.slug() + "/comments")
                                .contentType(APPLICATION_JSON)
                                .content("{\"content\":\"My name is Jane\"}"));
        for (Map.Entry<String, Supplier<MockHttpServletRequestBuilder>> write : writes.entrySet()) {
            User user = auth.createReader(
                    auth.nextGithubId(), "xoa-ghi-" + write.getKey().replace('_', '-') + "-" + f.suffix);
            String bearer = auth.bearerFor(user);

            int answer = whileErasing(
                    user.getId(), () -> call(write.getValue().get(), bearer).getStatus());

            assertThat(answer).as(write.getKey()).isEqualTo(401);
            assertThat(count(write.getKey(), "user_id", user.getId()))
                    .as(write.getKey())
                    .isZero();
        }
    }

    @Test
    void the_text_of_a_hidden_or_deleted_comment_is_overwritten_and_a_visible_one_stays() throws Exception {
        Post post = f.publishedPost("Post with comments of every status");
        User user = auth.createReader(auth.nextGithubId(), "xoa-binh-luan-" + f.suffix);
        Reader reader = asReader(user);
        UUID visible = f.createdId(f.create(reader, post, "A visible remark"));
        UUID hidden = f.createdId(f.create(reader, post, "My address is in here"));
        UUID deleted = f.createdId(f.create(reader, post, "My phone number is in here"));
        f.setCommentStatus(hidden, "HIDDEN");
        assertThat(call(delete("/api/v1/comments/" + deleted), reader.bearer()).getStatus())
                .isEqualTo(204);

        assertThat(call(post(path(user.getId())), admin).getStatus()).isEqualTo(200);

        assertThat(contentOf(hidden)).isEqualTo("[\u2026]");
        assertThat(contentOf(deleted)).isEqualTo("[\u2026]");
        assertThat(contentOf(visible)).isEqualTo("A visible remark");
        assertThat(jdbcTemplate.queryForList(
                        "SELECT status FROM comments WHERE user_id = ? ORDER BY created_at",
                        String.class,
                        user.getId()))
                .containsExactly("VISIBLE", "HIDDEN", "DELETED");
    }

    @Test
    void a_reply_keeps_the_notification_of_the_person_it_answered() throws Exception {
        Post post = f.publishedPost("Post with a question");
        Reader other = f.reader("xoa-nguoi-hoi");
        User user = auth.createReader(auth.nextGithubId(), "xoa-nguoi-tra-loi-" + f.suffix);
        UUID root = f.createdId(f.create(other, post, "A question for all"));
        f.createdId(f.reply(asReader(user), root, "An answer that stays"));
        assertThat(count("notifications", "recipient_id", other.id())).isEqualTo(1);

        assertThat(call(post(path(user.getId())), admin).getStatus()).isEqualTo(200);

        assertThat(count("notifications", "recipient_id", other.id())).isEqualTo(1);
    }

    @Test
    void a_second_call_removes_again_what_is_there() throws Exception {
        Post post = f.publishedPost("Post saved after the erase");
        User user = auth.createReader(auth.nextGithubId(), "xoa-lan-hai-" + f.suffix);
        assertThat(call(post(path(user.getId())), admin).getStatus()).isEqualTo(200);
        jdbcTemplate.update("INSERT INTO post_bookmarks (user_id, post_id) VALUES (?, ?)", user.getId(), post.id());

        assertThat(call(post(path(user.getId())), admin).getStatus()).isEqualTo(200);

        assertThat(count("post_bookmarks", "user_id", user.getId())).isZero();
    }

    @Test
    void a_refresh_or_a_sign_in_at_the_same_moment_gets_nothing_of_the_erased_account() throws Exception {
        User user = auth.createReader(auth.nextGithubId(), "xoa-lam-moi-" + f.suffix);
        TokenResponse session = auth.unverifiedSession(user);
        int refresh = whileErasing(
                user.getId(),
                () -> call(
                                post("/api/v1/auth/refresh")
                                        .contentType(APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(
                                                new RefreshRequest(session.refreshToken()))),
                                null)
                        .getStatus());
        assertThat(refresh).isEqualTo(401);
        assertThat(count("refresh_tokens", "user_id", user.getId())).isZero();

        User second = auth.createReader(auth.nextGithubId(), "xoa-dang-nhap-cung-luc-" + f.suffix);
        UUID[] made = new UUID[1];
        whileErasing(second.getId(), () -> {
            made[0] = githubAccountService
                    .recordLogin(new GithubProfile(second.getGithubId(), second.getGithubLogin(), "Name", null))
                    .userId();
            return 0;
        });
        assertThat(made[0]).isNotNull().isNotEqualTo(second.getId());
        assertThat(row(second.getId()).get("github_id")).isNull();
        assertThat(row(second.getId()).get("display_name")).isEqualTo("Deleted account");
    }

    @Test
    void a_new_sign_in_of_the_same_person_reaches_nothing_of_the_old_account() throws Exception {
        Post post = f.publishedPost("Post with the old comment");
        long githubId = auth.nextGithubId();
        User user = auth.createReader(githubId, "xoa-tro-lai-" + f.suffix);
        UUID comment = f.createdId(f.create(asReader(user), post, "The old comment"));
        assertThat(call(post(path(user.getId())), admin).getStatus()).isEqualTo(200);

        UUID again = githubAccountService
                .recordLogin(new GithubProfile(githubId, user.getGithubLogin(), "Name", null))
                .userId();
        String bearer = auth.bearerFor(users.findById(again).orElseThrow());

        assertThat(call(get("/api/v1/users/" + row(again).get("public_slug")), null)
                        .getStatus())
                .isEqualTo(404);
        assertThat(call(delete("/api/v1/comments/" + comment), bearer).getStatus())
                .isEqualTo(403);
        assertThat(body(call(get("/api/v1/posts/" + post.slug() + "/comments"), bearer))
                        .toString())
                .contains("The old comment")
                .doesNotContain("\"mine\":true");
    }
}
