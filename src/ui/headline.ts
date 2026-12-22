// The sentence at the top, written like a note to self: what now, until when, then what.
import type { Plan, PlanEvent } from '../algorithm/types.ts';
import { MINUTE } from '../algorithm/time.ts';
import { HEADLINE, napIsSleep, type NextWords } from '../copy.ts';
import type { FeedItem } from './feed.ts';
import { clock, duration, isPoint, mostlyDaylight, shortDay, zoneAbbr, zoneAt } from './format.ts';
import { ICONS } from './icons.ts';

const ORDER: PlanEvent['kind'][] = ['sleep', 'nap', 'dark', 'light', 'flight', 'melatonin', 'caffeineDose', 'caffeine'];

// A clock time, with its zone named when that differs from the zone at the reference time.
function clockSeenFrom(plan: Plan, t: number, reference: number): string {
  const time = clock(plan, t);
  return zoneAt(plan, t) === zoneAt(plan, reference) ? time : `${time} ${zoneAbbr(plan, t)}`;
}

function nowPhrase(plan: Plan, e: PlanEvent): string | null {
  const until = clockSeenFrom(plan, e.end, e.start);
  const onBoard = e.note === 'onBoard';
  switch (e.kind) {
    case 'sleep':
      return onBoard ? HEADLINE.nowSleepOnBoard(until) : HEADLINE.nowSleep(until);
    case 'nap':
      if (e.optional) return HEADLINE.nowNap(until);
      if (!napIsSleep(e)) return HEADLINE.nowNapRequired(until);
      return onBoard ? HEADLINE.nowSleepOnBoard(until) : HEADLINE.nowSleep(until);
    case 'dark':
      if (onBoard) return HEADLINE.nowDimOnBoard(until);
      return mostlyDaylight(plan, e) ? HEADLINE.nowAvoid(until) : HEADLINE.nowDim(until);
    case 'light':
      if (onBoard) return HEADLINE.nowBrightOnBoard(until);
      return mostlyDaylight(plan, e) ? HEADLINE.nowDaylight(until) : HEADLINE.nowBright(until);
    case 'flight':
      return HEADLINE.nowFlying(`${clock(plan, e.end)} ${zoneAbbr(plan, e.end)}`);
    default:
      return null;
  }
}

function nextWords(plan: Plan, e: PlanEvent): NextWords {
  const { next } = HEADLINE;
  const onBoard = e.note === 'onBoard';
  switch (e.kind) {
    case 'sleep':
      return onBoard ? next.sleepOnBoard : next.bed;
    case 'nap':
      if (!napIsSleep(e)) return next.nap;
      return onBoard ? next.sleepOnBoard : next.sleep;
    case 'dark':
      if (onBoard) return next.dimOnBoard;
      return mostlyDaylight(plan, e) ? next.avoid : next.dim;
    case 'light':
      if (onBoard) return next.brightOnBoard;
      return mostlyDaylight(plan, e) ? next.daylight : next.bright;
    case 'flight':
      return next.flight;
    case 'melatonin':
      return next.melatonin;
    case 'caffeineDose':
    case 'caffeine':
      return next.caffeine;
  }
}

// The current window and what follows. What follows gets its own time unless it starts as the window ends.
function nowAndNext(plan: Plan, e: PlanEvent, phrase: string, next: PlanEvent | undefined): string {
  if (!next) return `${phrase}.`;
  const words = nextWords(plan, next);
  if (Math.abs(next.start - e.end) > 5 * MINUTE)
    return HEADLINE.nextAt(phrase, words.name, clockSeenFrom(plan, next.start, e.end));
  const dimToBed = e.kind === 'dark' && e.note !== 'onBoard' && next.kind === 'sleep' && !mostlyDaylight(plan, e);
  return dimToBed ? `${HEADLINE.nowDimToBed(clock(plan, next.start))}.` : HEADLINE.then(phrase, words.action);
}

function sentence(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function composeHeadline(plan: Plan, now: number): { text: string; sub: string } {
  if (now < plan.planStart) return { text: HEADLINE.notStarted(shortDay(plan, plan.planStart)), sub: '' };
  if (now > plan.planEnd) return { text: HEADLINE.over, sub: '' };

  const active = plan.events
    .filter((e) => !isPoint(e) && e.start <= now && now < e.end)
    .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  const upcoming = plan.events.filter((e) => e.start > now && e.kind !== 'caffeine').sort((a, b) => a.start - b.start);
  const next = upcoming[0];
  const main = active.map((e) => ({ e, p: nowPhrase(plan, e) })).find((x) => x.p !== null);
  const caffeine = active.find((e) => e.kind === 'caffeine');
  const asleep = active.some((e) => e.kind === 'sleep');

  let text: string;
  const parts: string[] = [];
  if (main) {
    text = nowAndNext(plan, main.e, main.p!, next);
    const endsIn = HEADLINE.endsIn[main.e.kind];
    if (endsIn) parts.push(endsIn(duration(main.e.end - now)));
  } else if (next) {
    text = HEADLINE.nothingUntil(nextWords(plan, next).name, clockSeenFrom(plan, next.start, now));
    parts.push(HEADLINE.startsIn(duration(next.start - now)));
  } else {
    text = HEADLINE.over;
  }
  if (caffeine && !asleep)
    parts.push(HEADLINE.caffeineAside(`${clock(plan, caffeine.end)} ${zoneAbbr(plan, caffeine.end)}`));
  return { text: sentence(text), sub: parts.join(' ') };
}

export function renderHeadline(plan: Plan, now: number, selected: FeedItem | null, onClose?: () => void): HTMLElement {
  const root = document.createElement('section');
  root.className = 'headline';
  if (selected) {
    const e = selected.event;
    const when = isPoint(e)
      ? `${shortDay(plan, e.start)} ${clock(plan, e.start)} ${zoneAbbr(plan, e.start)}`
      : `${shortDay(plan, e.start)} ${clock(plan, e.start)} to ${clock(plan, e.end)} ${zoneAbbr(plan, e.end)}`;
    root.classList.add('selected');
    root.innerHTML = `<h2>${sentence(selected.title)}${e.optional ? ` <span class="opt">${HEADLINE.optional}</span>` : ''}</h2><p class="sub">${when}</p><p class="detail">${selected.detail}</p>`;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'close-selected';
    close.title = HEADLINE.close;
    close.setAttribute('aria-label', HEADLINE.close);
    close.innerHTML = ICONS.close;
    close.addEventListener('click', () => onClose?.());
    root.appendChild(close);
    return root;
  }
  const { text, sub } = composeHeadline(plan, now);
  root.innerHTML = `<h2>${text}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}`;
  return root;
}
