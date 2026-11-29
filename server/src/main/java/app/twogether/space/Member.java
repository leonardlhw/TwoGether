package app.twogether.space;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

public record Member(
        UUID id,
        String username,
        String passwordHash,
        String displayName,
        LocalDate birthday,
        OffsetDateTime createdAt,
        String nickname,
        String gender) {

    /** `displayName` is the full name; `nickname` the optional short one shown in most places. */
    public Member(UUID id, String username, String passwordHash, String displayName, LocalDate birthday, OffsetDateTime createdAt) {
        this(id, username, passwordHash, displayName, birthday, createdAt, null, null);
    }

    /** The name to show day to day: my display name if I set one, else my first name. */
    public String shortName() {
        if (nickname != null && !nickname.isBlank()) {
            return nickname;
        }
        String full = displayName == null ? "" : displayName.trim();
        int space = full.indexOf(' ');
        return space > 0 ? full.substring(0, space) : full;
    }
}
