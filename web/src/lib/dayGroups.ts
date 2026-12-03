/** Records in order (newest first), cut into one group per day, keeping their order. */
export function dayGroups<T>(
  items: T[],
  dateOf: (item: T) => string,
): { date: string; items: T[] }[] {
  const groups: { date: string; items: T[] }[] = [];
  for (const item of items) {
    const date = dateOf(item);
    const last = groups[groups.length - 1];
    if (last && last.date === date) last.items.push(item);
    else groups.push({ date, items: [item] });
  }
  return groups;
}

/** Each day's sum over every record (not just the ones shown, so "Show more" can't make a day look smaller). */
export function dayTotals<T>(
  items: T[],
  dateOf: (item: T) => string,
  amountOf: (item: T) => number,
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const item of items)
    totals.set(dateOf(item), (totals.get(dateOf(item)) ?? 0) + amountOf(item));
  return totals;
}
