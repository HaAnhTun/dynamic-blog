package com.blog.search.service;

import com.blog.newsletter.service.NewsletterSignup;
import com.blog.sitecontent.schema.SiteContentKey;
import com.blog.sitecontent.schema.SiteContentTypes;
import com.blog.sitecontent.service.SiteContentService;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * What search knows about the site besides posts and taxonomy: the owner's name and the case studies as the site shows them,
 * from the stored site content of the default language. A section that was never saved keeps the packaged one of
 * {@link StaticSearchContent}, which is what the pages show then too. The static pages are the packaged ones, without the
 * newsletter page while its sign-up is closed.
 *
 * <p>Every call of {@link #owner()} or {@link #caseStudies()} reads the database: take the value once per search or batch.
 */
@Component
@RequiredArgsConstructor
public class SiteSearchContent {

    private final StaticSearchContent packaged;
    private final SiteContentService siteContent;
    private final NewsletterSignup newsletterSignup;
    private final ObjectMapper objectMapper;

    public StaticSearchContent.Owner owner() {
        JsonNode profile = sections().get(SiteContentKey.PROFILE.key());
        return profile == null
                ? packaged.owner()
                : new StaticSearchContent.Owner(
                        profile.path("name").asString(), packaged.owner().href());
    }

    public List<StaticSearchContent.CaseStudy> caseStudies() {
        JsonNode stored = sections().get(SiteContentKey.CASE_STUDIES.key());
        if (stored == null) {
            return packaged.caseStudies();
        }
        return objectMapper.treeToValue(stored, SiteContentTypes.CaseStudies.class).items().stream()
                .map(SiteSearchContent::caseStudy)
                .toList();
    }

    public List<StaticSearchContent.Page> pages() {
        boolean signup = newsletterSignup.open();
        return packaged.pages().stream()
                .filter(page -> signup || !"/newsletter".equals(page.href()))
                .toList();
    }

    private Map<String, JsonNode> sections() {
        return siteContent.publicContent(null).sections();
    }

    /** The same fields as {@code frontend/lib/search-static-content.ts} writes for a packaged case study. */
    private static StaticSearchContent.CaseStudy caseStudy(SiteContentTypes.CaseStudy study) {
        Stream<String> body = Stream.of(
                        study.problem().stream(),
                        study.constraints().stream(),
                        study.solution().stream(),
                        study.results().stream().map(result -> result.label() + ": " + result.value()),
                        study.ifRedone().stream())
                .flatMap(part -> part);
        return new StaticSearchContent.CaseStudy(
                study.slug(),
                "/case-studies/" + study.slug(),
                study.title(),
                study.summary(),
                String.join("\n", body.toList()));
    }
}
