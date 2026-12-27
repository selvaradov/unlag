// Calendar export. Times are UTC so the phone shows them in whatever zone it is in.
import { DateTime } from 'luxon';
import type { Plan, PlanEvent } from '../algorithm/types.ts';
import { CAFFEINE_NOTICE_MINUTES } from '../config.ts';
import { APP_NAME, LAST_CAFFEINE } from '../copy.ts';
import { instruction, isPoint, titleFor } from './format.ts';

const POINT_MINUTES = 15;
const ALARM_MINUTES: Partial<Record<PlanEvent['kind'], number>> = {
  sleep: 30,
  nap: 10,
  light: 10,
  dark: 10,
  melatonin: 10,
  caffeine: CAFFEINE_NOTICE_MINUTES,
  caffeineDose: 5,
};

function stamp(ms: number): string {
  return DateTime.fromMillis(ms, { zone: 'utc' }).toFormat("yyyyMMdd'T'HHmmss'Z'");
}

function escape(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 73) {
    out.push(rest.slice(0, 73));
    rest = ' ' + rest.slice(73);
  }
  out.push(rest);
  return out.join('\r\n');
}

export function toICS(plan: Plan): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//${APP_NAME}//EN`, 'CALSCALE:GREGORIAN'];
  // A caffeine window appears only as its cutoff.
  const entries = plan.events
    .map((e) => ({ e, start: e.kind === 'caffeine' ? e.end : e.start }))
    .sort((a, b) => a.start - b.start);
  for (const { e, start } of entries) {
    const end = isPoint(e) || e.kind === 'caffeine' ? start + POINT_MINUTES * 60_000 : e.end;
    const lastCaffeine = e.note === 'beforeNap' ? LAST_CAFFEINE.beforeNap : LAST_CAFFEINE.calendar;
    const summary = e.kind === 'caffeine' ? lastCaffeine : titleFor(plan, e);
    const description = instruction(plan, e);
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${e.kind}-${start}@unlag`);
    lines.push(`DTSTAMP:${stamp(Date.now())}`);
    lines.push(`DTSTART:${stamp(start)}`);
    lines.push(`DTEND:${stamp(end)}`);
    lines.push(fold(`SUMMARY:${escape(summary + (e.optional ? ' (optional)' : ''))}`));
    lines.push(fold(`DESCRIPTION:${escape(description)}`));
    const alarm = ALARM_MINUTES[e.kind];
    if (alarm !== undefined) {
      lines.push(
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escape(summary)}`,
        `TRIGGER:-PT${alarm}M`,
        'END:VALARM',
      );
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
