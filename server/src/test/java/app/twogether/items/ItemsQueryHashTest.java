package app.twogether.items;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** The ids fingerprint must match the app's (web/src/lib/idsHash.test.ts checks the same value). */
class ItemsQueryHashTest {

    @Test
    void sameFingerprintAsTheApp() {
        List<UUID> ids = List.of(UUID.fromString("3f2b8c1e-0000-4000-8000-000000000001"), UUID.fromString("3f2b8c1e-0000-4000-8000-000000000002"));
        assertThat(ItemController.idsHash(ids)).isEqualTo("70b4e0b8");
        assertThat(ItemController.idsHash(List.of())).isEqualTo("811c9dc5");
    }
}
