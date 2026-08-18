import { byId } from '@/dom/el'

/** Ports `measureFit` — snapshot.html lines 1291-1309. */
export function measureFit(): void {
  const sheet = byId('sheet')
  const badge = byId('fitBadge')
  const badgeText = byId('fitBadgeText')

  requestAnimationFrame(() => {
    if (!sheet.clientHeight) {
      badge.hidden = true
      return
    }
    const ratio = sheet.scrollHeight / sheet.clientHeight
    if (ratio <= 1.02) {
      badge.setAttribute('data-fit', 'ok')
      badgeText.textContent = 'Fits on one page'
    } else {
      badge.setAttribute('data-fit', 'warn')
      badgeText.textContent = `Runs to ~${Math.ceil(ratio)} pages`
    }
    badge.hidden = false
  })
}
