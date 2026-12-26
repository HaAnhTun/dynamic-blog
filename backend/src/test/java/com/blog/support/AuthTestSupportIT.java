package com.blog.support;

import static org.assertj.core.api.Assertions.assertThat;

import com.blog.auth.mfa.MfaSecretCipher;
import com.blog.auth.mfa.MfaSecrets;
import com.blog.common.security.SeedAdmin;
import java.security.SecureRandom;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

/** The sign-in helper of the integration tests, where a mistake shows up as failures of innocent classes. */
@AutoConfigureMockMvc
class AuthTestSupportIT extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AuthTestSupport auth;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private MfaSecretCipher cipher;

    @Test
    void a_remembered_secret_that_is_not_the_one_of_this_database_is_replaced() throws Exception {
        // The seeded admin has the same id in every database of the run. A class with a database of its own enrols it
        // there,
        // and what the helper then remembers is not what the shared database holds.
        auth.enrolledAdmin();
        jdbcTemplate.update(
                "UPDATE user_mfa SET secret_cipher = ? WHERE user_id = ?",
                cipher.encrypt(SeedAdmin.ID, MfaSecretCipher.Purpose.ACTIVE, MfaSecrets.generate(new SecureRandom())),
                SeedAdmin.ID);

        assertThat(auth.loginAsAdmin(mockMvc).accessToken()).isNotBlank();
    }
}
