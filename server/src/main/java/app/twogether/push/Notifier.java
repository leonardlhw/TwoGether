package app.twogether.push;

import app.twogether.items.Item;
import app.twogether.items.Letters;
import java.util.stream.Stream;
import app.twogether.space.Member;
import app.twogether.space.MemberRepository;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Decides which new items deserve a phone notification for the partner. */
@Component
public class Notifier {

    private static final String[] FACES = {"😐", "😣", "😕", "😐", "🙂", "😄"};
    private static final String[] EN = {"Okay", "Rough", "Low", "Okay", "Good", "Great"};
    private static final String[] ZH = {"还行", "很糟", "低落", "还行", "不错", "超棒"};

    private final PushService push;
    private final MemberRepository members;
    private final JsonMapper json;

    public Notifier(PushService push, MemberRepository members, JsonMapper json) {
        this.push = push;
        this.members = members;
        this.json = json;
    }

    public void itemCreated(Item item) {
        if (!item.isShared()) {
            return; // private items never leave their owner
        }
        Member from = members.findById(item.ownerId()).orElse(null);
        if (from == null) {
            return;
        }
        JsonNode data = json.readTree(item.data());
        String name = from.displayName();
        switch (item.kind()) {
            case "mood" -> {
                int level = data.path("level").asInt(3);
                int i = level >= 1 && level <= 5 ? level : 0;
                String note = data.path("note").asString("");
                var message = new PushService.Message(
                        name + " is feeling " + FACES[i] + " " + EN[i],
                        note.isBlank() ? "Open TwoGether to reply" : note,
                        name + " 现在心情：" + FACES[i] + " " + ZH[i],
                        note.isBlank() ? "打开 TwoGether 回复 TA" : note,
                        "mood");
                members.findAll().stream().map(Member::id).filter(id -> !id.equals(from.id())).forEach(id -> push.notify(id, message));
            }
            case "nudge" -> {
                String to = data.path("to").asString("");
                String text = data.path("text").asString("");
                members.findAll().stream()
                        .map(Member::id)
                        .filter(id -> id.toString().equals(to) && !id.equals(from.id()))
                        .forEach((UUID id) -> push.notify(id, new PushService.Message(name, text, name, text, "nudge")));
            }
            case "chat" -> {
                String text = data.path("text").asString("");
                String sticker = data.path("sticker").asString("");
                String body;
                String bodyZh;
                if (!text.isBlank()) {
                    body = text;
                    bodyZh = text;
                } else if (data.has("audioId")) {
                    body = "🎤 Voice message";
                    bodyZh = "🎤 语音消息";
                } else if (data.path("doodle").asBoolean(false)) {
                    body = "✏️ Sent a doodle";
                    bodyZh = "✏️ 发了一张涂鸦";
                } else if (sticker.startsWith("e:") || sticker.startsWith("w:")) {
                    body = sticker.substring(2); // the emoji or the sticker's words
                    bodyZh = body;
                } else if (!sticker.isBlank()) {
                    body = "😊 Sent a sticker";
                    bodyZh = "😊 发了一个贴图";
                } else {
                    body = "📷 Photo";
                    bodyZh = "📷 照片";
                }
                if (data.path("bot").asBoolean(false)) {
                    // The AI's answer goes to both of us, under its own name.
                    members.findAll().forEach(m -> push.notify(m.id(),
                            new PushService.Message("🤖 TwoGether AI", shorten(body), "🤖 TwoGether AI", shorten(bodyZh), "chat")));
                } else {
                    partners(from).forEach(id -> push.notify(id, new PushService.Message(name, shorten(body), name, shorten(bodyZh), "chat")));
                }
            }
            case "letter" -> {
                String openOn = data.path("openOn").asString("");
                boolean sealed = Letters.isSealedPublic(data.path("openAt").asString(""));
                var message = new PushService.Message(
                        "💌 " + name + " wrote you a letter",
                        sealed ? "It opens on " + openOn : "Open it now",
                        "💌 " + name + " 给你写了一封信",
                        sealed ? openOn + " 才能打开" : "现在就可以打开",
                        "letter");
                partners(from).forEach(id -> push.notify(id, message));
            }
            case "habit_slip" -> {
                String habit = data.path("habitTitle").asString("");
                var message = new PushService.Message(
                        "🫙 " + name + " dropped a coin in the jar",
                        habit, "🫙 " + name + " 往罐子里投了一枚硬币", habit, "habit");
                partners(from).forEach(id -> push.notify(id, message));
            }
            default -> {
                // other kinds do not notify (yet)
            }
        }
    }

    private Stream<UUID> partners(Member from) {
        return members.findAll().stream().map(Member::id).filter(id -> !id.equals(from.id()));
    }

    private static String shorten(String text) {
        return text.length() > 140 ? text.substring(0, 139) + "…" : text;
    }
}
