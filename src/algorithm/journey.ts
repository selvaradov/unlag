// The journey as flights and the layovers between them, built from a plan's inputs.
import { DateTime } from 'luxon';
import type { Leg, PlanInput } from './types.ts';
import { HOUR, offsetMinutes, type Interval } from './time.ts';

function instant(local: string, zone: string): number {
  return DateTime.fromISO(local, { zone }).toMillis();
}

export function journeyLegs(input: PlanInput): Leg[] {
  const connections = input.connections ?? [];
  const departures = [
    { zone: input.homeZone, airport: input.homeAirport, at: input.flight.depart },
    ...connections.map((c) => ({ zone: c.zone, airport: c.airport, at: c.depart })),
  ];
  const arrivals = [
    ...connections.map((c) => ({ zone: c.zone, airport: c.airport, at: c.arrive })),
    { zone: input.destZone, airport: input.destAirport, at: input.flight.arrive },
  ];
  return departures.map((from, i) => ({
    start: instant(from.at, from.zone),
    end: instant(arrivals[i].at, arrivals[i].zone),
    fromZone: from.zone,
    toZone: arrivals[i].zone,
    fromAirport: from.airport,
    toAirport: arrivals[i].airport,
  }));
}

export function layovers(legs: Leg[]): Interval[] {
  return legs.slice(1).map((leg, i) => ({ start: legs[i].end, end: leg.start }));
}

// The zone clocks are set to at an instant, that of the last airport landed at.
export function zoneOnJourney(legs: Leg[], t: number): string {
  const landed = legs.filter((leg) => leg.end <= t);
  return landed.length ? landed[landed.length - 1].toZone : legs[0].fromZone;
}

// Hours the clocks go forward on landing, negative when they go back.
export function clockChangeHours(leg: Leg): number {
  const change = (offsetMinutes(leg.end, leg.toZone) - offsetMinutes(leg.end, leg.fromZone)) / 60;
  if (change > 12) return change - 24;
  return change <= -12 ? change + 24 : change;
}

export function onBoardAt(legs: Leg[], t: number): boolean {
  return legs.some((leg) => t >= leg.start && t < leg.end);
}

export function journeyHours(legs: Leg[]): number {
  return (legs[legs.length - 1].end - legs[0].start) / HOUR;
}
