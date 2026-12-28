// The create_plan tool of the connector for Claude: flights by airport code in, a checked link, a code
// and the whole schedule out. The plan is stored under its code and nothing else is kept.
import { McpServer } from '@modelcontextprotocol/server';
import { DateTime } from 'luxon';
import { z } from 'zod';
import { generatePlan } from '../../src/algorithm/generate.ts';
import { journeyLegs, layovers } from '../../src/algorithm/journey.ts';
import type { Plan, PlanEvent, PlanInput } from '../../src/algorithm/types.ts';
import { LIMITS, isClock, isLocal, planProblem } from '../../src/algorithm/validate.ts';
import { APP_NAME, CONNECTOR } from '../../src/copy.ts';
import { type Airport, findAirport, loadAirports } from '../../src/data/airports.ts';
import { clock, dayLabel, duration, instruction, isPoint, titleFor, zoneAbbr, zoneAt } from '../../src/ui/format.ts';
import { defaultInput, formatCode, writeInput } from '../../src/ui/state.ts';
import { type CodeStore, issueCode } from './codes.ts';
import { CONNECTOR_ICON } from './icon.ts';

const FIELDS = CONNECTOR.fields;
const clockTime = (what: string) => z.string().refine(isClock, CONNECTOR.errors.clock).describe(what);
const localTime = (what: string) => z.string().refine(isLocal, CONNECTOR.errors.local).describe(what);
const days = (range: { min: number; max: number }, what: string) =>
  z.number().int().min(range.min).max(range.max).optional().describe(what);

export const tripSchema = z.object({
  flights: z
    .array(
      z.object({
        from: z.string().describe(FIELDS.from),
        to: z.string().describe(FIELDS.to),
        depart: localTime(FIELDS.depart),
        arrive: localTime(FIELDS.arrive),
      }),
    )
    .min(1)
    .max(LIMITS.maxConnections + 1)
    .describe(FIELDS.flights),
  usual_bedtime: clockTime(FIELDS.bed),
  usual_wake: clockTime(FIELDS.wake),
  travel_day_wake: clockTime(FIELDS.travelDayWake).optional(),
  days_before: days(LIMITS.preflightDays, FIELDS.daysBefore),
  days_after: days(LIMITS.postDays, FIELDS.daysAfter),
  caffeine: z.enum(['none', 'regular', 'off']).optional().describe(FIELDS.caffeine),
  melatonin: z.boolean().optional().describe(FIELDS.melatonin),
  light_box: z.boolean().optional().describe(FIELDS.lightBox),
  hours_from_landing_to_rest: z
    .number()
    .min(LIMITS.napAfterLandingHours.min)
    .max(LIMITS.napAfterLandingHours.max)
    .optional()
    .describe(FIELDS.rest),
});
export type Trip = z.infer<typeof tripSchema>;

const planSchema = z.object({
  link: z.string(),
  code: z.string().nullable(),
  shift_hours: z.number(),
  direction: z.enum(['later', 'earlier']),
  adapted_by: z.string().nullable(),
  journey: z.array(z.string()),
  schedule: z.array(
    z.object({
      start: z.string(),
      end: z.string(),
      time_zone: z.string(),
      title: z.string(),
      instruction: z.string(),
      optional: z.boolean(),
    }),
  ),
});
export type PlanResult = z.infer<typeof planSchema>;

// A trip that cannot be planned, worded so that Claude can correct it.
export class TripError extends Error {}

// The planner's inputs for a trip. Zones come from the airports, never from the caller.
export function tripInput(trip: Trip, airports: Airport[]): PlanInput {
  const errors = CONNECTOR.errors;
  const airport = (code: string, flight: number) => {
    const found = findAirport(airports, code.trim());
    if (!found) throw new TripError(errors.airport(flight, code));
    return found;
  };
  const flights = trip.flights.map((f, i) => ({ ...f, from: airport(f.from, i + 1), to: airport(f.to, i + 1) }));
  const first = flights[0];
  const last = flights[flights.length - 1];
  flights.slice(1).forEach((f, i) => {
    if (f.from.code !== flights[i].to.code) throw new TripError(errors.gap(i + 2, f.from.code, flights[i].to.code));
  });
  if (first.from.code === last.to.code) throw new TripError(errors.roundTrip);

  const defaults = defaultInput();
  const input: PlanInput = {
    homeZone: first.from.tz,
    destZone: last.to.tz,
    homeAirport: first.from.code,
    destAirport: last.to.code,
    habitualBed: trip.usual_bedtime,
    habitualWake: trip.usual_wake,
    flight: { depart: first.depart, arrive: last.arrive },
    connections: flights.length > 1 ? flights.slice(1).map((f, i) => connection(flights[i], f)) : undefined,
    travelDayWake: trip.travel_day_wake,
    preflightDays: trip.days_before ?? defaults.preflightDays,
    postDays: trip.days_after ?? defaults.postDays,
    caffeine: trip.caffeine ?? defaults.caffeine,
    melatonin: trip.melatonin ?? defaults.melatonin,
    lightBox: trip.light_box ?? defaults.lightBox,
    napAfterLandingHours: trip.hours_from_landing_to_rest ?? defaults.napAfterLandingHours,
  };

  const legs = journeyLegs(input);
  legs.forEach((leg, i) => {
    if (leg.end <= leg.start) throw new TripError(errors.order(i + 1));
    if (i > 0 && leg.start <= legs[i - 1].end) throw new TripError(errors.overlap(i + 1, flights[i].from.code));
  });
  const problem = planProblem(input);
  if (problem === 'sleep') throw new TripError(errors.sleep);
  if (problem === 'length') throw new TripError(errors.length(LIMITS.maxJourneyHours));
  if (problem !== null) throw new TripError(errors.other(problem));
  return input;
}

function connection(landing: { to: Airport; arrive: string }, next: { depart: string }) {
  return { airport: landing.to.code, zone: landing.to.tz, arrive: landing.arrive, depart: next.depart };
}

function describeJourney(plan: Plan): string[] {
  const stops = layovers(plan.legs);
  return plan.legs.flatMap((leg, i) => {
    const at = (t: number, zone: string) => `${dayLabel(plan, t, zone)} ${clock(plan, t, zone)}`;
    const flight = CONNECTOR.flight(
      leg.fromAirport!,
      leg.toAirport!,
      at(leg.start, leg.fromZone),
      at(leg.end, leg.toZone),
      duration(leg.end - leg.start),
    );
    const stop = stops[i];
    return stop ? [flight, CONNECTOR.layover(leg.toAirport!, duration(stop.end - stop.start))] : [flight];
  });
}

export function planResult(plan: Plan, origin: string, code: string | null): PlanResult {
  const iso = (t: number, zone: string) => DateTime.fromMillis(t, { zone }).toISO({ suppressMilliseconds: true })!;
  return {
    link: `${origin}/${writeInput(plan.input)}`,
    code: code && formatCode(code),
    shift_hours: plan.totalShiftHours,
    direction: plan.direction === 'delay' ? 'later' : 'earlier',
    adapted_by: plan.adaptedAt === null ? null : iso(plan.adaptedAt, zoneAt(plan, plan.adaptedAt)).slice(0, 10),
    journey: describeJourney(plan),
    schedule: plan.events.map((e) => {
      const zone = zoneAt(plan, e.start);
      return {
        start: iso(e.start, zone),
        end: iso(e.end, zoneAt(plan, e.end)),
        time_zone: zone,
        title: titleFor(plan, e),
        instruction: instruction(plan, e),
        optional: e.optional ?? false,
      };
    }),
  };
}

// Start and end on the local clock at each, with the zones named when the clocks change in between.
function span(plan: Plan, e: PlanEvent): string {
  const changes = zoneAt(plan, e.start) !== zoneAt(plan, e.end);
  const at = (t: number) => (changes ? `${clock(plan, t)} ${zoneAbbr(plan, t)}` : clock(plan, t));
  return `${at(e.start)} to ${at(e.end)}`;
}

// The result as text, a heading per day. An instruction is spelled out the first time only.
export function planText(plan: Plan, result: PlanResult): string {
  const lines = [CONNECTOR.summary(result), '', CONNECTOR.journey, ...result.journey.map((j) => `- ${j}`)];
  const explained = new Set<string>();
  let heading = '';
  plan.events.forEach((e, i) => {
    const day = `${dayLabel(plan, e.start)} (${zoneAbbr(plan, e.start)})`;
    if (day !== heading) lines.push('', day);
    heading = day;
    const { title, instruction: how, optional } = result.schedule[i];
    const time = isPoint(e) ? clock(plan, e.start) : span(plan, e);
    const detail = explained.has(how) ? '' : ` ${how}`;
    explained.add(how);
    lines.push(`- ${time} ${title}${optional ? ' (optional)' : ''}.${detail}`);
  });
  return lines.join('\n');
}

// The link works without a code, so a store that cannot be reached does not cost anyone the plan.
async function codeOrNull(search: string, store?: CodeStore): Promise<string | null> {
  try {
    return await issueCode(search, store);
  } catch (err) {
    console.error('no code stored', err instanceof Error ? err.name : 'unknown');
    return null;
  }
}

export async function createPlan(trip: Trip, origin: string, now = Date.now(), store?: CodeStore) {
  const plan = generatePlan(tripInput(trip, await loadAirports()));
  if (plan.planEnd < now) throw new TripError(CONNECTOR.errors.past);
  const result = planResult(plan, origin, await codeOrNull(writeInput(plan.input), store));
  return { result, text: planText(plan, result) };
}

export function connectorServer(origin: string): McpServer {
  const server = new McpServer(
    { name: APP_NAME.toLowerCase(), title: APP_NAME, version: '1.0.0', icons: [CONNECTOR_ICON] },
    { instructions: CONNECTOR.instructions },
  );
  server.registerTool(
    'create_plan',
    {
      title: CONNECTOR.toolTitle,
      description: CONNECTOR.toolDescription,
      inputSchema: tripSchema,
      outputSchema: planSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (trip) => {
      try {
        const { result, text } = await createPlan(trip, origin);
        return { content: [{ type: 'text', text }], structuredContent: result };
      } catch (err) {
        if (!(err instanceof TripError)) throw err;
        return { content: [{ type: 'text', text: err.message }], isError: true };
      }
    },
  );
  return server;
}
