import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import { generatePlan } from '../src/algorithm/generate.ts';
import { clockChangeHours, onBoardAt, zoneOnJourney } from '../src/algorithm/journey.ts';
import { HOUR } from '../src/algorithm/time.ts';
import type { Plan, PlanEvent, PlanInput } from '../src/algorithm/types.ts';
import { planProblem } from '../src/algorithm/validate.ts';
import { DEFAULT_INPUT } from '../src/config.ts';
import { hasPlanInUrl, readInput, writeInput } from '../src/ui/state.ts';
import { nightInDubai, oaxaca, viaDoha, viaHouston } from './journeys.ts';

const base: PlanInput = JSON.parse(JSON.stringify(DEFAULT_INPUT));

function shown(plan: Plan, kind: PlanEvent['kind']): string[] {
  const local = (t: number) => DateTime.fromMillis(t, { zone: zoneOnJourney(plan.legs, t) }).toFormat('ccc HH:mm');
  return plan.events.filter((e) => e.kind === kind).map((e) => `${local(e.start)} to ${local(e.end)}`);
}

describe('London to Oaxaca via Mexico City', () => {
  const plan = generatePlan(oaxaca);

  it('has one event per flight', () => {
    expect(shown(plan, 'flight')).toEqual(['Sun 22:30 to Mon 04:35', 'Mon 09:20 to Mon 10:44']);
  });

  it('changes the clocks on landing in Mexico City only', () => {
    expect(plan.legs.map(clockChangeHours)).toEqual([-6, 0]);
    expect(zoneOnJourney(plan.legs, plan.legs[0].end - 1)).toBe('Europe/London');
    expect(zoneOnJourney(plan.legs, plan.legs[0].end)).toBe('America/Mexico_City');
  });

  it('sleeps on the first flight and offers the nap in Oaxaca', () => {
    expect(shown(plan, 'sleep')).toContain('Mon 01:00 to Mon 09:00');
    const nap = plan.events.find((e) => e.kind === 'nap')!;
    expect(shown(plan, 'nap')).toEqual(['Mon 14:00 to Mon 14:30']);
    expect(nap.optional).toBe(true);
    expect(nap.note).toBeUndefined();
  });

  it('allows caffeine in the layover until six hours before the nap', () => {
    const early = plan.events.find((e) => e.kind === 'caffeine' && e.note === 'beforeNap')!;
    const nap = plan.events.find((e) => e.kind === 'nap')!;
    expect(nap.start - early.end).toBe(6 * HOUR);
    expect(plan.events.some((e) => e.kind === 'caffeineDose' && e.start === plan.legs[0].end)).toBe(true);
  });

  it('shifts as far as the same journey without the stop', () => {
    const direct = generatePlan({ ...oaxaca, connections: undefined });
    expect(plan.totalShiftHours).toBe(6);
    expect(plan.adaptedAt).toBe(direct.adaptedAt);
  });
});

describe('other connections', () => {
  it('leaves the instructions alone when nothing falls near the stop', () => {
    const rest = (input: PlanInput) => generatePlan(input).events.filter((e) => e.kind !== 'flight');
    expect(rest(viaHouston)).toEqual(rest({ ...viaHouston, connections: undefined }));
  });

  it('waits for the second flight when the night falls across the stop', () => {
    const plan = generatePlan(viaDoha);
    const [onBoard] = plan.events.filter((e) => e.kind === 'sleep' && e.note === 'onBoard');
    expect(onBoard.start).toBeGreaterThan(plan.legs[1].start);
    expect(onBoard.end).toBeLessThan(plan.legs[1].end);
  });

  it('gives a long layover a night in a bed', () => {
    const plan = generatePlan(nightInDubai);
    const night = plan.events.find((e) => e.kind === 'sleep' && e.start > plan.legs[0].end)!;
    expect(shown(plan, 'sleep')).toContain('Mon 02:00 to Mon 08:30');
    expect(night.note).toBeUndefined();
  });

  it('never runs sleep, naps or light across a take-off or landing', () => {
    for (const input of [oaxaca, viaHouston, viaDoha, nightInDubai]) {
      const plan = generatePlan(input);
      const edges = plan.legs.flatMap((leg) => [leg.start, leg.end]);
      for (const e of plan.events) {
        if (!['sleep', 'nap', 'light', 'dark'].includes(e.kind)) continue;
        expect(edges.some((t) => t > e.start && t < e.end)).toBe(false);
        expect(e.note === 'onBoard').toBe(onBoardAt(plan.legs, (e.start + e.end) / 2));
      }
    }
  });
});

describe('optional naps', () => {
  it('wait for the early afternoon by body clock instead of following sleep on the plane', () => {
    const plan = generatePlan({
      ...oaxaca,
      flight: { depart: '2027-02-10T23:00', arrive: '2027-02-11T05:00' },
      connections: undefined,
    });
    expect(shown(plan, 'nap')).toEqual(['Thu 08:30 to Thu 09:00']);
  });

  it('wait until there is somewhere to rest after landing', () => {
    const naps = (napAfterLandingHours: number) => shown(generatePlan({ ...oaxaca, napAfterLandingHours }), 'nap');
    expect(naps(1)).toEqual(['Mon 12:00 to Mon 12:30']);
    // Too late to nap in Oaxaca, so it falls in the layover.
    expect(naps(4)).toEqual(['Mon 07:00 to Mon 07:30']);
  });

  it('are not moved from the plane to before departure', () => {
    const plan = generatePlan({
      ...oaxaca,
      destZone: 'America/New_York',
      flight: { depart: '2027-02-10T19:00', arrive: '2027-02-10T22:00' },
      connections: undefined,
    });
    expect(plan.events.find((e) => e.kind === 'nap')!.note).toBe('onBoard');
  });
});

describe('required naps', () => {
  const direct = (destZone: string, depart: string, arrive: string) =>
    generatePlan({ ...base, travelDayWake: undefined, destZone, flight: { depart, arrive } });

  it('go after landing when the plane has too little room', () => {
    const plan = direct('America/Los_Angeles', '2027-02-10T01:00', '2027-02-10T04:00');
    expect(shown(plan, 'nap')).toEqual(['Wed 07:00 to Wed 08:30']);
  });

  it('take the full length on a plane that has room for it', () => {
    const plan = direct('Asia/Kolkata', '2027-02-10T14:00', '2027-02-11T04:00');
    const nap = plan.events.find((e) => e.kind === 'nap')!;
    expect(nap.note).toBe('onBoard');
    expect(nap.end - nap.start).toBe(6 * HOUR);
  });
});

describe('connections in the address', () => {
  it('round trip', () => {
    const search = writeInput(oaxaca);
    expect(readInput(search)).toEqual(oaxaca);
    expect(hasPlanInUrl(search)).toBe(true);
    expect(writeInput(base)).not.toContain('via');
  });

  it('are refused as a whole when one is malformed', () => {
    const broken = writeInput(oaxaca).replace('Mexico_City%2C2027-01-04T04%3A35', 'Nowhere%2C2027-01-04T04%3A35');
    expect(broken).not.toBe(writeInput(oaxaca));
    expect(readInput(broken).connections).toBeUndefined();
    expect(hasPlanInUrl(broken)).toBe(false);
  });

  it('must be in order and few', () => {
    const stop = oaxaca.connections![0];
    const withStops = (connections: PlanInput['connections']) => planProblem({ ...oaxaca, connections });
    expect(withStops([stop])).toBeNull();
    expect(withStops([{ ...stop, depart: '2027-01-04T04:00' }])).toBe('connection');
    expect(withStops([{ ...stop, arrive: '2027-01-03T10:00' }])).toBe('order');
    expect(withStops([{ ...stop, arrive: '2027-02-31T10:00' }])).toBe('flight');
    expect(withStops(Array(4).fill(stop))).toBe('connections');
  });
});
