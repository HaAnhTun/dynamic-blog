package com.blog.postimport;

import static com.blog.support.ZipPackages.article;
import static com.blog.support.ZipPackages.image;
import static com.blog.support.ZipPackages.zip;
import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.blog.category.dto.CategoryRequest;
import com.blog.category.service.CategoryService;
import com.blog.post.dto.PostCreateRequest;
import com.blog.post.dto.PostUpdateRequest;
import com.blog.post.service.PostService;
import com.blog.post.service.PostTranslationService;
import com.blog.series.dto.SeriesRequest;
import com.blog.series.service.SeriesService;
import com.blog.support.AbstractIntegrationTest;
import com.blog.support.AuthTestSupport;
import com.blog.tag.dto.TagRequest;
import com.blog.tag.service.TagService;
import com.blog.user.entity.User;
import com.blog.user.entity.UserRole;
import com.blog.user.repository.UserRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.slf4j.LoggerFactory;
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
 * Undo of the caller's latest post import through the HTTP API, with the real filter chain and a real database: an untouched
 * import is put back completely (new drafts gone, updated posts with their text, category, tags, series place and cover as
 * before, the links it made removed), and an import in which anything was changed since, or whose earlier state is gone, is
 * refused as a whole with a count only. The status says the same as the undo.
 *
 * Every test has its own accounts and puts a random token into every slug and name: the database is shared and never cleaned.
 */
@AutoConfigureMockMvc
class PostImportUndoIT extends AbstractIntegrationTest {

    private static final String BASE = "/api/v1/admin/post-import";
    private static final String STORED = "The stored body of the post.\n";
    private static final String NEW = "A new body from the file.\n";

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

    @Autowired
    private CategoryService categoryService;

    @Autowired
    private TagService tagService;

    @Autowired
    private SeriesService seriesService;

    @Autowired
    private UserRepository userRepository;

    private User adminUser;
    private User authorUser;
    private String admin;
    private String author;
    private String token;

    @BeforeEach
    void setUp() {
        token = UUID.randomUUID().toString().substring(0, 8);
        adminUser = auth.createAccount("post-undo-admin-" + token + "@blog.local", UserRole.ADMIN);
        admin = auth.bearerFor(adminUser);
        authorUser = auth.createAuthor("post-undo-author-" + token + "@blog.local");
        author = auth.bearerFor(authorUser);
    }

    // --- An untouched import is put back -----------------------------------------------------------------------

    @Test
    void an_untouched_import_is_undone_completely() throws Exception {
        UUID oldCategory = category("Old category ");
        UUID oldTag = tag("old-tag-");
        UUID updated = create(authorUser, "updated-" + token, "en", oldCategory, Set.of(oldTag));
        // An edit a moment ago, inside the window that merges saves: its revision must not swallow the import's.
        postService.update(
                updated,
                new PostUpdateRequest("Title updated-" + token, null, STORED, oldCategory, Set.of(oldTag), null),
                authorUser.getId());
        String before = "Text just before the import.\n";
        postService.update(
                updated,
                new PostUpdateRequest("Title updated-" + token, null, before, oldCategory, Set.of(oldTag), null),
                authorUser.getId());
        MockMultipartFile change = markdown(
                "u.md",
                NEW,
                "title: Changed " + token,
                "slug: updated-" + token,
                "category: New category " + token,
                "tags: new-tag-" + token);
        MockMultipartFile packaged = zipped(
                "n.zip",
                "![A picture](assets/picture.png)\n",
                "title: New " + token,
                "slug: new-" + token,
                "language: vi",
                "cover: assets/cover.png",
                "translation_of: updated-" + token);
        JsonNode applied = apply(author, change, packaged);
        long importId = applied.path("importId").asLong();
        UUID created = postId("new-" + token);
        assertThat(mediaCount(created)).isEqualTo(1);
        assertThat(group("updated-" + token)).isNotNull();
        assertThat(undoable(author)).isTrue();

        JsonNode undone = data(undo(author, importId).andExpect(status().isOk()));

        assertThat(undone.path("importId").asLong()).isEqualTo(importId);
        assertThat(undone.path("deleted").asInt()).isEqualTo(1);
        assertThat(undone.path("restored").asInt()).isEqualTo(1);
        assertThat(count("select count(*) from posts where id = ?", created)).isZero();
        assertThat(mediaCount(created)).isZero();
        Map<String, Object> row = row(updated);
        assertThat(row.get("title")).isEqualTo("Title updated-" + token);
        assertThat(row.get("content")).isEqualTo(before);
        assertThat(row.get("category_id")).isEqualTo(oldCategory);
        assertThat(row.get("translation_group_id")).isNull();
        assertThat(tagIds(updated)).containsExactly(oldTag);
        // The imported text stays available as a revision.
        assertThat(count("select count(*) from post_revisions where post_id = ? and content = '" + NEW + "'", updated))
                .isEqualTo(1);
        // The categories and tags the import created stay.
        assertThat(count("select count(*) from categories where name = ?", "New category " + token))
                .isEqualTo(1);
        assertThat(count(
                        "select count(*) from post_import_log where id = ? and undone_at is not null and undone_by is not null",
                        importId))
                .isEqualTo(1);
        JsonNode last = data(statusCall(author)).path("lastImport");
        assertThat(last.path("undone").asBoolean()).isTrue();
        assertThat(last.path("undoable").asBoolean()).isFalse();
        assertError(undo(author, importId), 404, "POST_IMPORT_NOTHING_TO_UNDO");
    }

    @Test
    void a_series_is_put_back_as_it_was_and_a_cover_the_import_added_is_removed() throws Exception {
        UUID first = seriesService
                .create(new SeriesRequest("First series " + token, null, null))
                .id();
        UUID second = seriesService
                .create(new SeriesRequest("Second series " + token, null, null))
                .id();
        UUID moved = create(authorUser, "moved-" + token, "en", null, Set.of());
        UUID neighbour = create(authorUser, "neighbour-" + token, "en", null, Set.of());
        UUID later = create(authorUser, "later-" + token, "en", null, Set.of());
        seriesService.placeByPart(first, neighbour, 1);
        seriesService.placeByPart(first, moved, 2);
        seriesService.placeByPart(second, later, 5);
        // Moves a post from one series to the other, before the member it has, and adds a new post before both.
        MockMultipartFile move = zipped(
                "m.zip",
                STORED,
                "title: Title moved-" + token,
                "slug: moved-" + token,
                "series: Second series " + token,
                "series_part: 3",
                "cover: assets/cover.png");
        MockMultipartFile added = markdown(
                "a.md",
                NEW,
                "title: Added " + token,
                "slug: added-" + token,
                "series: Second series " + token,
                "series_part: 1");
        long importId = apply(admin, move, added).path("importId").asLong();
        assertThat(row(moved).get("series_id")).isEqualTo(second);
        assertThat(row(moved).get("cover_media_id")).isNotNull();

        undo(admin, importId).andExpect(status().isOk());

        assertThat(row(moved).get("series_id")).isEqualTo(first);
        assertThat(row(moved).get("series_part")).isEqualTo(2);
        assertThat(row(moved).get("series_position")).isEqualTo(2);
        assertThat(row(moved).get("cover_media_id")).isNull();
        assertThat(mediaCount(moved)).isZero();
        assertThat(row(neighbour).get("series_position")).isEqualTo(1);
        assertThat(row(later).get("series_id")).isEqualTo(second);
        assertThat(row(later).get("series_part")).isEqualTo(5);
        assertThat(count("select count(*) from posts where series_id = ?", second))
                .isEqualTo(1);
    }

    @Test
    void a_series_the_import_created_stays_and_the_post_leaves_it() throws Exception {
        UUID existing = create(authorUser, "joins-" + token, "en", null, Set.of());
        MockMultipartFile join = markdown(
                "j.md",
                STORED,
                "title: Title joins-" + token,
                "slug: joins-" + token,
                "series: Made by import " + token,
                "series_part: 1");
        long importId = apply(admin, join).path("importId").asLong();

        undo(admin, importId).andExpect(status().isOk());

        assertThat(row(existing).get("series_id")).isNull();
        assertThat(row(existing).get("series_part")).isNull();
        assertThat(count("select count(*) from series where title = ?", "Made by import " + token))
                .isEqualTo(1);
    }

    @Test
    void a_link_between_two_existing_posts_is_removed_from_both() throws Exception {
        UUID vi = create(authorUser, "vi-" + token, "vi", null, Set.of());
        UUID en = create(authorUser, "en-" + token, "en", null, Set.of());
        long importId = apply(
                        author,
                        markdown(
                                "v.md",
                                STORED,
                                "title: Title vi-" + token,
                                "slug: vi-" + token,
                                "translation_of: en-" + token))
                .path("importId")
                .asLong();
        assertThat(row(en).get("translation_group_id")).isNotNull();

        undo(author, importId).andExpect(status().isOk());

        assertThat(row(vi).get("translation_group_id")).isNull();
        assertThat(row(en).get("translation_group_id")).isNull();
    }

    // --- A touched import is refused as a whole --------------------------------------------------------------

    /** What happens after the import that makes its undo refuse. */
    enum Since {
        DRAFT_EDITED,
        DRAFT_PUBLISHED,
        DRAFT_DELETED,
        DRAFT_GOT_A_COVER,
        DRAFT_GOT_A_REVISION,
        DRAFT_GOT_A_BODY_IMAGE,
        DRAFT_GOT_A_TRANSLATION,
        UPDATED_POST_EDITED,
        UPDATED_POST_PUBLISHED,
        PREVIOUS_REVISION_GONE,
        PREVIOUS_CATEGORY_GONE,
        PREVIOUS_TAG_GONE,
        LOG_FROM_BEFORE_UNDO
    }

    @ParameterizedTest
    @EnumSource(Since.class)
    void an_import_touched_since_is_refused_as_a_whole(Since since) throws Exception {
        UUID oldCategory = category("Old category ");
        UUID oldTag = tag("old-tag-");
        UUID updated = create(authorUser, "updated-" + token, "en", oldCategory, Set.of(oldTag));
        long importId = apply(
                        author,
                        markdown("n.md", STORED, "title: Draft " + token, "slug: draft-" + token, "language: vi"),
                        markdown(
                                "u.md",
                                NEW,
                                "title: Title updated-" + token,
                                "slug: updated-" + token,
                                "category: New category " + token,
                                "tags: new-tag-" + token))
                .path("importId")
                .asLong();
        UUID draft = postId("draft-" + token);
        UUID importedCategory = (UUID) row(updated).get("category_id");

        switch (since) {
            case DRAFT_EDITED -> jdbcTemplate.update("update posts set title = 'Edited' where id = ?", draft);
            case DRAFT_PUBLISHED ->
                jdbcTemplate.update("update posts set status = 'PUBLISHED', published_at = now() where id = ?", draft);
            case DRAFT_DELETED -> postService.delete(draft);
            case DRAFT_GOT_A_COVER -> uploadCover(author, draft);
            case DRAFT_GOT_A_REVISION -> {
                // Edited and put back: the post reads as the import left it, but its history holds someone's work.
                postService.update(draft, edit("Other"), authorUser.getId());
                jdbcTemplate.update(
                        "update posts set title = ?, content = ? where id = ?", "Draft " + token, STORED, draft);
            }
            case DRAFT_GOT_A_BODY_IMAGE ->
                mockMvc.perform(multipart("/api/v1/admin/posts/" + draft + "/images")
                                .file(new MockMultipartFile("file", "p.png", "image/png", image("opaque.png")))
                                .header("Authorization", author))
                        .andExpect(status().isOk());
            case DRAFT_GOT_A_TRANSLATION -> {
                UUID other = create(authorUser, "other-" + token, "en", null, Set.of());
                translationService.link(draft, other, authorUser.getId(), false);
            }
            case UPDATED_POST_EDITED ->
                jdbcTemplate.update("update posts set content = 'Edited' where id = ?", updated);
            case UPDATED_POST_PUBLISHED ->
                jdbcTemplate.update(
                        "update posts set status = 'PUBLISHED', published_at = now() where id = ?", updated);
            case PREVIOUS_REVISION_GONE -> jdbcTemplate.update("delete from post_revisions where post_id = ?", updated);
            case PREVIOUS_CATEGORY_GONE -> categoryService.delete(oldCategory);
            case PREVIOUS_TAG_GONE -> tagService.delete(oldTag);
            case LOG_FROM_BEFORE_UNDO ->
                jdbcTemplate.update(
                        "update post_import_log set items = (select jsonb_agg(item - 'undoVersion') from jsonb_array_elements(items) item) where id = ?",
                        importId);
        }
        Map<String, Object> updatedRow = row(updated);
        long posts = count("select count(*) from posts where author_id = ?", authorUser.getId());

        assertThat(undoable(author)).isFalse();
        ResultActions refused = undo(author, importId);

        assertError(refused, 409, "POST_IMPORT_UNDO_CONFLICT");
        assertThat(message(refused))
                .startsWith(since == Since.LOG_FROM_BEFORE_UNDO ? "2 posts" : "1 post ")
                .doesNotContain(token);
        // Nothing was undone: not even the file that was still as the import left it.
        assertThat(row(updated)).isEqualTo(updatedRow);
        assertThat(count("select count(*) from posts where author_id = ?", authorUser.getId()))
                .isEqualTo(posts);
        assertThat(count("select count(*) from post_import_log where id = ? and undone_at is null", importId))
                .isEqualTo(1);
        assertThat(importedCategory).isNotEqualTo(oldCategory);
    }

    @Test
    void an_import_that_replaced_a_cover_is_refused() throws Exception {
        UUID existing = create(authorUser, "covered-" + token, "en", null, Set.of());
        uploadCover(author, existing);
        MockMultipartFile upload = zipped(
                "c.zip",
                STORED,
                "title: Title covered-" + token,
                "slug: covered-" + token,
                "cover: assets/cover.png",
                "cover_alt: Another description");
        long importId = apply(author, upload).path("importId").asLong();

        assertThat(undoable(author)).isFalse();
        assertError(undo(author, importId), 409, "POST_IMPORT_UNDO_CONFLICT");
    }

    @Test
    void a_previous_series_part_taken_since_refuses_the_undo() throws Exception {
        UUID first = seriesService
                .create(new SeriesRequest("First series " + token, null, null))
                .id();
        UUID moved = create(authorUser, "moved-" + token, "en", null, Set.of());
        seriesService.placeByPart(first, moved, 2);
        long importId = apply(
                        admin,
                        markdown(
                                "m.md",
                                STORED,
                                "title: Title moved-" + token,
                                "slug: moved-" + token,
                                "series: Second series " + token,
                                "series_part: 1"))
                .path("importId")
                .asLong();
        seriesService.placeByPart(first, create(authorUser, "taker-" + token, "en", null, Set.of()), 2);

        assertThat(undoable(admin)).isFalse();
        assertError(undo(admin, importId), 409, "POST_IMPORT_UNDO_CONFLICT");
    }

    // --- Who may undo what -------------------------------------------------------------------------------------

    @Test
    void only_the_callers_own_latest_import_can_be_undone() throws Exception {
        long first = apply(author, markdown("a.md", STORED, "title: A " + token, "slug: a-" + token))
                .path("importId")
                .asLong();
        long second = apply(author, markdown("b.md", STORED, "title: B " + token, "slug: b-" + token))
                .path("importId")
                .asLong();

        assertError(undo(admin, first), 404, "POST_IMPORT_NOTHING_TO_UNDO");
        assertError(undo(author, first), 409, "POST_IMPORT_UNDO_CONFLICT");
        undo(author, second).andExpect(status().isOk());
        // The one before is not offered next.
        assertError(undo(author, first), 409, "POST_IMPORT_UNDO_CONFLICT");
        assertThat(undoable(author)).isFalse();
        assertThat(count("select count(*) from posts where slug = ?", "a-" + token))
                .isEqualTo(1);
    }

    @Test
    void an_administrator_who_is_now_an_author_cannot_undo_an_update_of_anothers_post() throws Exception {
        UUID theirs = create(authorUser, "theirs-" + token, "en", null, Set.of());
        long importId = apply(admin, markdown("t.md", NEW, "title: Title theirs-" + token, "slug: theirs-" + token))
                .path("importId")
                .asLong();
        auth.setRole(adminUser.getId(), UserRole.AUTHOR);
        String demoted =
                auth.bearerFor(userRepository.findById(adminUser.getId()).orElseThrow());

        assertThat(undoable(demoted)).isFalse();
        assertError(undo(demoted, importId), 409, "POST_IMPORT_UNDO_CONFLICT");
        assertThat(row(theirs).get("content")).isEqualTo(NEW);
    }

    @Test
    void an_author_who_linked_as_an_administrator_cannot_take_apart_a_set_with_anothers_post() throws Exception {
        UUID theirs = create(authorUser, "theirs-" + token, "en", null, Set.of());
        long importId = apply(
                        admin,
                        markdown(
                                "m.md",
                                STORED,
                                "title: Mine " + token,
                                "slug: mine-" + token,
                                "language: vi",
                                "translation_of: theirs-" + token))
                .path("importId")
                .asLong();
        auth.setRole(adminUser.getId(), UserRole.AUTHOR);
        String demoted =
                auth.bearerFor(userRepository.findById(adminUser.getId()).orElseThrow());

        assertThat(undoable(demoted)).isFalse();
        assertError(undo(demoted, importId), 409, "POST_IMPORT_UNDO_CONFLICT");
        assertThat(row(theirs).get("translation_group_id")).isNotNull();
    }

    // --- No values ---------------------------------------------------------------------------------------------

    @Test
    void no_log_line_and_no_answer_of_an_undo_holds_a_value_of_a_post() throws Exception {
        String marker = "Secret" + token;
        String lower = marker.toLowerCase(java.util.Locale.ROOT);
        create(authorUser, "kept-" + lower, "en", null, Set.of());
        long importId = apply(
                        author,
                        markdown(
                                marker + ".md",
                                NEW + marker + "\n",
                                "title: " + marker,
                                "slug: new-" + lower,
                                "category: " + marker,
                                "tags: " + marker),
                        markdown("k.md", marker + "\n", "title: " + marker + " two", "slug: kept-" + lower))
                .path("importId")
                .asLong();
        Logger root = (Logger) LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME);
        Logger imports = (Logger) LoggerFactory.getLogger("com.blog.postimport");
        Level previous = imports.getLevel();
        ListAppender<ILoggingEvent> logs = new ListAppender<>();
        logs.start();
        root.addAppender(logs);
        imports.setLevel(Level.DEBUG);
        List<String> answers = new ArrayList<>();
        try {
            jdbcTemplate.update("update posts set status = 'ARCHIVED' where slug = ?", "new-" + lower);
            answers.add(body(undo(author, importId).andExpect(status().isConflict())));
            jdbcTemplate.update("update posts set status = 'DRAFT' where slug = ?", "new-" + lower);
            answers.add(body(undo(author, importId).andExpect(status().isOk())));
        } finally {
            root.detachAppender(logs);
            imports.setLevel(previous);
        }

        assertThat(logs.list)
                .anySatisfy(event -> assertThat(event.getFormattedMessage()).contains("post import undone"));
        for (ILoggingEvent event : logs.list) {
            assertThat(event.getFormattedMessage()).doesNotContain(marker, lower);
        }
        for (String answer : answers) {
            assertThat(answer).isNotEmpty().doesNotContain(marker, lower);
        }
    }

    // --- Helpers ----------------------------------------------------------------------------------------------

    private UUID create(User owner, String slug, String language, UUID category, Set<UUID> tags) {
        return postService
                .create(
                        owner.getId(),
                        new PostCreateRequest("Title " + slug, null, STORED, category, tags, slug, language))
                .id();
    }

    private UUID category(String prefix) {
        return categoryService.create(new CategoryRequest(prefix + token, null)).id();
    }

    private UUID tag(String prefix) {
        return tagService.create(new TagRequest(prefix + token)).id();
    }

    private PostUpdateRequest edit(String title) {
        return new PostUpdateRequest(title, null, "Other text.\n", null, Set.of(), null);
    }

    private void uploadCover(String bearer, UUID postId) throws Exception {
        mockMvc.perform(multipart("/api/v1/admin/posts/" + postId + "/cover")
                        .file(new MockMultipartFile("file", "c.png", "image/png", image("opaque.png")))
                        .header("Authorization", bearer))
                .andExpect(status().isOk());
    }

    private static MockMultipartFile markdown(String name, String text, String... frontMatter) {
        String file = "---\n" + String.join("\n", frontMatter) + "\n---\n\n" + text;
        return new MockMultipartFile("file", name, "text/markdown", file.getBytes(UTF_8));
    }

    /** A package of the article and, under the paths the article names, one small picture each. */
    private static MockMultipartFile zipped(String name, String text, String... frontMatter) {
        var builder = zip().add("article.md", article(text, frontMatter));
        if (text.contains("assets/picture.png")) {
            builder.add("assets/picture.png", image("opaque.png"));
        }
        if (String.join("\n", frontMatter).contains("assets/cover.png")) {
            builder.add("assets/cover.png", image("opaque.png"));
        }
        return new MockMultipartFile("file", name, "application/zip", builder.build());
    }

    /** Previews and applies the files with every one ticked, and returns the answer of the apply. */
    private JsonNode apply(String bearer, MockMultipartFile... files) throws Exception {
        MockMultipartHttpServletRequestBuilder previewRequest = multipart(BASE + "/preview");
        for (MockMultipartFile file : files) {
            previewRequest.file(file);
        }
        JsonNode preview = data(
                mockMvc.perform(previewRequest.header("Authorization", bearer)).andExpect(status().isOk()));
        ArrayNode items = objectMapper.createArrayNode();
        for (JsonNode file : preview.path("files")) {
            assertThat(file.path("problems").size()).as(file.toString()).isZero();
            ObjectNode item = items.addObject();
            item.put("sha256", file.path("sha256").asString());
            item.put("selected", true);
            if (file.path("previewState").isNull()) {
                item.putNull("state");
            } else {
                item.put("state", file.path("previewState").asString());
            }
        }
        MockMultipartHttpServletRequestBuilder request = multipart(BASE + "/apply");
        for (MockMultipartFile file : files) {
            request.file(file);
        }
        request.param("manifest", objectMapper.writeValueAsString(items));
        return data(mockMvc.perform(request.header("Authorization", bearer)).andExpect(status().isOk()));
    }

    private ResultActions undo(String bearer, long importId) throws Exception {
        return mockMvc.perform(
                post(BASE + "/undo").param("importId", Long.toString(importId)).header("Authorization", bearer));
    }

    private ResultActions statusCall(String bearer) throws Exception {
        return mockMvc.perform(get(BASE + "/status").header("Authorization", bearer));
    }

    private boolean undoable(String bearer) throws Exception {
        return data(statusCall(bearer)).path("lastImport").path("undoable").asBoolean();
    }

    private Map<String, Object> row(UUID postId) {
        return jdbcTemplate.queryForMap(
                "select title, content, category_id, translation_group_id, series_id, series_position, series_part,"
                        + " cover_media_id from posts where id = ?",
                postId);
    }

    private UUID postId(String slug) {
        return jdbcTemplate.queryForObject("select id from posts where slug = ?", UUID.class, slug);
    }

    private UUID group(String slug) {
        return jdbcTemplate.queryForObject("select translation_group_id from posts where slug = ?", UUID.class, slug);
    }

    private List<UUID> tagIds(UUID postId) {
        return jdbcTemplate.queryForList("select tag_id from post_tags where post_id = ?", UUID.class, postId);
    }

    private long mediaCount(UUID postId) {
        return count("select count(*) from media where post_id = ?", postId);
    }

    private long count(String sql, Object argument) {
        return jdbcTemplate.queryForObject(sql, Long.class, argument);
    }

    private JsonNode data(ResultActions result) throws Exception {
        return objectMapper.readTree(body(result)).path("data");
    }

    private static String body(ResultActions result) throws Exception {
        return result.andReturn().getResponse().getContentAsString(UTF_8);
    }

    private String message(ResultActions result) throws Exception {
        return objectMapper.readTree(body(result)).path("error").path("message").asString();
    }

    private void assertError(ResultActions result, int status, String code) throws Exception {
        result.andExpect(status().is(status));
        assertThat(objectMapper
                        .readTree(body(result))
                        .path("error")
                        .path("code")
                        .asString())
                .isEqualTo(code);
    }
}
