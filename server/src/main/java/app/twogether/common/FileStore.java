package app.twogether.common;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.Map;
import java.util.TreeMap;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Big files (photos, voice messages) kept outside the database, in any S3-style bucket (we use Cloudflare R2:
 * 10 GB free, no fee for downloads). Only used when all four FILES_* settings are present; without them,
 * files stay in the database as before.
 */
@Component
public class FileStore {

    private static final DateTimeFormatter AMZ_DATE = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'");
    private static final String EMPTY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

    private final String endpoint;
    private final String bucket;
    private final String accessKey;
    private final String secretKey;
    private final String region;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public FileStore(@Value("${twogether.files.endpoint:}") String endpoint,
            @Value("${twogether.files.bucket:}") String bucket,
            @Value("${twogether.files.access-key-id:}") String accessKey,
            @Value("${twogether.files.secret-access-key:}") String secretKey,
            @Value("${twogether.files.region:auto}") String region) {
        this.endpoint = endpoint.endsWith("/") ? endpoint.substring(0, endpoint.length() - 1) : endpoint;
        this.bucket = bucket;
        this.accessKey = accessKey;
        this.secretKey = secretKey;
        this.region = region.isBlank() ? "auto" : region;
    }

    /** True when a bucket is set up; otherwise files live in the database. */
    public boolean enabled() {
        return !endpoint.isBlank() && !bucket.isBlank() && !accessKey.isBlank() && !secretKey.isBlank();
    }

    public void put(String key, String contentType, byte[] bytes) {
        HttpResponse<byte[]> r = send("PUT", key, Map.of("content-type", contentType), bytes);
        if (r.statusCode() / 100 != 2) {
            throw new IllegalStateException("File store PUT " + r.statusCode());
        }
    }

    /** The file's bytes, or null if it isn't there. */
    public byte[] get(String key) {
        HttpResponse<byte[]> r = send("GET", key, Map.of(), null);
        if (r.statusCode() == 404) {
            return null;
        }
        if (r.statusCode() / 100 != 2) {
            throw new IllegalStateException("File store GET " + r.statusCode());
        }
        return r.body();
    }

    public void delete(String key) {
        HttpResponse<byte[]> r = send("DELETE", key, Map.of(), null);
        if (r.statusCode() / 100 != 2 && r.statusCode() != 404) {
            throw new IllegalStateException("File store DELETE " + r.statusCode());
        }
    }

    private HttpResponse<byte[]> send(String method, String key, Map<String, String> extra, byte[] body) {
        URI uri = URI.create(endpoint + "/" + bucket + "/" + key);
        String payloadHash = body == null ? EMPTY_SHA256 : sha256Hex(body);
        String amzDate = AMZ_DATE.format(ZonedDateTime.now(ZoneOffset.UTC));
        Map<String, String> headers = new TreeMap<>(extra);
        headers.put("host", uri.getRawAuthority());
        headers.put("x-amz-content-sha256", payloadHash);
        headers.put("x-amz-date", amzDate);
        String auth = authorization(method, uri.getRawPath(), "", headers, payloadHash, amzDate, region, "s3", accessKey, secretKey);
        HttpRequest.Builder b = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(30))
                .method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofByteArray(body))
                .header("Authorization", auth);
        headers.forEach((k, v) -> {
            if (!k.equals("host")) {
                b.header(k, v);
            }
        });
        try {
            return http.send(b.build(), HttpResponse.BodyHandlers.ofByteArray());
        } catch (IOException e) {
            throw new IllegalStateException("File store unreachable: " + e.getMessage(), e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted", e);
        }
    }

    /**
     * AWS Signature Version 4 "Authorization" header. `headers` are lower-case names (sorted), all of them signed.
     * Package-visible for the test against AWS's published example.
     */
    static String authorization(String method, String rawPath, String rawQuery, Map<String, String> headers,
            String payloadHash, String amzDate, String region, String service, String accessKey, String secretKey) {
        TreeMap<String, String> sorted = new TreeMap<>(headers);
        StringBuilder canonicalHeaders = new StringBuilder();
        sorted.forEach((k, v) -> canonicalHeaders.append(k).append(':').append(v.trim()).append('\n'));
        String signedHeaders = String.join(";", sorted.keySet());
        String canonicalRequest = method + "\n" + rawPath + "\n" + rawQuery + "\n" + canonicalHeaders + "\n"
                + signedHeaders + "\n" + payloadHash;
        String day = amzDate.substring(0, 8);
        String scope = day + "/" + region + "/" + service + "/aws4_request";
        String toSign = "AWS4-HMAC-SHA256\n" + amzDate + "\n" + scope + "\n" + sha256Hex(canonicalRequest.getBytes(StandardCharsets.UTF_8));
        byte[] key = hmac(("AWS4" + secretKey).getBytes(StandardCharsets.UTF_8), day);
        key = hmac(key, region);
        key = hmac(key, service);
        key = hmac(key, "aws4_request");
        String signature = HexFormat.of().formatHex(hmac(key, toSign));
        return "AWS4-HMAC-SHA256 Credential=" + accessKey + "/" + scope + ", SignedHeaders=" + signedHeaders
                + ", Signature=" + signature;
    }

    static String sha256Hex(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static byte[] hmac(byte[] key, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        } catch (java.security.GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}
