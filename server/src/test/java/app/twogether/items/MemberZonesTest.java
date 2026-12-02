package app.twogether.items;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.ZoneId;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/** Each person's day follows their own phone's time zone; Malaysia only when we don't know it yet. */
class MemberZonesTest {

    final JsonMapper json = JsonMapper.builder().build();

    @Test
    void usesThePhonesZone() {
        assertThat(MemberZones.parse(json.readTree("{\"tz\":\"Europe/London\"}"))).isEqualTo(ZoneId.of("Europe/London"));
        assertThat(MemberZones.parse(json.readTree("{\"tz\":\"Australia/Sydney\"}"))).isEqualTo(ZoneId.of("Australia/Sydney"));
    }

    @Test
    void malaysiaWhenUnknownOrBroken() {
        assertThat(MemberZones.parse(null)).isEqualTo(ZoneId.of("Asia/Kuala_Lumpur"));
        assertThat(MemberZones.parse(json.readTree("{}"))).isEqualTo(ZoneId.of("Asia/Kuala_Lumpur"));
        assertThat(MemberZones.parse(json.readTree("{\"tz\":\"Mars/Olympus\"}"))).isEqualTo(ZoneId.of("Asia/Kuala_Lumpur"));
    }
}
