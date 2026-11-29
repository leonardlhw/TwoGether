package app.twogether.push;

import app.twogether.items.Item;
import app.twogether.items.ItemRepository;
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
    private final ItemRepository items;

    public Notifier(PushService push, MemberRepository members, JsonMapper json, ItemRepository items) {
        this.push = push;
        this.members = members;
        this.json = json;
        this.items = items;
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
        // Day to day we use the short display name; in an emergency (kiss & make up), the full name.
        boolean serious = item.kind().startsWith("makeup");
        String name = serious ? from.displayName() : from.shortName();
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
                if (data.has("moment")) {
                    return; // the moment itself already sent "📸 … shared a moment"
                }
                String text = data.path("text").asString("");
                String sticker = data.path("sticker").asString("");
                String body;
                String bodyZh;
                if (!text.isBlank()) {
                    body = text;
                    bodyZh = text;
                } else if (data.path("viewOnce").asBoolean(false)) {
                    body = "📸 View-once photo";
                    bodyZh = "📸 一次性照片";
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
                            new PushService.Message("🤖 TwoGether AI", shorten(body), "🤖 TwoGether AI", shorten(bodyZh), "chat", unreadChats(m.id()))));
                } else {
                    partners(from).forEach(id -> push.notify(id, new PushService.Message(name, shorten(body), name, shorten(bodyZh), "chat", unreadChats(id))));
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
                JsonNode full = jarJustFilled(data.path("habitId").asString(""));
                if (full != null) {
                    // This coin filled the jar: both of us hear about the punishment.
                    String who = nameOf(full.path("who").asString(""));
                    String punishment = full.path("punishment").asString("");
                    var message = new PushService.Message(
                            "🫙 " + who + "'s jar is full!",
                            habit + " · Punishment time: " + punishment,
                            "🫙 " + who + " 的罐子满了！",
                            habit + " · 该接受惩罚了：" + punishment,
                            "habit");
                    members.findAll().forEach(m -> push.notify(m.id(), message));
                } else {
                    var message = new PushService.Message(
                            "🫙 " + name + " dropped a coin in the jar",
                            habit, "🫙 " + name + " 往罐子里投了一枚硬币", habit, "habit");
                    partners(from).forEach(id -> push.notify(id, message));
                }
            }
            case "checkin" -> {
                String type = data.path("type").asString("");
                String place = data.path("place").asString("");
                String[] t = switch (type) {
                    case "home" -> new String[] {"🏠 " + name + " is home safe", "🏠 " + name + " 已经安全到家"};
                    case "leaving" -> new String[] {"🚗 " + name + " is on the way", "🚗 " + name + " 出发了"};
                    case "arrived" -> new String[] {"📍 " + name + " has arrived", "📍 " + name + " 到了"};
                    case "location" -> new String[] {"📍 " + name + " shared their location", "📍 " + name + " 分享了位置"};
                    default -> new String[] {"💕 " + name + " checked in", "💕 " + name + " 报了平安"};
                };
                String body = place.isBlank() ? "Tap to see" : place;
                String bodyZh = place.isBlank() ? "点开看看" : place;
                partners(from).forEach(id -> push.notify(id, new PushService.Message(t[0], body, t[1], bodyZh, "checkin")));
            }
            case "moment" -> {
                String caption = data.path("caption").asString("");
                String text = data.path("text").asString("");
                String about = !caption.isBlank() ? caption : !text.isBlank() ? text : "Tap to see";
                String aboutZh = !caption.isBlank() ? caption : !text.isBlank() ? text : "点开看看";
                partners(from).forEach(id -> push.notify(id, new PushService.Message(
                        "📸 " + name + " shared a moment", shorten(about), "📸 " + name + " 分享了此刻", shorten(aboutZh), "moment")));
            }
            case "makeup" -> {
                String topic = data.path("topic").asString("");
                partners(from).forEach(id -> push.notify(id, new PushService.Message(
                        "🚨 " + name + " wants to talk things through",
                        topic.isBlank() ? "Open Kiss & make up when you're ready." : topic,
                        "🚨 " + name + " 想和你好好谈谈",
                        topic.isBlank() ? "准备好了就打开「亲亲和好」。" : topic,
                        "makeup")));
            }
            case "status" -> {
                // "💼 Sam: In a meeting (until 3:00 PM)" when busy; "🙌 Sam is free now" when cleared.
                String text = data.path("text").asString("");
                String textZh = data.path("textZh").asString(text);
                String emoji = data.path("emoji").asString("");
                var message = text.isBlank()
                        ? new PushService.Message("🙌 " + name + " is free now", "You can chat again 💬", "🙌 " + name + " 现在有空了", "可以聊天啦 💬", "status")
                        : new PushService.Message(emoji + " " + name + ": " + text, "Busy for now. They'll reply when they can 🤫",
                                emoji + " " + name + "：" + textZh, "现在在忙，忙完会回复你 🤫", "status");
                partners(from).forEach(id -> push.notify(id, message));
            }
            case "love_tap" -> partners(from).forEach(id -> push.notify(id, new PushService.Message(
                    "❤️ " + name + " sent you love today", "Tap the heart to send some back 💕",
                    "❤️ " + name + " 今天给你送了爱", "点爱心回送一份吧 💕", "love")));
            case "chore_done" -> {
                String title = data.path("title").asString("");
                int points = data.path("points").asInt(1);
                partners(from).forEach(id -> push.notify(id, new PushService.Message(
                        "🧽 " + name + " did " + title + " (+" + points + ")", "Your turn to catch up? 😏",
                        "🧽 " + name + " 完成了 " + title + "（+" + points + "）", "轮到你追分了吗？😏", "chores")));
            }
            case "sleep" -> partners(from).forEach(id -> push.notify(id, new PushService.Message(
                    "🌙 " + name + " is going to sleep", "Good night 💤", "🌙 " + name + " 要睡觉了", "晚安 💤", "sleep")));
            case "bucket" -> {
                String title = data.path("title").asString("");
                partners(from).forEach(id -> push.notify(id, new PushService.Message(
                        "🪣 " + name + " added to our bucket list", title, "🪣 " + name + " 加了一个愿望清单", title, "bucket")));
            }
            case "makeup_msg" -> {
                String text = data.path("text").asString("");
                partners(from).forEach(id -> push.notify(id, new PushService.Message(
                        "💬 " + name + " · make-up talk", shorten(text), "💬 " + name + " · 和好谈话", shorten(text), "makeup")));
            }
            default -> {
                // other kinds do not notify (yet)
            }
        }
    }

    /** Changes worth a notification: a reaction to my message, or my partner being ready to make up. */
    public void itemUpdated(Item before, Item after, UUID by) {
        if (!after.isShared()) {
            return;
        }
        if ("makeup".equals(after.kind())) {
            makeupUpdated(before, after, by);
        } else if ("chat".equals(after.kind()) && !after.ownerId().equals(by)) {
            chatReacted(before, after, by);
        }
    }

    private void makeupUpdated(Item before, Item after, UUID by) {
        JsonNode old = json.readTree(before.data());
        JsonNode now = json.readTree(after.data());
        String name = members.findById(by).map(Member::displayName).orElse("");
        Member who = members.findById(by).orElse(null);
        if (who == null) {
            return;
        }
        if ("resolved".equals(now.path("status").asString("")) && !"resolved".equals(old.path("status").asString(""))) {
            String agreement = now.path("agreement").asString("");
            partners(who).forEach(id -> push.notify(id, new PushService.Message(
                    "💋 We made up!", agreement.isBlank() ? "Kiss & make up 💕" : "We agreed: " + agreement,
                    "💋 我们和好啦！", agreement.isBlank() ? "亲亲和好 💕" : "我们约定：" + agreement, "makeup")));
            return;
        }
        boolean wasReady = old.path("ready").toString().contains(by.toString());
        boolean isReady = now.path("ready").toString().contains(by.toString());
        if (isReady && !wasReady) {
            partners(who).forEach(id -> push.notify(id, new PushService.Message(
                    "💋 " + name + " is ready to make up", "Are you?", "💋 " + name + " 准备好和好了", "你呢？", "makeup")));
        }
    }

    private void chatReacted(Item before, Item after, UUID by) {
        JsonNode old = json.readTree(before.data());
        JsonNode now = json.readTree(after.data());
        if (now.path("bot").asBoolean(false)) {
            return;
        }
        String emoji = now.path("reactions").path(by.toString()).asString("");
        if (emoji.isBlank() || emoji.equals(old.path("reactions").path(by.toString()).asString(""))) {
            return;
        }
        Member who = members.findById(by).orElse(null);
        if (who == null) {
            return;
        }
        String text = now.path("text").asString("");
        String quote = text.isBlank() ? "your message" : "\u201c" + shorten(text) + "\u201d";
        String quoteZh = text.isBlank() ? "你的消息" : "\u201c" + shorten(text) + "\u201d";
        push.notify(after.ownerId(), new PushService.Message(
                who.shortName() + " reacted " + emoji, "to " + quote,
                who.shortName() + " 回应了 " + emoji, quoteZh, "chat"));
    }

    /** The habit's data if this newest coin just made it reach its limit, else null. */
    private JsonNode jarJustFilled(String habitId) {
        try {
            Item habit = items.findById(UUID.fromString(habitId)).orElse(null);
            if (habit == null) {
                return null;
            }
            JsonNode h = json.readTree(habit.data());
            java.time.Instant resetAt = java.time.Instant.parse(h.path("resetAt").asString("1970-01-01T00:00:00Z"));
            long coins = items.allOfKind("habit_slip").stream()
                    .filter(s -> json.readTree(s.data()).path("habitId").asString("").equals(habitId))
                    .filter(s -> s.createdAt().toInstant().isAfter(resetAt))
                    .count();
            return coins == h.path("limit").asInt(5) ? h : null;
        } catch (RuntimeException e) {
            return null;
        }
    }

    /** Chats waiting for this person: their partner's (and the AI's) messages since they last read the chat. */
    int unreadChats(UUID member) {
        String readAt = items.allOfKind("chat_status").stream()
                .filter(st -> st.ownerId().equals(member))
                .map(st -> json.readTree(st.data()).path("readAt").asString(""))
                .findFirst()
                .orElse("");
        java.time.Instant since;
        try {
            since = readAt.isBlank() ? java.time.Instant.EPOCH : java.time.Instant.parse(readAt);
        } catch (RuntimeException e) {
            since = java.time.Instant.EPOCH;
        }
        java.time.Instant from = since;
        return (int) items.allOfKind("chat").stream()
                .filter(Item::isShared)
                .filter(c -> !c.ownerId().equals(member) || json.readTree(c.data()).path("bot").asBoolean(false))
                .filter(c -> c.createdAt().toInstant().isAfter(from))
                .count();
    }

    private String nameOf(String memberId) {
        return members.findAll().stream().filter(m -> m.id().toString().equals(memberId)).map(Member::shortName).findFirst().orElse("");
    }

    private Stream<UUID> partners(Member from) {
        return members.findAll().stream().map(Member::id).filter(id -> !id.equals(from.id()));
    }

    private static String shorten(String text) {
        return text.length() > 140 ? text.substring(0, 139) + "…" : text;
    }
}
