package app.twogether.space;

import app.twogether.common.Times;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * "I want to leave our space" waits here until the other person approves it (or either of us
 * calls it off). Leaving can't happen on a whim, or by someone who picked up the other's phone.
 */
@Component
public class LeaveRequests {

    public record LeaveRequest(UUID by, OffsetDateTime at) {}

    private static final String KEY = "leave_request";

    private final JdbcClient jdbc;

    public LeaveRequests(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<LeaveRequest> current() {
        return jdbc.sql("select setting_value from app_settings where setting_name = ?")
                .param(KEY)
                .query(String.class)
                .optional()
                .map(v -> {
                    String[] parts = v.split("\\|", 2);
                    return new LeaveRequest(UUID.fromString(parts[0]), OffsetDateTime.parse(parts[1]));
                });
    }

    public void create(UUID by) {
        clear();
        jdbc.sql("insert into app_settings (setting_name, setting_value) values (?, ?)").params(KEY, by + "|" + Times.now()).update();
    }

    public void clear() {
        jdbc.sql("delete from app_settings where setting_name = ?").param(KEY).update();
    }
}
