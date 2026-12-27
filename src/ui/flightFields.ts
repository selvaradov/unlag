// The flights of a trip: where it starts, then one group of controls per flight. The first flight sits
// in the main grid, and connecting flights follow it, each leaving from where the last one landed.
import { DateTime } from 'luxon';
import { LIMITS } from '../algorithm/validate.ts';
import type { PlanInput } from '../algorithm/types.ts';
import { FORM, LOOKUP } from '../copy.ts';
import type { Airport } from '../data/airports.ts';
import { FlightLookupError, type FlightResult, lookupFlight } from '../data/flights.ts';
import { renderAirportPicker } from './airportPicker.ts';
import { field, text } from './controls.ts';
import { duration } from './format.ts';
import { ICONS } from './icons.ts';

type Journey = Pick<PlanInput, 'homeZone' | 'destZone' | 'homeAirport' | 'destAirport' | 'flight' | 'connections'>;

// An airport as the plan stores it.
interface Place {
  code?: string;
  zone: string;
}

interface FlightRow {
  to: Place;
  toPicker: HTMLElement;
  depart: HTMLInputElement;
  arrive: HTMLInputElement;
  // The departure before the latest change, so the times after it can move by the same amount.
  lastDepart: string;
  root?: HTMLElement;
}

export interface FlightFields {
  // The first flight's lookup.
  lookup: HTMLElement;
  fields: HTMLElement[];
  // The journey, or null while a required value is missing.
  read: () => Journey | null;
  // True once the first flight has both its airports.
  hasAirports: () => boolean;
  // True while a connecting flight is missing its airport or a time.
  connectionIncomplete: () => boolean;
  // Fills the airports and times of the first flight.
  setFlight: (from: Airport, to: Airport, depart: string, arrive: string) => void;
  onTimesChange: (cb: () => void) => void;
}

const LOCAL_FORMAT = "yyyy-MM-dd'T'HH:mm";

const place = (a: Airport): Place => ({ code: a.code, zone: a.tz });

function showAirport(picker: HTMLElement, a: Airport): void {
  picker.querySelector('input')!.value = `${a.code} · ${a.city}`;
}

export function createFlightFields(input: PlanInput, onChange: () => void): FlightFields {
  let home: Place = { code: input.homeAirport, zone: input.homeZone };
  const rows: FlightRow[] = [];
  const timeListeners: (() => void)[] = [];
  let nextId = 1;

  const homePicker = renderAirportPicker({
    id: 'f-home',
    initialText: input.homeAirport ?? '',
    placeholder: FORM.airportPlaceholder,
    onPick: (a) => {
      home = place(a);
      onChange();
    },
  });

  const from = (row: FlightRow): Place => {
    const i = rows.indexOf(row);
    return i > 0 ? rows[i - 1].to : home;
  };

  const shift = (el: HTMLInputElement, zone: string, ms: number) => {
    const t = DateTime.fromISO(el.value, { zone });
    if (t.isValid) el.value = t.plus({ milliseconds: ms }).toFormat(LOCAL_FORMAT);
  };

  // Moving a departure moves its arrival and every later flight with it.
  const departChanged = (row: FlightRow) => {
    const { zone } = from(row);
    const before = DateTime.fromISO(row.lastDepart, { zone });
    const after = DateTime.fromISO(row.depart.value, { zone });
    row.lastDepart = row.depart.value;
    if (!before.isValid || !after.isValid) return;
    const moved = after.toMillis() - before.toMillis();
    shift(row.arrive, row.to.zone, moved);
    for (const later of rows.slice(rows.indexOf(row) + 1)) {
      shift(later.depart, from(later).zone, moved);
      later.lastDepart = later.depart.value;
      shift(later.arrive, later.to.zone, moved);
    }
  };

  const createRow = (to: Place, depart: string, arrive: string): FlightRow => {
    const suffix = nextId === 1 ? '' : `-${nextId}`;
    nextId += 1;
    const row: FlightRow = {
      to,
      toPicker: renderAirportPicker({
        id: `f-dest${suffix}`,
        initialText: to.code ?? '',
        placeholder: FORM.airportPlaceholder,
        onPick: (a) => {
          row.to = place(a);
          onChange();
        },
      }),
      depart: text(depart, { type: 'datetime-local', id: `f-depart${suffix}` }),
      arrive: text(arrive, { type: 'datetime-local', id: `f-arrive${suffix}` }),
      lastDepart: depart,
    };
    row.depart.addEventListener('change', () => departChanged(row));
    for (const el of [row.depart, row.arrive])
      el.addEventListener('change', () => timeListeners.forEach((listener) => listener()));
    return row;
  };

  const setRow = (row: FlightRow, to: Airport, depart: string, arrive: string) => {
    row.to = place(to);
    showAirport(row.toPicker, to);
    row.depart.value = depart;
    row.lastDepart = depart;
    row.arrive.value = arrive;
  };

  // Fills a row from a lookup, adding a row for each further flight when it has stops.
  const applyLookup = (row: FlightRow, r: FlightResult) => {
    const index = rows.indexOf(row);
    if (index === 0) {
      home = place(r.from);
      showAirport(homePicker, r.from);
    }
    const room = LIMITS.maxConnections + 1 - rows.length;
    const flights = r.flights.length - 1 <= room ? r.flights : [r];
    setRow(row, flights[0].to, flights[0].depart, flights[0].arrive);
    flights.slice(1).forEach((f, i) => {
      const added = createRow(place(f.to), f.depart, f.arrive);
      showAirport(added.toPicker, f.to);
      insertConnection(added, index + 1 + i);
    });
  };

  const createLookup = (row: () => FlightRow, suffix: string, day: string): HTMLElement =>
    renderLookup(suffix, day, (r) => {
      const start = from(row());
      if (rows.indexOf(row()) > 0 && start.code && start.code !== r.from.code)
        return LOOKUP.wrongStart(r.from.code, start.code);
      applyLookup(row(), r);
      onChange();
      return null;
    });

  // Connecting flights, below the first flight.
  const connections = document.createElement('div');
  connections.className = 'connections wide-field';
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'icon-button';
  add.innerHTML = `${ICONS.plane}<span>${FORM.addConnection}</span>`;
  connections.appendChild(add);

  const showAdd = () => (add.hidden = rows.length > LIMITS.maxConnections);

  const insertConnection = (row: FlightRow, index: number) => {
    const root = document.createElement('section');
    root.className = 'connection';
    const head = document.createElement('div');
    head.className = 'connection-head';
    head.innerHTML = `<h3>${FORM.connection}</h3>`;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'text-button';
    remove.textContent = FORM.removeConnection;
    remove.addEventListener('click', () => {
      rows.splice(rows.indexOf(row), 1);
      root.remove();
      showAdd();
      onChange();
    });
    head.appendChild(remove);
    const grid = document.createElement('div');
    grid.className = 'grid';
    grid.append(
      field(FORM.destAirport, 'planeLanding', row.toPicker, { cls: 'wide-field' }),
      field(FORM.depart, 'clock', row.depart, { cls: 'wide-field' }),
      field(FORM.arrive, 'clock', row.arrive, { cls: 'wide-field' }),
    );
    const day = (row.depart.value || rows[index - 1].arrive.value).slice(0, 10);
    root.append(
      head,
      createLookup(() => row, row.depart.id.replace('f-depart', ''), day),
      grid,
    );
    row.root = root;
    rows.splice(index, 0, row);
    connections.insertBefore(root, rows[index + 1]?.root ?? add);
    showAdd();
  };

  add.addEventListener('click', () => {
    const last = rows[rows.length - 1];
    insertConnection(createRow({ zone: last.to.zone }, '', ''), rows.length);
    connections.querySelector<HTMLInputElement>('.connection:last-of-type .lookup input')?.focus();
  });

  const stops = input.connections ?? [];
  const ends = [
    ...stops.map((c) => ({ to: { code: c.airport, zone: c.zone }, arrive: c.arrive })),
    { to: { code: input.destAirport, zone: input.destZone }, arrive: input.flight.arrive },
  ];
  ends.forEach(({ to, arrive }, i) => {
    const row = createRow(to, i === 0 ? input.flight.depart : stops[i - 1].depart, arrive);
    if (i === 0) rows.push(row);
    else insertConnection(row, i);
  });
  const first = rows[0];

  const missingTimes = (row: FlightRow) => !row.depart.value || !row.arrive.value;

  return {
    lookup: createLookup(() => first, '', input.flight.depart.slice(0, 10)),
    fields: [
      field(FORM.homeAirport, 'planeTakeoff', homePicker),
      field(FORM.destAirport, 'planeLanding', first.toPicker),
      field(FORM.depart, 'clock', first.depart, { cls: 'wide-field' }),
      field(FORM.arrive, 'clock', first.arrive, { cls: 'wide-field' }),
      connections,
    ],
    read: () => {
      if (rows.some(missingTimes)) return null;
      const last = rows[rows.length - 1];
      const between = rows.slice(1).map((row, i) => ({
        airport: rows[i].to.code,
        zone: rows[i].to.zone,
        arrive: rows[i].arrive.value,
        depart: row.depart.value,
      }));
      return {
        homeZone: home.zone,
        destZone: last.to.zone,
        homeAirport: home.code,
        destAirport: last.to.code,
        flight: { depart: first.depart.value, arrive: last.arrive.value },
        connections: between.length ? between : undefined,
      };
    },
    hasAirports: () => Boolean(home.code && first.to.code),
    connectionIncomplete: () => rows.slice(1).some((row) => !row.to.code || missingTimes(row)),
    setFlight: (a, b, depart, arrive) => {
      home = place(a);
      showAirport(homePicker, a);
      setRow(first, b, depart, arrive);
    },
    onTimesChange: (cb) => timeListeners.push(cb),
  };
}

// A flight number and date with a button that looks them up. The result handler returns a message when
// the flight cannot be used.
function renderLookup(suffix: string, day: string, onResult: (r: FlightResult) => string | null): HTMLElement {
  const lookup = document.createElement('div');
  lookup.className = 'lookup';
  const number = text('', {
    type: 'text',
    id: `f-flight${suffix}`,
    placeholder: LOOKUP.placeholder,
    autocomplete: 'off',
    spellcheck: 'false',
  });
  const date = text(day || (DateTime.now().toISODate() ?? ''), { type: 'date', id: `f-flight-date${suffix}` });
  const go = document.createElement('button');
  go.type = 'button';
  go.className = 'icon-button';
  go.innerHTML = `${ICONS.planeTakeoff}<span>${LOOKUP.button}</span>`;
  const status = document.createElement('p');
  status.className = 'lookup-status';
  status.hidden = true;
  const row = document.createElement('div');
  row.className = 'lookup-row';
  row.append(field(LOOKUP.label, 'plane', number), field(LOOKUP.date, 'calendar', date), go);
  lookup.append(row, status);
  const say = (msg: string, kind: 'ok' | 'error' | 'busy') => {
    status.hidden = false;
    status.className = `lookup-status ${kind}`;
    status.textContent = msg;
  };
  go.addEventListener('click', async () => {
    say(LOOKUP.looking, 'busy');
    go.disabled = true;
    try {
      const r = await lookupFlight(number.value, date.value);
      const refused = onResult(r);
      if (refused) {
        say(refused, 'error');
        return;
      }
      const dep = DateTime.fromISO(r.depart, { zone: r.from.tz });
      const arr = DateTime.fromISO(r.arrive, { zone: r.to.tz });
      say(
        LOOKUP.found(
          r.from.code,
          r.to.code,
          dep.toFormat('HH:mm'),
          arr.toFormat('HH:mm'),
          duration(arr.toMillis() - dep.toMillis()),
          r.stops,
        ),
        'ok',
      );
    } catch (err) {
      const code = err instanceof FlightLookupError ? err.code : 'failed';
      say(LOOKUP.errors[code] ?? LOOKUP.errors.failed, 'error');
    } finally {
      go.disabled = false;
    }
  });
  number.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      go.click();
    }
  });
  return lookup;
}
