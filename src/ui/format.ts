// Formatting helpers shared by the header, timeline, text list and calendar export.
import { DateTime } from 'luxon';
import { zoneOnJourney } from '../algorithm/journey.ts';
import type { Plan, PlanEvent } from '../algorithm/types.ts';
import { DAYLIGHT_HOURS } from '../config.ts';
import { localHour } from '../algorithm/time.ts';
import { eventInstruction, type EventContext } from '../copy.ts';

export function zoneAt(plan: Plan, t: number): string {
  return zoneOnJourney(plan.legs, t);
}

// The zone shown beside the one in effect, home once away from it and the destination before that.
export function otherZoneAt(plan: Plan, t: number): string {
  return zoneAt(plan, t) === plan.input.homeZone ? plan.input.destZone : plan.input.homeZone;
}

export function dt(plan: Plan, t: number, zone = zoneAt(plan, t)): DateTime {
  return DateTime.fromMillis(t, { zone });
}

export function clock(plan: Plan, t: number, zone?: string): string {
  return dt(plan, t, zone).toFormat('HH:mm');
}

// Prefer a named abbreviation such as BST or PDT over a numeric offset; locales differ on which zones get names.
export function zoneAbbr(plan: Plan, t: number, zone?: string): string {
  const d = dt(plan, t, zone);
  for (const locale of ['en-GB', 'en-US']) {
    const name = d.setLocale(locale).toFormat('ZZZZ');
    if (!/^GMT[+-]/.test(name)) return name;
  }
  return d.toFormat('ZZZZ');
}

export function dayLabel(plan: Plan, t: number, zone?: string): string {
  return dt(plan, t, zone).toFormat('cccc d LLLL');
}

export function shortDay(plan: Plan, t: number, zone?: string): string {
  return dt(plan, t, zone).toFormat('ccc d LLL');
}

export function isPoint(e: PlanEvent): boolean {
  return e.end === e.start;
}

// Daylight here is a fixed span of clock hours, so wording must also hold on dark winter mornings and evenings.
export function mostlyDaylight(plan: Plan, e: PlanEvent): boolean {
  const zone = zoneAt(plan, e.start);
  const step = 15 * 60_000;
  let lit = 0;
  let total = 0;
  for (let t = e.start; t < e.end; t += step) {
    const h = localHour(t, zone);
    if (h >= DAYLIGHT_HOURS.start && h < DAYLIGHT_HOURS.end) lit++;
    total++;
  }
  return lit * 2 > total;
}

export function contextFor(plan: Plan, e: PlanEvent): EventContext {
  const endsAtBed = plan.events.some((s) => s.kind === 'sleep' && s.start === e.end);
  return { direction: plan.direction, daylight: mostlyDaylight(plan, e), endClock: clock(plan, e.end), endsAtBed };
}

export function instruction(plan: Plan, e: PlanEvent): string {
  return eventInstruction(e, contextFor(plan, e));
}

export function duration(ms: number): string {
  const totalMin = Math.round(ms / 60_000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}
