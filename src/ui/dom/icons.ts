import { el } from './el'

export function icon(path: string): HTMLSpanElement {
  const span = document.createElement('span')
  span.innerHTML = `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">${path}</svg>`
  span.style.display = 'flex'
  return span
}

export const IC = {
  up: '<path d="M8 12.5v-9M4 7l4-3.5L12 7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
  down: '<path d="M8 3.5v9M4 9l4 3.5L12 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
  eye: '<path d="M1.5 8s2.4-4.2 6.5-4.2S14.5 8 14.5 8s-2.4 4.2-6.5 4.2S1.5 8 1.5 8Z" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="8" r="1.9" stroke="currentColor" stroke-width="1.4"/>',
  eyeOff:
    '<path d="M2.5 2.5l11 11M6.3 6.4A2 2 0 0 0 9.7 9.6M12.6 12.4C11.4 13.2 9.9 13.7 8 13.7 3.9 13.7 1.5 8 1.5 8s1-1.9 2.9-3.4M6.5 3.9C7 3.8 7.5 3.8 8 3.8 12.1 3.8 14.5 8 14.5 8s-.6 1.2-1.8 2.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
  trash:
    '<path d="M2.5 4h11M6.5 4V2.5h3V4M4 4l.6 9c0 .3.3.5.6.5h5.6c.3 0 .6-.2.6-.5L12 4M6.5 6.8v4M9.5 6.8v4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
  chev: '<path d="M4.5 6.5 8 10l3.5-3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  grip: '<circle cx="6" cy="4" r="1.2" fill="currentColor"/><circle cx="10" cy="4" r="1.2" fill="currentColor"/><circle cx="6" cy="8" r="1.2" fill="currentColor"/><circle cx="10" cy="8" r="1.2" fill="currentColor"/><circle cx="6" cy="12" r="1.2" fill="currentColor"/><circle cx="10" cy="12" r="1.2" fill="currentColor"/>',
  copy: '<rect x="5.5" y="5.5" width="8" height="8" rx="1.4" stroke="currentColor" stroke-width="1.4"/><path d="M10.5 3.5a1.4 1.4 0 0 0-1.4-1H4a1.5 1.5 0 0 0-1.5 1.5v5.1c0 .6.4 1.1 1 1.3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
  plus: '<path d="M8 3.5v9M3.5 8h9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  user: '<circle cx="8" cy="5.5" r="2.6" stroke="currentColor" stroke-width="1.3"/><path d="M2.8 13.4a5.2 5.2 0 0 1 10.4 0" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>',
  text: '<path d="M3 3.8h10M3 7h10M3 10.2h7M3 13.4h4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>',
  work: '<rect x="2" y="5" width="12" height="8.5" rx="1.4" stroke="currentColor" stroke-width="1.3"/><path d="M6 5V3.6c0-.4.3-.7.7-.7h2.6c.4 0 .7.3.7.7V5" stroke="currentColor" stroke-width="1.3"/>',
  cap: '<path d="M8 3 14.5 6 8 9 1.5 6 8 3Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M4 7.4v3.4c0 1.1 1.8 2 4 2s4-.9 4-2V7.4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>',
  spark:
    '<path d="M8 2.2 9.3 6l3.8 1.3L9.3 8.6 8 12.4 6.7 8.6 2.9 7.3 6.7 6 8 2.2Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/>',
  globe:
    '<circle cx="8" cy="8" r="5.8" stroke="currentColor" stroke-width="1.3"/><path d="M2.4 8h11.2M8 2.2c1.6 1.6 2.4 3.6 2.4 5.8S9.6 12.2 8 13.8C6.4 12.2 5.6 10.2 5.6 8S6.4 3.8 8 2.2Z" stroke="currentColor" stroke-width="1.3"/>',
  heart:
    '<path d="M8 13.2C4.4 10.8 2.4 8.9 2.4 6.6a2.9 2.9 0 0 1 5.6-1 2.9 2.9 0 0 1 5.6 1c0 2.3-2 4.2-5.6 6.6Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/>',
  block:
    '<rect x="2.5" y="2.5" width="11" height="11" rx="1.6" stroke="currentColor" stroke-width="1.3"/><path d="M5.4 6.2h5.2M5.4 9.4h3.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>',
  grid: '<path d="M2.6 4.4h3.2M2.6 8h3.2M2.6 11.6h3.2M8.2 4.4h5.2M8.2 8h5.2M8.2 11.6h5.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>',
} as const

type IconButtonOptions = {
  danger?: boolean
  disabled?: boolean
}

export function iconBtn(
  path: string,
  label: string,
  handler: (e: Event) => void,
  opts: IconButtonOptions = {},
): HTMLButtonElement {
  const button = el(
    'button',
    {
      class: `icon-btn${opts.danger ? ' danger' : ''}`,
      'aria-label': label,
      title: label,
      onclick: handler,
    },
    [icon(path)],
  )
  if (opts.disabled) button.disabled = true
  return button
}
