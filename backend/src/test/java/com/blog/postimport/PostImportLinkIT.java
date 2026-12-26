package com.blog.postimport;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.blog.post.dto.PostCreateRequest;
import com.blog.post.service.PostService;
import com.blog.post.service.PostTranslationService;
import com.blog.support.AbstractIntegrationTest;
import com.blog.support.AuthTestSupport;
import com.blog.user.entity.User;
import com.blog.user.entity.UserRole;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * Translation links from the {@code translation_of} key of a post file, through the HTTP API: the rules (who may link which
 * posts, what a file that cannot be linked gets), the link itself after the whole batch is written, and that a link is part
 * of "unchanged". The site of the tests has the languages {@code vi} and {@code en}.
 *
 * Every test has its own accounts and puts a random token into every slug and title: the database is shared and never
 * cleaned.
 */
@AutoConfigureMockMvc
class PostImportLinkIT extends AbstractIntegrationTest {

    private static final String BASE = "/api/v1/admin/post-import";
    private static final String BODY = "A short body for the import links.\n";
    private static final String UNKNOWN = "no post of yours has that slug";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AuthTestSupport auth;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private PostService postService;

    @Autowired
    private PostTranslationService translationService;

    private User adminUser;
    private User authorUser;
    private User otherAuthorUser;
    private String admin;
    private String author;
    private String token;

    @BeforeEach
    void setUp() {
        token = UUID.randomUUID().toString().substring(0, 8);
        adminUser = auth.createAccount("post-link-admin-" + token + "@blog.local", UserRole.ADMIN);
        admin = auth.bearerFor(adminUser);
        authorUser = auth.createAuthor("post-link-author-" + token + "@blog.local");
        author = auth.bearerFor(authorUser);
        otherAuthorUser = auth.createAuthor("post-link-other-" + token + "@blog.local");
    }

    // --- Links that are made --------------------------------------------------------------------------------

    @Test
    void a_pair_imported_together_is_linked_after_the_batch_and_the_draft_is_not_public() throws Exception {
        MockMultipartFile vi = post("vi-" + token, "vi", "en-" + token);
        MockMultipartFile en = post("en-" + token, "en", null);

        JsonNode preview = preview(author, vi, en);
        JsonNode applied = data(apply(author, manifest(preview), vi, en).andExpect(status().isOk()));

        assertThat(states(preview)).containsExactly("new", "new");
        assertThat(preview.path("files")
                        .get(0)
                        .path("changes")
                        .path("linkWillBeAdded")
                        .asBoolean())
                .isTrue();
        assertThat(preview.path("files")
                        .get(1)
                        .path("changes")
                        .path("linkWillBeAdded")
                        .asBoolean())
                .isFalse();
        assertThat(group("vi-" + token)).isNotNull().isEqualTo(group("en-" + token));
        JsonNode item = logItems(applied.path("importId").asLong()).get(0);
        assertThat(item.path("linkCreated").asBoolean()).isTrue();
        assertThat(ids(item.path("linkedPostIds")))
                .containsExactlyInAnyOrder(postId("vi-" + token), postId("en-" + token));
        assertThat(logItems(applied.path("importId").asLong())
                        .get(1)
                        .path("linkCreated")
                        .asBoolean())
                .isFalse();

        // Publish one side only: the draft sibling is not offered to readers.
        publish("en-" + token);
        JsonNode published =
                data(mockMvc.perform(get("/api/v1/posts/en-" + token)).andExpect(status().isOk()));
        assertThat(published.path("translations").size()).isZero();
    }

    @Test
    void two_files_that_name_each_other_are_linked_once() throws Exception {
        MockMultipartFile vi = post("vi-" + token, "vi", "en-" + token);
        MockMultipartFile en = post("en-" + token, "en", "vi-" + token);

        apply(author, manifest(preview(author, vi, en)), vi, en).andExpect(status().isOk());

        assertThat(group("vi-" + token)).isNotNull().isEqualTo(group("en-" + token));
        assertThat(members(group("vi-" + token))).hasSize(2);
    }

    @Test
    void a_new_translation_is_attached_to_an_existing_post_and_an_admin_may_attach_to_anyones() throws Exception {
        create(authorUser, "base-" + token, "en");
        MockMultipartFile vi = post("vi-" + token, "vi", "base-" + token);

        apply(admin, manifest(preview(admin, vi)), vi).andExpect(status().isOk());

        assertThat(group("vi-" + token)).isNotNull().isEqualTo(group("base-" + token));
    }

    @Test
    void a_file_that_only_adds_a_missing_link_will_change_and_the_next_import_is_unchanged() throws Exception {
        create(authorUser, "base-" + token, "en");
        create(authorUser, "mine-" + token, "vi");
        MockMultipartFile upload = post("mine-" + token, "vi", "base-" + token);

        JsonNode first = preview(author, upload);
        apply(author, manifest(first), upload).andExpect(status().isOk());
        JsonNode second = preview(author, upload);
        JsonNode again = data(apply(author, manifest(second), upload).andExpect(status().isOk()));

        assertThat(states(first)).containsExactly("will_change");
        assertThat(first.path("files")
                        .get(0)
                        .path("changes")
                        .path("linkWillBeAdded")
                        .asBoolean())
                .isTrue();
        assertThat(group("mine-" + token)).isNotNull().isEqualTo(group("base-" + token));
        assertThat(states(second)).containsExactly("unchanged");
        assertThat(again.path("importId").isNull()).isTrue();
    }

    @Test
    void an_unticked_file_of_an_existing_post_is_still_a_target() throws Exception {
        create(authorUser, "base-" + token, "en");
        MockMultipartFile linking = post("vi-" + token, "vi", "base-" + token);
        MockMultipartFile existing = post("base-" + token, "en", null);
        JsonNode preview = preview(author, linking, existing);

        apply(author, manifest(preview, true, false), linking, existing).andExpect(status().isOk());

        assertThat(group("vi-" + token)).isNotNull().isEqualTo(group("base-" + token));
    }

    @Test
    void a_link_that_already_exists_with_a_published_post_of_another_author_is_unchanged_for_the_author()
            throws Exception {
        UUID mine = create(authorUser, "mine-" + token, "vi");
        UUID theirs = create(otherAuthorUser, "theirs-" + token, "en");
        translationService.link(mine, theirs, adminUser.getId(), true);
        publish("theirs-" + token);
        MockMultipartFile upload = post("mine-" + token, "vi", "theirs-" + token);

        JsonNode preview = preview(author, upload);

        assertThat(states(preview)).containsExactly("unchanged");
    }

    // --- Links that are refused -----------------------------------------------------------------------------

    @Test
    void an_unknown_slug_and_someone_elses_post_get_the_same_single_problem() throws Exception {
        create(otherAuthorUser, "theirs-" + token, "en");

        JsonNode unknown = preview(author, post("a-" + token, "vi", "nobody-" + token))
                .path("files")
                .get(0);
        JsonNode foreign = preview(author, post("a-" + token, "vi", "theirs-" + token))
                .path("files")
                .get(0);

        assertThat(unknown.path("state").asString()).isEqualTo("error");
        assertThat(unknown.path("problems").size()).isEqualTo(1);
        assertThat(unknown.path("problems").get(0).path("key").asString()).isEqualTo("translation_of");
        assertThat(unknown.path("problems").get(0).path("line").asInt()).isEqualTo(4);
        assertThat(unknown.path("problems").get(0).path("message").asString()).isEqualTo(UNKNOWN);
        assertThat(foreign.path("problems")).isEqualTo(unknown.path("problems"));
        assertThat(foreign.path("state").asString()).isEqualTo("error");
    }

    @Test
    void an_unknown_slug_is_the_same_problem_for_an_administrator() throws Exception {
        assertThat(problem(admin, post("a-" + token, "vi", "nobody-" + token))).isEqualTo(UNKNOWN);
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void itself_and_the_same_language_are_problems(boolean asAdmin) throws Exception {
        String caller = asAdmin ? admin : author;
        create(authorUser, "base-" + token, "en");

        assertThat(problem(caller, post("a-" + token, "vi", "a-" + token)))
                .isEqualTo("a post cannot be a translation of itself");
        assertThat(problem(caller, post("a-" + token, "en", "base-" + token)))
                .isEqualTo("both posts are in the same language");
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void a_group_that_has_the_language_and_two_different_groups_are_problems(boolean asAdmin) throws Exception {
        String caller = asAdmin ? admin : author;
        UUID en = create(authorUser, "en-" + token, "en");
        UUID vi = create(authorUser, "vi-" + token, "vi");
        UUID en2 = create(authorUser, "en2-" + token, "en");
        UUID vi2 = create(authorUser, "vi2-" + token, "vi");
        translationService.link(en, vi, authorUser.getId(), false);
        translationService.link(en2, vi2, authorUser.getId(), false);

        assertThat(problem(caller, post("new-" + token, "vi", "en-" + token)))
                .isEqualTo("the other translations already have a post in this language");
        assertThat(problem(caller, post("vi2-" + token, "vi", "en-" + token)))
                .isEqualTo("both posts already belong to different sets of translations");
    }

    @Test
    void two_files_that_want_the_same_place_in_a_group_are_judged_in_order() throws Exception {
        create(authorUser, "base-" + token, "en");

        JsonNode files = preview(
                        author,
                        post("one-" + token, "vi", "base-" + token),
                        post("two-" + token, "vi", "base-" + token))
                .path("files");

        assertThat(files.get(0).path("state").asString()).isEqualTo("new");
        assertThat(files.get(1).path("state").asString()).isEqualTo("error");
        assertThat(files.get(1).path("problems").get(0).path("message").asString())
                .isEqualTo("the other translations already have a post in this language");
    }

    @Test
    void an_author_cannot_link_into_a_group_with_another_authors_post_and_an_admin_can() throws Exception {
        UUID mine = create(authorUser, "mine-" + token, "en");
        UUID theirs = create(otherAuthorUser, "theirs-" + token, "vi");
        translationService.link(mine, theirs, adminUser.getId(), true);
        create(authorUser, "lone-" + token, "vi");

        assertThat(problem(author, post("lone-" + token, "vi", "mine-" + token)))
                .isEqualTo("the translations of one of the two posts include a post of another author");
        // The admin meets the next rule instead: the group has a post in that language.
        assertThat(problem(admin, post("lone-" + token, "vi", "mine-" + token)))
                .isEqualTo("the other translations already have a post in this language");
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void a_target_file_with_problems_is_a_problem_of_the_linking_file_and_so_on_along_the_chain(boolean asAdmin)
            throws Exception {
        String caller = asAdmin ? admin : author;
        JsonNode files = preview(
                        caller, post("a-" + token, "vi", "b-" + token), post("b-" + token, "en", "nobody-" + token))
                .path("files");

        assertThat(files.get(0).path("state").asString()).isEqualTo("error");
        assertThat(files.get(0).path("problems").get(0).path("message").asString())
                .isEqualTo("the post it translates is in file 2, which has problems");
        assertThat(files.get(1).path("problems").get(0).path("message").asString())
                .isEqualTo(UNKNOWN);
        assertThat(count("select count(*) from posts where slug like ?", "%-" + token))
                .isZero();
    }

    @Test
    void an_unticked_new_target_file_refuses_the_apply_and_nothing_is_written() throws Exception {
        MockMultipartFile vi = post("vi-" + token, "vi", "en-" + token);
        MockMultipartFile en = post("en-" + token, "en", null);
        JsonNode preview = preview(author, vi, en);

        ResultActions result = apply(author, manifest(preview, true, false), vi, en);

        result.andExpect(status().isBadRequest());
        JsonNode error = objectMapper.readTree(body(result)).path("error");
        assertThat(error.path("code").asString()).isEqualTo("POST_IMPORT_INVALID");
        assertThat(error.path("message").asString())
                .isEqualTo("File 1 line 4 translation_of: the post it translates is in file 2, which is not selected")
                .doesNotContain(token);
        assertThat(count("select count(*) from posts where slug like ?", "%-" + token))
                .isZero();
    }

    @Test
    void a_target_that_is_gone_at_apply_time_is_out_of_date() throws Exception {
        UUID base = create(authorUser, "base-" + token, "en");
        MockMultipartFile vi = post("vi-" + token, "vi", "base-" + token);
        JsonNode preview = preview(author, vi);
        postService.delete(base);

        ResultActions result = apply(author, manifest(preview), vi);

        result.andExpect(status().isConflict());
        assertThat(objectMapper
                        .readTree(body(result))
                        .path("error")
                        .path("code")
                        .asString())
                .isEqualTo("POST_IMPORT_PREVIEW_OUT_OF_DATE");
    }

    @Test
    void two_imports_that_link_to_the_same_post_at_once_end_with_one_link_and_one_refusal() throws Exception {
        create(authorUser, "base-" + token, "en");
        MockMultipartFile one = post("one-" + token, "vi", "base-" + token);
        MockMultipartFile two = post("two-" + token, "vi", "base-" + token);
        String manifestOne = manifest(preview(author, one));
        String manifestTwo = manifest(preview(author, two));
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> first = pool.submit(() -> {
                start.await();
                return apply(author, manifestOne, one).andReturn().getResponse().getStatus();
            });
            Future<Integer> second = pool.submit(() -> {
                start.await();
                return apply(author, manifestTwo, two).andReturn().getResponse().getStatus();
            });
            start.countDown();

            assertThat(List.of(first.get(60, TimeUnit.SECONDS), second.get(60, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 409);
        } finally {
            pool.shutdownNow();
        }
        assertThat(members(group("base-" + token))).hasSize(2);
    }

    // --- Helpers --------------------------------------------------------------------------------------------

    private UUID create(User owner, String slug, String language) {
        return postService
                .create(
                        owner.getId(),
                        new PostCreateRequest("Title " + slug, null, BODY, null, Set.of(), slug, language))
                .id();
    }

    private void publish(String slug) {
        jdbcTemplate.update("update posts set status = 'PUBLISHED', published_at = now() where slug = ?", slug);
    }

    private static MockMultipartFile post(String slug, String language, String translationOf) {
        // The title is the stored one of a post made by create(), so only the link can differ.
        String text = "---\ntitle: Title " + slug + "\nslug: " + slug + "\n"
                + (translationOf == null ? "" : "translation_of: " + translationOf + "\n")
                + "language: " + language + "\n"
                + "---\n\n" + BODY;
        return new MockMultipartFile("file", slug + ".md", "text/markdown", text.getBytes(UTF_8));
    }

    private String problem(String bearer, MockMultipartFile file) throws Exception {
        JsonNode previewed = preview(bearer, file).path("files").get(0);
        assertThat(previewed.path("state").asString()).isEqualTo("error");
        assertThat(previewed.path("problems").size()).isEqualTo(1);
        return previewed.path("problems").get(0).path("message").asString();
    }

    private UUID postId(String slug) {
        return jdbcTemplate.queryForObject("select id from posts where slug = ?", UUID.class, slug);
    }

    private UUID group(String slug) {
        return jdbcTemplate.queryForObject("select translation_group_id from posts where slug = ?", UUID.class, slug);
    }

    private List<UUID> members(UUID group) {
        return jdbcTemplate.queryForList("select id from posts where translation_group_id = ?", UUID.class, group);
    }

    private long count(String sql, Object argument) {
        return jdbcTemplate.queryForObject(sql, Long.class, argument);
    }

    private JsonNode logItems(long importId) throws Exception {
        return objectMapper.readTree(jdbcTemplate.queryForObject(
                "select cast(items as text) from post_import_log where id = ?", String.class, importId));
    }

    private static List<UUID> ids(JsonNode array) {
        List<UUID> ids = new ArrayList<>();
        array.forEach(id -> ids.add(UUID.fromString(id.asString())));
        return ids;
    }

    private static List<String> states(JsonNode preview) {
        List<String> states = new ArrayList<>();
        preview.path("files").forEach(file -> states.add(file.path("state").asString()));
        return states;
    }

    private JsonNode preview(String bearer, MockMultipartFile... files) throws Exception {
        MockMultipartHttpServletRequestBuilder request = multipart(BASE + "/preview");
        for (MockMultipartFile file : files) {
            request.file(file);
        }
        request.header("Authorization", bearer);
        return data(mockMvc.perform(request).andExpect(status().isOk()));
    }

    /** The manifest of the preview; without a selection every file is ticked. */
    private String manifest(JsonNode preview, boolean... selected) {
        ArrayNode items = objectMapper.createArrayNode();
        for (int i = 0; i < preview.path("files").size(); i++) {
            JsonNode file = preview.path("files").get(i);
            ObjectNode item = items.addObject();
            item.put("sha256", file.path("sha256").asString());
            item.put("selected", selected.length == 0 || selected[i]);
            if (file.path("previewState").isNull()) {
                item.putNull("state");
            } else {
                item.put("state", file.path("previewState").asString());
            }
        }
        return objectMapper.writeValueAsString(items);
    }

    private ResultActions apply(String bearer, String manifest, MockMultipartFile... files) throws Exception {
        MockMultipartHttpServletRequestBuilder request = multipart(BASE + "/apply");
        for (MockMultipartFile file : files) {
            request.file(file);
        }
        request.param("manifest", manifest);
        request.header("Authorization", bearer);
        return mockMvc.perform(request);
    }

    private JsonNode data(ResultActions result) throws Exception {
        return objectMapper.readTree(body(result)).path("data");
    }

    private static String body(ResultActions result) throws Exception {
        return result.andReturn().getResponse().getContentAsString(UTF_8);
    }
}
