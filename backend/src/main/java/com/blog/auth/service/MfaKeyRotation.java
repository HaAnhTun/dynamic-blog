package com.blog.auth.service;

import com.blog.auth.entity.UserMfa;
import com.blog.auth.mfa.MfaSecretCipher;
import com.blog.auth.mfa.MfaSecretCipher.Purpose;
import com.blog.auth.mfa.MfaSecretCipher.UndecryptableException;
import com.blog.auth.repository.MfaRepository;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * The second half of a key rotation: while {@code MFA_ENCRYPTION_KEY_PREVIOUS} is set, every start writes the secrets of
 * that key again with {@code MFA_ENCRYPTION_KEY}. Sign-in works before it (the cipher reads both keys), so it only
 * exists to let the operator drop the old key. Logs counts and nothing else; with no previous key it does nothing.
 *
 * <p>{@code @Order(4)}: before the runners that touch accounts and second steps, so they see current rows.
 */
@Component
@Order(4)
@RequiredArgsConstructor
public class MfaKeyRotation implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(MfaKeyRotation.class);

    private final MfaRepository mfaRepository;
    private final MfaSecretCipher cipher;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        Short previous = cipher.previousKeyId().orElse(null);
        if (previous == null) {
            return;
        }
        int rewritten = 0;
        // Read in full first: each update below clears the persistence context.
        List<UserMfa> rows = mfaRepository.findByKey(previous);
        for (UserMfa row : rows) {
            if (row.getKeyId() == previous) {
                rewritten += rewrite(row, Purpose.ACTIVE, row.getSecretCipher(), previous);
            }
            if (previous.equals(row.getPendingKeyId())) {
                rewritten += rewrite(row, Purpose.PENDING, row.getPendingSecretCipher(), previous);
            }
        }
        long left = mfaRepository.countOfOtherKeys(cipher.keyId());
        if (left > 0) {
            log.warn(
                    "mfa key rotation: {} secret(s) written again with the current key, {} account(s) still hold a secret"
                            + " that neither key reads: they need the operator reset",
                    rewritten,
                    left);
        } else {
            log.info(
                    "mfa key rotation: {} secret(s) written again with the current key; remove"
                            + " MFA_ENCRYPTION_KEY_PREVIOUS",
                    rewritten);
        }
    }

    /** 1 when the secret was written again; 0 when it cannot be read or is no longer the one that was read. */
    private int rewrite(UserMfa row, Purpose purpose, byte[] read, short previous) {
        byte[] plain;
        try {
            plain = cipher.decrypt(row.getUserId(), purpose, read, previous);
        } catch (UndecryptableException e) {
            return 0;
        }
        byte[] fresh = cipher.encrypt(row.getUserId(), purpose, plain);
        return purpose == Purpose.ACTIVE
                ? mfaRepository.rewrapSecret(row.getUserId(), read, previous, fresh, cipher.keyId())
                : mfaRepository.rewrapPendingSecret(row.getUserId(), read, previous, fresh, cipher.keyId());
    }
}
