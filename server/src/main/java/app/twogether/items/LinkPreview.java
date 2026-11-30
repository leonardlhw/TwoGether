package app.twogether.items;

import app.twogether.auth.AttemptLimiter;
import app.twogether.common.ApiException;
import java.io.InputStream;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * The picture and title of a shop page, for the wishlist: reads the page's og:image / og:title.
 * Only public web addresses are fetched (never this server, the local network or cloud metadata),
 * redirects are checked one by one, and at most 400 KB of HTML is read.
 */
@RestController
public class LinkPreview {

    public record Preview(String title, String image) {}

    private static final int MAX_BYTES = 400_000;
    private static final Pattern META = Pattern.compile("<meta\\s+[^>]*>", Pattern.CASE_INSENSITIVE);
    private static final Pattern ATTR = Pattern.compile("([a-zA-Z:-]+)\\s*=\\s*(\"([^\"]*)\"|'([^']*)')");
    private static final Pattern TITLE = Pattern.compile("<title[^>]*>([^<]{1,300})</title>", Pattern.CASE_INSENSITIVE);

    private final HttpClient http = HttpClient.newBuilder()
            .followRedirects(HttpClient.Redirect.NEVER)
            .connectTimeout(Duration.ofSeconds(4))
            .build();
    private final Map<String, Preview> cache = new ConcurrentHashMap<>();
    private final AttemptLimiter limiter;
    private final boolean allowLocal;

    public LinkPreview(AttemptLimiter limiter, @Value("${twogether.preview.allow-local:false}") boolean allowLocal) {
        this.limiter = limiter;
        this.allowLocal = allowLocal;
    }

    @GetMapping("/api/link-preview")
    public Preview preview(@RequestParam String url, @AuthenticationPrincipal UUID me) {
        limiter.take("preview:" + me, 30, Duration.ofMinutes(10), "Too many link previews. Try again in a few minutes.");
        Preview hit = cache.get(url);
        if (hit != null) {
            return hit;
        }
        URI uri = check(url);
        try {
            for (int hop = 0; hop < 4; hop++) {
                HttpRequest request = HttpRequest.newBuilder(uri)
                        .timeout(Duration.ofSeconds(6))
                        .header("User-Agent", "Mozilla/5.0 (compatible; TwoGetherPreview/1.0)")
                        .header("Accept", "text/html")
                        .GET().build();
                HttpResponse<InputStream> res = http.send(request, HttpResponse.BodyHandlers.ofInputStream());
                try (InputStream body = res.body()) {
                    int status = res.statusCode();
                    if (status >= 300 && status < 400) {
                        String next = res.headers().firstValue("Location").orElse("");
                        uri = check(uri.resolve(next).toString());
                        continue;
                    }
                    String type = res.headers().firstValue("Content-Type").orElse("");
                    if (status != 200 || !type.toLowerCase().contains("html")) {
                        return remember(url, new Preview("", ""));
                    }
                    String html = new String(body.readNBytes(MAX_BYTES), StandardCharsets.UTF_8);
                    return remember(url, parse(html, uri));
                }
            }
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            // unreachable or slow: no preview
        }
        return remember(url, new Preview("", ""));
    }

    private Preview remember(String url, Preview p) {
        if (cache.size() > 500) {
            cache.clear();
        }
        cache.put(url, p);
        return p;
    }

    /** og:image (or twitter:image) and og:title (or <title>), with the image made absolute (https only). */
    static Preview parse(String html, URI page) {
        String image = "";
        String title = "";
        Matcher m = META.matcher(html);
        while (m.find()) {
            String name = "";
            String content = "";
            Matcher a = ATTR.matcher(m.group());
            while (a.find()) {
                String key = a.group(1).toLowerCase();
                String value = a.group(3) != null ? a.group(3) : a.group(4);
                if (key.equals("property") || key.equals("name")) {
                    name = value.toLowerCase();
                } else if (key.equals("content")) {
                    content = value;
                }
            }
            if (image.isEmpty() && (name.equals("og:image") || name.equals("og:image:secure_url") || name.equals("twitter:image"))) {
                image = content.trim();
            } else if (title.isEmpty() && (name.equals("og:title") || name.equals("twitter:title"))) {
                title = content.trim();
            }
        }
        if (title.isEmpty()) {
            Matcher t = TITLE.matcher(html);
            if (t.find()) {
                title = t.group(1).trim();
            }
        }
        try {
            image = image.isEmpty() ? "" : page.resolve(image.replace("&amp;", "&")).toString();
        } catch (IllegalArgumentException e) {
            image = "";
        }
        if (!image.startsWith("https://")) {
            image = "";
        }
        title = title.replace("&amp;", "&").replace("&quot;", "\"").replace("&#39;", "'");
        return new Preview(title.length() > 120 ? title.substring(0, 120) : title, image.length() > 1000 ? "" : image);
    }

    /** A public http(s) address, or a 400. */
    private URI check(String url) {
        URI uri;
        try {
            uri = URI.create(url.trim());
        } catch (IllegalArgumentException e) {
            throw ApiException.badRequest("That link doesn't look right.");
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
        if (!(scheme.equals("https") || scheme.equals("http")) || uri.getHost() == null || uri.getRawUserInfo() != null) {
            throw ApiException.badRequest("That link doesn't look right.");
        }
        int port = uri.getPort();
        if (!allowLocal && port != -1 && port != 80 && port != 443) {
            throw ApiException.badRequest("That link doesn't look right.");
        }
        if (!allowLocal) {
            try {
                for (InetAddress address : InetAddress.getAllByName(uri.getHost())) {
                    if (isPrivate(address)) {
                        throw ApiException.badRequest("That link doesn't look right.");
                    }
                }
            } catch (java.net.UnknownHostException e) {
                throw ApiException.badRequest("That link doesn't look right.");
            }
        }
        return uri;
    }

    static boolean isPrivate(InetAddress a) {
        if (a.isAnyLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress() || a.isSiteLocalAddress() || a.isMulticastAddress()) {
            return true;
        }
        byte[] b = a.getAddress();
        if (a instanceof Inet6Address) {
            return (b[0] & 0xfe) == 0xfc; // fc00::/7, unique local
        }
        int first = b[0] & 0xff;
        int second = b[1] & 0xff;
        return first == 0 || first == 127 || (first == 100 && second >= 64 && second <= 127) // carrier-grade NAT
                || (first == 169 && second == 254) || (first == 192 && second == 0 && (b[2] & 0xff) == 0) || first >= 224;
    }
}
