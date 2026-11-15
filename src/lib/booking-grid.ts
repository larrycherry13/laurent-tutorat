import type { BookingDay, GridCell } from "@/components/booking/slot-grid";
import type { SessionMode } from "@/lib/catalog";
import { formatDate, formatTime, groupByLocalDate, localMinutesOfDay } from "@/lib/datetime";

type FreeSlot = { slot_start: string; slot_end: string; allowed_modes: SessionMode[] };

/**
 * Turns the free cells returned by get_available_slots into one grid per day.
 * Every day shows the same rows (earliest free start → latest free end over the period);
 * times that are not free (booked, blocked, inside the minimum notice) become disabled cells.
 * Labels are formatted on the server, in America/Toronto, so every device shows the same times.
 */
export function buildBookingDays(slots: FreeSlot[], stepMinutes: number): BookingDay[] {
  const stepMs = stepMinutes * 60000;
  const groups = groupByLocalDate(slots, (slot) => slot.slot_start);
  if (groups.length === 0) return [];

  const windowStart = Math.min(...groups.map((g) => localMinutesOfDay(g.items[0].slot_start)));
  const windowEnd = Math.max(
    ...groups.map((g) => localMinutesOfDay(g.items[g.items.length - 1].slot_start) + stepMinutes),
  );

  return groups.map((group) => {
    const freeByStart = new Map(group.items.map((slot) => [Date.parse(slot.slot_start), slot]));
    // Anchor the day's window on one of its free cells (local wall clock → instant).
    const anchor = group.items[0];
    const dayStartMs = Date.parse(anchor.slot_start) - (localMinutesOfDay(anchor.slot_start) - windowStart) * 60000;

    const cells: GridCell[] = [];
    for (let at = dayStartMs; at < dayStartMs + (windowEnd - windowStart) * 60000; at += stepMs) {
      const slot = freeByStart.get(at);
      if (slot) {
        cells.push({
          start: slot.slot_start,
          end: slot.slot_end,
          timeLabel: formatTime(slot.slot_start),
          endLabel: formatTime(slot.slot_end),
          modes: slot.allowed_modes,
          free: true,
        });
      } else {
        const start = new Date(at).toISOString();
        const end = new Date(at + stepMs).toISOString();
        cells.push({ start, end, timeLabel: formatTime(start), endLabel: formatTime(end), modes: [], free: false });
      }
    }
    return { dateKey: group.dateKey, label: formatDate(anchor.slot_start), cells };
  });
}
