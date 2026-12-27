export type Direction = 'delay' | 'advance';
export type CaffeineHabit = 'none' | 'regular' | 'off';

// A stop between two flights. Times are local wall clock times at the airport, ISO without offset.
export interface Connection {
  airport?: string;
  zone: string;
  arrive: string;
  depart: string;
}

// One flight of the journey, as instants with the zones at either end.
export interface Leg {
  start: number;
  end: number;
  fromZone: string;
  toZone: string;
  fromAirport?: string;
  toAirport?: string;
}

export interface PlanInput {
  homeZone: string;
  destZone: string;
  // IATA codes when the zones came from airports; used for names only.
  homeAirport?: string;
  destAirport?: string;
  // Clock times as HH:MM in the home zone.
  habitualBed: string;
  habitualWake: string;
  // The first departure and the final arrival, as local wall clock times, ISO without offset, in the
  // home and destination zones.
  flight: { depart: string; arrive: string };
  // Stops on the way, in order. Absent for a direct flight.
  connections?: Connection[];
  // Wake time on the travel day, HH:MM in the home zone.
  travelDayWake?: string;
  preflightDays: number;
  postDays: number;
  caffeine: CaffeineHabit;
  melatonin: boolean;
  lightBox: boolean;
  // Hours from the final landing until a nap is possible, after immigration, bags and the way into town.
  napAfterLandingHours: number;
}

export type EventKind = 'sleep' | 'nap' | 'light' | 'dark' | 'caffeine' | 'caffeineDose' | 'melatonin' | 'flight';

// Times are epoch milliseconds. Point events have end equal to start.
export interface PlanEvent {
  kind: EventKind;
  start: number;
  end: number;
  note?: string;
  optional?: boolean;
}

export interface TminPoint {
  at: number;
  // Hours of shift earned in the 24 h leading to this Tmin.
  earned: number;
}

export interface Plan {
  input: PlanInput;
  direction: Direction;
  totalShiftHours: number;
  // The first departure and the final landing.
  depart: number;
  arrive: number;
  legs: Leg[];
  tmins: TminPoint[];
  events: PlanEvent[];
  // Tmin instant at which the target was reached, if within the plan.
  adaptedAt: number | null;
  planStart: number;
  planEnd: number;
}
