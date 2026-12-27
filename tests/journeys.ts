// Journeys with connections, shared by the tests.
import type { PlanInput } from '../src/algorithm/types.ts';
import { DEFAULT_INPUT } from '../src/config.ts';

const base: PlanInput = { ...JSON.parse(JSON.stringify(DEFAULT_INPUT)), travelDayWake: undefined };

export const oaxaca: PlanInput = {
  ...base,
  homeZone: 'Europe/London',
  destZone: 'America/Mexico_City',
  homeAirport: 'LHR',
  destAirport: 'OAX',
  flight: { depart: '2027-01-03T22:30', arrive: '2027-01-04T10:44' },
  connections: [
    { airport: 'MEX', zone: 'America/Mexico_City', arrive: '2027-01-04T04:35', depart: '2027-01-04T09:20' },
  ],
};

export const viaHouston: PlanInput = {
  ...base,
  homeZone: 'America/Mexico_City',
  destZone: 'America/Los_Angeles',
  homeAirport: 'OAX',
  destAirport: 'SFO',
  flight: { depart: '2027-01-11T13:30', arrive: '2027-01-11T20:09' },
  connections: [{ airport: 'IAH', zone: 'America/Chicago', arrive: '2027-01-11T16:03', depart: '2027-01-11T17:43' }],
};

// The body's night falls across the stop in Doha.
export const viaDoha: PlanInput = {
  ...base,
  destZone: 'Asia/Singapore',
  destAirport: 'SIN',
  flight: { depart: '2027-01-03T14:00', arrive: '2027-01-04T15:00' },
  connections: [{ airport: 'DOH', zone: 'Asia/Qatar', arrive: '2027-01-03T23:45', depart: '2027-01-04T02:15' }],
};

export const nightInDubai: PlanInput = {
  ...base,
  destZone: 'Australia/Sydney',
  destAirport: 'SYD',
  flight: { depart: '2027-01-03T09:00', arrive: '2027-01-05T06:30' },
  connections: [{ airport: 'DXB', zone: 'Asia/Dubai', arrive: '2027-01-03T20:00', depart: '2027-01-04T11:00' }],
};
