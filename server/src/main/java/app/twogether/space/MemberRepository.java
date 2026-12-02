package app.twogether.space;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Members, each in one couple's space. Anything that needs "my partner" asks for the members
 * of my own space: never everyone on the server.
 */
@Repository
public class MemberRepository {

    private static final String COLUMNS = "id, username, password_hash, display_name, birthday, created_at";
    private static final String SELECT = "select " + COLUMNS + ", nickname, gender, space_id from members";

    private final JdbcClient jdbc;
    private final app.twogether.common.FileStore files;
    /** member -> space. A member never moves to another space, so this only ever loses entries (on leave). */
    private final Map<UUID, UUID> spaceOf = new ConcurrentHashMap<>();

    public MemberRepository(JdbcClient jdbc, app.twogether.common.FileStore files) {
        this.jdbc = jdbc;
        this.files = files;
    }

    /** Everyone on the server. Only for jobs that then work space by space (reminders). */
    public List<Member> findAll() {
        return jdbc.sql(SELECT + " order by created_at").query(MemberRepository::map).list();
    }

    /** The members of one space (one or two of us), oldest first. */
    public List<Member> inSpace(UUID spaceId) {
        return jdbc.sql(SELECT + " where space_id = ? order by created_at").param(spaceId).query(MemberRepository::map).list();
    }

    /** Me and my partner: everyone in my space. */
    public List<Member> withMe(UUID me) {
        UUID space = spaceOf(me);
        return space == null ? List.of() : inSpace(space);
    }

    /** My partner (as a list: empty while they haven't joined). */
    public List<Member> partnersOf(UUID me) {
        return withMe(me).stream().filter(m -> !m.id().equals(me)).toList();
    }

    public int countInSpace(UUID spaceId) {
        return jdbc.sql("select count(*) from members where space_id = ?").param(spaceId).query(Integer.class).single();
    }

    /** Which space a member is in, or null if they don't exist (any more). */
    public UUID spaceOf(UUID member) {
        UUID known = spaceOf.get(member);
        if (known != null) {
            return known;
        }
        UUID space = jdbc.sql("select space_id from members where id = ?").param(member).query(UUID.class).optional().orElse(null);
        if (space != null) {
            spaceOf.put(member, space);
        }
        return space;
    }

    public Optional<Member> findById(UUID id) {
        return jdbc.sql(SELECT + " where id = ?").param(id).query(MemberRepository::map).optional();
    }

    public Optional<Member> findByUsername(String username) {
        return jdbc.sql(SELECT + " where username = ?").param(username).query(MemberRepository::map).optional();
    }

    public void insert(Member m, UUID spaceId) {
        jdbc.sql("insert into members (" + COLUMNS + ", space_id) values (?, ?, ?, ?, ?, ?, ?)")
                .params(m.id(), m.username(), m.passwordHash(), m.displayName(), m.birthday(), m.createdAt(), spaceId)
                .update();
        spaceOf.put(m.id(), spaceId);
    }

    public void updateProfile(UUID id, String displayName, LocalDate birthday) {
        jdbc.sql("update members set display_name = ?, birthday = ? where id = ?")
                .params(displayName, birthday, id)
                .update();
    }

    public void updatePassword(UUID id, String passwordHash) {
        jdbc.sql("update members set password_hash = ? where id = ?").params(passwordHash, id).update();
    }

    /** Sets (or, with null, clears) my gender. */
    public void updateGender(UUID id, String gender) {
        jdbc.sql("update members set gender = ? where id = ?").params(gender, id).update();
    }

    /** Sets (or, with null, clears) my short display name. */
    public void updateNickname(UUID id, String nickname) {
        jdbc.sql("update members set nickname = ? where id = ?").params(nickname, id).update();
    }

    /** Notes that `id` had the app open at `at`. */
    public void touchActive(UUID id, java.time.OffsetDateTime at) {
        jdbc.sql("update members set last_active_at = ? where id = ?").params(at, id).update();
    }

    /** When each member of `space` last had the app open (null if never since we started keeping track). */
    public Map<UUID, java.time.OffsetDateTime> lastActive(UUID space) {
        Map<UUID, java.time.OffsetDateTime> out = new java.util.HashMap<>();
        jdbc.sql("select id, last_active_at from members where space_id = ?").param(space)
                .query((rs, n) -> out.put(rs.getObject(1, UUID.class), rs.getObject(2, java.time.OffsetDateTime.class))).list();
        return out;
    }

    /** Also removes the member's items and sign-in tokens (on delete cascade). */
    public void delete(UUID id) {
        var inBucket = jdbc.sql("select id from photos where owner_id = ? and bytes is null").param(id).query(UUID.class).list();
        jdbc.sql("delete from members where id = ?").param(id).update();
        spaceOf.remove(id);
        dropFiles(inBucket);
    }

    /** Removes the bucket copies of these photos (their rows are already gone). A miss only leaves a stray file. */
    private void dropFiles(java.util.List<UUID> photoIds) {
        for (UUID id : photoIds) {
            try {
                files.delete(app.twogether.items.PhotoController.key(id));
            } catch (RuntimeException e) {
                org.slf4j.LoggerFactory.getLogger(getClass()).warn("Couldn't remove file {}: {}", id, e.toString());
            }
        }
    }

    private static Member map(ResultSet rs, int row) throws SQLException {
        return new Member(
                rs.getObject("id", UUID.class),
                rs.getString("username"),
                rs.getString("password_hash"),
                rs.getString("display_name"),
                rs.getObject("birthday", LocalDate.class),
                rs.getObject("created_at", OffsetDateTime.class),
                rs.getString("nickname"),
                rs.getString("gender"),
                rs.getObject("space_id", UUID.class));
    }
}
