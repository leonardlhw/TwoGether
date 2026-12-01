package app.twogether.ops;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class KeepAwakeTest {

    @Test
    void pingsItsOwnStatusOnlyWhenOnRender() throws Exception {
        assertThat(new KeepAwake("", true).target()).isNull();
        assertThat(new KeepAwake("https://x.onrender.com", false).target()).isNull(); // KEEP_AWAKE=false turns it off
        new KeepAwake("", true).visit(); // nothing to do, no error

        AtomicInteger hits = new AtomicInteger();
        HttpServer server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        server.createContext("/api/status", ex -> {
            hits.incrementAndGet();
            ex.sendResponseHeaders(200, -1);
            ex.close();
        });
        server.start();
        try {
            KeepAwake awake = new KeepAwake("http://localhost:" + server.getAddress().getPort() + "/", true);
            assertThat(awake.target()).endsWith("/api/status").doesNotContain("//api");
            awake.visit();
            assertThat(hits.get()).isEqualTo(1);
        } finally {
            server.stop(0);
        }
        new KeepAwake("http://localhost:1", true).visit(); // unreachable: logged, no crash
    }
}
