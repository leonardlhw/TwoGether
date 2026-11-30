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

    private final JdbcClient jdbc;

    public PhotoController(JdbcClient jdbc) {
        this.jdbc = jdbc;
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
        UUID id = UUID.randomUUID();
        jdbc.sql("insert into photos (id, owner_id, content_type, bytes, created_at) values (?, ?, ?, ?, ?)")
                .params(id, me, contentType, bytes, Times.now())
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
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(photo.contentType()))
                // Photos never change once uploaded, so the phone may keep them.
                .cacheControl(CacheControl.maxAge(365, TimeUnit.DAYS).cachePrivate().immutable())
                .body(photo.bytes());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id, @AuthenticationPrincipal UUID me) {
        jdbc.sql("delete from photos where id = :id and " + IN_MY_SPACE).param("id", id).param("me", me).update();
    }
}
