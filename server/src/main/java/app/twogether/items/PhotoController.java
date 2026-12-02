package app.twogether.items;

import app.twogether.common.ApiException;
import app.twogether.common.Times;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Photos (and voice messages) shared by both of us. The app shrinks a photo before uploading it, and sends the
 * image bytes as the request body (Content-Type image/jpeg, image/png or image/webp).
 */
@RestController
@RequestMapping("/api/photos")
public class PhotoController {

    private static final int MAX_BYTES = 3 * 1024 * 1024;
    private static final Set<String> TYPES = Set.of("image/jpeg", "image/png", "image/webp",
            // voice messages (iPhone records audio/mp4, Android and desktop Chrome audio/webm)
            "audio/mp4", "audio/aac", "audio/mpeg", "audio/webm", "audio/ogg", "audio/x-m4a");

    /** Uploads per person per day: plenty for photos and voice notes, but stops a script filling the database. */
    private static final int UPLOADS_PER_DAY = 300;

    private final JdbcClient jdbc;
    private final app.twogether.auth.AttemptLimiter limiter;
    private final long maxBytesPerSpace;
    private final app.twogether.common.FileStore files;

    public PhotoController(JdbcClient jdbc, app.twogether.auth.AttemptLimiter limiter, app.twogether.common.FileStore files,
            @org.springframework.beans.factory.annotation.Value("${twogether.photo-storage-mb-per-space:150}") long maxMbPerSpace) {
        this.jdbc = jdbc;
        this.limiter = limiter;
        this.files = files;
        this.maxBytesPerSpace = maxMbPerSpace * 1024 * 1024;
    }

    @PostMapping(consumes = {"image/jpeg", "image/png", "image/webp", "audio/mp4", "audio/aac", "audio/mpeg", "audio/webm",
        "audio/ogg", "audio/x-m4a"})
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, UUID> upload(@RequestBody byte[] bytes, @RequestHeader("Content-Type") String type,
            @AuthenticationPrincipal UUID me) {
        String contentType = type.split(";")[0].trim().toLowerCase();
        if (!TYPES.contains(contentType)) {
            throw ApiException.badRequest("Files must be a JPEG, PNG or WebP photo, or a voice recording.");
        }
        if (bytes.length == 0 || bytes.length > MAX_BYTES) {
            throw ApiException.badRequest("Files must be smaller than 3 MB.");
        }
        long used = jdbc.sql("select coalesce(sum(size_bytes), 0) from photos where " + IN_MY_SPACE)
                .param("me", me)
                .query(Long.class)
                .single();
        if (used + bytes.length > maxBytesPerSpace) {
            throw ApiException.conflict("Your photo storage is full (" + maxBytesPerSpace / 1024 / 1024
                    + " MB). Delete some old photos or voice messages to make room.");
        }
        limiter.take("upload:" + me, UPLOADS_PER_DAY, java.time.Duration.ofDays(1),
                "That's a lot of uploads for one day. Try again tomorrow.");
        UUID id = UUID.randomUUID();
        boolean outside = files.enabled();
        if (outside) {
            // In the bucket first: a row only ever points at a file that exists.
            files.put(key(id), contentType, bytes);
        }
        jdbc.sql("insert into photos (id, owner_id, content_type, bytes, size_bytes, created_at) values (?, ?, ?, ?, ?, ?)")
                .params(id, me, contentType, outside ? null : bytes, bytes.length, Times.now())
                .update();
        return Map.of("id", id);
    }

    /** Only photos from my own space (uploaded by me or my partner). */
    private static final String IN_MY_SPACE = "owner_id in (select m.id from members m where m.space_id = (select me.space_id from members me where me.id = :me))";

    @GetMapping("/{id}")
    public ResponseEntity<byte[]> get(@PathVariable UUID id, @AuthenticationPrincipal UUID me) {
        record Photo(String contentType, byte[] bytes) {}
        Photo photo = jdbc.sql("select content_type, bytes from photos where id = :id and " + IN_MY_SPACE)
                .param("id", id)
                .param("me", me)
                .query((rs, row) -> new Photo(rs.getString(1), rs.getBytes(2)))
                .optional()
                .orElseThrow(() -> ApiException.notFound("That photo does not exist."));
        byte[] bytes = photo.bytes() != null ? photo.bytes() : files.get(key(id));
        if (bytes == null) {
            throw ApiException.notFound("That photo does not exist.");
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(photo.contentType()))
                // Photos never change once uploaded, so the phone may keep them.
                .cacheControl(CacheControl.maxAge(365, TimeUnit.DAYS).cachePrivate().immutable())
                .body(bytes);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id, @AuthenticationPrincipal UUID me) {
        Boolean inBucket = jdbc.sql("select bytes is null from photos where id = :id and " + IN_MY_SPACE)
                .param("id", id).param("me", me).query(Boolean.class).optional().orElse(null);
        if (inBucket == null) {
            return;
        }
        jdbc.sql("delete from photos where id = :id").param("id", id).update();
        if (inBucket && files.enabled()) {
            files.delete(key(id));
        }
    }

    /** Where a photo lives in the bucket. */
    public static String key(UUID id) {
        return "photos/" + id;
    }
}
