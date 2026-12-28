// The question asked when a link opens a different plan from the one this device remembers.
import { DateTime } from 'luxon';
import type { PlanInput } from '../algorithm/types.ts';
import { REPLACE } from '../copy.ts';
import { routeName } from './format.ts';

// The route and the local date the first flight leaves.
export function describeTrip(input: PlanInput): string {
  return REPLACE.trip(routeName(input), DateTime.fromISO(input.flight.depart).toFormat('d MMMM'));
}

export function replaceMessage(current: PlanInput, next: PlanInput): string {
  const [from, to] = [describeTrip(current), describeTrip(next)];
  return from === to ? REPLACE.sameTrip(from) : REPLACE.message(from, to);
}

// Resolves to true when the new plan should take over. Escape keeps the current plan.
export function askToReplace(current: PlanInput, next: PlanInput): Promise<boolean> {
  const dialog = document.createElement('dialog');
  dialog.className = 'sheet replace-plan';
  const title = document.createElement('h2');
  title.id = 'replace-title';
  title.textContent = REPLACE.title;
  dialog.setAttribute('aria-labelledby', title.id);
  const message = document.createElement('p');
  message.textContent = replaceMessage(current, next);
  const actions = document.createElement('div');
  actions.className = 'actions';
  const button = (label: string, answer: string, cls = '') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `icon-button ${cls}`.trim();
    b.textContent = label;
    b.addEventListener('click', () => dialog.close(answer));
    return b;
  };
  actions.append(button(REPLACE.keep, 'keep'), button(REPLACE.replace, 'replace', 'primary'));
  dialog.append(title, message, actions);
  // Outside the app element, so drawing the page again leaves the question up.
  document.body.appendChild(dialog);
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'replace');
    });
    dialog.showModal();
  });
}
