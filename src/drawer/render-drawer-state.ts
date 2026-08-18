import { getState, persist } from '@/app'
import { ACCENTS, TEMPLATES } from '@/constants'
import { byId, el } from '@/dom/el'
import { refreshPreview } from '@/refresh'
import type { FontKey, Resume, SizeKey, SpacingKey } from '@/types'

const SEGMENT_IDS = ['fontSeg', 'sizeSeg', 'spaceSeg'] as const

type SettingsKey = 'font' | 'size' | 'spacing'

let customSwatch: HTMLInputElement | null = null

function applySetting(): void {
  refreshPreview()
  renderDrawerState(getState())
  persist()
}

function segmentValues(seg: HTMLElement): string[] {
  return (seg.dataset.values ?? '').split(',')
}

export function renderDrawerState(state: Resume): void {
  const tplGrid = byId('tplGrid')
  const swatchWrap = byId('swatches')
  const template = state.settings.template || 'classic'

  Array.from(tplGrid.children).forEach(child => {
    const button = child as HTMLElement
    button.setAttribute('aria-pressed', String(button.dataset.tpl === template))
  })

  const accentLower = state.settings.accent.toLowerCase()
  Array.from(swatchWrap.children).forEach(child => {
    const button = child as HTMLElement
    button.setAttribute(
      'aria-pressed',
      String((button.dataset.color ?? '').toLowerCase() === accentLower),
    )
  })

  const isPreset = ACCENTS.some(c => c.toLowerCase() === accentLower)
  if (customSwatch) {
    customSwatch.setAttribute('aria-pressed', String(!isPreset))
    if (!isPreset && /^#[0-9a-f]{6}$/i.test(state.settings.accent)) {
      customSwatch.value = state.settings.accent
    }
  }

  SEGMENT_IDS.forEach(segId => {
    const seg = byId(segId)
    const key = seg.dataset.key as SettingsKey | undefined
    if (!key) return
    const values = segmentValues(seg)
    Array.from(seg.children).forEach((child, i) => {
      child.setAttribute('aria-pressed', String(values[i] === state.settings[key]))
    })
  })
}

export function wireDrawerControls(): void {
  const tplGrid = byId('tplGrid')

  TEMPLATES.forEach(tpl => {
    const thumb = el('div', { class: 'tpl-thumb' })
    tpl.thumb.forEach(spec => {
      const isAcc = spec.startsWith('acc ')
      const bar = el('i', { class: isAcc ? 'acc' : '' })
      bar.style.cssText += isAcc ? spec.slice(4) : spec
      thumb.appendChild(bar)
    })

    const button = el(
      'button',
      {
        class: 'tpl-option',
        'aria-pressed': 'false',
        onclick: () => {
          getState().settings.template = tpl.key
          applySetting()
        },
      },
      [thumb, el('span', { text: tpl.label })],
    )
    button.dataset.tpl = tpl.key
    tplGrid.appendChild(button)
  })

  const swatchWrap = byId('swatches')
  ACCENTS.forEach(color => {
    const button = el('button', {
      class: 'swatch',
      'aria-label': `Accent ${color}`,
      'aria-pressed': 'false',
      onclick: () => {
        getState().settings.accent = color
        applySetting()
      },
    })
    button.style.background = color
    button.dataset.color = color
    swatchWrap.appendChild(button)
  })

  customSwatch = el('input', {
    type: 'color',
    class: 'swatch',
    'aria-label': 'Custom accent color',
    'aria-pressed': 'false',
    oninput: (e: Event) => {
      getState().settings.accent = (e.target as HTMLInputElement).value
      applySetting()
    },
  })
  swatchWrap.appendChild(customSwatch)

  SEGMENT_IDS.forEach(segId => {
    const seg = byId(segId)
    const key = seg.dataset.key as SettingsKey | undefined
    if (!key) return
    const values = segmentValues(seg)
    Array.from(seg.children).forEach((child, i) => {
      child.addEventListener('click', () => {
        const value = values[i]
        if (value === undefined) return
        const settings = getState().settings
        if (key === 'font') settings.font = value as FontKey
        else if (key === 'size') settings.size = value as SizeKey
        else settings.spacing = value as SpacingKey
        applySetting()
      })
    })
  })
}
