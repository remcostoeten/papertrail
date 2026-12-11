import { getState } from '@/app/store'
import { t } from '@/i18n/locale'
import { type MessageKey } from '@/i18n/messages'
import { el } from '@/ui/dom/el'
import { IC, icon, type IconName } from '@/ui/dom/icons'
import { tip } from '@/ui/dom/tooltip'
import {
    buildSlider,
    mountSwatches,
    mountTemplateGrid,
    settingLabel,
    wireSegment,
    wireSlider
} from '@/ui/drawer/render-drawer-state'
import { SEGMENTS, buildSegment } from '@/ui/dom/segment'
import type { Resume } from '@/core/types'
import type { SettingsKey } from '@/ui/dom/segment'
import type { SliderKey } from '@/ui/drawer/render-drawer-state'

type ToolKey = 'template' | 'accent' | SettingsKey

type Tool = {
    key: ToolKey
    labelKey: MessageKey
    icon: IconName
    build: () => HTMLElement
    wire?: (panel: HTMLElement) => void
}

const TOOLBAR_ID = 'stageTools'

function segmentTool(key: SettingsKey, glyph: IconName, slider?: SliderKey): Tool {
    return {
        key,
        labelKey: SEGMENTS[key].labelKey,
        icon: glyph,
        build: () =>
            slider ? el('div', {}, [buildSegment(key), buildSlider(slider)]) : buildSegment(key),
        wire: panel => {
            const seg = panel.querySelector<HTMLElement>('.seg')
            if (seg) wireSegment(seg)
            const row = panel.querySelector<HTMLElement>('.range-row')
            if (row) wireSlider(row)
        }
    }
}

const TOOLS: Tool[] = [
    {
        key: 'template',
        labelKey: 'app.template',
        icon: 'template',
        build: () => {
            const grid = el('div', { class: 'tpl-grid' })
            mountTemplateGrid(grid)
            return grid
        }
    },
    {
        key: 'accent',
        labelKey: 'app.accentColor',
        icon: 'palette',
        build: () => {
            const wrap = el('div', { class: 'swatches' })
            mountSwatches(wrap)
            return wrap
        }
    },
    segmentTool('font', 'type'),
    segmentTool('size', 'textSize'),
    segmentTool('spacing', 'density', 'spacing'),
    segmentTool('margin', 'margins', 'margin'),
    segmentTool('pageSize', 'page')
]

let toolbar: HTMLElement | null = null
let toolbarPositionObserver: ResizeObserver | null = null

function alignToolbarToSheet(): void {
    const anchor = document.getElementById(TOOLBAR_ID)
    const stage = anchor?.closest<HTMLElement>('.stage-inner')
    const sheetStack = document.querySelector<HTMLElement>('.sheet-stack')
    if (!anchor || !stage || !sheetStack) return

    const top = sheetStack.getBoundingClientRect().top - stage.getBoundingClientRect().top
    anchor.style.setProperty('--rail-top', `${top}px`)
}

function observeToolbarPosition(): void {
    toolbarPositionObserver?.disconnect()
    const sheetMeta = document.querySelector<HTMLElement>('.sheet-meta')
    if (!sheetMeta) return

    toolbarPositionObserver = new ResizeObserver(() => alignToolbarToSheet())
    toolbarPositionObserver.observe(sheetMeta)
    window.addEventListener('resize', alignToolbarToSheet, { passive: true })
    alignToolbarToSheet()
}

function items(): HTMLElement[] {
    return toolbar ? Array.from(toolbar.querySelectorAll<HTMLElement>('.tool')) : []
}

function closeTools(except?: HTMLElement): void {
    items().forEach(item => {
        if (item === except) return
        item.classList.remove('open')
        item.querySelector('button.tool-btn')?.setAttribute('aria-expanded', 'false')
    })
}

/** Closes any open toolbar popover. Returns whether one was open. */
export function closeToolbar(): boolean {
    const wasOpen = items().some(item => item.classList.contains('open'))
    closeTools()
    return wasOpen
}

function toggleTool(item: HTMLElement): void {
    const open = item.classList.contains('open')
    closeTools(item)
    item.classList.toggle('open', !open)
    item.querySelector('button.tool-btn')?.setAttribute('aria-expanded', String(!open))
    if (!open) {
        const first = item.querySelector<HTMLElement>(
            '.tool-pop [aria-pressed="true"], .tool-pop button'
        )
        first?.focus()
    }
}

function toolLabel(key: MessageKey): HTMLElement {
    return el('span', { class: 'tool-label', 'aria-hidden': 'true' }, [
        el('span', { 'data-i18n': key, text: t(key) })
    ])
}

function buildTool(tool: Tool, index: number, total: number): HTMLElement {
    const panel = el('div', { class: 'tool-pop-body' }, [tool.build()])
    const pop = el(
        'div',
        {
            class: 'tool-pop',
            role: 'dialog',
            'aria-label': t(tool.labelKey),
            'data-i18n-attr': `aria-label:${tool.labelKey}`,
            id: `tool-pop-${tool.key}`
        },
        [
            el('div', {
                class: 'tool-pop-title',
                'data-i18n': tool.labelKey,
                text: t(tool.labelKey)
            }),
            panel
        ]
    )
    const button = el(
        'button',
        {
            type: 'button',
            class: 'tool-btn',
            'aria-haspopup': 'dialog',
            'aria-expanded': 'false',
            'aria-controls': pop.id
        },
        [icon(IC[tool.icon], tool.icon), toolLabel(tool.labelKey)]
    )
    button.style.setProperty('--i', String(index))
    if (tool.key === 'accent')
        button.appendChild(el('span', { class: 'tool-dot', 'aria-hidden': 'true' }))

    const item = el('div', { class: `tool${index >= total - 3 ? ' tool-up' : ''}` }, [button, pop])
    item.dataset.tool = tool.key
    button.addEventListener('click', () => toggleTool(item))
    tool.wire?.(panel)
    return item
}

/** Refreshes each tool's tooltip and the accent dot from the current settings. */
export function renderToolbarState(state: Resume): void {
    if (!toolbar) return
    items().forEach(item => {
        const key = item.dataset.tool as ToolKey | undefined
        if (!key) return
        const button = item.querySelector<HTMLElement>('button.tool-btn')
        if (!button) return
        const tool = TOOLS.find(candidate => candidate.key === key)
        const label = `${tool ? t(tool.labelKey) : key}: ${settingLabel(state.settings, key)}`
        button.setAttribute('aria-label', label)
        tip(button, label)
        if (key === 'accent') {
            const dot = button.querySelector<HTMLElement>('.tool-dot')
            if (dot) dot.style.background = state.settings.accent
        }
    })
}

function syncRailFade(): void {
    const anchor = toolbar?.parentElement
    if (!toolbar || !anchor) return
    const { scrollLeft, scrollWidth, clientWidth } = toolbar
    anchor.toggleAttribute('data-fade-start', scrollLeft > 1)
    anchor.toggleAttribute('data-fade-end', scrollLeft + clientWidth < scrollWidth - 1)
}

export function wireToolbar(): void {
    const anchor = document.getElementById(TOOLBAR_ID)
    if (!anchor) return
    toolbar = el('div', { class: 'tools-rail' })
    anchor.appendChild(toolbar)
    observeToolbarPosition()

    TOOLS.forEach((tool, i) => toolbar?.appendChild(buildTool(tool, i, TOOLS.length)))

    const more = el(
        'button',
        {
            type: 'button',
            class: 'tool-btn tool-more',
            'data-tip': t('app.allAppearanceSettingsTip'),
            'aria-label': t('app.allAppearanceSettings'),
            'data-i18n-attr':
                'data-tip:app.allAppearanceSettingsTip; aria-label:app.allAppearanceSettings',
            onclick: () => {
                closeTools()
                document.getElementById('customizeBtn')?.click()
            }
        },
        [icon(IC.sliders, 'sliders'), toolLabel('app.allSettings')]
    )
    more.style.setProperty('--i', String(TOOLS.length))
    toolbar.appendChild(el('div', { class: 'tool tool-spacer' }, [more]))

    toolbar.addEventListener('scroll', syncRailFade, { passive: true })
    new ResizeObserver(syncRailFade).observe(toolbar)

    document.addEventListener('click', e => {
        const target = e.target as Node | null
        if (!target || !toolbar) return
        if (!toolbar.contains(target)) closeTools()
    })
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || !toolbar) return
        const openItem = items().find(item => item.classList.contains('open'))
        if (!openItem) return
        closeTools()
        openItem.querySelector<HTMLElement>('button.tool-btn')?.focus()
    })

    renderToolbarState(getState())
}
