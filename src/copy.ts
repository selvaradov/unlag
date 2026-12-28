// Every user facing string. Instruction text for an event is built here from its kind and context.
import type { Direction, EventKind, PlanEvent } from './algorithm/types.ts';
import { HOUR } from './algorithm/time.ts';
import { LONG_NAP_IS_SLEEP_HOURS } from './config.ts';

export const APP_NAME = 'Unlag';
export const TAGLINE = 'A jet lag schedule from your flight and your sleep.';

export const KIND_LABEL: Record<EventKind, string> = {
  sleep: 'sleep',
  nap: 'nap',
  light: 'get bright light',
  dark: 'avoid bright light',
  caffeine: 'caffeine is fine',
  caffeineDose: 'caffeine',
  melatonin: 'melatonin',
  flight: 'flight',
};

export interface EventContext {
  direction: Direction;
  // True when most of the event falls in local daylight hours.
  daylight: boolean;
  // Formatted local end time, for windows that need one in their text.
  endClock: string;
  // True when the window runs straight into a scheduled sleep.
  endsAtBed: boolean;
}

// A required nap long enough to count as a short night is called sleep.
export function napIsSleep(e: PlanEvent): boolean {
  return !e.optional && e.end - e.start >= LONG_NAP_IS_SLEEP_HOURS * HOUR;
}

export function eventTitle(e: PlanEvent): string {
  switch (e.kind) {
    case 'sleep':
      return e.note === 'onBoard' ? 'sleep on the plane' : 'sleep';
    case 'nap':
      if (e.optional) return 'nap if you can';
      if (!napIsSleep(e)) return 'nap';
      return e.note === 'onBoard' ? 'sleep on the plane' : 'sleep';
    case 'caffeineDose':
      return `caffeine, ${e.note}`;
    case 'melatonin':
      return `melatonin, ${e.note}`;
    default:
      return KIND_LABEL[e.kind];
  }
}

export function eventInstruction(e: PlanEvent, ctx: EventContext): string {
  switch (e.kind) {
    case 'sleep':
      return e.note === 'onBoard'
        ? "It's night-time for your body, so try to sleep. An eye mask and earplugs will help."
        : 'Keep the room dark and put your phone away.';
    case 'nap':
      return e.optional
        ? "A nap will make the long day easier. Use an eye mask, and set an alarm so it doesn't affect tonight's sleep."
        : `Try not to skip this, as it breaks up a very long day. Use an eye mask and set an alarm for ${ctx.endClock}.`;
    case 'light': {
      if (e.note === 'onBoard')
        return "Open your blind if it's light outside. Otherwise turn on your reading light and turn up your screen.";
      const how = ctx.daylight
        ? "Go outside if you can, without sunglasses. If you can't, or it's still dark, sit somewhere bright with the lights on."
        : "Sit somewhere bright with the main lights on, or go outside if it's still light. Short breaks are fine.";
      return ctx.direction === 'delay' && ctx.endsAtBed
        ? `${how} Keep the lights on until bed. You're staying up late, so you should still fall asleep easily.`
        : how;
    }
    case 'dark':
      return e.note === 'onBoard'
        ? 'Keep your blind down and your screen dim. Bright light now would make it harder to adjust.'
        : 'Keep lights and screens dim, and wear sunglasses if you go out in daylight. Bright light now would make it harder to adjust.';
    case 'caffeine':
      if (e.note === 'beforeNap')
        return `Have your last caffeine by ${ctx.endClock} so you can still nap later. It's fine again after the nap.`;
      return `Have your last caffeine by ${ctx.endClock} so it doesn't keep you up tonight.`;
    case 'caffeineDose':
      return "Have a coffee or a caffeine pill if you need it. Keep it small if you don't usually have caffeine.";
    case 'melatonin':
      return ctx.direction === 'delay'
        ? "This may help you fall asleep. The plan doesn't rely on it to move your body clock."
        : 'Take this now to help your body clock move earlier. It may make you a bit sleepy.';
    case 'flight':
      return 'In the air.';
  }
}

export const FORM = {
  homeAirport: 'From',
  destAirport: 'To',
  airportPlaceholder: 'Airport code or city',
  depart: 'Departure, local time',
  arrive: 'Arrival, local time',
  connection: 'Connecting flight',
  addConnection: 'Add a connecting flight',
  removeConnection: 'Remove',
  bed: 'Usual bedtime',
  wake: 'Usual wake time',
  travelWake: 'Wake time on travel day',
  travelWakeAuto: 'Automatic',
  travelWakeAutoHint:
    "Chosen by the plan: your shifted wake time, or four hours before departure if that's earlier. Untick to set the alarm yourself.",
  travelWakeHint: "The alarm you'll set on the travel day. The night before is kept to at least six and a half hours.",
  preflightDays: 'Days to prepare before the flight',
  preflightHint: 'Bedtime moves up to an hour a day, so more than three days gains little.',
  postDays: 'Days to show after arrival',
  postHint: 'Most trips are adapted within a week.',
  caffeine: 'Caffeine',
  caffeineOptions: { none: 'Not a regular user', regular: 'Regular user', off: 'Do not suggest' },
  melatonin: 'Melatonin available',
  lightBox: 'Light box available',
  napAfterLanding: 'Hours from landing to somewhere to rest',
  napAfterLandingHint: 'Covers immigration, bags and the way into town. No nap is planned before then.',
  errors: {
    arrivalBeforeDeparture: 'Arrival is before departure. Check the dates and the two local times.',
    sleepZero: 'Bedtime and wake time are the same.',
    flightLength: 'That journey is longer than two days. Check the dates.',
    airport: 'Pick both airports from the list.',
    connectionIncomplete: 'Fill in the connecting flight, or remove it.',
    connectionOrder: 'A connecting flight leaves before the one before it lands. Check the dates and local times.',
  },
};

export const CODE = {
  get: 'Code for another device',
  getting: 'Getting a code…',
  issued: 'Type the code on the first page of Unlag on the other device. Tap it to copy.',
  copied: 'Copied',
  have: 'Already made a plan on another device? Open it here with its code.',
  placeholder: 'KM7 4PX',
  open: 'Open',
  looking: 'Looking it up…',
  errors: {
    invalid: 'A code is six letters and digits.',
    'not-found': "That code isn't known. Codes stop working once the plan's days have ended.",
    ended: "This plan's days have ended, so there's nothing to open elsewhere.",
    forbidden: 'Codes only work from this site.',
    failed: "Couldn't reach the server. Try again in a moment.",
  } as Record<string, string>,
};

export const DOWNLOAD_ICS = 'Calendar file';
export const COPY_LINK = 'Copy link';
export const LINK_COPIED = 'Copied';

export const SOURCE_URL = 'https://github.com/selvaradov/unlag';
export const REFERENCES = {
  burgess:
    'https://www.med.upenn.edu/cbti/assets/user-content/documents/Burgess_UsingBrightLightandMelatonintoReduceJetLag.pdf',
  // Khalsa et al. 2003, a phase response curve to single bright light pulses in human subjects.
  lightPrc: 'https://doi.org/10.1113/jphysiol.2003.040477',
  // Burgess et al. 2010, human phase response curves to three days of daily melatonin.
  melatoninPrc: 'https://doi.org/10.1210/jc.2009-2590',
};
export const FOOTER = `Rules from <a href="${REFERENCES.burgess}">Burgess, Using bright light and melatonin to reduce jet lag</a>, and the <a href="${REFERENCES.lightPrc}">light</a> and <a href="${REFERENCES.melatoninPrc}">melatonin</a> phase response curves. Not medical advice.`;

export const LAST_CAFFEINE = {
  push: 'Last caffeine for today',
  calendar: 'Last caffeine',
  beforeNap: 'Last caffeine before your nap',
};

// What comes next. The name follows "next is" or "until", the action follows "then".
export interface NextWords {
  name: string;
  action: string;
}

export const HEADLINE = {
  nowSleep: (until: string) => `sleep until ${until}`,
  nowSleepOnBoard: (until: string) => `sleep on the plane until ${until}`,
  nowNap: (until: string) => `nap if you can, until ${until}`,
  nowNapRequired: (until: string) => `nap until ${until}`,
  nowAvoid: (until: string) => `avoid bright light until ${until}`,
  nowDim: (until: string) => `keep the lights low until ${until}`,
  nowDimToBed: (bed: string) => `keep the lights low until bed at ${bed}`,
  nowDimOnBoard: (until: string) => `keep your blind down and screen dim until ${until}`,
  nowDaylight: (until: string) => `get as much daylight as you can until ${until}`,
  nowBright: (until: string) => `get bright light until ${until}`,
  nowBrightOnBoard: (until: string) => `open your blind or turn your light on until ${until}`,
  nowFlying: (until: string) => `in the air until ${until}`,
  next: {
    bed: { name: 'bed', action: 'bed' },
    sleep: { name: 'sleep', action: 'sleep' },
    sleepOnBoard: { name: 'sleep on the plane', action: 'try to sleep' },
    nap: { name: 'a nap', action: 'a nap' },
    avoid: { name: 'avoiding bright light', action: 'avoid bright light' },
    dim: { name: 'dimming the lights', action: 'dim the lights' },
    dimOnBoard: { name: 'dimming your screen', action: 'keep your blind down and screen dim' },
    daylight: { name: 'daylight', action: 'get some daylight' },
    bright: { name: 'bright light', action: 'get bright light' },
    brightOnBoard: { name: 'bright light', action: 'open your blind or turn your light on' },
    flight: { name: 'your flight', action: 'your flight' },
    melatonin: { name: 'melatonin', action: 'take melatonin' },
    caffeine: { name: 'caffeine', action: 'have some caffeine' },
  } satisfies Record<string, NextWords>,
  then: (now: string, action: string) => `${now}, then ${action}.`,
  nextAt: (now: string, name: string, at: string) => `${now}. Next is ${name} at ${at}.`,
  nothingUntil: (name: string, at: string) => `nothing to do until ${name} at ${at}.`,
  // Countdown to the end of the current window, by what happens when it ends.
  endsIn: {
    sleep: (d: string) => `Wake up in ${d}.`,
    nap: (d: string) => `Wake up in ${d}.`,
    dark: (d: string) => `${d} to go.`,
    light: (d: string) => `${d} to go.`,
    flight: (d: string) => `Landing in ${d}.`,
  } as Record<string, (d: string) => string>,
  startsIn: (d: string) => `Starts in ${d}.`,
  caffeineAside: (t: string) => `Caffeine is fine until ${t}.`,
  notStarted: (day: string) => `Your plan starts on ${day}.`,
  over: 'The scheduled days have ended.',
  optional: 'optional',
  close: 'Back to now',
};

export const FEED = {
  until: (t: string) => `until ${t}`,
  optional: '· optional',
  noCaffeineTitle: 'no more caffeine',
  noCaffeineDetail: 'Caffeine now could keep you up tonight.',
  noCaffeineBeforeNap: 'Caffeine now could make it harder to nap.',
  caffeineFine: 'caffeine is fine',
  landed: (t: string) => `landed ${t}`,
  // Hours forward, or back when negative.
  clocksChange: (hours: number) => `clocks ${hours < 0 ? 'back' : 'forward'} ${Math.abs(hours)} h`,
  flightTo: (place: string) => `flight to ${place}`,
  layover: (length: string) => `${length} layover`,
};

export const DAYLIST = {
  noSleep: 'no night',
  depart: 'depart',
  arrive: 'arrive',
  stripTitle: 'Night, on a noon to noon scale',
};

export const HEADER = {
  trip: 'Trip',
  plan: 'Plan',
  close: 'Close',
  cancel: 'Cancel',
  jumpToNow: 'Now',
  pickDay: 'Choose a day',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  days: 'Days',
  editTrip: 'Edit trip',
  newTrip: 'New trip',
  doneEditing: 'Done',
  how: 'How this works',
  howLede:
    'Every instruction is placed around the nightly low point of your body clock, moved a little each day by timed light.',
  howHref: 'how',
  back: 'Back to the plan',
  licences: 'Third party notices',
  licencesHref: 'licences.txt',
};

export const DAY_AXIS = {
  caption: 'Local time',
  // Labels for the ticks at 0, 25, 50 and 75 percent of the strip; the closing noon is left unlabelled.
  ticks: ['12:00', '18:00', '00:00', '06:00'],
};

export const SUMMARY = {
  route: (from: string, to: string) => `${from} to ${to}`,
  codes: (from: string, to: string, via: string[]) => `${from} to ${to}${via.length ? ` via ${via.join(', ')}` : ''}`,
  layover: (place: string, length: string) => `${length} layover in ${place}`,
  flight: (day: string, dep: string, arr: string, length: string) => `${day} · ${dep} to ${arr} · ${length}`,
  shift: (hours: number, direction: Direction) =>
    direction === 'delay'
      ? `${hours} h behind. Moving later, the easy way.`
      : `${hours} h ahead. Moving earlier, the slow way.`,
  sleep: (bed: string, wake: string) => `Usual sleep ${bed} to ${wake}`,
  adapted: (day: string) => `Predicted adapted by ${day}`,
  notAdapted: 'Not fully adapted in the days shown',
};

// The methodology, in plain words. Shown under "How this works".
export const METHOD: { title: string; text: string }[] = [
  {
    title: 'One point sets everything',
    text: "Your body clock has a low point each night, when core temperature is lowest. Call it Tmin. It sits about three hours before your usual wake time, so for a 07:00 riser it's around 04:00. Every instruction is placed relative to Tmin.",
  },
  {
    title: 'Light moves the clock',
    text: "Bright light in the hours before Tmin pushes the clock later. Light in the hours after Tmin pushes it earlier. Flying west you need later, so you seek light in the evening, right up to bed, and wear sunglasses in the early morning. The light runs to bedtime on purpose. The hours nearest Tmin move the clock most, and a body being kept up late has no trouble falling asleep. Flying east it's the reverse, and the lights stay low through the evening as well, because light in the hours before bed would push the clock the wrong way. Light eight or more hours from Tmin does little either way.",
  },
  {
    title: 'It moves a bit each day',
    text: "Left alone after landing, a body clock delays about an hour and a half a day and advances about an hour. Well timed light adds roughly half an hour. Before the flight there's no drift, so the only gain comes from moving bedtime and getting light at the right time, worth up to an hour a day for a delay and half that for an advance, less with room light than daylight.",
  },
  {
    title: 'Sleep is protected',
    text: "Bedtime shifts by up to an hour a day before the flight, but a night is never cut below six and a half hours. A day over eighteen hours gets a nap, optional up to twenty hours and required beyond that. On a plane the nap grows with the day, from ninety minutes to four hours, and stretches to six when the waking total would otherwise pass twenty four hours. Off the plane it's short, thirty minutes when optional and ninety at most when required, since published advice is that long naps after landing spoil the coming night. No nap comes in the first three hours after landing, which the form lets you change. A required nap goes on the plane where there's room. The lengths are this site's own rules of thumb, as no published formula exists. An optional one waits until at least four hours after you wake and aims for the early afternoon by your body clock, when sleep comes easily, on the plane or after landing. Neither falls within eight hours of the next bedtime. With a connection, sleep and naps stay within one flight or one stop, and a stop long enough for a night gets one. Landing in the small hours means bed on arrival; landing near your usual wake time means staying up until that evening.",
  },
  {
    title: 'Caffeine and melatonin',
    text: "Caffeine is a wakefulness tool with a cutoff before bed, six hours for regular users and eight for others, and six hours before a nap on the ground. Melatonin taken in the biological afternoon advances the clock, so for eastward trips it's timed to do that. For westward trips the shifting dose would fall in the biological morning, which is impractical, so it's offered only as an optional sleep aid. Its effect on the clock depends on the hour by your body clock, which the plan doesn't track closely, so no shift is counted on it.",
  },
  {
    title: 'What the prediction means',
    text: 'The adapted date is when Tmin is predicted to reach its normal place on the destination clock under these rules. Checked against two published circadian oscillator models, one agrees and one is slower by about a day. Treat it as a rough guide, not a promise.',
  },
];

export const LOOKUP = {
  label: 'Flight number',
  placeholder: 'UA 900',
  date: 'Date',
  button: 'Look up',
  looking: 'Looking up…',
  found: (from: string, to: string, dep: string, arr: string, length: string, stops: string[]) =>
    `${from} ${dep} to ${to} ${arr}, ${length}${stops.length ? `, via ${stops.join(', ')}` : ''}.`,
  wrongStart: (from: string, expected: string) =>
    `That flight leaves from ${from}, but the one before it lands at ${expected}.`,
  errors: {
    unavailable: "Lookup isn't set up on this site yet. Enter the flight by hand.",
    'bad-request': "That doesn't look like a flight number. Try the form UA 900.",
    'not-found': 'No scheduled flight with that number on that date.',
    'unknown-airport': "Found the flight, but one of its airports isn't in the list. Pick the airports by hand.",
    failed: "The lookup service didn't answer. Enter the flight by hand.",
    'rate-limited': 'Too many lookups in the last hour. Try again later or enter the flight by hand.',
    quota: 'The monthly lookup allowance is used up. Enter the flight by hand.',
    forbidden: 'Lookups only work from this site.',
  } as Record<string, string>,
};

export const WALK = {
  title: 'Plan a trip',
  intro: 'Three short steps.',
  steps: ['Your flight', 'Your sleep', 'Options'],
  flightHint: 'Type the flight number and date, or pick the airports and enter the times yourself.',
  sleepHint: 'Your usual bedtime and wake time at home. The plan shifts them a little each day.',
  optionsHint: 'What you have to hand and how many days to prepare.',
  back: 'Back',
  next: 'Next',
  finish: 'Make my plan',
  example: 'Or see an example plan',
  // Development builds only.
  devFill: 'Fill in the example flight',
};

// Shown when a link was meant as a plan but cannot be opened, by what is wrong with it.
export const LINK = {
  title: "This link can't be opened as a plan",
  next: 'Check the link, or make the plan again below.',
  problems: {
    missing: 'A time zone or a flight time is missing.',
    zone: "One of the time zones isn't recognised.",
    airport: "One of the airport codes isn't three letters or digits.",
    time: 'The usual sleep or travel day wake time is not a clock time, or bedtime and wake time are the same.',
    option: "One of the options isn't recognised.",
    flight: "One of the flight times isn't a date and time.",
    order: 'A flight lands before it takes off.',
    connection: "A connection is incomplete, or its flights don't follow one another.",
    length: 'The journey is longer than two days.',
  },
};

// Shown on the method page.
export const REPLACE = {
  title: 'Replace your current plan?',
  trip: (route: string, day: string) => `${route}, ${day}`,
  message: (current: string, next: string) => `You have ${current}. This link is ${next}.`,
  sameTrip: (trip: string) => `This link is for the same trip, ${trip}, with different times or options.`,
  replace: 'Replace it',
  keep: 'Keep my plan',
};

export const CONNECTOR_NOTE = {
  title: 'Use it from Claude',
  text: "Claude can make a plan from the flights in your calendar or email. In Claude, open Customize, then Connectors, add a custom connector with the address below and choose no sign-in. Then ask for a jet lag plan for your trip. Unlag is sent the flights, your usual sleep and any options. It keeps them under the code that comes with the plan until the plan's days have ended, without your name.",
  path: '/mcp',
};

// Everything the connector says to Claude, which reads it to decide when and how to make a plan.
export const CONNECTOR = {
  instructions:
    'Unlag makes jet lag plans, saying when to sleep, nap, get or avoid bright light, and have caffeine or melatonin around a flight. Use create_plan when someone has a trip across time zones.',
  toolTitle: 'Make a jet lag plan',
  toolDescription: `Makes a jet lag plan for a one way journey and returns a link to it, a code and the full schedule. The plan is stored under its code until its days have ended, so that the code can open it. Nothing else is kept.

Use this when someone asks about jet lag, or how to handle sleep, light, caffeine or melatonin around a flight that crosses time zones. If they only mention such a trip, offer a plan rather than making one. It is not useful when the time difference is three hours or less, so do not suggest it then, but make the plan if they ask for one.

Flights often come from the person's calendar or booking emails. Use the airport codes, and the local time printed for each airport. A calendar event can be stored in another time zone, so convert its start to the departure airport's local time and its end to the arrival airport's.
Include every connecting flight, in order. An outbound and a return are separate journeys, so call this once for each. For the return, the usual sleep times are on the clock of the place they are leaving, normally the same times.
Ask for their usual bedtime and wake time if you do not know them. Do not guess. Mention the other options only if they matter.
Check the journey in the result, with the length of each flight and layover, against what you were given.
In your reply give the link, the code if there is one, and the few instructions that matter most, not the whole schedule. The code opens the plan in the Unlag app or on another device. It is typed on the first page, which New trip leads to when a plan is already open. Only add the schedule to a calendar if they ask.`,
  fields: {
    flights: 'The flights of a one way journey in order, each leaving from where the last one landed.',
    from: 'Departure airport, three letter IATA code such as LHR.',
    to: 'Arrival airport, three letter IATA code such as OAX.',
    depart: 'Scheduled departure in local time at the departure airport, as YYYY-MM-DDTHH:MM with no offset.',
    arrive: 'Scheduled arrival in local time at the arrival airport, as YYYY-MM-DDTHH:MM with no offset.',
    bed: 'Usual bedtime at home, 24 hour HH:MM. Ask if not known.',
    wake: 'Usual wake time at home, 24 hour HH:MM. Ask if not known.',
    travelDayWake: 'Wake time on the day of the first flight, HH:MM. Leave out to let the plan choose.',
    daysBefore: 'Days to start shifting before the flight, 0 to 3. Default 3.',
    daysAfter: 'Days to cover after arrival, 1 to 10. Default 5.',
    caffeine: 'none if they do not usually have caffeine, regular if they do, off to leave caffeine out. Default none.',
    melatonin: 'Whether they can take melatonin. Default true.',
    lightBox: 'Whether they have a light box. Default false.',
    rest: 'Hours from the final landing to somewhere they can nap, 0 to 12. Default 3.',
  },
  errors: {
    clock: 'Use a 24 hour clock time such as 23:00.',
    local: 'Use a real local date and time such as 2027-01-03T22:30, with no seconds or offset.',
    airport: (flight: number, code: string) =>
      `Flight ${flight}: ${code.slice(0, 20)} is not a known airport code. Use the three letter IATA code.`,
    gap: (flight: number, from: string, landed: string) =>
      `Flight ${flight} leaves from ${from}, but the flight before it lands at ${landed}. Add the missing flight or correct the airport.`,
    roundTrip: 'The journey ends where it began. Make one plan for the outbound flights and another for the return.',
    order: (flight: number) =>
      `Flight ${flight} lands before it takes off. Check that each time is local to its own airport, and the dates.`,
    overlap: (flight: number, airport: string) =>
      `Flight ${flight} leaves ${airport} before the flight ahead of it lands. Check the dates and that both times are local to ${airport}.`,
    sleep: 'The usual bedtime and wake time are the same.',
    length: (hours: number) =>
      `The journey is longer than ${hours} hours. Check the dates. If there is a stay of a night or more on the way, plan each part separately.`,
    past: 'This trip is already over. Check the year.',
    other: (problem: string) => `The trip cannot be planned (${problem}).`,
  },
  flight: (from: string, to: string, depart: string, arrive: string, length: string) =>
    `${from} to ${to}, leaves ${depart}, lands ${arrive}, both local. ${length} in the air.`,
  layover: (airport: string, length: string) => `${length} layover at ${airport}.`,
  journey: 'Journey as understood',
  summary: (plan: {
    link: string;
    code: string | null;
    shift_hours: number;
    direction: string;
    adapted_by: string | null;
  }) => {
    const shift = plan.shift_hours
      ? `The body clock moves ${plan.shift_hours} h ${plan.direction}. ${
          plan.adapted_by ? `Predicted adapted by ${plan.adapted_by}.` : 'Not fully adapted in the days covered.'
        }`
      : 'The clocks are the same at both ends, so there is no jet lag to plan for.';
    const code = plan.code ? `Code: ${plan.code}\n` : '';
    return `Plan: ${plan.link}\n${code}${shift} Times are local to where the traveller is.`;
  },
};

export const NOTIFY = {
  off: 'Notify me',
  on: 'Notifications on',
  switchTo: 'Notify me for this plan',
  unsupported: "This browser can't show push notifications. The calendar file gives the same alerts.",
  install: 'On iPhone and iPad, notifications only work once Unlag is on the home screen.',
  addToHome: 'Add to home screen',
  addToHomeSteps: 'In the share sheet, scroll to Add to Home Screen. Then open Unlag from there and tap Notify me.',
  errors: {
    denied: 'Notifications are blocked for this site. Allow them in the browser settings and try again.',
    unavailable: "Notifications aren't set up on this site yet.",
    failed: "Couldn't turn notifications on. Try again in a moment.",
  } as Record<string, string>,
};

export const THEME = {
  label: 'Appearance',
  light: 'Light',
  auto: 'Follow the system',
  dark: 'Dark',
  // Page grounds, matching the tokens in style.css, for the browser chrome colour.
  lightGround: '#fafaf7',
  darkGround: '#14151a',
};

export const CREDIT = `Written by Claude Fable 5.1. Source code <a href="${SOURCE_URL}">here</a>.`;

// The algorithm, step by step, for the method page. Plain words with the shape of code.
export const METHOD_DETAIL = {
  title: 'The algorithm, step by step',
  intro: `This is what <a href="${SOURCE_URL}/blob/main/src/algorithm/generate.ts">the generator</a> does, in the order it does it. Every time is an instant in UTC; only the display turns instants into local clocks.`,
  steps: [
    {
      title: '1. Set up',
      code: `home_tmin_clock = habitual_wake - 3h
delay_hours     = (home_offset - dest_offset) mod 24
advance_hours   = 24 - delay_hours
direction       = advance if advance_hours <= 9 else delay
total_shift     = advance_hours if advance else delay_hours
remaining       = total_shift`,
    },
    {
      title: '2. Home nights before the flight',
      code: `for each of the preflight days (at most 3):
    shift += 1h (delay) or 0.5h (advance), capped at total_shift
    bed  = habitual_bed  + shift
    wake = habitual_wake + shift
on the travel day:
    wake = travel_day_wake if given
           else min(shifted wake, departure - 4h)
    if wake - bed < 6.5h: bed = wake - 6.5h`,
    },
    {
      title: '3. Sleep on the way',
      code: `for each flight:
    body_night = [tmin - 5h, tmin + 3h], for the Tmin closest to its middle
    overlap    = body_night ∩ flight, less 30 min at each end
    if overlap >= 2h: schedule sleep for the overlap, rounded to 30 min
for each layover:
    usable  = [landing + 1.5h, next departure - 2.5h]
    overlap = body_night ∩ usable
    if overlap >= 2h: extend it towards 6.5h within usable
                      schedule sleep there if that gives at least 4h`,
    },
    {
      title: '4. First night at the destination',
      code: `until_bed  = hours from landing to the next habitual bedtime, dest clock
until_wake = hours from landing to the next habitual wake
night = until_wake < until_bed and until_wake - 1.5h >= 2h
if until_bed <= 3h or night:                       # evening or night landing
    bed  = landing + 1.5h
    wake = next habitual wake, at least 6.5h later
else:                                              # daytime or dawn landing
    bed  = tonight's habitual bedtime
    if awake since last wake > 20h: bed -= 1h
    wake = next habitual wake
then habitual nights for the days shown`,
    },
    {
      title: '5. Walk Tmin forward a day at a time',
      code: `tmin = home_tmin_clock on the first morning
while remaining > 0 and within the plan:
    after_landing = tmin + 24h > landing
    max_rate = (1.5h delay | 1.0h advance) + 0.5h bonus   if after_landing
               1.0h delay | 0.5h advance                  before
    provisional = tmin + 24h ± min(remaining, max_rate)
    windows = light_windows(tmin, provisional)
    earned  = min(remaining, rate given windows.achieved)
    next    = tmin + 24h ± earned
    remaining -= earned
    tmin = next`,
    },
    {
      title: '6. Light windows and what they earn',
      code: `delay:   seek  = the 4 waking hours before next Tmin
         avoid = [prev Tmin, prev Tmin + 4h]
advance: seek  = the 4 waking hours after prev Tmin
         avoid = [next Tmin - 8h, next Tmin]
seek pieces outside sleep are kept; avoid pieces shorter than 45 min are dropped
shown window edges are rounded to 15 min
windows that cross a take-off or landing are shown in parts
achieved = Σ over seek pieces of (length / 4h) × quality
quality  = 1.0 in daylight hours (07:00 to 19:00 local) or with a light box
           0.6 under room light
earned   = unmanaged_rate + bonus × achieved   after landing
           preflight_max × achieved            before`,
    },
    {
      title: '7. Naps, caffeine, melatonin',
      code: `for each waking stretch S (wake to next bed):
    if S > 18h:
        optional if S <= 20h, else required
        length on a plane = clamp(S - 18h, 1.5h, 4h), raised to S - 24h up to 6h
        length elsewhere  = at most 30 min (optional) or 1.5h (required)
        window   = [wake + 1h (required) or 4h (optional), bed - 8h]
                   minus seek-light windows
        a nap lies within one place: a flight, less 30 min at each end;
              a layover, from landing + 45 min to departure - 1h;
              the destination, from landing + 3h or the time given; home, to departure - 2.5h
        required, first fit: on a plane in an avoid-light window; on a plane at
              Tmin + 8h to 12h; on a plane outside Tmin - 8h to - 5h; on a
              plane; on the ground, in the same order
              both awake halves <= 16h when possible
        optional, first fit: Tmin + 8h to 12h on a plane, then after landing;
              on a plane at another time; after landing at another time;
              before departure only if nothing else fits
        a place must hold 3/4 of its nap, else the longest fit is taken
              a required nap on a plane never gives way to a shorter one elsewhere
    caffeine fine from wake (or nap end) until bed - cutoff
        cutoff = 6h for regular users, 8h otherwise
        before a nap on the ground: fine from wake until nap - 6h
    if stretch >= 18h: suggest a dose at wake or nap end, and on landing,
        never within 1h of the cutoff
melatonin:
    advance: 0.5 mg at next Tmin - 10h, while a shift remains
    delay:   optional 0.5 mg at bed - 30 min, first 3 destination nights`,
    },
    {
      title: '8. Adapted',
      code: `adapted_at = the first Tmin where remaining reaches 0
predicted date shown on the trip card; no light instructions after it`,
    },
  ],
};

export const PICKER = {
  noMatch: 'No airport matches. Try the code, such as SFO.',
};

// A readable place name from an IANA zone such as America/Los_Angeles.
export function zoneCity(zone: string): string {
  const last = zone.split('/').pop() ?? zone;
  return last.replace(/_/g, ' ');
}
