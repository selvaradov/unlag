// Bounds on a plan's inputs, applied wherever untrusted values arrive: the URL, the walkthrough
// and stored notification subscriptions.
import { DateTime, IANAZone } from 'luxon';
import { journeyHours, journeyLegs } from './journey.ts';
import type { PlanInput } from './types.ts';

export const LIMITS = {
  preflightDays: { min: 0, max: 3 },
  postDays: { min: 1, max: 10 },
  // Longest journey the plan will draw, in hours.
  maxJourneyHours: 48,
  maxConnections: 3,
  napAfterLandingHours: { min: 0, max: 12 },
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const LOCAL = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;

export function isZone(zone: unknown): zone is string {
  return typeof zone === 'string' && zone.length < 64 && IANAZone.isValidZone(zone);
}

export function isClock(t: unknown): t is string {
  return typeof t === 'string' && TIME.test(t);
}

export function isLocal(t: unknown): t is string {
  return typeof t === 'string' && LOCAL.test(t) && DateTime.fromISO(t).isValid;
}

export function clampDays(n: unknown, range: { min: number; max: number }, fallback: number): number {
  return Math.round(clampTo(n, range, fallback));
}

export function clampTo(n: unknown, range: { min: number; max: number }, fallback: number): number {
  const v = typeof n === 'number' ? n : Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.min(range.max, Math.max(range.min, v));
}

// Why an input cannot be planned, or null when it can.
export function planProblem(input: PlanInput): string | null {
  if (!isZone(input.homeZone) || !isZone(input.destZone)) return 'zone';
  if (!isClock(input.habitualBed) || !isClock(input.habitualWake)) return 'time';
  if (input.habitualBed === input.habitualWake) return 'sleep';
  if (input.travelDayWake !== undefined && !isClock(input.travelDayWake)) return 'time';
  if (!isLocal(input.flight.depart) || !isLocal(input.flight.arrive)) return 'flight';
  const connections = input.connections ?? [];
  if (connections.length > LIMITS.maxConnections) return 'connections';
  for (const c of connections) {
    if (!isZone(c.zone)) return 'zone';
    if (!isLocal(c.arrive) || !isLocal(c.depart)) return 'flight';
  }
  const legs = journeyLegs(input);
  if (legs.some((leg) => leg.end <= leg.start)) return 'order';
  if (legs.slice(1).some((leg, i) => leg.start <= legs[i].end)) return 'connection';
  if (journeyHours(legs) > LIMITS.maxJourneyHours) return 'length';
  if (input.preflightDays < LIMITS.preflightDays.min || input.preflightDays > LIMITS.preflightDays.max) return 'days';
  if (input.postDays < LIMITS.postDays.min || input.postDays > LIMITS.postDays.max) return 'days';
  const { min, max } = LIMITS.napAfterLandingHours;
  if (!(input.napAfterLandingHours >= min && input.napAfterLandingHours <= max)) return 'rest';
  return null;
}
