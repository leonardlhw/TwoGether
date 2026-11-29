package app.twogether.space;

import java.time.LocalDate;
import java.time.OffsetDateTime;

/** The one shared space this server holds. */
public record OurSpace(String name, LocalDate startDate, String inviteCode, OffsetDateTime createdAt) {}
