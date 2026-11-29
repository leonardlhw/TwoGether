package app.twogether.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class DatabaseUrlTest {

    @Test
    void turnsANeonLinkIntoJdbcSettings() {
        var props = DatabaseUrl.toSpringProperties(Map.of("DATABASE_URL",
                "postgresql://neondb_owner:p%40ss:word@ep-cool-1234.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require"));
        assertThat(props).containsExactly(
                Map.entry("spring.datasource.url",
                        "jdbc:postgresql://ep-cool-1234.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require"),
                Map.entry("spring.datasource.username", "neondb_owner"),
                Map.entry("spring.datasource.password", "p@ss:word"));
    }

    @Test
    void keepsAPortAndAcceptsJdbcUrlsWithSeparateCredentials() {
        assertThat(DatabaseUrl.toSpringProperties(Map.of("DATABASE_URL", "postgres://u:p@localhost:5433/db")))
                .containsEntry("spring.datasource.url", "jdbc:postgresql://localhost:5433/db");
        assertThat(DatabaseUrl.toSpringProperties(Map.of(
                "DATABASE_URL", "jdbc:postgresql://h/db", "DATABASE_USER", "me", "DATABASE_PASSWORD", "secret")))
                .containsExactly(
                        Map.entry("spring.datasource.url", "jdbc:postgresql://h/db"),
                        Map.entry("spring.datasource.username", "me"),
                        Map.entry("spring.datasource.password", "secret"));
        assertThat(DatabaseUrl.toSpringProperties(Map.of())).isEmpty();
    }

    @Test
    void readsDotEnvFiles(@TempDir Path dir) throws Exception {
        Path env = dir.resolve(".env");
        Files.writeString(env, "# comment\n\nDATABASE_URL=\"postgresql://a:b@h/db\"\nOTHER=1\n");
        assertThat(DatabaseUrl.readDotEnv(env)).containsEntry("DATABASE_URL", "postgresql://a:b@h/db").containsEntry("OTHER", "1");
        assertThat(DatabaseUrl.readDotEnv(dir.resolve("missing"))).isEmpty();
    }
}
