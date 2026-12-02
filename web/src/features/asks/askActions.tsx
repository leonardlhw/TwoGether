import { useState } from "react";
import { Field } from "../../components/Field";
import { addDays, formatDate, todayISO } from "../../lib/dates";
import { t } from "../../lib/i18n";
import { CATEGORIES } from "../../lib/money";
import type { ISODate } from "../../lib/types";
import type { When } from "../food/foodPlanLogic";
import {
  PlanFields,
  emptyPlan,
  planData,
  planLine,
  type PlanDraft,
} from "../food/PlanToEat";
import { thensOf, type AskData, type AskThen } from "./askLogic";

/** What a YES can do for us, each landing in its own part of the app. */
export type ActionId =
  | "food"
  | "money"
  | "shopping"
  | "event"
  | "status"
  | "trip"
  | "bucket"
  | "wish"
  | "todo"
  | "countdown";

export const ACTIONS: { id: ActionId; emoji: string; label: string }[] = [
  { id: "food", emoji: "🍽️", label: "Plan to eat" },
  { id: "event", emoji: "📅", label: "Timetable" },
  { id: "status", emoji: "🟢", label: "My status" },
  { id: "money", emoji: "💸", label: "Spending" },
  { id: "shopping", emoji: "🛒", label: "Shopping list" },
  { id: "wish", emoji: "🎁", label: "Wishlist" },
  { id: "todo", emoji: "✅", label: "To-do for them" },
  { id: "trip", emoji: "✈️", label: "Trip" },
  { id: "bucket", emoji: "🪣", label: "Bucket list" },
  { id: "countdown", emoji: "⏳", label: "Countdown" },
];

export const MAX_ACTIONS = 4;

/** Everything the picker can edit; each action reads the fields it needs. */
export interface ActionDraft {
  food: PlanDraft;
  /** Plain text, e.g. "159.90". */
  amount: string;
  category: string;
  shared: boolean;
  text: string;
  title: string;
  date: ISODate;
  endDate: ISODate;
  start: string;
  end: string;
  both: boolean;
  /** Status while the event is on (or the status itself). */
  statusEmoji: string;
  statusText: string;
  minutes: number;
  destination: string;
}

export function emptyDraft(title = ""): ActionDraft {
  const today = todayISO();
  return {
    food: emptyPlan(),
    amount: "",
    category: "Other",
    shared: false,
    text: title,
    title,
    date: today,
    endDate: today,
    start: "20:00",
    end: "22:00",
    both: false,
    statusEmoji: "",
    statusText: "",
    minutes: 30,
    destination: "",
  };
}

/** A quick idea's ready-made actions (ticked for you; untick any). */
export interface IdeaPreset {
  actions: ActionId[];
  draft: (d: ActionDraft) => ActionDraft;
}

const nextSaturday = (today: ISODate) => {
  const dow = new Date(`${today}T12:00:00`).getDay();
  return addDays(today, dow === 6 ? 0 : 6 - dow);
};

export const IDEA_PRESETS: Record<string, IdeaPreset> = {
  "One more game?": {
    actions: ["status"],
    draft: (d) => ({
      ...d,
      statusEmoji: "🎮",
      statusText: t("Gaming"),
      minutes: 30,
    }),
  },
  "Can I buy this?": {
    actions: ["money"],
    draft: (d) => ({ ...d, category: "Other" }),
  },
  "Sleep in tomorrow?": {
    actions: ["event"],
    draft: (d) => ({
      ...d,
      title: t("Sleeping in"),
      date: addDays(todayISO(), 1),
      start: "07:00",
      end: "10:30",
      both: false,
      statusEmoji: "😴",
      statusText: t("Sleeping in"),
    }),
  },
  "Movie tonight?": {
    actions: ["event"],
    draft: (d) => ({
      ...d,
      title: t("Movie night"),
      start: "20:00",
      end: "22:30",
      both: true,
      statusEmoji: "🎬",
      statusText: t("Movie night"),
    }),
  },
  "Drinks with friends?": {
    actions: ["event"],
    draft: (d) => ({
      ...d,
      title: t("Drinks with friends"),
      start: "20:00",
      end: "23:00",
      both: false,
      statusEmoji: "🍻",
      statusText: t("Out with friends"),
    }),
  },
  "Weekend getaway?": {
    actions: ["trip"],
    draft: (d) => ({
      ...d,
      title: t("Weekend getaway"),
      date: nextSaturday(todayISO()),
      endDate: addDays(nextSaturday(todayISO()), 1),
    }),
  },
  "Can you do the dishes for me?": {
    actions: ["todo"],
    draft: (d) => ({ ...d, text: t("Wash the dishes") }),
  },
  "Can I get this as a gift?": { actions: ["wish"], draft: (d) => d },
};

/** The records a YES will add, from the picked actions. `to` is the person asked. */
export function toThens(
  picked: ActionId[],
  d: ActionDraft,
  me: string,
  to: string,
  askTitle: string,
): AskThen[] {
  const title = (d.title || askTitle).trim();
  const cents = Math.round(Number(d.amount.replace(/[^0-9.]/g, "")) * 100) || 0;
  const status = d.statusText.trim()
    ? {
        emoji: d.statusEmoji || "✨",
        text: d.statusText.trim(),
        textZh: d.statusText.trim(),
      }
    : null;
  return picked.map((id): AskThen => {
    switch (id) {
      case "food": {
        const p = planData(d.food);
        return {
          kind: "food_plan",
          data: {
            what: p.what,
            where: p.where,
            when: p.when,
            day: p.day,
            slot: p.slot,
          },
        };
      }
      case "money":
        return {
          kind: "expense",
          data: {
            amount: cents,
            note: title,
            category: d.category,
            split: d.shared ? "equal" : "personal",
            date: "",
          },
        };
      case "shopping":
        return {
          kind: "shopping",
          data: { text: (d.text || askTitle).trim() },
        };
      case "event":
        return {
          kind: "event",
          data: {
            title,
            date: d.date,
            start: d.start,
            end: d.end,
            who: d.both ? "both" : me,
            repeat: "none",
            status,
          },
        };
      case "status":
        return {
          kind: "status",
          data: {
            emoji: d.statusEmoji || "✨",
            text: d.statusText.trim() || title,
            textZh: d.statusText.trim() || title,
            minutes: d.minutes,
            until: null,
          },
        };
      case "trip":
        return {
          kind: "trip",
          data: {
            name: title,
            emoji: "✈️",
            destination: d.destination.trim(),
            start: d.date,
            end: d.endDate < d.date ? d.date : d.endDate,
            budget: 0,
          },
        };
      case "bucket":
        return {
          kind: "bucket",
          data: { title, emoji: "🌟", category: "Date" },
        };
      case "wish":
        return {
          kind: "wish",
          data: { title, link: "", price: cents || null, note: "" },
        };
      case "todo":
        return {
          kind: "todo",
          data: {
            text: (d.text || askTitle).trim(),
            assignee: to,
            dueDate: d.date || null,
          },
        };
      case "countdown":
        return { kind: "countdown", data: { title, date: d.date } };
    }
  });
}

/** Back from saved records to the picker (editing a request). */
export function fromThens(
  thens: AskThen[],
  askTitle: string,
): { picked: ActionId[]; draft: ActionDraft } {
  const d = emptyDraft(askTitle);
  const picked: ActionId[] = [];
  for (const th of thens) {
    const x = th.data as Record<string, unknown>;
    const s = (k: string) => (typeof x[k] === "string" ? (x[k] as string) : "");
    switch (th.kind) {
      case "food_plan":
        picked.push("food");
        d.food = {
          what: s("what"),
          where: s("where"),
          when: (s("when") || "later") as When,
          picked: s("when") === "date" ? s("day") : "",
          slot: (x.slot as PlanDraft["slot"]) ?? null,
        };
        break;
      case "expense":
        picked.push("money");
        d.amount = x.amount ? String(Number(x.amount) / 100) : "";
        d.category = s("category") || "Other";
        d.shared = s("split") === "equal";
        break;
      case "shopping":
        picked.push("shopping");
        d.text = s("text");
        break;
      case "event": {
        picked.push("event");
        Object.assign(d, {
          title: s("title"),
          date: s("date") || d.date,
          start: s("start") || d.start,
          end: s("end") || d.end,
          both: s("who") === "both",
        });
        const st = x.status as
          { emoji?: string; text?: string } | null | undefined;
        if (st)
          Object.assign(d, {
            statusEmoji: st.emoji ?? "",
            statusText: st.text ?? "",
          });
        break;
      }
      case "status":
        picked.push("status");
        Object.assign(d, {
          statusEmoji: s("emoji"),
          statusText: s("text"),
          minutes: Number(x.minutes) || 30,
        });
        break;
      case "trip":
        picked.push("trip");
        Object.assign(d, {
          title: s("name"),
          destination: s("destination"),
          date: s("start") || d.date,
          endDate: s("end") || d.endDate,
        });
        break;
      case "bucket":
        picked.push("bucket");
        d.title = s("title");
        break;
      case "wish":
        picked.push("wish");
        d.title = s("title");
        d.amount = x.price ? String(Number(x.price) / 100) : "";
        break;
      case "todo":
        picked.push("todo");
        d.text = s("text");
        d.date = s("dueDate") || d.date;
        break;
      case "countdown":
        picked.push("countdown");
        Object.assign(d, { title: s("title"), date: s("date") || d.date });
        break;
    }
  }
  return { picked, draft: d };
}

/** One line per record a YES adds ("📅 Timetable: Movie night · Today 20:00–22:30"). */
export function thenLine(
  th: AskThen,
  names: { me: string; them: string },
  currency = "RM",
): string {
  const x = th.data as Record<string, unknown>;
  const s = (k: string) => (typeof x[k] === "string" ? (x[k] as string) : "");
  const money = (c: unknown) =>
    c ? `${currency} ${(Number(c) / 100).toFixed(2)}` : "";
  const day = (v: string) => (v ? formatDate(v) : "");
  switch (th.kind) {
    case "food_plan":
      return `🍽️ ${t("Plan to eat")}: ${planLine(th.data as Parameters<typeof planLine>[0])}`;
    case "expense":
      return `💸 ${t("Spending")}: ${[money(x.amount), s("note"), t(s("category"))].filter(Boolean).join(" · ")}`;
    case "shopping":
      return `🛒 ${t("Shopping list")}: ${s("text")}`;
    case "event":
      return `📅 ${t("Timetable")}: ${s("title")} · ${day(s("date"))} ${s("start")}–${s("end")}`;
    case "status":
      return `🟢 ${t("My status")}: ${s("emoji")} ${s("text")} · ${t("for {n} min", { n: Number(x.minutes) || 30 })}`;
    case "trip":
      return `✈️ ${t("Trip")}: ${s("name")} · ${day(s("start"))}–${day(s("end"))}`;
    case "bucket":
      return `🪣 ${t("Bucket list")}: ${s("title")}`;
    case "wish":
      return `🎁 ${t("Wishlist")}: ${[s("title"), money(x.price)].filter(Boolean).join(" · ")}`;
    case "todo":
      return `✅ ${t("To-do for {name}", { name: names.them })}: ${s("text")}`;
    case "countdown":
      return `⏳ ${t("Countdown")}: ${s("title")} · ${day(s("date"))}`;
  }
}

const MINUTES = [30, 60, 120, 240];

/** "If yes, also…": pick what a YES does (up to four), and fill in each one's details. */
export function ActionPicker({
  picked,
  onPick,
  draft,
  onDraft,
  partnerName,
  askTitle = "",
}: {
  picked: ActionId[];
  onPick: (p: ActionId[]) => void;
  draft: ActionDraft;
  onDraft: (d: ActionDraft) => void;
  partnerName: string;
  askTitle?: string;
}) {
  // Each picked action is a header you tap to open or close (any number at once); a new one starts open.
  const [open, setOpen] = useState<Set<ActionId>>(new Set());
  const flip = (id: ActionId, to?: boolean) =>
    setOpen((s) => {
      const next = new Set(s);
      if (to ?? !next.has(id)) next.add(id);
      else next.delete(id);
      return next;
    });
  const set = (patch: Partial<ActionDraft>) => onDraft({ ...draft, ...patch });
  const toggle = (id: ActionId) => {
    if (picked.includes(id)) {
      onPick(picked.filter((x) => x !== id));
      flip(id, false);
    } else if (picked.length < MAX_ACTIONS) {
      onPick([...picked, id]);
      flip(id, true);
    }
  };
  const summary = (id: ActionId) => {
    const line = thenLine(toThens([id], draft, "", "", askTitle)[0], {
      me: "",
      them: partnerName,
    });
    return line.slice(line.indexOf(":") + 1).trim() || t("Tap to add details");
  };
  const titleField = (label: string) => (
    <Field
      label={label}
      value={draft.title}
      onChange={(e) => set({ title: e.target.value })}
      maxLength={60}
    />
  );
  const dateField = (label = t("Day")) => (
    <Field
      label={label}
      type="date"
      value={draft.date}
      onChange={(e) => set({ date: e.target.value })}
    />
  );

  return (
    <div className="ask-then">
      <span className="field-label">✨ {t("If yes, also…")}</span>
      <div className="chips">
        {ACTIONS.map((a) => (
          <button
            key={a.id}
            type="button"
            className={picked.includes(a.id) ? "chip selected" : "chip"}
            aria-pressed={picked.includes(a.id)}
            onClick={() => toggle(a.id)}
          >
            {a.emoji}{" "}
            {a.id === "todo"
              ? t("To-do for {name}", { name: partnerName })
              : t(a.label)}
          </button>
        ))}
      </div>
      <p className="field-hint">
        {t(
          "Optional. When they say YES, these are added for you (up to {n}).",
          { n: MAX_ACTIONS },
        )}
      </p>
      {picked.map((id) => {
        const a = ACTIONS.find((x) => x.id === id)!;
        const name =
          id === "todo"
            ? t("To-do for {name}", { name: partnerName })
            : t(a.label);
        const isOpen = open.has(id);
        return (
          <div
            key={id}
            className={isOpen ? "ask-action-item open" : "ask-action-item"}
          >
            <div className="ask-action-line">
              <button
                type="button"
                className="ask-action-summary"
                onClick={() => flip(id)}
                aria-expanded={isOpen}
              >
                <span aria-hidden>{a.emoji}</span>
                <span>
                  <strong>{name}</strong>
                  {!isOpen && (
                    <span className="muted small">{summary(id)}</span>
                  )}
                </span>
                <span className="ask-action-chevron" aria-hidden>
                  {isOpen ? "▾" : "▸"}
                </span>
              </button>
              <button
                type="button"
                className="icon-button"
                onClick={() => toggle(id)}
                aria-label={t("Remove {what}", { what: name })}
              >
                ×
              </button>
            </div>
            {isOpen && (
              <div className="ask-action">
                {id === "food" && (
                  <PlanFields
                    draft={draft.food}
                    onChange={(food) => set({ food })}
                  />
                )}
                {(id === "money" || id === "wish") && (
                  <Field
                    label={id === "wish" ? t("Price (optional)") : t("Amount")}
                    inputMode="decimal"
                    value={draft.amount}
                    onChange={(e) => set({ amount: e.target.value })}
                    placeholder="0.00"
                  />
                )}
                {id === "money" && (
                  <>
                    <div className="chips">
                      {CATEGORIES.map((c) => (
                        <button
                          key={c}
                          type="button"
                          className={
                            draft.category === c ? "chip selected" : "chip"
                          }
                          onClick={() => set({ category: c })}
                        >
                          {t(c)}
                        </button>
                      ))}
                    </div>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={draft.shared}
                        onChange={(e) => set({ shared: e.target.checked })}
                      />
                      {t("Split it between us")}
                    </label>
                  </>
                )}
                {id === "wish" && titleField(t("Wish"))}
                {(id === "shopping" || id === "todo") && (
                  <Field
                    label={id === "todo" ? t("To-do") : t("Item")}
                    value={draft.text}
                    onChange={(e) => set({ text: e.target.value })}
                    maxLength={80}
                  />
                )}
                {id === "todo" && dateField(t("Due"))}
                {id === "event" && (
                  <>
                    {titleField(t("Title"))}
                    {dateField()}
                    <div className="due-fields">
                      <Field
                        label={t("From")}
                        type="time"
                        value={draft.start}
                        onChange={(e) => set({ start: e.target.value })}
                      />
                      <Field
                        label={t("To")}
                        type="time"
                        value={draft.end}
                        onChange={(e) => set({ end: e.target.value })}
                      />
                    </div>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={draft.both}
                        onChange={(e) => set({ both: e.target.checked })}
                      />
                      {t("Both of us")}
                    </label>
                    <Field
                      label={t("My status while it’s on (optional)")}
                      value={draft.statusText}
                      onChange={(e) => set({ statusText: e.target.value })}
                      maxLength={30}
                    />
                  </>
                )}
                {id === "status" && (
                  <>
                    <div className="due-fields">
                      <Field
                        label={t("Emoji")}
                        value={draft.statusEmoji}
                        onChange={(e) =>
                          set({ statusEmoji: e.target.value.slice(0, 4) })
                        }
                        maxLength={4}
                      />
                      <Field
                        label={t("Status")}
                        value={draft.statusText}
                        onChange={(e) => set({ statusText: e.target.value })}
                        maxLength={30}
                      />
                    </div>
                    <div className="chips">
                      {MINUTES.map((m) => (
                        <button
                          key={m}
                          type="button"
                          className={
                            draft.minutes === m ? "chip selected" : "chip"
                          }
                          onClick={() => set({ minutes: m })}
                        >
                          {t("for {n} min", { n: m })}
                        </button>
                      ))}
                    </div>
                    <p className="field-hint">
                      {t("Starts when they say YES.")}
                    </p>
                  </>
                )}
                {id === "trip" && (
                  <>
                    {titleField(t("Trip"))}
                    <Field
                      label={t("Where (optional)")}
                      value={draft.destination}
                      onChange={(e) => set({ destination: e.target.value })}
                      maxLength={60}
                    />
                    <div className="due-fields">
                      {dateField(t("From"))}
                      <Field
                        label={t("To")}
                        type="date"
                        value={draft.endDate}
                        min={draft.date}
                        onChange={(e) => set({ endDate: e.target.value })}
                      />
                    </div>
                  </>
                )}
                {id === "bucket" && titleField(t("Dream"))}
                {id === "countdown" && (
                  <>
                    {titleField(t("Title"))}
                    {dateField()}
                  </>
                )}
                <button
                  type="button"
                  className="button small ask-action-done"
                  onClick={() => flip(id, false)}
                >
                  ✓ {t("Done")}
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** The records a YES adds (or added), one per line. */
export function ThenLines({
  d,
  title,
  names,
}: {
  d: AskData;
  title: string;
  names: { me: string; them: string };
}) {
  const list = thensOf(d);
  if (list.length === 0) return null;
  return (
    <div className="ask-then-lines">
      <p className="muted small">✨ {title}</p>
      <ul>
        {list.map((th, i) => (
          <li key={i}>{thenLine(th, names)}</li>
        ))}
      </ul>
    </div>
  );
}
