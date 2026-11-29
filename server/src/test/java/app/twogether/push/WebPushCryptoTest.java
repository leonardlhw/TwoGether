package app.twogether.push;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.SecureRandom;
import java.security.Signature;
import java.util.Base64;
import org.junit.jupiter.api.Test;

class WebPushCryptoTest {

    @Test
    void onlyTheSubscribedPhoneCanReadTheMessage() throws Exception {
        KeyPair phone = WebPushCrypto.newKeyPair();
        byte[] auth = new byte[16];
        new SecureRandom().nextBytes(auth);
        String message = "{\"title\":\"Sam is feeling 😄 Great\"}";

        byte[] body = WebPushCrypto.encrypt(message.getBytes(StandardCharsets.UTF_8), WebPushCrypto.rawPublicKey(phone.getPublic()), auth);

        assertThat(PushTestSupport.decrypt(body, phone, auth)).isEqualTo(message);
        // A fresh key and salt every time: the same message never looks the same twice.
        assertThat(WebPushCrypto.encrypt(message.getBytes(StandardCharsets.UTF_8), WebPushCrypto.rawPublicKey(phone.getPublic()), auth))
                .isNotEqualTo(body);
    }

    @Test
    void vapidTokenIsSignedByTheServerKey() throws Exception {
        KeyPair server = WebPushCrypto.newKeyPair();
        byte[] raw = WebPushCrypto.rawPublicKey(server.getPublic());
        String header = WebPushCrypto.vapidHeader("https://web.push.apple.com", "https://twogether.example", server.getPrivate(), raw, 1_000);

        assertThat(header).startsWith("vapid t=").endsWith(", k=" + WebPushCrypto.toBase64Url(raw));
        String jwt = header.substring(8, header.indexOf(", k="));
        String[] parts = jwt.split("\\.");
        String claims = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8);
        assertThat(claims).contains("\"aud\":\"https://web.push.apple.com\"", "\"exp\":44200", "\"sub\":\"https://twogether.example\"");

        Signature verify = Signature.getInstance("SHA256withECDSAinP1363Format");
        verify.initVerify(server.getPublic());
        verify.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
        assertThat(verify.verify(Base64.getUrlDecoder().decode(parts[2]))).isTrue();
        assertThat(WebPushCrypto.publicKeyFromRaw(raw, ((java.security.interfaces.ECPublicKey) server.getPublic()).getParams()))
                .isEqualTo(server.getPublic());
    }
}
