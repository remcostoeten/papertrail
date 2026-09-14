import { persist } from '@/app/store'
import { byId, el } from '@/ui/dom/el'
import { IC, icon, iconBtn, type IconName } from '@/ui/dom/icons'
import { refreshAll } from '@/app/refresh'
import { t } from '@/i18n/locale'
import { hasEntries } from '@/core/types'
import { isSubhead } from '@/core/table'
import type { Resume, Section, SectionType } from '@/core/types'
import { dragSource, dropTarget } from './dnd'
import { wireDirectionalHover } from './hover-direction'
import { allCollapsed, setAllCollapsed, setCollapsed } from './collapse'

const SECTION_ICONS: Record<SectionType, IconName> = {
    summary: 'text',
    experience: 'work',
    education: 'cap',
    skills: 'spark',
    matrix: 'grid',
    languages: 'globe',
    interests: 'heart',
    custom: 'block'
}

/** Small right-aligned counter that tells the author how full a section is. */
function sectionCount(section: Section): string {
    if (hasEntries(section)) return String(section.entries.length)
    if (section.type === 'matrix') {
        return String(section.rows.filter(row => !isSubhead(row)).length)
    }
    if (section.type === 'skills' || section.type === 'interests') {
        const items = section.skills.split(',').filter(part => part.trim() !== '')
        return String(items.length)
    }
    return section.text.replace(/<[^>]*>/g, '').trim() === '' ? '' : '•'
}

function scrollToCard(navId: string): void {
    const card = document.querySelector<HTMLElement>(`[data-nav-id="${navId}"]`)
    if (!card) return
    setCollapsed(navId, false)
    card.classList.remove('collapsed')
    card.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setActive(navId)
    const focusable = card.querySelector<HTMLElement>('input, textarea, [contenteditable]')
    if (focusable) focusable.focus({ preventScroll: true })
}

function navRow(
    navId: string,
    label: string,
    iconName: IconName,
    opts: { count?: string; muted?: boolean } = {}
): HTMLDivElement {
    const link = el(
        'button',
        {
            class: 'nav-link',
            type: 'button',
            onclick: () => scrollToCard(navId)
        },
        [
            el('span', { class: 'nav-icon' }, [icon(IC[iconName], iconName)]),
            el('span', { class: 'nav-label', text: label, title: label, 'data-tip-off': '' }),
            opts.count ? el('span', { class: 'nav-count', text: opts.count }) : null
        ]
    )
    return el('div', { class: `nav-item${opts.muted ? ' is-muted' : ''}`, 'data-nav-for': navId }, [
        link
    ])
}

function sectionRow(state: Resume, section: Section, index: number): HTMLDivElement {
    const row = navRow(
        section.id,
        section.title || t('editor.nav.untitled'),
        SECTION_ICONS[section.type],
        {
            count: sectionCount(section),
            muted: !section.visible
        }
    )

    dragSource(row, 'section', 'sections', index, row)
    row.appendChild(
        iconBtn(
            section.visible ? IC.eye : IC.eyeOff,
            t(section.visible ? 'editor.nav.hide' : 'editor.nav.show', { title: section.title }),
            () => {
                section.visible = !section.visible
                refreshAll()
                persist()
            },
            { name: section.visible ? 'eye' : 'eyeOff' }
        )
    )
    dropTarget(row, 'section', 'sections', index, state.sections)
    return row
}

export function renderNav(state: Resume): void {
    const nav = byId('sectionNav')
    nav.innerHTML = ''

    const ids = state.sections.map(section => section.id)
    const everyCollapsed = allCollapsed(ids)

    nav.appendChild(
        el('div', { class: 'nav-head' }, [
            el('span', { text: t('editor.nav.sections') }),
            el('button', {
                class: 'nav-toggle',
                type: 'button',
                text: t(everyCollapsed ? 'editor.nav.expandAll' : 'editor.nav.collapseAll'),
                onclick: () => {
                    setAllCollapsed(ids, !everyCollapsed)
                    refreshAll()
                }
            })
        ])
    )

    const list = el('div', { class: 'nav-list' }, [
        navRow('personal', t('editor.personal.title'), 'user'),
        ...state.sections.map((section, i) => sectionRow(state, section, i))
    ])
    nav.appendChild(list)

    nav.appendChild(
        el('div', { class: 'nav-foot' }, [
            el(
                'button',
                {
                    class: 'nav-add',
                    type: 'button',
                    'data-nav-for': 'add-section',
                    onclick: () => scrollToCard('add-section')
                },
                [icon(IC.plus, 'plus'), el('span', { text: t('editor.add.title') })]
            )
        ])
    )

    setActive(currentActive ?? 'personal')
}

let currentActive: string | null = null

function setActive(navId: string): void {
    currentActive = navId
    document.querySelectorAll<HTMLElement>('[data-nav-for]').forEach(node => {
        const on = node.dataset.navFor === navId
        node.classList.toggle('active', on)
        const link = node.querySelector('.nav-link') ?? node
        link.setAttribute('aria-current', on ? 'true' : 'false')
    })
}

/** Picks the card whose top edge sits closest above the reading line. */
function syncActiveFromScroll(): void {
    const editor = byId('editor')
    const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-nav-id]'))
    if (cards.length === 0) return

    const line = editor.getBoundingClientRect().top + 72
    let found = cards[0]

    cards.forEach(card => {
        if (card.getBoundingClientRect().top <= line) found = card
    })

    const atBottom = editor.scrollTop + editor.clientHeight >= editor.scrollHeight - 4
    const last = cards[cards.length - 1]
    const target = atBottom && last ? last : found
    const navId = target?.dataset.navId
    if (navId && navId !== currentActive) setActive(navId)
}

export function wireSectionNav(): void {
    let queued = false

    function onScroll(): void {
        if (queued) return
        queued = true
        requestAnimationFrame(() => {
            queued = false
            syncActiveFromScroll()
        })
    }

    byId('editor').addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    wireDirectionalHover(byId('sectionNav'))
}
