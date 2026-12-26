package com.blog.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import ch.qos.logback.classic.Level;
import com.blog.auth.mfa.MfaSecretCipher;
import com.blog.auth.mfa.MfaSecretCipher.Purpose;
import com.blog.auth.mfa.MfaSecrets;
import com.blog.auth.mfa.Totp;
import com.blog.auth.service.MfaKeyRotation;
import com.blog.support.AbstractIntegrationTest;
import com.blog.support.AuthTestSupport;
import com.blog.support.LogCapture;
import com.blog.user.entity.User;
import com.blog.user.entity.UserRole;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;

/**
 * The backend after {@code MFA_ENCRYPTION_KEY} was changed and the old key moved to
 * {@code MFA_ENCRYPTION_KEY_PREVIOUS}: an enrollment made with the old key still signs in, and the startup runner writes it
 * again with the new one. A database of its own, because the runner rewrites every row of the old key; so it does not extend
 * {@link AbstractIntegrationTest}, whose {@code @ServiceConnection} would win, and repeats its properties.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(AuthTestSupport.class)
@TestPropertySource(
        properties = {
            "app.oauth.github.client-id=",
            "app.oauth.github.client-secret=",
            "app.oauth.github.redirect-uri=",
            "app.oauth.github.site-url=",
            "app.admin.github-id=",
            "app.security.refresh-token-cleanup-cron=-",
            "app.contact.retention.cron=-",
            "app.newsletter.worker-enabled=false",
            "app.search.worker-enabled=false",
            "app.search.reconcile-cron=-",
            "app.search.meili.url=",
            "app.setup.token=",
            "app.setup.lock-dev-seed=false",
            "app.setup.data-dir=${java.io.tmpdir}/blog-it-setup"
        })
class MfaKeyRotationIT {

    private static final String PASSWORD = "mat-khau-xoay-khoa-thu-nghiem";
    private static final byte[] OLD_KEY = randomKey();
    private static final byte[] NEW_KEY = randomKey();

    @DynamicPropertySource
    static void rotatedKeys(DynamicPropertyRegistry registry) {
        AbstractIntegrationTest.useFreshDatabase(registry, "mfa_key_rotation_it");
        registry.add("app.mfa.encryption-key", () -> Base64.getEncoder().encodeToString(NEW_KEY));
        registry.add(
                "app.mfa.previous-encryption-key", () -> Base64.getEncoder().encodeToString(OLD_KEY));
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private AuthTestSupport auth;

    @Autowired
    private MfaKeyRotation rotation;

    @BeforeEach
    void theDatabaseIsItsOwn() {
        assertThat(jdbcTemplate.queryForObject("SELECT current_database()", String.class))
                .isEqualTo("mfa_key_rotation_it");
    }

    private static byte[] randomKey() {
        byte[] key = new byte[32];
        new SecureRandom().nextBytes(key);
        return key;
    }

    private record Enrolled(User admin, byte[] secret) {}

    /** An administrator whose enrollment was written by the backend while it still had the old key. */
    private Enrolled enrolledWithTheOldKey() {
        User admin = auth.createAccount("xoay-khoa-" + UUID.randomUUID() + "@blog.local", UserRole.ADMIN);
        jdbcTemplate.update(
                "UPDATE users SET password_hash = ? WHERE id = ?", passwordEncoder.encode(PASSWORD), admin.getId());
        byte[] secret = MfaSecrets.generate(new SecureRandom());
        MfaSecretCipher old = new MfaSecretCipher(OLD_KEY);
        Timestamp now = Timestamp.from(Instant.now());
        jdbcTemplate.update(
                "INSERT INTO user_mfa (user_id, status, secret_cipher, key_id, last_used_step, confirmed_at, created_at,"
                        + " updated_at) VALUES (?, 'ACTIVE', ?, ?, 0, ?, ?, ?)",
                admin.getId(),
                old.encrypt(admin.getId(), Purpose.ACTIVE, secret),
                old.keyId(),
                now,
                now,
                now);
        return new Enrolled(admin, secret);
    }

    private int signIn(Enrolled enrolled) throws Exception {
        String challenge = objectMapper
                .readTree(send(
                                "/api/v1/auth/login",
                                Map.of("email", enrolled.admin().getEmail(), "password", PASSWORD))
                        .getContentAsString(StandardCharsets.UTF_8))
                .path("data")
                .path("challenge")
                .asString();
        return send(
                        "/api/v1/auth/mfa/verify",
                        Map.of(
                                "challenge",
                                challenge,
                                "code",
                                Totp.code(enrolled.secret(), Totp.stepOf(Instant.now()))))
                .getStatus();
    }

    private MockHttpServletResponse send(String path, Map<String, String> body) throws Exception {
        return mockMvc.perform(post(path).contentType(APPLICATION_JSON).content(objectMapper.writeValueAsString(body)))
                .andReturn()
                .getResponse();
    }

    private Map<String, Object> row(User admin) {
        return jdbcTemplate.queryForMap(
                "SELECT secret_cipher, key_id, pending_secret_cipher, pending_key_id, updated_at FROM user_mfa"
                        + " WHERE user_id = ?",
                admin.getId());
    }

    @Test
    void an_enrollment_of_the_old_key_still_signs_in() throws Exception {
        assertThat(signIn(enrolledWithTheOldKey())).isEqualTo(200);
    }

    @Test
    void the_startup_runner_writes_both_secrets_again_with_the_new_key_and_says_only_how_many() throws Exception {
        jdbcTemplate.update("DELETE FROM user_mfa");
        Enrolled enrolled = enrolledWithTheOldKey();
        MfaSecretCipher old = new MfaSecretCipher(OLD_KEY);
        byte[] pending = MfaSecrets.generate(new SecureRandom());
        jdbcTemplate.update(
                "UPDATE user_mfa SET pending_secret_cipher = ?, pending_key_id = ? WHERE user_id = ?",
                old.encrypt(enrolled.admin().getId(), Purpose.PENDING, pending),
                old.keyId(),
                enrolled.admin().getId());

        try (LogCapture logs = LogCapture.of(MfaKeyRotation.class)) {
            rotation.run(new DefaultApplicationArguments());

            assertThat(logs.messages(Level.INFO))
                    .containsExactly("mfa key rotation: 2 secret(s) written again with the current key; remove"
                            + " MFA_ENCRYPTION_KEY_PREVIOUS");
            assertThat(logs.messages(Level.WARN)).isEmpty();
        }

        // Read with the new key alone: what the backend does once the old key is removed.
        MfaSecretCipher current = new MfaSecretCipher(NEW_KEY);
        Map<String, Object> row = row(enrolled.admin());
        assertThat(((Number) row.get("key_id")).shortValue()).isEqualTo(current.keyId());
        assertThat(((Number) row.get("pending_key_id")).shortValue()).isEqualTo(current.keyId());
        UUID id = enrolled.admin().getId();
        assertThat(current.decrypt(id, Purpose.ACTIVE, (byte[]) row.get("secret_cipher")))
                .isEqualTo(enrolled.secret());
        assertThat(current.decrypt(id, Purpose.PENDING, (byte[]) row.get("pending_secret_cipher")))
                .isEqualTo(pending);

        // A second start finds nothing left to write.
        rotation.run(new DefaultApplicationArguments());
        assertThat(row(enrolled.admin()).get("secret_cipher")).isEqualTo(row.get("secret_cipher"));
        assertThat(signIn(enrolled)).isEqualTo(200);
    }

    @Test
    void a_secret_of_an_unknown_key_is_left_alone_and_counted() {
        jdbcTemplate.update("DELETE FROM user_mfa");
        Enrolled enrolled = enrolledWithTheOldKey();
        MfaSecretCipher unknown = new MfaSecretCipher(randomKey());
        byte[] stored = unknown.encrypt(enrolled.admin().getId(), Purpose.ACTIVE, enrolled.secret());
        jdbcTemplate.update(
                "UPDATE user_mfa SET secret_cipher = ?, key_id = ? WHERE user_id = ?",
                stored,
                unknown.keyId(),
                enrolled.admin().getId());

        try (LogCapture logs = LogCapture.of(MfaKeyRotation.class)) {
            rotation.run(new DefaultApplicationArguments());

            assertThat(logs.messages(Level.WARN))
                    .containsExactly("mfa key rotation: 0 secret(s) written again with the current key, 1 account(s)"
                            + " still hold a secret that neither key reads: they need the operator reset");
        }
        assertThat(row(enrolled.admin()).get("secret_cipher")).isEqualTo(stored);
    }
}
