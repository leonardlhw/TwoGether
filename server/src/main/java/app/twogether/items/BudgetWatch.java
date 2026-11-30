package app.twogether.items;

import app.twogether.common.Once;
import app.twogether.push.PushService;
import app.twogether.space.MemberRepository;
import java.util.UUID;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * After shared spending is added: when the month passes 80% of our budget, and again when it goes
 * over, both of us get one push (once per month each). Same sum as the app's "Shared spending":
 * shared expenses, not personal ones and not settle-ups.
 */
@Service
public class BudgetWatch {

    private final ItemRepository items;
    private final MemberRepository members;
    private final PushService push;
    private final Once once;
    private final JsonMapper json;

    public BudgetWatch(ItemRepository items, MemberRepository members, PushService push, Once once, JsonMapper json) {
        this.items = items;
        this.members = members;
        this.push = push;
        this.once = once;
        this.json = json;
    }

    /** `month` is 'YYYY-MM', from the expense's own date. */
    public void check(UUID space, String month) {
        if (space == null || month == null || month.length() != 7) {
            return;
        }
        JsonNode budget = items.allOfKind(space, "budget").stream().findFirst().map(b -> json.readTree(b.data())).orElse(null);
        long limit = budget == null ? 0 : budget.path("monthly").asLong(0);
        if (limit <= 0) {
            return;
        }
        String currency = budget.path("currency").asString("RM");
        long total = 0;
        for (Item e : items.allOfKind(space, "expense")) {
            if (!"shared".equals(e.visibility())) {
                continue;
            }
            JsonNode d = json.readTree(e.data());
            if ("personal".equals(d.path("split").asString("")) || "Settle up".equals(d.path("category").asString(""))
                    || !d.path("date").asString("").startsWith(month)) {
                continue;
            }
            total += d.path("amount").asLong(0);
        }
        String spent = currency + " " + String.format("%,.2f", total / 100.0);
        String of = currency + " " + String.format("%,.2f", limit / 100.0);
        if (total > limit) {
            if (once.claim("budget-over:" + space + ":" + month)) {
                once.claim("budget-80:" + space + ":" + month); // no "80%" after "over"
                send(space, new PushService.Message("🚨 Over our budget", spent + " of " + of + " this month.",
                        "🚨 超出预算了", "本月已花 " + spent + "，预算 " + of + "。", "budget"));
            }
        } else if (total * 10 >= limit * 8 && once.claim("budget-80:" + space + ":" + month)) {
            long pct = Math.round(total * 100.0 / limit);
            send(space, new PushService.Message("⚠️ " + pct + "% of our budget used", spent + " of " + of + " this month.",
                    "⚠️ 预算已用 " + pct + "%", "本月已花 " + spent + "，预算 " + of + "。", "budget"));
        }
    }

    private void send(UUID space, PushService.Message message) {
        members.inSpace(space).forEach(m -> push.notify(m.id(), message));
    }
}
