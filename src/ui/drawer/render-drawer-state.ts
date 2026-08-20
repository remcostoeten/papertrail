import { getState, persist } from '@/app/store'
import { ACCENTS, TEMPLATES } from '@/core/constants'
import { byId, el } from '@/ui/dom/el'
import { refreshPreview } from '@/app/refresh'
import type {
  FontKey,
  MarginKey,
  PageSizeKey,
  Resume,
  Settings,
  SizeKey,
  SpacingKey,
} from '@/core/types'

const SEGMENT_IDS = ['fontSeg', 'sizeSeg', 'spaceSeg', 'pageSeg', 'marginSeg'] as const

type SettingsKey = 'font' | 'size' | 'spacing' | 'pageSize' | 'margin'

let customSwatch: HTMLInputElement | null = null

function applySetting(): void {
  refreshPreview()
  renderDrawerState(getState())
  persist()
}

function segmentValues(seg: HTMLElement): string[] {
  return (seg.dataset.values ?? '').split(',')
}

function assignSetting(settings: Settings, key: SettingsKey, value: string): void {
  if (key === 'font') settings.font = value as FontKey
  else if (key === 'size') settings.size = value as SizeKey
  else if (key === 'spacing') settings.spacing = value as SpacingKey
  else if (key === 'pageSize') settings.pageSize = value as PageSizeKey
  else settings.margin = value as MarginKey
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

  const lang = byId<HTMLInputElement>('langInput')
  if (lang.value !== state.settings.lang) lang.value = state.settings.lang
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
        assignSetting(getState().settings, key, value)
        applySetting()
      })
    })
  })

  byId('langInput').addEventListener('input', e => {
    const value = (e.target as HTMLInputElement).value.trim()
    getState().settings.lang = value || 'en'
    refreshPreview()
    persist()
  })
}
