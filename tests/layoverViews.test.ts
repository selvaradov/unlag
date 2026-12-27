// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { generatePlan } from '../src/algorithm/generate.ts';
import { HOUR } from '../src/algorithm/time.ts';
import type { PlanInput } from '../src/algorithm/types.ts';
import { dueMessages } from '../src/push/due.ts';
import { dayRows } from '../src/ui/dayList.ts';
import { DEFAULT_PX_PER_HOUR, renderFeed, yOf } from '../src/ui/feed.ts';
import { renderForm } from '../src/ui/form.ts';
import { composeHeadline } from '../src/ui/headline.ts';
import { toICS } from '../src/ui/ics.ts';
import { oaxaca, viaHouston } from './journeys.ts';

const plan = generatePlan(oaxaca);
const [first, second] = plan.legs;
const feedOf = (p: typeof plan) =>
  renderFeed(p, { pxPerHour: DEFAULT_PX_PER_HOUR, width: 800, now: p.depart, selected: null, onSelect: () => {} });

describe('timeline of a journey with a layover', () => {
  const feed = feedOf(plan);

  it('shades each flight and kinks the line once for each', () => {
    expect(feed.querySelectorAll('rect.flight-band')).toHaveLength(2);
    expect(
      feed
        .querySelector('path.guide')!
        .getAttribute('d')!
        .match(/ l\d+,/g),
    ).toHaveLength(2);
    expect(feed.querySelectorAll('g.look-flight')).toHaveLength(2);
  });

  it('breaks the axis only where the clocks change', () => {
    const breaks = feed.querySelectorAll('line.zone-break');
    expect(breaks).toHaveLength(1);
    expect(Number(breaks[0].getAttribute('y1'))).toBeCloseTo(yOf(plan, first.end, DEFAULT_PX_PER_HOUR));
    // Houston and Oaxaca share a clock, so the only break is in San Francisco.
    expect(feedOf(generatePlan(viaHouston)).querySelectorAll('line.zone-break')).toHaveLength(1);
  });

  it('gives the length of the layover', () => {
    expect(feed.textContent).toContain('4 h 45 min layover');
    expect(feed.textContent).toContain('clocks back 6 h');
  });
});

describe('words during a layover', () => {
  it('is in the air only during a flight', () => {
    const waiting = composeHeadline(plan, first.end + 3 * HOUR);
    expect(waiting.text).toBe('Nothing to do until your flight at 09:20.');
    expect(composeHeadline(plan, second.start + HOUR / 2).text).toMatch(/^In the air until 10:44 CST/);
  });

  it('gives the reason for the earlier caffeine cutoff', () => {
    const [push] = dueMessages(plan, first.end, second.start).filter((m) => m.key.startsWith('caffeine-'));
    expect(push.title).toBe('Last caffeine before your nap');
    expect(push.body).toContain('by 06:30');
  });

  it('exports a calendar entry per flight', () => {
    const ics = toICS(plan);
    expect(ics).toContain('SUMMARY:flight to MEX');
    expect(ics).toContain('SUMMARY:flight to OAX');
  });

  it('puts the first departure and the final landing in the day list', () => {
    const flights = dayRows(plan, plan.depart).flatMap((r) => (r.flight ? [r.flight] : []));
    expect(flights).toEqual([
      { kind: 'depart', time: '22:30' },
      { kind: 'arrive', time: '10:44' },
    ]);
  });
});

describe('connecting flights in the form', () => {
  const setUp = (input: PlanInput) => {
    const onChange = vi.fn<(next: PlanInput) => void>();
    const form = renderForm(input, onChange);
    document.body.replaceChildren(form);
    const button = (label: string) =>
      [...form.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === label)!;
    const set = (id: string, value: string) => {
      const el = form.querySelector<HTMLInputElement>(`#${id}`)!;
      el.value = value;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    return { form, onChange, button, set };
  };

  it('reads back the journey it was given', () => {
    const { onChange, set } = setUp(oaxaca);
    set('f-post', '4');
    expect(onChange).toHaveBeenLastCalledWith({ ...oaxaca, postDays: 4 });
  });

  it('ends the trip at the stop when the connecting flight is removed', () => {
    const { onChange, button } = setUp(oaxaca);
    button('Remove').click();
    const next = onChange.mock.lastCall![0];
    expect(next.connections).toBeUndefined();
    expect(next.destAirport).toBe('MEX');
    expect(next.flight.arrive).toBe('2027-01-04T04:35');
  });

  it('asks for the rest of a connecting flight before applying it', () => {
    const { form, onChange, button, set } = setUp({ ...oaxaca, connections: undefined });
    button('Add a connecting flight').click();
    set('f-depart-2', '2027-01-04T12:00');
    expect(onChange).not.toHaveBeenCalled();
    expect(form.querySelector('.form-error')!.textContent).toContain('Fill in the connecting flight');
  });

  it('moves every flight when the first departure moves', () => {
    const { onChange, set } = setUp(oaxaca);
    set('f-depart', '2027-01-04T22:30');
    const next = onChange.mock.lastCall![0];
    expect(next.connections![0]).toMatchObject({ arrive: '2027-01-05T04:35', depart: '2027-01-05T09:20' });
    expect(next.flight.arrive).toBe('2027-01-05T10:44');
  });

  it('fills a stop from a flight number and refuses a flight from somewhere else', async () => {
    const points = [
      { code: 'JFK', departure: '2027-01-04T09:00' },
      { code: 'OAX', arrival: '2027-01-04T15:00' },
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ carrier: 'XX', number: '1', date: '2027-01-04', points }))),
    );
    const { form, onChange } = setUp(oaxaca);
    const lookup = form.querySelector('.connection .lookup')!;
    lookup.querySelector('input')!.value = 'XX1';
    lookup.querySelector('button')!.click();
    await vi.waitFor(() => expect(lookup.textContent).toContain('leaves from JFK'));
    expect(onChange).not.toHaveBeenCalled();

    points.splice(0, 2, { code: 'LHR', departure: '2027-01-03T10:00' }, { code: 'OAX', arrival: '2027-01-03T23:00' });
    points.splice(1, 0, { code: 'MEX', arrival: '2027-01-03T16:00', departure: '2027-01-03T21:00' } as never);
    const direct = setUp({ ...oaxaca, connections: undefined });
    const main = direct.form.querySelector('.lookup')!;
    main.querySelector('input')!.value = 'XX1';
    main.querySelector('button')!.click();
    await vi.waitFor(() => expect(direct.onChange).toHaveBeenCalled());
    expect(direct.onChange.mock.lastCall![0]).toMatchObject({
      destAirport: 'OAX',
      connections: [{ airport: 'MEX', arrive: '2027-01-03T16:00', depart: '2027-01-03T21:00' }],
    });
    vi.unstubAllGlobals();
  });
});
