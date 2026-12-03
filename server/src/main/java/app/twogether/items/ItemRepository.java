package app.twogether.items;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Items, each stamped with its couple's space. Everything a member reads is limited to their
 * own space (worked out from who's asking), so one couple never sees another's.
 */
@Repository
public class ItemRepository {

    private static final String COLUMNS = "id, kind, owner_id, visibility, data, created_at, updated_at";
    private static final String SELECT = "select " + COLUMNS + ", space_id from items";
    /** My space: the one I'm a member of. */
    private static final String MY_SPACE = "space_id = (select m.space_id from members m where m.id = :me)";
    private static final String VISIBLE = MY_SPACE + " and (visibility = 'shared' or owner_id = :me)";

    private final JdbcClient jdbc;

    public ItemRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** All items of a kind that `me` may see, oldest first. */
    public List<Item> listVisible(String kind, UUID me) {
        return jdbc.sql(SELECT + " where kind = :kind and " + VISIBLE + " order by created_at, id")
                .param("kind", kind)
                .param("me", me)
                .query(ItemRepository::map)
                .list();
    }

    /** The newest `limit` items of a kind that `me` may see, newest first. */
    public List<Item> latestVisible(String kind, UUID me, int limit) {
        return jdbc.sql(SELECT + " where kind = :kind and " + VISIBLE + " order by created_at desc, id desc limit :limit")
                .param("kind", kind)
                .param("me", me)
                .param("limit", limit)
                .query(ItemRepository::map)
                .list();
    }

    /** The `limit` items just older than (`beforeAt`, `beforeId`), newest first: the next page back in a long list. */
    public List<Item> latestVisibleBefore(String kind, UUID me, int limit, java.time.OffsetDateTime beforeAt, UUID beforeId) {
        return jdbc.sql(SELECT + " where kind = :kind and " + VISIBLE
                        + " and (created_at < :at or (created_at = :at and id < :id)) order by created_at desc, id desc limit :limit")
                .param("kind", kind)
                .param("me", me)
                .param("at", beforeAt)
                .param("id", beforeId)
                .param("limit", limit)
                .query(ItemRepository::map)
                .list();
    }

    /** The newest `limit` shared items of a kind in one space, newest first (never anyone's private items). */
    public List<Item> latestShared(UUID space, String kind, int limit) {
        return jdbc.sql(SELECT + " where space_id = :space and kind = :kind and visibility = 'shared' order by created_at desc, id desc limit :limit")
                .param("space", space)
                .param("kind", kind)
                .param("limit", limit)
                .query(ItemRepository::map)
                .list();
    }

    /** Every item of a kind in one space, whoever owns it. Server use only; never send these to a phone as-is. */
    public List<Item> allOfKind(UUID space, String kind) {
        return jdbc.sql(SELECT + " where space_id = :space and kind = :kind order by created_at, id")
                .param("space", space)
                .param("kind", kind)
                .query(ItemRepository::map)
                .list();
    }

    /** Every item of a kind on the server, for jobs that look at each one by itself (monthly bills). */
    public List<Item> allOfKindEverywhere(String kind) {
        return jdbc.sql(SELECT + " where kind = :kind order by created_at, id")
                .param("kind", kind)
                .query(ItemRepository::map)
                .list();
    }

    /** Shared chat messages in a space since `since`, written by someone else (or the old AI helper). */
    public int countUnreadChats(UUID space, UUID member, OffsetDateTime since) {
        return jdbc.sql("select count(*) from items where space_id = :space and kind = 'chat' and visibility = 'shared'"
                        + " and created_at > :since and (owner_id <> :member or data like '%\"bot\":true%')")
                .param("space", space)
                .param("member", member)
                .param("since", since)
                .query(Integer.class)
                .single();
    }

    /** All items of several kinds that `me` may see, oldest first, in one database trip. */
    public List<Item> listVisible(java.util.Collection<String> kinds, UUID me) {
        return jdbc.sql(SELECT + " where kind in (:kinds) and " + VISIBLE + " order by created_at, id")
                .param("kinds", kinds)
                .param("me", me)
                .query(ItemRepository::map)
                .list();
    }

    /**
     * Like {@link #listVisible(java.util.Collection, UUID)}, but `data` only comes back for kinds in `whole`
     * and for items changed at or after `since`; the rest come with null data (the phone already has
     * them, it just needs their ids and order). One database trip, and far fewer bytes from the database.
     */
    public List<Item> listVisibleChanged(java.util.Collection<String> kinds, java.util.Collection<String> whole, OffsetDateTime since, UUID me) {
        return jdbc.sql("select id, kind, owner_id, visibility, case when kind in (:whole) or updated_at >= :since then data end as data,"
                        + " created_at, updated_at, space_id from items where kind in (:kinds) and " + VISIBLE + " order by created_at, id")
                .param("kinds", kinds)
                // "in ()" isn't valid SQL: an empty list becomes one kind that never exists.
                .param("whole", whole.isEmpty() ? List.of("") : whole)
                .param("since", since)
                .param("me", me)
                .query(ItemRepository::map)
                .list();
    }

    public List<Item> allVisible(UUID me) {
        return jdbc.sql(SELECT + " where " + VISIBLE + " order by created_at, id")
                .param("me", me)
                .query(ItemRepository::map)
                .list();
    }

    /** One item, if `me` may see it (in my space, and shared or mine). */
    public Optional<Item> findVisible(UUID id, UUID me) {
        return jdbc.sql(SELECT + " where id = :id and " + VISIBLE)
                .param("id", id)
                .param("me", me)
                .query(ItemRepository::map)
                .optional();
    }

    /** One item by id in a given space (server use: e.g. the habit a slip belongs to). */
    public Optional<Item> findInSpace(UUID id, UUID space) {
        return jdbc.sql(SELECT + " where id = :id and space_id = :space")
                .param("id", id)
                .param("space", space)
                .query(ItemRepository::map)
                .optional();
    }

    /** Saved into its owner's space. */
    /**
     * My chat message sent with this tag (cid) in the last hour, if any: a resend after a dropped reply
     * returns the one already saved instead of adding a copy.
     */
    public java.util.Optional<Item> recentChatWithCid(UUID owner, String cid, OffsetDateTime since) {
        return jdbc.sql(SELECT + " where kind = 'chat' and owner_id = :owner and created_at > :since and data like :pattern order by created_at desc limit 1")
                .param("owner", owner)
                .param("since", since)
                .param("pattern", "%\"cid\":\"" + cid + "\"%")
                .query(ItemRepository::map)
                .optional();
    }

    public void insert(Item item) {
        jdbc.sql("insert into items (" + COLUMNS + ", space_id) values (?, ?, ?, ?, ?, ?, ?, (select m.space_id from members m where m.id = ?))")
                .params(item.id(), item.kind(), item.ownerId(), item.visibility(), item.data(), item.createdAt(),
                        item.updatedAt(), item.ownerId())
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
                rs.getObject("updated_at", OffsetDateTime.class),
                rs.getObject("space_id", UUID.class));
    }
}
