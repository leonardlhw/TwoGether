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
                        note.isBlank() ? "Tap to reply" : note,
                        name + " 现在心情：" + FACES[i] + " " + ZH[i],
                        note.isBlank() ? "点开回复 TA" : note,
                        "mood");
                partners(from).forEach(id -> push.notify(id, message));
            }
            case "nudge" -> {
                String to = data.path("to").asString("");
                String text = data.path("text").asString("");
                partners(from)
                        .filter(id -> id.toString().equals(to))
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
                } else if (data.has("share")) {
                    // Something shared from another screen: "📅 Dinner at Mama's · Sat 6 Dec".
                    JsonNode sh = data.path("share");
                    String sub = sh.path("sub").asString("");
                    body = sh.path("emoji").asString("🔗") + " " + sh.path("title").asString("") + (sub.isBlank() ? "" : " · " + sub);
                    bodyZh = body;
                } else if (data.has("avatar")) {
                    String[] act = AVATAR_ACTIONS.getOrDefault(data.path("avatar").path("action").asString(""), new String[] {"💕", "sent you some love", "给你送来了爱"});
                    body = act[0] + " " + act[1];
                    bodyZh = act[0] + " " + act[2];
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
                } else if (!data.path("caption").asString("").isBlank()) {
                    body = "📷 " + shorten(data.path("caption").asString()); // a photo with a message
                    bodyZh = body;
                } else {
                    body = "📷 Photo";
                    bodyZh = "📷 照片";
                }
                if (data.path("bot").asBoolean(false)) {
                    // The AI's answer goes to both of us, under its own name.
                    bothOf(from).forEach(id -> push.notify(id,
                            new PushService.Message("🤖 AI", shorten(body), "🤖 AI", shorten(bodyZh), "chat", unreadChats(id))));
                } else {
                    partners(from).forEach(id -> push.notify(id, new PushService.Message(name, shorten(body), name, shorten(bodyZh), "chat", unreadChats(id))));
                }
            }
            case "letter" -> {
                String openOn = data.path("openOn").asString("");
                boolean sealed = Letters.isSealedPublic(data.path("openAt").asString(""));
                String when = data.path("openWhen").asString("");
                String auto = data.path("auto").asString("");
                String letterTitle = data.path("title").asString("");
                var message = !auto.isBlank()
                        ? autoLetterMessage(auto, name, letterTitle)
                        : new PushService.Message(
                        "💌 " + name + " wrote you a letter",
                        !when.isBlank() ? "Open when " + when : sealed ? "It opens on " + openOn : "Open it now",
                        "💌 " + name + " 给你写了一封信",
                        !when.isBlank() ? "等到「" + when + "」时打开" : sealed ? openOn + " 才能打开" : "现在就可以打开",
                        "letter");
                partners(from).forEach(id -> push.notify(id, message));
            }
            case "habit_slip" -> {
                String habit = data.path("habitTitle").asString("");
                JsonNode full = jarJustFilled(from.spaceId(), data.path("habitId").asString(""));
                if (full != null) {
                    // This coin filled the jar: both of us hear about the punishment.
                    String who = nameOf(from, full.path("who").asString(""));
                    String punishment = full.path("punishment").asString("");
                    var message = new PushService.Message(
                            "🫙 " + who + "'s jar is full!",
                            habit + " · Punishment time: " + punishment,
                            "🫙 " + who + " 的罐子满了！",
                            habit + " · 该接受惩罚了：" + punishment,
                            "habit");
                    bothOf(from).forEach(id -> push.notify(id, message));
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
                        "📸 " + name + " shared a moment", shorten(about), "📸 " + name + " 分享了动态", shorten(aboutZh), "moment")));
            }
            case "makeup" -> {
                String topic = data.path("topic").asString("");
                partners(from).forEach(id -> push.notify(id, new PushService.Message(
                        "🚨 " + name + " wants to talk things through",
                        topic.isBlank() ? "Open Kiss & make up when you're ready." : topic,
                        "🚨 " + name + " 想和你好好谈谈",
                        topic.isBlank() ? "准备好了就打开「吵架和好」。" : topic,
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
                String by = data.path("by").asString(from.id().toString());
                boolean bonus = data.path("bonus").asBoolean(false);
                partners(from).forEach(id -> {
                    PushService.Message m = bonus
                            ? (by.equals(id.toString()) || "both".equals(by)
                                    ? new PushService.Message("⭐ " + name + " gave you +" + points, title, "⭐ " + name + " 给你加了 " + points + " 分", title, "chores")
                                    : new PushService.Message("⭐ " + name + " gave themself +" + points, title, "⭐ " + name + " 给自己加了 " + points + " 分", title, "chores"))
                            : by.equals(id.toString())
                            // They say I did it (I cooked for them…): a thank-you, and the points are mine.
                            ? new PushService.Message("💕 " + name + " says thank you for " + title + "!", "+" + points + " ⭐ for you",
                                    "💕 " + name + " 谢谢你" + title + "！", "你得到 +" + points + " ⭐", "chores")
                            : "both".equals(by)
                                    ? new PushService.Message("🧽 " + title + ": done together", name + " ticked it off · points for both ⭐",
                                            "🧽 " + title + "：一起完成", name + " 勾掉了 · 两人都得分 ⭐", "chores")
                                    : new PushService.Message("🧽 " + name + " did " + title + " (+" + points + ")", "Your turn to catch up? 😏",
                                            "🧽 " + name + " 完成了 " + title + "（+" + points + "）", "轮到你追分了吗？😏", "chores");
                    push.notify(id, m);
                });
            }
            case "answer" -> {
                // Don't give the answer away: they see it once they've answered too.
                String day = data.path("day").asString("");
                boolean theyAnswered = items.allOfKind(from.spaceId(), "answer").stream()
                        .anyMatch(a -> !a.ownerId().equals(from.id()) && day.equals(json.readTree(a.data()).path("day").asString("")));
                partners(from).forEach(id -> push.notify(id, theyAnswered
                        ? new PushService.Message("💬 " + name + " answered too!", "Tap to see each other's answers 💕",
                                "💬 " + name + " 也回答了！", "点开看看彼此的答案 💕", "question")
                        : new PushService.Message("💬 " + name + " answered today's question", "Answer it to see theirs 👀",
                                "💬 " + name + " 回答了今天的问题", "回答后就能看到 TA 的答案 👀", "question")));
            }
            case "swipe" -> {
                if (!data.path("like").asBoolean(false)) {
                    return;
                }
                String key = data.path("key").asString("");
                boolean match = items.allOfKind(from.spaceId(), "swipe").stream()
                        .filter(sw -> !sw.ownerId().equals(from.id()))
                        .map(sw -> json.readTree(sw.data()))
                        .anyMatch(d -> key.equals(d.path("key").asString("")) && d.path("like").asBoolean(false));
                if (match) {
                    String title = data.path("emoji").asString("") + " " + data.path("title").asString("");
                    partners(from).forEach(id -> push.notify(id, new PushService.Message(
                            "💞 It's a match!", "You both want: " + title, "💞 配对成功！", "你们都想要：" + title, "match")));
                }
            }
            case "daily_check" -> {
                // "☀️ Sam checked in this morning · 13,330 km to go"
                String day = data.path("day").asString("");
                String slot = data.path("slot").asString("morning");
                long done = items.allOfKind(from.spaceId(), "daily_check").stream().filter(c -> day.equals(json.readTree(c.data()).path("day").asString(""))).count();
                long km = Math.max(0, Math.round(20000.0 * (1 - Math.min(6, done) / 6.0) / 10) * 10);
                String[] w = switch (slot) {
                    case "afternoon" -> new String[] {"🌤️", "this afternoon", "下午"};
                    case "night" -> new String[] {"🌙", "tonight", "今晚"};
                    default -> new String[] {"☀️", "this morning", "早上"};
                };
                String bodyEn = km == 0 ? "All 6 done: you're together 💞" : String.format("%,d km to go. Check in too 💕", km);
                String bodyZh = km == 0 ? "6 次都打完啦：你们在一起了 💞" : String.format("还差 %,d 公里，你也来打卡吧 💕", km);
                partners(from).forEach(id -> push.notify(id, new PushService.Message(
                        w[0] + " " + name + " checked in " + w[1], bodyEn, w[0] + " " + name + " " + w[2] + "打卡了", bodyZh, "closer")));
            }
            case "menu" -> {
                // "I want to eat this!": the other one is asked to cook it.
                if (data.path("request").asBoolean(false)) {
                    String dish = data.path("dish").asString("");
                    partners(from).forEach(id -> push.notify(id, new PushService.Message(
                            "🥺 " + name + " wants to eat " + dish, "Plan it in Kitchen → Menu",
                            "🥺 " + name + " 想吃" + dish, "去 厨房 → 菜单 安排一下", "food")));
                }
            }
            case "meal_log" -> {
                String slot = data.path("slot").asString("snack");
                String text = data.path("text").asString("");
                String place = data.path("place").asString("");
                boolean together = "both".equals(data.path("who").asString(""));
                String[] meal = MEALS.getOrDefault(slot, MEALS.get("snack"));
                String where = place.isBlank() ? "" : " 📍 " + place;
                activity(from, new PushService.Message(
                        meal[0] + " " + name + (together ? " logged our " : " had ") + meal[1],
                        text + where,
                        meal[0] + " " + name + (together ? " 记录了我们的" : " 吃了") + meal[2],
                        text + where, "meal"));
            }
            case "poop" -> {
                // One logged afterwards ("I forgot to time it") isn't news.
                if (!data.path("endAt").isNull() && !data.path("endAt").asString("").isBlank() && !data.path("late").asBoolean(false)) {
                    activity(from, poopDone(name, data));
                }
            }
            case "water" -> waterGoal(item, from, name);
            case "transfer" -> {
                // Money sent to my partner (not between my own accounts, not a balance fix).
                String to = data.path("toMember").asString("");
                if (!to.isBlank() && !to.equals(from.id().toString()) && data.path("amount").asLong(0) > 0) {
                    String amount = money(from.spaceId(), data.path("amount").asLong(0));
                    String note = data.path("note").asString("");
                    partners(from).filter(id -> id.toString().equals(to)).forEach(id -> push.notify(id, new PushService.Message(
                            "💸 " + name + " sent you " + amount, note.isBlank() ? "Check your account" : note,
                            "💸 " + name + " 转给你 " + amount, note.isBlank() ? "去看看你的账户" : note, "money")));
                }
                // Money I got from my partner (they gave me cash or sent it): let them know it's noted.
                String gotFrom = data.path("fromMember").asString("");
                if (!gotFrom.isBlank() && !gotFrom.equals(from.id().toString()) && data.path("amount").asLong(0) > 0) {
                    String amount = money(from.spaceId(), data.path("amount").asLong(0));
                    String note = data.path("note").asString("");
                    partners(from).filter(id -> id.toString().equals(gotFrom)).forEach(id -> push.notify(id, new PushService.Message(
                            "💸 " + name + " got " + amount + " from you", note.isBlank() ? "Noted in the money tab" : note,
                            "💸 " + name + " 收到你的 " + amount, note.isBlank() ? "已记在账本里" : note, "money")));
                }
            }
            case "expense" -> {
                if ("Settle up".equals(data.path("category").asString("")) && !data.path("toMember").asString("").isBlank()) {
                    String to = data.path("toMember").asString("");
                    String amount = money(from.spaceId(), data.path("amount").asLong(0));
                    partners(from).filter(id -> id.toString().equals(to)).forEach(id -> push.notify(id, new PushService.Message(
                            "💸 " + name + " paid you back " + amount, "Settled up 🤝",
                            "💸 " + name + " 还了你 " + amount, "两清啦 🤝", "money")));
                    return;
                }
                if ("Settle up".equals(data.path("category").asString("")) && !data.path("fromMember").asString("").isBlank()) {
                    // My partner paid me back, and I noted it: tell them it's settled.
                    String by = data.path("fromMember").asString("");
                    String amount = money(from.spaceId(), data.path("amount").asLong(0));
                    partners(from).filter(id -> id.toString().equals(by)).forEach(id -> push.notify(id, new PushService.Message(
                            "🤝 " + name + " got your " + amount + " back", "Settled up 🤝",
                            "🤝 " + name + " 收到你还的 " + amount, "两清啦 🤝", "money")));
                    return;
                }
                if ("personal".equals(data.path("split").asString("")) || "Settle up".equals(data.path("category").asString(""))) {
                    return;
                }
                String amount = money(from.spaceId(), data.path("amount").asLong(0));
                String note = data.path("note").asString("");
                String category = data.path("category").asString("");
                activity(from, new PushService.Message(
                        "💸 " + name + " added " + amount, (note.isBlank() ? category : note + " · " + category),
                        "💸 " + name + " 记了一笔 " + amount, (note.isBlank() ? category : note + " · " + category), "money"));
            }
            case "period" -> {
                // Only when it starts today and is shared: a gentle heads-up to the partner.
                if (item.isShared() && data.path("end").isNull()
                        && java.time.LocalDate.now(zoneOf(from)).minusDays(1).toString().compareTo(data.path("start").asString("")) <= 0) {
                    String who = data.path("who").asString("");
                    if (!who.isBlank() && !who.equals(from.id().toString())) {
                        // Logged for her by her partner: let her know he noticed (and is there for her).
                        partners(from).filter(id -> id.toString().equals(who)).forEach(to -> push.notify(to, new PushService.Message(
                                "🌸 " + name + " noted your period started", "Here for you, just say what you need 💗",
                                "🌸 " + name + " 记下了你的经期", "有什么需要尽管说 💗", "period")));
                    } else {
                        partners(from).forEach(to -> push.notify(to, new PushService.Message(
                                "🌸 " + name + "'s period started", "Be extra gentle and sweet these days 💗",
                                "🌸 " + name + " 的经期来了", "这几天多一点温柔和体贴 💗", "period")));
                    }
                }
            }
            case "care_ask" -> {
                // "What I need today" (on her period): straight to the partner, never muted.
                String need = data.path("need").asString("");
                String[] n = CARE_NEEDS.getOrDefault(need, new String[] {"💗", "some love", "一点爱"});
                partners(from).forEach(to -> push.notify(to, new PushService.Message(
                        n[0] + " " + name + " needs " + n[1], "Tap to say you're on your way 💗",
                        n[0] + " " + name + " 需要" + n[2], "点一下告诉她你马上来 💗", "care")));
            }
            case "care" -> {
                // A care action for her: "bringing you a warm drink", "I'll do the chores today"...
                String action = data.path("action").asString("");
                String[] a = CARE_ACTIONS.getOrDefault(action, new String[] {"💗", "is taking care of you", "在照顾你"});
                partners(from).forEach(to -> push.notify(to, new PushService.Message(
                        a[0] + " " + name + " " + a[1], "Tap 💗 to say thank you",
                        a[0] + " " + name + " " + a[2], "点 💗 说声谢谢", "care")));
            }
            case "ask" -> {
                // "Can I?": straight to the person asked.
                String title = (data.path("emoji").asString("🙋") + " " + data.path("title").asString("")).trim();
                String note = data.path("note").asString("");
                String to = data.path("to").asString("");
                partners(from).filter(id -> id.toString().equals(to)).forEach(id -> push.notify(id, new PushService.Message(
                        "🙋 " + name + " asks: " + title, note.isBlank() ? "Let's go or NOOOOO?" : note,
                        "🙋 " + name + " 问：" + title, note.isBlank() ? "准了还是不行？" : note, "ask")));
            }
            case "memory" -> {
                String title = data.path("title").asString("");
                if (!data.path("recap").asString("").isBlank()) {
                    return; // a saved monthly recap, not news
                }
                activity(from, new PushService.Message("📸 " + name + " added a memory", title, "📸 " + name + " 添加了一段回忆", title, "memory"));
            }
            case "note" -> {
                String title = data.path("title").asString("");
                activity(from, new PushService.Message("📝 " + name + " shared a note", title.isBlank() ? shorten(data.path("body").asString("")) : title,
                        "📝 " + name + " 分享了一则笔记", title.isBlank() ? shorten(data.path("body").asString("")) : title, "notes"));
            }
            case "todo" -> {
                String assignee = data.path("assignee").asString("both");
                if (assignee.equals(from.id().toString())) {
                    return; // their own to-do
                }
                String text = data.path("text").asString("");
                boolean both = "both".equals(assignee);
                activity(from, new PushService.Message("📝 " + name + " added a to-do for " + (both ? "us" : "you"), text,
                        "📝 " + name + (both ? " 添加了一个我们的待办" : " 给你添加了一个待办"), text, "todo"));
            }
            case "sleep" -> partners(from).forEach(id -> push.notify(id, new PushService.Message(
                    "🌙 " + name + " is going to sleep", "Good night 💤", "🌙 " + name + " 要睡觉了", "晚安 💤", "sleep")));
            case "bucket" -> {
                String title = data.path("title").asString("");
                partners(from).forEach(id -> push.notify(id, new PushService.Message(
                        "🪣 " + name + " added to our bucket list", title, "🪣 " + name + " 加了一个人生清单", title, "bucket")));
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
        } else if ("ask".equals(after.kind())) {
            askUpdated(before, after, by);
        } else if ("care_ask".equals(after.kind()) || "care".equals(after.kind())) {
            careUpdated(before, after, by);
        } else if ("chat".equals(after.kind()) && !after.ownerId().equals(by)) {
            chatReacted(before, after, by);
        } else {
            activityUpdated(before, after, by);
        }
    }

    /**
     * "Can I?" answered (let's go / NOOOO / maybe / how about…), begged again with puppy eyes, or
     * auto-approved because nobody answered in time (`by` is then the server: null member).
     */
    private void askUpdated(Item before, Item after, UUID by) {
        JsonNode old = json.readTree(before.data());
        JsonNode now = json.readTree(after.data());
        String title = (now.path("emoji").asString("🙋") + " " + now.path("title").asString("")).trim();
        String answer = now.path("answer").asString("");
        String reason = now.path("reason").asString("");
        UUID asker = after.ownerId();
        UUID asked;
        try {
            asked = UUID.fromString(now.path("to").asString(""));
        } catch (IllegalArgumentException e) {
            return;
        }
        String askerName = members.findById(asker).map(Member::shortName).orElse("");
        String askedName = members.findById(asked).map(Member::shortName).orElse("");
        boolean answeredNow = !answer.isBlank() && (!answer.equals(old.path("answer").asString("")) || !reason.equals(old.path("reason").asString("")));
        if (answeredNow) {
            boolean auto = now.path("auto").asBoolean(false);
            String counter = now.path("counter").asString("");
            PushService.Message m = switch (answer) {
                case "yes" -> auto
                        ? new PushService.Message("🤭 Silence means YES!", title + " · " + askedName + " didn't answer in time", "🤭 不说话就是答应啦！", title + " · " + askedName + " 没有及时回复", "ask")
                        : new PushService.Message("🥳 " + askedName + " said LET'S GO!", reason.isBlank() ? title : title + " · " + reason, "🥳 " + askedName + " 说：准了！", reason.isBlank() ? title : title + " · " + reason, "ask");
                case "no" -> new PushService.Message("🙅 " + askedName + " said NOOOOOO", reason.isBlank() ? title : title + " · " + reason, "🙅 " + askedName + " 说：不行！！！", reason.isBlank() ? title : title + " · " + reason, "ask");
                case "maybe" -> new PushService.Message("🤔 " + askedName + " said maybe later", reason.isBlank() ? title : title + " · " + reason, "🤔 " + askedName + " 说：晚点再说", reason.isBlank() ? title : title + " · " + reason, "ask");
                case "counter" -> new PushService.Message("💡 " + askedName + ": how about " + counter + "?", title, "💡 " + askedName + "：换成 " + counter + " 怎么样？", title, "ask");
                default -> null;
            };
            if (m != null) {
                push.notify(asker, m);
                if (auto) {
                    push.notify(asked, new PushService.Message("🤭 Too late, it's a YES", title, "🤭 来不及啦，已经答应了", title, "ask"));
                }
            }
        } else if (answer.isBlank() && (!now.path("title").asString("").equals(old.path("title").asString(""))
                || !now.path("note").asString("").equals(old.path("note").asString("")))) {
            // The request was changed while waiting: tell the person asked.
            push.notify(asked, new PushService.Message("✏️ " + askerName + " changed their request", title,
                    "✏️ " + askerName + " 修改了请求", title, "ask"));
        } else if (now.path("begs").asInt(0) > old.path("begs").asInt(0)) {
            int begs = now.path("begs").asInt(0);
            push.notify(asked, new PushService.Message("🥺 " + askerName + " is begging" + (begs > 1 ? " (×" + begs + ")" : ""), title + " · pleeease?",
                    "🥺 " + askerName + " 在撒娇" + (begs > 1 ? "（第 " + begs + " 次）" : ""), title + " · 求求你嘛？", "ask"));
        } else if (answer.isBlank() && !now.path("thinkingAt").asString("").isBlank() && old.path("thinkingAt").asString("").isBlank()) {
            // "Let me think a moment…": the asker knows it was seen.
            push.notify(asker, new PushService.Message("🤔 " + askedName + " is thinking about it", title,
                    "🤔 " + askedName + " 正在考虑中", title, "ask"));
        }
    }

    /** My partner opened the letter I wrote them. */
    public void letterOpened(Item letter, UUID reader) {
        String name = members.findById(reader).map(Member::shortName).orElse("");
        String title = json.readTree(letter.data()).path("title").asString("");
        push.notifyEverywhere(letter.ownerId(), new PushService.Message("💌 " + name + " opened your letter", title,
                "💌 " + name + " 打开了你的信", title, "letter"));
    }

    /** An automatic letter: say what it answers ("you were thinking of Sam, so this found you"). */
    static PushService.Message autoLetterMessage(String trigger, String name, String title) {
        String why = switch (trigger) {
            case "thinking" -> "You were thinking of " + name + ", so this letter found you";
            case "love" -> "You sent " + name + " your love, and this was waiting for you";
            case "hug" -> "You sent " + name + " a hug, so here's one back in words";
            case "sad" -> "You were feeling low, so " + name + " left this to cheer you up";
            case "kiss" -> "You sent " + name + " a kiss, and this one came back";
            case "yes" -> "You said LET'S GO to " + name + ", so here's a thank-you";
            case "chore" -> "You did a chore, so " + name + " left you a thank-you";
            case "bedtime" -> "Bedtime, so " + name + " left you a goodnight letter";
            case "back" -> "You've been away a few days, and " + name + " missed you";
            case "period" -> "Your period started, so " + name + " left you some comfort";
            default -> name + " wrote it ahead of time, just for this moment";
        };
        String whyZh = switch (trigger) {
            case "thinking" -> "你在想 " + name + "，所以这封信找到了你";
            case "love" -> "你给 " + name + " 送了爱，这封信一直在等你";
            case "hug" -> "你给 " + name + " 一个抱抱，这是用文字回给你的抱抱";
            case "sad" -> "你心情不好，" + name + " 留了这封信给你打气";
            case "kiss" -> "你给 " + name + " 一个亲亲，这封信回给你";
            case "yes" -> "你答应了 " + name + "，这是一封谢谢信";
            case "chore" -> "你做了家务，" + name + " 留了一封谢谢信";
            case "bedtime" -> "睡觉时间到，" + name + " 留了一封晚安信";
            case "back" -> "你离开了几天，" + name + " 好想你";
            case "period" -> "经期来了，" + name + " 给你留了一点温暖";
            default -> name + " 提前写好了，就为了这一刻";
        };
        String suffix = title.isBlank() ? "" : " · " + title;
        return new PushService.Message("💌 A letter from " + name + " for this moment", why + suffix,
                "💌 " + name + " 为这一刻留的信", whyZh + suffix, "letter");
    }

    /** Her care request answered ("on my way", "done"), or a thank-you for care: tell the other one. */
    private void careUpdated(Item before, Item after, UUID by) {
        Member who = members.findById(by).orElse(null);
        if (who == null) {
            return;
        }
        JsonNode old = json.readTree(before.data());
        JsonNode now = json.readTree(after.data());
        String name = who.shortName();
        if ("care_ask".equals(after.kind()) && !after.ownerId().equals(by)) {
            String answer = now.path("answer").asString("");
            if (!answer.equals(old.path("answer").asString(""))) {
                String[] n = CARE_NEEDS.getOrDefault(now.path("need").asString(""), new String[] {"💗", "some love", "一点爱"});
                PushService.Message m = switch (answer) {
                    case "coming" -> new PushService.Message("🏃 " + name + " is on the way", n[0] + " " + n[1],
                            "🏃 " + name + " 马上来", n[0] + " " + n[2], "care");
                    case "done" -> new PushService.Message("💗 " + name + " took care of it", n[0] + " " + n[1],
                            "💗 " + name + " 搞定了", n[0] + " " + n[2], "care");
                    default -> null;
                };
                if (m != null) {
                    push.notify(after.ownerId(), m);
                }
            }
            return;
        }
        // A thank-you: on a care action (she thanks its owner) or on her request (she thanks whoever helped).
        if (now.path("thanks").asBoolean(false) && !old.path("thanks").asBoolean(false)) {
            UUID to = "care".equals(after.kind()) ? after.ownerId() : partners(who).findFirst().orElse(null);
            if (to != null && !to.equals(by)) {
                push.notify(to, new PushService.Message("💗 " + name + " says thank you", "For taking care of them",
                        "💗 " + name + " 说谢谢你", "谢谢你的照顾", "care"));
            }
        }
    }

    /** need -> emoji, English, Chinese. */
    static final java.util.Map<String, String[]> CARE_NEEDS = java.util.Map.of(
            "hotwater", new String[] {"🔥", "a hot water bottle", "一个暖水袋"},
            "chocolate", new String[] {"🍫", "chocolate", "巧克力"},
            "drink", new String[] {"🫖", "a warm drink", "一杯热饮"},
            "cuddles", new String[] {"🤗", "cuddles", "抱抱"},
            "massage", new String[] {"💆", "a massage", "按摩一下"},
            "painkiller", new String[] {"💊", "a painkiller", "止痛药"},
            "space", new String[] {"🙈", "a little space", "一点自己的空间"});

    /** action -> emoji, English, Chinese (after the name). */
    static final java.util.Map<String, String[]> CARE_ACTIONS = java.util.Map.of(
            "drink", new String[] {"🫖", "is bringing you a warm drink", "给你端热饮来了"},
            "chores", new String[] {"🧹", "will do the chores today", "今天的家务包了"},
            "dinner", new String[] {"🍲", "will handle dinner", "负责今晚的饭"},
            "hug", new String[] {"💌", "sent you a big hug", "给你一个大大的拥抱"});

    /** Finished a poop, woke up, ticked off a to-do: tell the partner (unless they muted it). */
    private void activityUpdated(Item before, Item after, UUID by) {
        Member who = members.findById(by).orElse(null);
        if (who == null) {
            return;
        }
        JsonNode old = json.readTree(before.data());
        JsonNode now = json.readTree(after.data());
        String name = who.shortName();
        switch (after.kind()) {
            case "menu" -> {
                // Rated a dish the other one cooked: tell the cook.
                int rating = now.path("rating").asInt(0);
                String cook = now.path("cook").asString(after.ownerId().toString());
                if (rating > 0 && old.path("rating").asInt(0) == 0 && !cook.equals(by.toString())) {
                    String dish = now.path("dish").asString("");
                    String[] en = {"", "😕 " + name + " thought your " + dish + " was meh", "🙂 " + name + " liked your " + dish, "😋 " + name + " loved your " + dish + "!"};
                    String[] zh = {"", "😕 " + name + " 觉得你煮的" + dish + "一般般", "🙂 " + name + " 觉得你煮的" + dish + "还不错", "😋 " + name + " 超爱你煮的" + dish + "！"};
                    int r = Math.min(rating, 3);
                    partners(who).filter(id -> id.toString().equals(cook)).forEach(id -> push.notify(id, new PushService.Message(
                            en[r], r == 3 ? "Thank you for cooking 💕" : "Thanks for cooking", zh[r], r == 3 ? "谢谢你煮饭给我吃 💕" : "谢谢你煮饭", "food")));
                }
            }
            case "poop" -> {
                if (blank(old, "endAt") && !blank(now, "endAt") && !now.path("late").asBoolean(false)) {
                    activity(who, poopDone(name, now));
                }
            }
            case "sleep" -> {
                if (blank(old, "end") && !blank(now, "end")) {
                    String hours = hoursBetween(now.path("start").asString(""), now.path("end").asString(""));
                    activity(who, new PushService.Message("☀️ " + name + " is awake", hours.isBlank() ? "Good morning! 🌤️" : "Slept " + hours + " · Good morning! 🌤️",
                            "☀️ " + name + " 起床了", hours.isBlank() ? "早安！🌤️" : "睡了 " + hours + " · 早安！🌤️", "sleep"));
                }
            }
            case "todo" -> {
                boolean ticked = !old.path("done").asBoolean(false) && now.path("done").asBoolean(false);
                // A repeating to-do doesn't stay done: it moves on, and records when it was ticked.
                boolean repeated = !now.path("lastDoneAt").asString("").isBlank()
                        && !now.path("lastDoneAt").asString("").equals(old.path("lastDoneAt").asString(""));
                if (ticked || repeated) {
                    String text = now.path("text").asString("");
                    activity(who, new PushService.Message("✅ " + name + " finished a to-do", text, "✅ " + name + " 完成了一个待办", text, "todo"));
                }
            }
            default -> {
                // nothing to tell
            }
        }
    }

    private static boolean blank(JsonNode data, String field) {
        return data.path(field).isNull() || data.path(field).asString("").isBlank();
    }

    /** Our avatars doing something together, as the notification text. */
    private static final java.util.Map<String, String[]> AVATAR_ACTIONS = java.util.Map.of(
            "hug", new String[] {"🤗", "sent you a hug", "给了你一个拥抱"},
            "kiss", new String[] {"😘", "sent you a kiss", "亲了你一下"},
            "highfive", new String[] {"🙌", "gave you a high five", "和你击了个掌"},
            "holdhands", new String[] {"🤝", "is holding your hand", "牵起了你的手"},
            "dance", new String[] {"💃", "is dancing with you", "正在和你跳舞"},
            "cuddle", new String[] {"😴", "wants to cuddle", "想和你抱抱"},
            "pat", new String[] {"🫳", "patted your head", "摸了摸你的头"},
            "wave", new String[] {"👋", "waved at you", "向你挥手"},
            "poke", new String[] {"👉", "poked you", "戳了你一下"},
            "love", new String[] {"💕", "says I love you", "说：我爱你"});

    private static final java.util.Map<String, String[]> MEALS = java.util.Map.of(
            "breakfast", new String[] {"🍳", "breakfast", "早餐"},
            "lunch", new String[] {"🍱", "lunch", "午餐"},
            "dinner", new String[] {"🍲", "dinner", "晚餐"},
            "supper", new String[] {"🌙", "supper", "宵夜"},
            "snack", new String[] {"🧋", "a snack", "零食"});

    private PushService.Message poopDone(String name, JsonNode data) {
        String took = minutesBetween(data.path("startAt").asString(""), data.path("endAt").asString(""));
        return new PushService.Message("💩 " + name + " just pooped", took.isBlank() ? "All done ✨" : "Took " + took + " ✨",
                "💩 " + name + " 刚便便完", took.isBlank() ? "搞定 ✨" : "用了 " + took + " ✨", "body");
    }

    private static String minutesBetween(String from, String to) {
        try {
            long s = java.time.Duration.between(java.time.Instant.parse(from), java.time.Instant.parse(to)).toSeconds();
            return s <= 0 ? "" : s < 60 ? s + " s" : (s / 60) + " min";
        } catch (RuntimeException e) {
            return "";
        }
    }

    private static String hoursBetween(String from, String to) {
        try {
            long m = java.time.Duration.between(java.time.Instant.parse(from), java.time.Instant.parse(to)).toMinutes();
            return m <= 0 ? "" : (m / 60) + " h " + (m % 60) + " m";
        } catch (RuntimeException e) {
            return "";
        }
    }

    /** "RM 12.50", in our budget's currency. */
    private String money(UUID space, long cents) {
        String currency = items.allOfKind(space, "budget").stream()
                .map(b -> json.readTree(b.data()).path("currency").asString(""))
                .filter(c -> !c.isBlank())
                .findFirst()
                .orElse("RM");
        return currency + " " + String.format("%,.2f", cents / 100.0);
    }

    /** Someone's own time zone (from their phone). */
    private java.time.ZoneId zoneOf(Member m) {
        return Reminders.zoneOf(items.allOfKind(m.spaceId(), "prefs").stream()
                .filter(p -> p.ownerId().equals(m.id())).findFirst().map(p -> json.readTree(p.data())).orElse(null));
    }

    /** Hit today's water goal with this drink: tell the partner, once a day. */
    private void waterGoal(Item drink, Member from, String name) {
        java.time.ZoneId zone = zoneOf(from);
        java.time.LocalDate today = drink.createdAt().toInstant().atZone(zone).toLocalDate();
        int goal = items.allOfKind(from.spaceId(), "body_goal").stream()
                .filter(g -> g.ownerId().equals(from.id()))
                .map(g -> json.readTree(g.data()).path("waterMl").asInt(2000))
                .findFirst().orElse(2000);
        int total = items.allOfKind(from.spaceId(), "water").stream()
                .filter(w -> w.ownerId().equals(from.id()) && w.createdAt().toInstant().atZone(zone).toLocalDate().equals(today))
                .mapToInt(w -> json.readTree(w.data()).path("ml").asInt(0))
                .sum();
        int before = total - json.readTree(drink.data()).path("ml").asInt(0);
        if (before < goal && total >= goal) {
            String litres = String.format("%.1f L", total / 1000.0);
            activity(from, new PushService.Message("💧 " + name + " hit today's water goal", litres + " 🎉 Proud of you!",
                    "💧 " + name + " 今天喝够水了", litres + " 🎉 真棒！", "body"));
        }
    }

    /** Everyday news about my partner (meals, poops, water…). Each of us can turn these off in Settings. */
    private void activity(Member from, PushService.Message message) {
        java.util.Set<UUID> muted = new java.util.HashSet<>();
        for (Item p : items.allOfKind(from.spaceId(), "prefs")) {
            if (!json.readTree(p.data()).path("partnerActivity").asBoolean(true)) {
                muted.add(p.ownerId());
            }
        }
        partners(from).filter(id -> !muted.contains(id)).forEach(id -> push.notify(id, message));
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
    private JsonNode jarJustFilled(UUID space, String habitId) {
        try {
            Item habit = items.findInSpace(UUID.fromString(habitId), space).orElse(null);
            if (habit == null) {
                return null;
            }
            JsonNode h = json.readTree(habit.data());
            java.time.Instant resetAt = java.time.Instant.parse(h.path("resetAt").asString("1970-01-01T00:00:00Z"));
            long coins = items.allOfKind(space, "habit_slip").stream()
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
        UUID space = members.spaceOf(member);
        if (space == null) {
            return 0;
        }
        String readAt = items.allOfKind(space, "chat_status").stream()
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
        // Counted by the database: no need to load the whole chat history for one number.
        return items.countUnreadChats(space, member, since.atOffset(java.time.ZoneOffset.UTC));
    }

    /** The short name of someone in this space (never anyone else's). */
    private String nameOf(Member from, String memberId) {
        return members.inSpace(from.spaceId()).stream().filter(m -> m.id().toString().equals(memberId)).map(Member::shortName).findFirst().orElse("");
    }

    /** My partner: the other member of my space. */
    private Stream<UUID> partners(Member from) {
        return members.inSpace(from.spaceId()).stream().map(Member::id).filter(id -> !id.equals(from.id()));
    }

    /** Both of us in this space. */
    private Stream<UUID> bothOf(Member from) {
        return members.inSpace(from.spaceId()).stream().map(Member::id);
    }

    private static String shorten(String text) {
        return text.length() > 140 ? text.substring(0, 139) + "…" : text;
    }
}
