package app.twogether.space;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

/** One couple's private space. */
public record OurSpace(UUID id, String name, LocalDate startDate, String inviteCode, OffsetDateTime createdAt,
        OffsetDateTime inviteCreatedAt) {

    /** Invite codes stop working this long after they are made; the waiting partner can make a new one. */
    public static final java.time.Duration INVITE_LIFETIME = java.time.Duration.ofDays(7);

    /** When the invite code stops working (null when there is no code). */
    public OffsetDateTime inviteExpiresAt() {
        if (inviteCode == null) {
            return null;
        }
        return (inviteCreatedAt != null ? inviteCreatedAt : createdAt).plus(INVITE_LIFETIME);
    }
}
