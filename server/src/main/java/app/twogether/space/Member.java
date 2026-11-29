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
        OffsetDateTime createdAt) {}
