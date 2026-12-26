package com.blog.newsletter.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.blog.auth.oauth.GithubOAuthProperties;
import com.blog.common.security.ProductionMode;
import com.blog.newsletter.config.NewsletterProperties;
import com.blog.newsletter.config.NewsletterProperties.Transport;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** Sign-up is closed only where the startup warning says no mail is sent: the log transport on a public site. */
class NewsletterSignupTest {

    @ParameterizedTest
    @CsvSource({
        "LOG,  https://blog.example.org, false",
        "LOG,  http://localhost:3000,    true",
        "SMTP, https://blog.example.org, true",
        "SMTP, http://localhost:3000,    true"
    })
    void open_unless_a_public_site_sends_no_mail(Transport transport, String siteUrl, boolean open) {
        // A stack that opted in to development defaults: a public address is production all the same.
        ProductionMode mode = new ProductionMode(new GithubOAuthProperties(null, null, null, siteUrl, null), true);

        NewsletterSignup signup = new NewsletterSignup(new NewsletterProperties(transport, "", ""), mode);

        assertThat(signup.open()).isEqualTo(open);
    }
}
