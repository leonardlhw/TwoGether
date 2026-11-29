package app.twogether.auth;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class TokenRepository {

    private final JdbcClient jdbc;

    public TokenRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void insert(String tokenHash, UUID memberId, OffsetDateTime now) {
        jdbc.sql("insert into auth_tokens (token_hash, member_id, created_at, last_used_at) values (?, ?, ?, ?)")
                .params(tokenHash, memberId, now, now)
                .update();
    }

    public Optional<UUID> findMember(String tokenHash) {
        return jdbc.sql("select member_id from auth_tokens where token_hash = ?")
                .param(tokenHash)
                .query((rs, row) -> rs.getObject("member_id", UUID.class))
                .optional();
    }

    /** Records use at most once an hour, so normal requests do not write to the database. */
    public void touch(String tokenHash, OffsetDateTime now) {
        jdbc.sql("update auth_tokens set last_used_at = ? where token_hash = ? and last_used_at < ?")
                .params(now, tokenHash, now.minusHours(1))
                .update();
    }

    public void delete(String tokenHash) {
        jdbc.sql("delete from auth_tokens where token_hash = ?").param(tokenHash).update();
    }
}
