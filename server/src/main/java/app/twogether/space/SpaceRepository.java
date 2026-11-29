package app.twogether.space;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class SpaceRepository {

    private static final String COLUMNS = "name, start_date, invite_code, created_at";

    private final JdbcClient jdbc;

    public SpaceRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<OurSpace> find() {
        return jdbc.sql("select " + COLUMNS + " from our_space where id = 1").query(SpaceRepository::map).optional();
    }

    /** Locks the row until the transaction ends, so two people cannot join at the same moment. */
    public Optional<OurSpace> findForUpdate() {
        return jdbc.sql("select " + COLUMNS + " from our_space where id = 1 for update")
                .query(SpaceRepository::map)
                .optional();
    }

    /** Fails with a duplicate-key error if the space already exists (its id is always 1). */
    public void insert(OurSpace s) {
        jdbc.sql("insert into our_space (id, " + COLUMNS + ") values (1, ?, ?, ?, ?)")
                .params(s.name(), s.startDate(), s.inviteCode(), s.createdAt())
                .update();
    }

    public void update(String name, LocalDate startDate) {
        jdbc.sql("update our_space set name = ?, start_date = ? where id = 1").params(name, startDate).update();
    }

    public void setInviteCode(String inviteCode) {
        jdbc.sql("update our_space set invite_code = ? where id = 1").param(inviteCode).update();
    }

    public void delete() {
        jdbc.sql("delete from our_space where id = 1").update();
    }

    private static OurSpace map(ResultSet rs, int row) throws SQLException {
        return new OurSpace(
                rs.getString("name"),
                rs.getObject("start_date", LocalDate.class),
                rs.getString("invite_code"),
                rs.getObject("created_at", OffsetDateTime.class));
    }
}
