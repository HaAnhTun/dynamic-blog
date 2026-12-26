package com.blog.newsletter.service;

import com.blog.common.security.ProductionMode;
import com.blog.newsletter.config.NewsletterProperties;
import com.blog.newsletter.config.NewsletterProperties.Transport;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * Whether the site offers the newsletter sign-up. It is closed where a signup could never be confirmed: the log transport, which
 * sends nothing, on a public site ({@link ProductionMode}). A dev or E2E stack stays open with the log transport. The frontend
 * hides its form and links by this answer and the search drops the page; {@code NewsletterWarnings} warns about the same state.
 */
@Service
@RequiredArgsConstructor
public class NewsletterSignup {

    private final NewsletterProperties properties;
    private final ProductionMode productionMode;

    public boolean open() {
        return isOpen(properties, productionMode);
    }

    public static boolean isOpen(NewsletterProperties properties, ProductionMode productionMode) {
        return properties.transport() != Transport.LOG || !productionMode.active();
    }
}
