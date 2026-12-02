package app.twogether.items;

import app.twogether.common.FileStore;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Once a bucket is set up, moves photos still kept in the database into it, a few at a time, so the
 * small free database keeps room for everything else. Each photo is copied first and only then
 * emptied from the database, so nothing is lost if the server stops halfway.
 */
@Component
public class PhotoMover {

    private static final Logger log = LoggerFactory.getLogger(PhotoMover.class);
    private static final int BATCH = 25;

    private final JdbcClient jdbc;
    private final FileStore files;

    public PhotoMover(JdbcClient jdbc, FileStore files) {
        this.jdbc = jdbc;
        this.files = files;
    }

    @Scheduled(initialDelay = 120_000, fixedDelay = 600_000)
    public void tick() {
        try {
            int moved = moveAll();
            if (moved > 0) {
                log.info("Moved {} photos from the database to the file store", moved);
            }
        } catch (RuntimeException e) {
            log.warn("Moving photos failed: {}", e.toString());
        }
    }

    /** Moves every photo still in the database; returns how many. */
    public synchronized int moveAll() {
        if (!files.enabled()) {
            return 0;
        }
        int moved = 0;
        while (true) {
            List<UUID> ids = jdbc.sql("select id from photos where bytes is not null order by created_at limit " + BATCH)
                    .query(UUID.class).list();
            if (ids.isEmpty()) {
                return moved;
            }
            for (UUID id : ids) {
                record Row(String type, byte[] bytes) {}
                // One at a time keeps memory low (up to 3 MB each).
                Row row = jdbc.sql("select content_type, bytes from photos where id = ? and bytes is not null").param(id)
                        .query((rs, n) -> new Row(rs.getString(1), rs.getBytes(2))).optional().orElse(null);
                if (row == null) {
                    continue;
                }
                files.put(PhotoController.key(id), row.type(), row.bytes());
                jdbc.sql("update photos set bytes = null where id = ?").param(id).update();
                moved++;
            }
        }
    }
}
