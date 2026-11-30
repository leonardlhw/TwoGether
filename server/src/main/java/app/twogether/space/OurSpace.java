package app.twogether.space;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

/** One couple's private space. */
public record OurSpace(UUID id, String name, LocalDate startDate, String inviteCode, OffsetDateTime createdAt) {}
