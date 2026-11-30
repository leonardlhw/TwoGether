package app.twogether.chat;

import app.twogether.common.Times;
import app.twogether.items.Item;
import app.twogether.items.ItemRepository;
import app.twogether.live.LiveHub;
import app.twogether.push.Notifier;
import app.twogether.space.Member;
import app.twogether.space.MemberRepository;
import com.anthropic.client.AnthropicClient;
import com.anthropic.client.okhttp.AnthropicOkHttpClient;
import com.anthropic.errors.AnthropicServiceException;
import com.anthropic.models.messages.Message;
import com.anthropic.models.messages.MessageCreateParams;
import com.anthropic.models.messages.OutputConfig;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The chat's AI helper. When a message mentions @ai (or @bot), it reads the recent conversation
 * and replies in the chat as "TwoGether AI". Runs in the background so sending never waits for it.
 *
 * <p>Needs ANTHROPIC_API_KEY on the server; without it, it replies once explaining how to set it up.
 */
@Component
public class AiBot {

    private static final Logger log = LoggerFactory.getLogger(AiBot.class);
    private static final Pattern MENTION = Pattern.compile("(?i)(^|\\s)@(ai|bot)\\b");
    private static final String MODEL = "claude-opus-5-5";
    private static final int HISTORY = 30;

    private static final String SYSTEM = """
            You are TwoGether AI, a warm, playful helper inside a private chat shared by a couple.
            The two partners mention you with @ai when they want help: ideas for dates or meals,
            settling a friendly debate, planning, kind words, or a quick answer to a question.
            Reply like a friend in a chat: short (usually one to four sentences), kind, and specific to
            what they said. Use their names. Reply in the language they wrote in (often English or Chinese).
            Never take sides in a real argument; help them understand each other instead. Plain text only,
            no markdown headings or lists unless they ask for a list.""";

    private final ItemRepository items;
    private final MemberRepository members;
    private final LiveHub hub;
    private final JsonMapper json;
    private final Notifier notifier;
    private final AnthropicClient client;
    private final ExecutorService background = Executors.newVirtualThreadPerTaskExecutor();

    public AiBot(ItemRepository items, MemberRepository members, LiveHub hub, JsonMapper json, Notifier notifier,
            @Value("${ANTHROPIC_API_KEY:}") String apiKey) {
        this.items = items;
        this.members = members;
        this.hub = hub;
        this.json = json;
        this.notifier = notifier;
        this.client = apiKey.isBlank() ? null : AnthropicOkHttpClient.builder().apiKey(apiKey).build();
    }

    /** Called for every new chat message; answers in the background if it mentions @ai. */
    public void onChatMessage(Item message) {
        if (!message.isShared()) {
            return;
        }
        JsonNode data = json.readTree(message.data());
        String text = data.path("text").asString("");
        if (data.path("bot").asBoolean(false) || !MENTION.matcher(text).find()) {
            return;
        }
        background.submit(() -> reply(message.ownerId()));
    }

    private void reply(UUID askedBy) {
        String answer;
        if (client == null) {
            answer = "I'm not switched on yet 🤖 To wake me up, add an ANTHROPIC_API_KEY to the server's settings "
                    + "(on Render: Environment). 还没开启：请在服务器设置里加上 ANTHROPIC_API_KEY。";
        } else {
            try {
                answer = ask(transcript(members.spaceOf(askedBy)));
            } catch (AnthropicServiceException e) {
                log.warn("AI bot request failed", e);
                answer = "Sorry, I couldn't think just now 😵 Try again in a moment.";
            } catch (RuntimeException e) {
                log.warn("AI bot failed", e);
                answer = "Sorry, I couldn't reply just now. Try again in a moment.";
            }
        }
        var now = Times.now();
        String body = json.writeValueAsString(Map.of("text", answer, "bot", true));
        Item reply = new Item(UUID.randomUUID(), "chat", askedBy, Item.SHARED, body, now, now);
        items.insert(reply);
        hub.changed(members.spaceOf(askedBy), "chat");
        notifier.itemCreated(reply);
    }

    /** The last messages as "Name: text" lines, oldest first; photos and stickers in brackets. */
    private String transcript(UUID space) {
        Map<UUID, String> names = members.inSpace(space).stream().collect(Collectors.toMap(Member::id, Member::shortName));
        // Only shared messages in this couple's chat: the bot never sees private items, or another couple's.
        List<Item> recent = new ArrayList<>(items.latestShared(space, "chat", HISTORY));
        Collections.reverse(recent);
        StringBuilder out = new StringBuilder();
        for (Item item : recent) {
            JsonNode d = json.readTree(item.data());
            String who = d.path("bot").asBoolean(false) ? "TwoGether AI" : names.getOrDefault(item.ownerId(), "Someone");
            String line = d.path("text").asString("");
            if (line.isBlank()) {
                line = d.has("sticker") ? "[sticker]" : d.has("audioId") ? "[voice message]" : d.has("photoId") ? "[photo]" : "";
            }
            if (!line.isBlank()) {
                out.append(who).append(": ").append(line).append('\n');
            }
        }
        return out.toString();
    }

    private String ask(String transcript) {
        MessageCreateParams params = MessageCreateParams.builder()
                .model(MODEL)
                .maxTokens(4000L)
                .system(SYSTEM)
                // Chat replies are short and quick: low effort keeps them fast and cheap.
                .outputConfig(OutputConfig.builder().effort(OutputConfig.Effort.LOW).build())
                .addUserMessage("Here is the recent chat (oldest first). Reply to the latest message that mentions @ai.\n\n"
                        + transcript)
                .build();
        Message response = client.messages().create(params);
        if (response.stopReason().map(r -> r.toString().equalsIgnoreCase("refusal")).orElse(false)) {
            return "I'd rather not answer that one 🙈";
        }
        String text = response.content().stream()
                .flatMap(block -> block.text().stream())
                .map(t -> t.text())
                .collect(Collectors.joining("\n"))
                .trim();
        return text.isEmpty() ? "🤔" : text;
    }
}
