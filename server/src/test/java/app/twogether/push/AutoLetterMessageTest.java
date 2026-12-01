package app.twogether.push;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** An automatic letter's notification says why it arrived. */
class AutoLetterMessageTest {

    @Test
    void sayWhatTheLetterAnswers() {
        var m = Notifier.autoLetterMessage("thinking", "Sam", "Me too");
        assertThat(m.titleEn()).isEqualTo("💌 A letter from Sam for this moment");
        assertThat(m.bodyEn()).isEqualTo("You were thinking of Sam, so this letter found you · Me too");
        assertThat(m.bodyZh()).startsWith("你在想 Sam");
        assertThat(Notifier.autoLetterMessage("sad", "Sam", "").bodyEn()).isEqualTo("You were feeling low, so Sam left this to cheer you up");
        assertThat(Notifier.autoLetterMessage("hug", "Sam", "x").bodyEn()).startsWith("You sent Sam a hug");
        assertThat(Notifier.autoLetterMessage("love", "Sam", "x").bodyEn()).startsWith("You sent Sam your love");
    }
}
