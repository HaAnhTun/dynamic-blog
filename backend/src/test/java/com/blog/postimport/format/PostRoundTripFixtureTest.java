package com.blog.postimport.format;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The round trip between the download and the import, on one fixture both sides read: {@code fixtures/post-roundtrip/cases.json}
 * holds posts and the exact file the download writes for each. {@code frontend/lib/post-markdown.test.ts} holds the TypeScript
 * writer to that file; here the Java parser must read it back as the same post in the normal form an import compares in, so that
 * an unedited download is unchanged, and the Java writer (the ZIP package) must write the same text.
 */
class PostRoundTripFixtureTest {

    private static final Path FIXTURE = Path.of("..", "fixtures", "post-roundtrip", "cases.json");

    static Stream<Named<JsonNode>> cases() {
        try {
            JsonNode cases = JsonMapper.builder()
                    .build()
                    .readTree(Files.readString(FIXTURE, UTF_8))
                    .path("cases");
            assertThat(cases.size()).isGreaterThanOrEqualTo(8);
            List<Named<JsonNode>> named = new ArrayList<>();
            cases.forEach(one -> named.add(Named.of(one.path("name").asString(), one)));
            return named.stream();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @ParameterizedTest
    @MethodSource("cases")
    void the_parser_reads_the_download_back_as_the_same_post(JsonNode one) {
        JsonNode post = one.path("post");

        ParsedPost parsed = PostMarkdownParser.parse(
                1, "a-post.md", PostFile.decode(one.path("file").asString().getBytes(UTF_8)));

        assertThat(parsed.problems()).isEmpty();
        assertThat(parsed.ignored()).isEmpty();
        PostFileValues values = parsed.values();
        assertThat(values.title())
                .isEqualTo(PostNormalForm.line(post.path("title").asString()));
        assertThat(PostNormalForm.line(values.excerpt())).isEqualTo(PostNormalForm.line(text(post, "excerpt")));
        assertThat(PostNormalForm.line(values.category())).isEqualTo(PostNormalForm.line(text(post, "category")));
        assertThat(values.tags())
                .containsExactlyElementsOf(strings(post.path("tags")).stream()
                        .map(PostNormalForm::tag)
                        .toList());
        assertThat(values.slug()).isEqualTo(text(post, "slug"));
        assertThat(values.language()).isEqualTo(text(post, "language"));
        assertThat(values.translationOf()).isEqualTo(publishedSibling(post));
        assertThat(values.featured()).isEqualTo(post.path("featured").asBoolean());
        assertThat(values.status()).isEqualTo(post.path("status").asString());
        assertThat(PostNormalForm.content(values.content()))
                .isEqualTo(PostNormalForm.content(post.path("content").asString()));
    }

    @ParameterizedTest
    @MethodSource("cases")
    void the_java_writer_writes_the_same_file_as_the_download(JsonNode one) {
        JsonNode post = one.path("post");

        String written = PostMarkdownWriter.write(new PostFileValues(
                post.path("title").asString(),
                text(post, "slug"),
                text(post, "language"),
                text(post, "excerpt"),
                text(post, "category"),
                strings(post.path("tags")),
                post.path("featured").asBoolean(),
                post.path("status").asString(),
                publishedSibling(post),
                post.path("content").asString()));

        assertThat(written).isEqualTo(one.path("file").asString());
    }

    private static String text(JsonNode post, String key) {
        JsonNode value = post.path(key);
        return value.isString() ? value.asString() : null;
    }

    private static List<String> strings(JsonNode array) {
        List<String> values = new ArrayList<>();
        array.forEach(value -> values.add(value.asString()));
        return values;
    }

    /** The rule both writers follow: the first published sibling by language code. */
    private static String publishedSibling(JsonNode post) {
        List<JsonNode> published = new ArrayList<>();
        post.path("translations").forEach(sibling -> {
            if (sibling.path("status").asString().equals("PUBLISHED")) {
                published.add(sibling);
            }
        });
        return published.stream()
                .min(Comparator.comparing(sibling -> sibling.path("language").asString()))
                .map(sibling -> sibling.path("slug").asString())
                .orElse(null);
    }
}
