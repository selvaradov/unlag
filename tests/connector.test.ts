import { describe, expect, it, vi } from 'vitest';
import mcp from '../netlify/functions/mcp.mts';
import { type CodeStore, codeFor } from '../netlify/lib/codes.ts';
import { type Trip, createPlan, tripInput } from '../netlify/lib/connector.ts';
import { generatePlan } from '../src/algorithm/generate.ts';
import { CONNECTOR_LIMITS } from '../src/config.ts';
import { loadAirports } from '../src/data/airports.ts';
import { linkProblem, normaliseCode, readInput, writeInput } from '../src/ui/state.ts';
import { oaxaca } from './journeys.ts';

const SITE = 'https://unlag.test';
const BEFORE_TRIP = Date.UTC(2026, 11, 27);
const outbound: Trip = {
  flights: [
    { from: 'LHR', to: 'MEX', depart: '2027-01-03T22:30', arrive: '2027-01-04T04:35' },
    { from: 'MEX', to: 'OAX', depart: '2027-01-04T09:20', arrive: '2027-01-04T10:44' },
  ],
  usual_bedtime: '23:00',
  usual_wake: '07:00',
};
const direct: Trip = { ...outbound, flights: [outbound.flights[0]] };
// Keeps codes in memory, as the blob store would.
function memoryStore(taken: Record<string, unknown> = {}) {
  const kept = new Map(Object.entries(taken));
  const store = {
    get: async (key: string) => kept.get(key) ?? null,
    setJSON: async (key: string, value: unknown) => {
      if (kept.has(key)) return { modified: false };
      kept.set(key, value);
      return { modified: true };
    },
  } as unknown as CodeStore;
  return { kept, store };
}
const airports = await loadAirports();

describe('a trip from Claude', () => {
  it('becomes the same plan as the form makes', () => {
    expect(tripInput(outbound, airports)).toEqual(oaxaca);
    expect(tripInput(direct, airports).connections).toBeUndefined();
  });

  it('comes back as a link that opens the same plan', async () => {
    const { result } = await createPlan(outbound, SITE, BEFORE_TRIP, memoryStore().store);
    const { origin, search } = new URL(result.link);
    expect(origin).toBe(SITE);
    expect(linkProblem(search)).toBeNull();
    expect(readInput(search)).toEqual(oaxaca);
    expect(result.schedule).toHaveLength(generatePlan(oaxaca).events.length);
  });

  it('comes back with the journey and schedule in local time', async () => {
    const { result, text } = await createPlan(outbound, SITE, BEFORE_TRIP, memoryStore().store);
    expect(result).toMatchObject({ shift_hours: 6, direction: 'later' });
    expect(result.journey).toEqual([
      'LHR to MEX, leaves Sunday 3 January 22:30, lands Monday 4 January 04:35, both local. 12 h 5 min in the air.',
      '4 h 45 min layover at MEX.',
      'MEX to OAX, leaves Monday 4 January 09:20, lands Monday 4 January 10:44, both local. 1 h 24 min in the air.',
    ]);
    expect(result.schedule.find((e) => e.title === 'nap if you can')).toMatchObject({
      start: '2027-01-04T14:00:00-06:00',
      end: '2027-01-04T14:30:00-06:00',
      time_zone: 'America/Mexico_City',
      optional: true,
    });
    expect(text).toContain('- 14:00 to 14:30 nap if you can (optional).');
    // The window opens on London time over the Atlantic and closes on Mexican time.
    expect(text).toMatch(/- 09:00 GMT to 08:00 CST caffeine is fine\. Have your last caffeine by 08:00/);
    expect(
      result.schedule.find((e) => e.title === 'caffeine is fine' && e.start === '2027-01-04T09:00:00+00:00')!.end,
    ).toBe('2027-01-04T08:00:00-06:00');
  });

  it('comes back with a code that opens it, the same one each time', async () => {
    const { kept, store } = memoryStore();
    const { result, text } = await createPlan(outbound, SITE, BEFORE_TRIP, store);
    const code = normaliseCode(result.code!)!;
    expect(text).toContain(`Code: ${result.code}`);
    expect(kept.get(code)).toMatchObject({ search: new URL(result.link).search });
    expect((await createPlan(outbound, SITE, BEFORE_TRIP, store)).result.code).toBe(result.code);
    expect(kept.size).toBe(1);
  });

  it('takes another code when a different plan has the first', async () => {
    const search = writeInput(oaxaca);
    const { kept, store } = memoryStore({ [codeFor(search)]: { search: '?other', createdAt: 0 } });
    const { result } = await createPlan(outbound, SITE, BEFORE_TRIP, store);
    expect(normaliseCode(result.code!)).toBe(codeFor(search, 1));
    expect(kept.get(codeFor(search))).toMatchObject({ search: '?other' });
  });

  it('still comes back when the code cannot be stored', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken = { setJSON: () => Promise.reject(new Error('down')) } as unknown as CodeStore;
    const { result, text } = await createPlan(outbound, SITE, BEFORE_TRIP, broken);
    expect(result.code).toBeNull();
    expect(result.link).toContain(SITE);
    expect(text).not.toContain('Code:');
    log.mockRestore();
  });

  it('passes the options on', () => {
    const input = tripInput(
      { ...direct, caffeine: 'off', melatonin: false, days_before: 0, hours_from_landing_to_rest: 0 },
      airports,
    );
    expect(input).toMatchObject({ caffeine: 'off', melatonin: false, preflightDays: 0, napAfterLandingHours: 0 });
  });

  it('is refused with the flight and the reason', async () => {
    const [first, second] = outbound.flights;
    const refused = (flights: Trip['flights'], message: string, extra: Partial<Trip> = {}) =>
      expect(createPlan({ ...outbound, flights, ...extra }, SITE, BEFORE_TRIP, memoryStore().store)).rejects.toThrow(
        message,
      );
    await refused([first, { ...second, to: 'Oaxaca' }], 'Flight 2: Oaxaca is not a known airport code');
    await refused(
      [first, { ...second, from: 'JFK' }],
      'Flight 2 leaves from JFK, but the flight before it lands at MEX',
    );
    await refused([{ ...first, arrive: '2027-01-03T04:35' }], 'Flight 1 lands before it takes off');
    await refused([first, { ...second, depart: '2027-01-04T04:20' }], 'Flight 2 leaves MEX before');
    await refused(
      [first, { from: 'MEX', to: 'LHR', depart: '2027-01-04T20:00', arrive: '2027-01-05T12:00' }],
      'ends where it began',
    );
    await refused(
      [first, { ...second, depart: '2027-01-07T09:20', arrive: '2027-01-07T10:44' }],
      'longer than 48 hours',
    );
    await refused([first], 'bedtime and wake time are the same', { usual_wake: '23:00' });
    await refused([{ ...first, depart: '2025-01-03T22:30', arrive: '2025-01-04T04:35' }], 'already over');
  });
});

describe('the connector address', () => {
  const post = (body: unknown) =>
    mcp(
      new Request(`${SITE}/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify(body),
      }),
    );
  const call = async (method: string, params: unknown = {}) => {
    const text = await (await post({ jsonrpc: '2.0', id: 1, method, params })).text();
    // Older clients are answered as a single server-sent event.
    const data = text.split('\n').find((line) => line.startsWith('data: {'));
    return JSON.parse(data ? data.slice(6) : text);
  };

  it('introduces itself without a sign-in', async () => {
    const { result } = await call('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'test', version: '1' },
    });
    expect(result.serverInfo.name).toBe('unlag');
    expect(result.serverInfo.icons).toEqual([
      { src: expect.stringMatching(/^data:image\/png;base64,/), mimeType: 'image/png', sizes: ['128x128'] },
    ]);
    expect(result.instructions).toContain('create_plan');
  });

  it('lists one tool that is safe to repeat', async () => {
    const { result } = await call('tools/list');
    expect(result.tools).toHaveLength(1);
    expect(result.tools[0]).toMatchObject({
      name: 'create_plan',
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    });
    expect(result.tools[0].description).toContain('Use this when');
    expect(result.tools[0].inputSchema.required).toEqual(['flights', 'usual_bedtime', 'usual_wake']);
  });

  it('makes a plan', async () => {
    // Far enough ahead to stay in the future.
    const flights = [{ from: 'LHR', to: 'SFO', depart: '2090-09-16T10:35', arrive: '2090-09-16T13:35' }];
    const { result } = await call('tools/call', { name: 'create_plan', arguments: { ...outbound, flights } });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent.link).toContain(`${SITE}/?from=Europe%2FLondon`);
  });

  it('explains a bad value to Claude', async () => {
    const flights = [{ ...outbound.flights[0], depart: '2027-01-03T22:30:00Z' }];
    const answer = await call('tools/call', { name: 'create_plan', arguments: { ...outbound, flights } });
    expect(JSON.stringify(answer)).toContain('no seconds or offset');
  });

  it('refuses large requests and other methods', async () => {
    expect((await post({ padding: 'x'.repeat(CONNECTOR_LIMITS.requestBytes) })).status).toBe(413);
    expect((await mcp(new Request(`${SITE}/mcp`))).status).toBe(405);
  });
});
