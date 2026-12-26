package com.blog.search.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.blog.newsletter.service.NewsletterSignup;
import com.blog.sitecontent.dto.SiteContentPublicResponse;
import com.blog.sitecontent.service.SiteContentService;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

/** The saved site content wins over the packaged search content, section by section. */
class SiteSearchContentTest {

    private final ObjectMapper mapper = JsonMapper.builder().build();
    private final StaticSearchContent packaged = new StaticSearchContent(mapper);
    private final SiteContentService stored = mock(SiteContentService.class);
    private final NewsletterSignup signup = mock(NewsletterSignup.class);
    private final SiteSearchContent content = new SiteSearchContent(packaged, stored, signup, mapper);

    @Test
    void the_newsletter_page_is_searched_only_while_sign_up_is_open() {
        when(signup.open()).thenReturn(true);
        assertThat(content.pages()).extracting(StaticSearchContent.Page::href).contains("/newsletter");

        when(signup.open()).thenReturn(false);
        assertThat(content.pages())
                .extracting(StaticSearchContent.Page::href)
                .isNotEmpty()
                .doesNotContain("/newsletter");
    }

    @Test
    void without_saved_sections_the_packaged_owner_and_case_studies_are_searched() {
        saved(Map.of());
        when(signup.open()).thenReturn(true);

        assertThat(content.owner()).isEqualTo(packaged.owner());
        assertThat(content.caseStudies()).isEqualTo(packaged.caseStudies());
        assertThat(content.pages()).isEqualTo(packaged.pages());
    }

    @Test
    void saved_profile_and_case_studies_replace_the_packaged_ones_with_the_body_the_frontend_export_writes() {
        saved(Map.of("profile", json("{\"name\":\"Stored Name\"}"), "case_studies", json("""
                                {"items":[{"slug":"own-study","title":"Own title","summary":"Own summary",
                                  "problem":["p1","p2"],"constraints":["c1"],"solution":["s1"],
                                  "results":[{"label":"Latency","value":"halved","source":"a log"}],
                                  "ifRedone":["r1"],"readMore":[]}]}""")));

        assertThat(content.owner()).isEqualTo(new StaticSearchContent.Owner("Stored Name", "/about"));
        assertThat(content.caseStudies())
                .containsExactly(new StaticSearchContent.CaseStudy(
                        "own-study",
                        "/case-studies/own-study",
                        "Own title",
                        "Own summary",
                        "p1\np2\nc1\ns1\nLatency: halved\nr1"));
    }

    @Test
    void a_saved_empty_list_means_no_case_study_not_the_packaged_one() {
        saved(Map.of("case_studies", json("{\"items\":[]}")));

        assertThat(content.caseStudies()).isEmpty();
    }

    private void saved(Map<String, JsonNode> sections) {
        when(stored.publicContent(null))
                .thenReturn(new SiteContentPublicResponse("en", "en", List.of("en", "vi"), sections));
    }

    private JsonNode json(String text) {
        return mapper.readTree(text);
    }
}
