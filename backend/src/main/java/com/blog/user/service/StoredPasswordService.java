package com.blog.user.service;

import com.blog.user.dto.StoredPassword;
import com.blog.user.repository.UserRepository;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Read and replace the stored password hash of an account. Its only callers are the startup checks of the administrator
 * password; a signed-in password change goes through {@code PasswordChangeService}.
 */
@Service
@RequiredArgsConstructor
public class StoredPasswordService {

    private final UserRepository userRepository;

    public Optional<StoredPassword> findByEmail(String email) {
        return userRepository.findByEmail(email).map(user -> new StoredPassword(user.getId(), user.getPasswordHash()));
    }

    /** Joins the caller's transaction: the hash and what follows from it (ended sessions) commit together. */
    @Transactional
    public void replace(UUID userId, String passwordHash) {
        userRepository.findById(userId).ifPresent(user -> {
            user.setPasswordHash(passwordHash);
            userRepository.save(user);
        });
    }
}
