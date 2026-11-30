package app.twogether.tools;

import app.twogether.config.DatabaseUrl;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Map;
import org.flywaydb.core.Flyway;

/**
 * One-off: copies everything from the local database (server/data/) into the database that
 * DATABASE_URL points to (server/.env), e.g. Neon. Stop the server before running it.
 *
 * <p>Refuses to copy into a database that already has a space, so nothing is ever overwritten.
 * The local database is only read, never changed.
 *
 * <p>Run from the server folder: see README, "Move your data to Neon".
 */
public final class CopyLocalData {

    private static final String LOCAL_URL =
            "jdbc:h2:file:./data/twogether;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;IFEXISTS=TRUE";

    /** Tables in an order that respects foreign keys, with every column. */
    private static final List<Map.Entry<String, String>> TABLES = List.of(
            Map.entry("spaces", "id, name, start_date, invite_code, created_at, invite_created_at"),
            Map.entry("members", "id, username, password_hash, display_name, birthday, created_at, nickname, gender, space_id"),
            Map.entry("auth_tokens", "token_hash, member_id, created_at, last_used_at"),
            Map.entry("items", "id, kind, owner_id, visibility, data, created_at, updated_at, space_id"));

    private CopyLocalData() {}

    public static void main(String[] args) throws SQLException {
        DatabaseUrl.apply();
        String targetUrl = System.getProperty("spring.datasource.url");
        if (targetUrl == null || targetUrl.startsWith("jdbc:h2:")) {
            fail("DATABASE_URL in server/.env is empty. Paste your Neon connection string there first.");
        }
        String user = System.getProperty("spring.datasource.username");
        String password = System.getProperty("spring.datasource.password");

        // Create the tables in the target, exactly as the server would on first start.
        Flyway.configure().dataSource(targetUrl, user, password).load().migrate();

        try (Connection local = DriverManager.getConnection(LOCAL_URL, "sa", "");
                Connection target = DriverManager.getConnection(targetUrl, user, password)) {
            if (count(target, "members") > 0) {
                fail("The target database already has a space in it. Nothing was copied.");
            }
            target.setAutoCommit(false);
            try {
                for (var table : TABLES) {
                    int rows = copy(local, target, table.getKey(), table.getValue());
                    System.out.printf("  %-12s %d rows%n", table.getKey(), rows);
                }
                target.commit();
            } catch (SQLException e) {
                target.rollback();
                throw e;
            }
            System.out.println("Done. Start the server again and it will use the new database.");
        }
    }

    private static int copy(Connection from, Connection to, String table, String columns) throws SQLException {
        int n = columns.split(",").length;
        String marks = String.join(", ", java.util.Collections.nCopies(n, "?"));
        int rows = 0;
        try (PreparedStatement read = from.prepareStatement("select " + columns + " from " + table);
                ResultSet rs = read.executeQuery();
                PreparedStatement write = to.prepareStatement("insert into " + table + " (" + columns + ") values (" + marks + ")")) {
            while (rs.next()) {
                for (int i = 1; i <= n; i++) {
                    write.setObject(i, rs.getObject(i));
                }
                write.addBatch();
                rows++;
            }
            write.executeBatch();
        }
        return rows;
    }

    private static int count(Connection c, String table) throws SQLException {
        try (var rs = c.createStatement().executeQuery("select count(*) from " + table)) {
            rs.next();
            return rs.getInt(1);
        }
    }

    private static void fail(String message) {
        System.err.println(message);
        System.exit(1);
    }
}
