package app.twogether.space;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Couples' spaces: one row each. */
@Repository
public class SpaceRepository {

    private static final String COLUMNS = "id, name, start_date, invite_code, created_at, invite_created_at";

    private final JdbcClient jdbc;
    private final app.twogether.common.FileStore files;

    public SpaceRepository(JdbcClient jdbc, app.twogether.common.FileStore files) {
        this.jdbc = jdbc;
        this.files = files;
    }

    public Optional<OurSpace> find(UUID id) {
        return jdbc.sql("select " + COLUMNS + " from spaces where id = ?").param(id).query(SpaceRepository::map).optional();
    }

    public List<UUID> allIds() {
        return jdbc.sql("select id from spaces").query(UUID.class).list();
    }

    /** The space waiting for this invite code, locked until the transaction ends (so two people can't join at once). */
    public Optional<OurSpace> findByInviteCodeForUpdate(String inviteCode) {
        return jdbc.sql("select " + COLUMNS + " from spaces where invite_code = ? for update")
                .param(inviteCode)
                .query(SpaceRepository::map)
                .optional();
    }

    public void insert(OurSpace s) {
        jdbc.sql("insert into spaces (" + COLUMNS + ") values (?, ?, ?, ?, ?, ?)")
                .params(s.id(), s.name(), s.startDate(), s.inviteCode(), s.createdAt(), s.createdAt())
                .update();
    }

    public void update(UUID id, String name, LocalDate startDate) {
        jdbc.sql("update spaces set name = ?, start_date = ? where id = ?").params(name, startDate, id).update();
    }

    public void setInviteCode(UUID id, String inviteCode) {
        jdbc.sql("update spaces set invite_code = ?, invite_created_at = ? where id = ?")
                .params(inviteCode, inviteCode == null ? null : app.twogether.common.Times.now(), id)
                .update();
    }

    public void delete(UUID id) {
        var inBucket = jdbc.sql("select p.id from photos p join members m on m.id = p.owner_id where m.space_id = ? and p.bytes is null")
                .param(id).query(UUID.class).list();
        jdbc.sql("delete from spaces where id = ?").param(id).update();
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

    private static OurSpace map(ResultSet rs, int row) throws SQLException {
        return new OurSpace(
                rs.getObject("id", UUID.class),
                rs.getString("name"),
                rs.getObject("start_date", LocalDate.class),
                rs.getString("invite_code"),
                rs.getObject("created_at", OffsetDateTime.class),
                rs.getObject("invite_created_at", OffsetDateTime.class));
    }
}
