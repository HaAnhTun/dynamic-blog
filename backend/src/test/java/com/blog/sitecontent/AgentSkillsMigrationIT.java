package com.blog.sitecontent;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.blog.support.AbstractIntegrationTest;
import java.util.List;
import java.util.Map;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * V53 (the key agent_skills) on a database that already holds site content and revisions: Flyway builds a separate DB up to
 * V52, the test writes rows, and only then runs V53. No Spring context: only the SQL of the migration is checked.
 */
class AgentSkillsMigrationIT {

    @Test
    void v53_keeps_the_stored_rows_and_accepts_agent_skills_and_no_other_new_key() {
        DataSource dataSource = AbstractIntegrationTest.freshDataSource("agent_skills_migration_it");
        flyway(dataSource).target("52").load().migrate();
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        List<String> tables = List.of("site_content", "site_content_revision");
        for (String table : tables) {
            insert(jdbc, table, "site");
            insert(jdbc, table, "case_studies");
            assertThatThrownBy(() -> insert(jdbc, table, "agent_skills"))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        flyway(dataSource).target("53").load().migrate();

        for (String table : tables) {
            insert(jdbc, table, "agent_skills");
            assertThat(jdbc.queryForList("SELECT key FROM " + table + " ORDER BY key", String.class))
                    .containsExactly("agent_skills", "case_studies", "site");
            assertThatThrownBy(() -> insert(jdbc, table, "unknown"))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }
    }

    /** V34 reads the placeholder defaultLocale, which the application configuration supplies. */
    private static FluentConfiguration flyway(DataSource dataSource) {
        return Flyway.configure().dataSource(dataSource).placeholders(Map.of("defaultLocale", "vi"));
    }

    private static void insert(JdbcTemplate jdbc, String table, String key) {
        jdbc.update(
                "INSERT INTO " + table + " (key, locale, schema_version, data) VALUES (?, 'en', 1, '{}'::jsonb)", key);
    }
}
