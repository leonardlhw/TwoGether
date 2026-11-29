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

@Repository
public class MemberRepository {

    private static final String COLUMNS = "id, username, password_hash, display_name, birthday, created_at";

    private final JdbcClient jdbc;

    public MemberRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public int count() {
        return jdbc.sql("select count(*) from members").query(Integer.class).single();
    }

    public List<Member> findAll() {
        return jdbc.sql("select " + COLUMNS + ", nickname, gender from members order by created_at").query(MemberRepository::map).list();
    }

    public Optional<Member> findById(UUID id) {
        return jdbc.sql("select " + COLUMNS + ", nickname, gender from members where id = ?").param(id).query(MemberRepository::map).optional();
    }

    public Optional<Member> findByUsername(String username) {
        return jdbc.sql("select " + COLUMNS + ", nickname, gender from members where username = ?")
                .param(username)
                .query(MemberRepository::map)
                .optional();
    }

    public void insert(Member m) {
        jdbc.sql("insert into members (" + COLUMNS + ") values (?, ?, ?, ?, ?, ?)")
                .params(m.id(), m.username(), m.passwordHash(), m.displayName(), m.birthday(), m.createdAt())
                .update();
    }

    public void updateProfile(UUID id, String displayName, LocalDate birthday) {
        jdbc.sql("update members set display_name = ?, birthday = ? where id = ?")
                .params(displayName, birthday, id)
                .update();
    }

    /** Sets (or, with null, clears) my gender. */
    public void updateGender(UUID id, String gender) {
        jdbc.sql("update members set gender = ? where id = ?").params(gender, id).update();
    }

    /** Sets (or, with null, clears) my short display name. */
    public void updateNickname(UUID id, String nickname) {
        jdbc.sql("update members set nickname = ? where id = ?").params(nickname, id).update();
    }

    /** Also removes the member's items and sign-in tokens (on delete cascade). */
    public void delete(UUID id) {
        jdbc.sql("delete from members where id = ?").param(id).update();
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
                rs.getString("gender"));
    }
}
