// Small form controls shared by the trip fields.
import { ICONS, type IconName } from './icons.ts';

// A labelled control. A control made of several inputs gets a div rather than a label, which can only point at one.
export function field(
  label: string,
  iconName: IconName,
  control: HTMLElement,
  opts: { cls?: string; hint?: string; composite?: boolean } = {},
): HTMLElement {
  const l = document.createElement(opts.composite ? 'div' : 'label');
  l.className = `field ${opts.cls ?? ''}`.trim();
  const span = document.createElement('span');
  span.className = 'field-label';
  span.innerHTML = `${ICONS[iconName]}${label}`;
  l.append(span, control);
  if (opts.hint) {
    const hint = document.createElement('small');
    hint.className = 'hint';
    hint.textContent = opts.hint;
    l.appendChild(hint);
  }
  return l;
}

export function text(value: string, attrs: Record<string, string> = {}): HTMLInputElement {
  const i = document.createElement('input');
  i.value = value;
  for (const [k, v] of Object.entries(attrs)) i.setAttribute(k, v);
  return i;
}
