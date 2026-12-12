import { library } from '@/app/store'
import { byId, el } from '@/ui/dom/el'
import { uid } from '@/shared/uid'
import { blankResume, defaultResume } from '@/core/state'
import { TEMPLATES } from '@/core/constants'
import { track } from '@/analytics/track'
import type { Draft, Resume } from '@/core/types'
import { t } from '@/i18n/locale'
import { type MessageKey } from '@/i18n/messages'
import { draftThumbnail, releaseThumbnails } from './thumbnail'
import { closeLibrary, switchDraft } from './library-state'

type TemplateOverview = {
    title: MessageKey
    use: MessageKey
    description: MessageKey
}

const TEMPLATE_OVERVIEWS: Record<string, TemplateOverview> = {
    classic: {
        title: 'library.template.classic.title',
        use: 'library.template.classic.use',
        description: 'library.template.classic.description'
    },
    split: {
        title: 'library.template.split.title',
        use: 'library.template.split.use',
        description: 'library.template.split.description'
    },
    ledger: {
        title: 'library.template.ledger.title',
        use: 'library.template.ledger.use',
        description: 'library.template.ledger.description'
    },
    latex: {
        title: 'library.template.latex.title',
        use: 'library.template.latex.use',
        description: 'library.template.latex.description'
    },
    compact: {
        title: 'library.template.compact.title',
        use: 'library.template.compact.use',
        description: 'library.template.compact.description'
    },
    plain: {
        title: 'library.template.plain.title',
        use: 'library.template.plain.use',
        description: 'library.template.plain.description'
    }
}

function templatePreview(template: (typeof TEMPLATES)[number]): Resume {
    const resume = defaultResume()
    resume.settings.template = template.key
    return resume
}

function createTemplateDraft(template: (typeof TEMPLATES)[number]): void {
    const data = blankResume()
    data.settings.template = template.key
    const created: Draft = {
        id: uid(),
        name: `${template.label} resume`,
        updated: Date.now(),
        data
    }
    library.drafts.push(created)
    closeLibrary()
    switchDraft(created.id)
    track('draft.new', { template: template.key })
}

export function renderTemplateGallery(): void {
    const gallery = byId('templateGallery')
    releaseThumbnails(gallery)
    gallery.replaceChildren(
        ...TEMPLATES.map(template => {
            const overview = TEMPLATE_OVERVIEWS[template.key]
            const title = overview ? t(overview.title) : template.label
            return el(
                'button',
                {
                    class: 'template-card',
                    type: 'button',
                    title: overview ? t(overview.description) : '',
                    'aria-label': t('library.useTemplateNamed', { name: title }),
                    onclick: () => createTemplateDraft(template)
                },
                [
                    draftThumbnail(templatePreview(template)),
                    el('span', { class: 'template-card-body' }, [
                        el('span', { class: 'template-card-title', text: title }),
                        el('span', {
                            class: 'template-card-use',
                            text: overview ? t(overview.use) : ''
                        })
                    ])
                ]
            )
        })
    )
}
