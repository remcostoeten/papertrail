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
