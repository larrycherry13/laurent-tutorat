import type { StartDay, StartOption } from "@/lib/booking";
import { formatDate, groupByLocalDate, localMinutesOfDay } from "@/lib/datetime";

/** Groups bookable starts by local day, with labels computed on the server (America/Toronto). */
export function buildStartDays(options: readonly StartOption[]): StartDay[] {
  return groupByLocalDate(options, (option) => option.start).map((group) => ({
    dateKey: group.dateKey,
    label: formatDate(group.items[0].start),
    options: group.items.map((option) => ({ ...option, minuteOfDay: localMinutesOfDay(option.start) })),
  }));
}
