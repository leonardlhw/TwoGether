package app.twogether.config;

import java.io.IOException;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Lets you paste a database link exactly as Neon (or Render, Supabase...) shows it:
 * {@code postgresql://user:password@host/dbname?sslmode=require}.
 *
 * <p>Runs before Spring starts. It reads DATABASE_URL from the environment, or from a
 * {@code .env} file next to the server (kept out of git), and turns it into the JDBC settings
 * Spring expects. A {@code jdbc:...} URL with DATABASE_USER and DATABASE_PASSWORD also works.
 * With nothing set, the local H2 file database is used.
 */
public final class DatabaseUrl {

    private DatabaseUrl() {}

    public static void apply() {
        Map<String, String> values = new HashMap<>(readDotEnv(Path.of(".env")));
        System.getenv().forEach((k, v) -> {
            if (k.startsWith("DATABASE_")) {
                values.put(k, v); // real environment variables win over the file
            }
        });
        toSpringProperties(values).forEach(System::setProperty);
    }

    /** Spring datasource properties for the given DATABASE_* values (empty if none are set). */
    static Map<String, String> toSpringProperties(Map<String, String> env) {
        Map<String, String> props = new LinkedHashMap<>();
        String url = env.getOrDefault("DATABASE_URL", "").trim();
        if (url.isEmpty()) {
            return props;
        }
        if (url.startsWith("postgres://") || url.startsWith("postgresql://")) {
            URI uri = URI.create(url);
            String port = uri.getPort() == -1 ? "" : ":" + uri.getPort();
            String query = uri.getRawQuery() == null ? "" : "?" + uri.getRawQuery();
            props.put("spring.datasource.url", "jdbc:postgresql://" + uri.getHost() + port + uri.getRawPath() + query);
            String userInfo = uri.getRawUserInfo();
            if (userInfo != null) {
                int colon = userInfo.indexOf(':');
                props.put("spring.datasource.username", decode(colon < 0 ? userInfo : userInfo.substring(0, colon)));
                if (colon >= 0) {
                    props.put("spring.datasource.password", decode(userInfo.substring(colon + 1)));
                }
            }
        } else {
            props.put("spring.datasource.url", url);
        }
        // Separate user and password settings, when given, take priority.
        if (!env.getOrDefault("DATABASE_USER", "").isBlank()) {
            props.put("spring.datasource.username", env.get("DATABASE_USER").trim());
        }
        if (!env.getOrDefault("DATABASE_PASSWORD", "").isBlank()) {
            props.put("spring.datasource.password", env.get("DATABASE_PASSWORD").trim());
        }
        return props;
    }

    /** KEY=value lines; blank lines and # comments are skipped; surrounding quotes are removed. */
    static Map<String, String> readDotEnv(Path file) {
        Map<String, String> values = new HashMap<>();
        if (!Files.isRegularFile(file)) {
            return values;
        }
        try {
            for (String line : Files.readAllLines(file, StandardCharsets.UTF_8)) {
                String trimmed = line.trim();
                int eq = trimmed.indexOf('=');
                if (trimmed.isEmpty() || trimmed.startsWith("#") || eq < 1) {
                    continue;
                }
                String value = trimmed.substring(eq + 1).trim();
                if (value.length() >= 2 && (value.startsWith("\"") && value.endsWith("\"")
                        || value.startsWith("'") && value.endsWith("'"))) {
                    value = value.substring(1, value.length() - 1);
                }
                values.put(trimmed.substring(0, eq).trim(), value);
            }
        } catch (IOException e) {
            throw new IllegalStateException("Could not read " + file.toAbsolutePath(), e);
        }
        return values;
    }

    private static String decode(String s) {
        return URLDecoder.decode(s, StandardCharsets.UTF_8);
    }
}
