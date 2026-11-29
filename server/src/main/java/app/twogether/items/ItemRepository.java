package app.twogether.items;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class ItemRepository {

    private static final String COLUMNS = "id, kind, owner_id, visibility, data, created_at, updated_at";
    private static final String VISIBLE = "(visibility = 'shared' or owner_id = :me)";

    private final JdbcClient jdbc;

    public ItemRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** All items of a kind that `me` may see, oldest first. */
    public List<Item> listVisible(String kind, UUID me) {
        return jdbc.sql("select " + COLUMNS + " from items where kind = :kind and " + VISIBLE + " order by created_at, id")
                .param("kind", kind)
                .param("me", me)
                .query(ItemRepository::map)
                .list();
    }

    /** The newest `limit` items of a kind that `me` may see, newest first. */
    public List<Item> latestVisible(String kind, UUID me, int limit) {
        return jdbc.sql("select " + COLUMNS + " from items where kind = :kind and " + VISIBLE
                        + " order by created_at desc, id desc limit :limit")
                .param("kind", kind)
                .param("me", me)
                .param("limit", limit)
                .query(ItemRepository::map)
                .list();
    }

    /** The newest `limit` shared items of a kind, newest first (never anyone's private items). */
    public List<Item> latestShared(String kind, int limit) {
        return jdbc.sql("select " + COLUMNS + " from items where kind = :kind and visibility = 'shared' order by created_at desc, id desc limit :limit")
                .param("kind", kind)
                .param("limit", limit)
                .query(ItemRepository::map)
                .list();
    }

    /** Every item of a kind, whoever owns it. Server use only (reminders); never send these to a phone as-is. */
    public List<Item> allOfKind(String kind) {
        return jdbc.sql("select " + COLUMNS + " from items where kind = :kind order by created_at, id")
                .param("kind", kind)
                .query(ItemRepository::map)
                .list();
    }

    public List<Item> allVisible(UUID me) {
        return jdbc.sql("select " + COLUMNS + " from items where " + VISIBLE + " order by created_at, id")
                .param("me", me)
                .query(ItemRepository::map)
                .list();
    }

    public Optional<Item> findById(UUID id) {
        return jdbc.sql("select " + COLUMNS + " from items where id = ?").param(id).query(ItemRepository::map).optional();
    }

    public void insert(Item item) {
        jdbc.sql("insert into items (" + COLUMNS + ") values (?, ?, ?, ?, ?, ?, ?)")
                .params(item.id(), item.kind(), item.ownerId(), item.visibility(), item.data(), item.createdAt(),
                        item.updatedAt())
                .update();
    }

    public void update(UUID id, String visibility, String data, OffsetDateTime updatedAt) {
        jdbc.sql("update items set visibility = ?, data = ?, updated_at = ? where id = ?")
                .params(visibility, data, updatedAt, id)
                .update();
    }

    public void delete(UUID id) {
        jdbc.sql("delete from items where id = ?").param(id).update();
    }

    private static Item map(ResultSet rs, int row) throws SQLException {
        return new Item(
                rs.getObject("id", UUID.class),
                rs.getString("kind"),
                rs.getObject("owner_id", UUID.class),
                rs.getString("visibility"),
                rs.getString("data"),
                rs.getObject("created_at", OffsetDateTime.class),
                rs.getObject("updated_at", OffsetDateTime.class));
    }
}
