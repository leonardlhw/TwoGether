import { describe, expect, it } from "vitest";
import { dayGroups, dayTotals } from "./dayGroups";

describe("records by day", () => {
  const list = [
    { d: "2026-12-03", n: 5 },
    { d: "2026-12-03", n: 7 },
    { d: "2026-12-02", n: 1 },
    { d: "2026-11-30", n: 2 },
  ];
  it("groups each day once, newest first, keeping the order inside a day", () => {
    const g = dayGroups(list, (x) => x.d);
    expect(g.map((x) => x.date)).toEqual([
      "2026-12-03",
      "2026-12-02",
      "2026-11-30",
    ]);
    expect(g[0].items.map((x) => x.n)).toEqual([5, 7]);
  });
  it("adds up each day", () => {
    const tot = dayTotals(
      list,
      (x) => x.d,
      (x) => x.n,
    );
    expect(tot.get("2026-12-03")).toBe(12);
    expect(tot.get("2026-11-30")).toBe(2);
  });
  it("is empty for nothing", () => expect(dayGroups([], () => "")).toEqual([]));
});
