-- V52: an administrator can remove the personal data of a reader account and keep its row, because the comments point at it
-- (comments.user_id has no cascade) and deleting them would break the threads of other readers. anonymised_at marks such a row.
-- It has no way to sign in, so the credential constraint of V18 lets it have none, and a second constraint keeps it that way:
-- a reader, with no email, password, GitHub identity or picture.
ALTER TABLE users ADD COLUMN anonymised_at TIMESTAMPTZ;

ALTER TABLE users DROP CONSTRAINT chk_users_has_credential;
ALTER TABLE users ADD CONSTRAINT chk_users_has_credential
    CHECK (anonymised_at IS NOT NULL OR github_id IS NOT NULL OR (email IS NOT NULL AND password_hash IS NOT NULL));

ALTER TABLE users ADD CONSTRAINT chk_users_anonymised
    CHECK (anonymised_at IS NULL OR (role = 'USER' AND email IS NULL AND password_hash IS NULL AND github_id IS NULL
        AND github_login IS NULL AND avatar_url IS NULL));
