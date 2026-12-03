import { formatDate } from "../lib/dates";
import { getLang, t } from "../lib/i18n";
import { DAY_SHORT } from "../features/bucket/bucketDays";

/** "Today · Wed           RM 58.00": the heading over one day's records. */
export function DayHead({
  date,
  total,
  className,
}: {
  date: string;
  total?: string;
  className?: string;
}) {
  const day = t(DAY_SHORT[new Date(`${date}T12:00:00`).getDay()]);
  const weekday = getLang() === "zh" ? `周${day}` : day;
  return (
    <div className="day-head">
      <span>
        {formatDate(date)} <span className="muted">· {weekday}</span>
      </span>
      {total && (
        <span className={className ? `day-total ${className}` : "day-total"}>
          {total}
        </span>
      )}
    </div>
  );
}
