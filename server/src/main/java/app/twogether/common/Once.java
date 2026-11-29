package app.twogether.common;

import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Remembers that something happened, so a reminder is sent once and never twice (even across restarts). */
@Component
public class Once {

    private final JdbcClient jdbc;

    public Once(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** True the first time a key is claimed; false every time after. Keys are at most 60 characters. */
    public boolean claim(String key) {
        try {
            jdbc.sql("insert into app_settings (setting_name, setting_value) values (?, ?)").params(key, Times.now().toString()).update();
            return true;
        } catch (DataAccessException alreadyClaimed) {
            return false;
        }
    }
}
