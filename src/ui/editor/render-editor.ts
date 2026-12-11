import { getState, replaceState } from '@/app/store'
import { byId, el } from '@/ui/dom/el'
import { defaultResume } from '@/core/state'
import { t } from '@/i18n/locale'
import { type Resume } from '@/core/types'
import { applyAndRefresh } from './fields'
import { renderNav } from './render-nav'
import { personalCard } from './personal-card'
import { addSectionCard, sectionCard } from './section-card'

let confirmingReset = false

export function renderEditor(state: Resume): void {
    const editor = byId('editor')
    editor.innerHTML = ''
    renderNav(state)
    editor.appendChild(personalCard(state))
    state.sections.forEach((section, i) => {
        editor.appendChild(sectionCard(state, section, i))
    })
    editor.appendChild(addSectionCard(state))
    editor.appendChild(
        el('div', { class: 'danger-zone' }, [
            el('button', {
                class: 'btn ghost danger-text',
                text: t(confirmingReset ? 'editor.resetConfirm' : 'editor.reset'),
                onclick: () => {
                    if (!confirmingReset) {
                        confirmingReset = true
                        renderEditor(getState())
                        setTimeout(() => {
                            confirmingReset = false
                            renderEditor(getState())
                        }, 4000)
                        return
                    }
                    confirmingReset = false
                    replaceState(defaultResume())
                    applyAndRefresh()
                }
            })
        ])
    )
}
