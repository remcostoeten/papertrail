import { persist } from '@/app/store'
import { QUICK_FIELDS } from '@/core/constants'
import { styleOf } from '@/core/style'
import { el } from '@/ui/dom/el'
import { IC, iconBtn } from '@/ui/dom/icons'
import { refreshPreview } from '@/app/refresh'
import { uid } from '@/shared/uid'
import { t } from '@/i18n/locale'
import { type MessageKey } from '@/i18n/messages'
import type { PhotoPosKey, Resume } from '@/core/types'
import { dragGrip, dropTarget, move } from './dnd'
import { applyAndRefresh, fieldInput, setPhotoFromFile } from './fields'

const PHOTO_POSITIONS: { value: PhotoPosKey; label: MessageKey }[] = [
    { value: 'left', label: 'editor.personal.photoLeft' },
    { value: 'center', label: 'editor.personal.photoCentre' },
    { value: 'right', label: 'editor.personal.photoRight' }
]

export function personalCard(state: Resume): HTMLDivElement {
    const p = state.personal

    function bind(key: 'name' | 'title') {
        return (v: string) => {
            p[key] = v
        }
    }

    const photoInput = el('input', {
        type: 'file',
        accept: 'image/*',
        hidden: '',
        'aria-label': t('editor.personal.choosePhoto'),
        onchange: (e: Event) => {
            const input = e.target as HTMLInputElement
            const file = input.files?.[0]
            input.value = ''
            if (file) setPhotoFromFile(file)
        }
    })

    const photoRow = el('div', { class: 'photo-row' }, [
        photoInput,
        p.photo
            ? el('img', {
                  class: 'photo-thumb',
                  src: p.photo,
                  alt: t('editor.personal.photoPreview')
              })
            : null,
        el('button', {
            class: 'btn small',
            text: t(p.photo ? 'editor.personal.replacePhoto' : 'editor.personal.addPhoto'),
            onclick: () => photoInput.click()
        }),
        p.photo
            ? el('button', {
                  class: 'btn small ghost danger-text',
                  text: t('editor.personal.removePhoto'),
                  onclick: () => {
                      delete p.photo
                      applyAndRefresh()
                  }
              })
            : null
    ])

    const photoPos = state.settings.photoPos ?? 'right'
    const positionSeg = el(
        'div',
        { class: 'seg', role: 'group', 'aria-label': t('editor.personal.photoPosition') },
        PHOTO_POSITIONS.map(choice =>
            el('button', {
                type: 'button',
                text: t(choice.label),
                'aria-pressed': String(choice.value === photoPos),
                onclick: () => {
                    state.settings.photoPos = choice.value
                    applyAndRefresh()
                }
            })
        )
    )

    const body = el('div', { class: 'card-body' }, [
        fieldInput(t('editor.personal.fullName'), p.name, bind('name')),
        fieldInput(t('editor.personal.jobTitle'), p.title, bind('title')),
        el('div', { class: 'field' }, [
            el('label', { text: t('editor.personal.photo') }),
            photoRow,
            p.photo ? positionSeg : null,
            p.photo && styleOf(state.settings.template).layout === 'sidebar'
                ? el('p', { class: 'hint', text: t('editor.personal.photoSidebar') })
                : null
        ]),
        el('div', { class: 'field' }, [el('label', { text: t('editor.personal.contactFields') })])
    ])

    p.contacts.forEach((item, i) => {
        const labelInput = el('input', {
            class: 'row-label',
            'aria-label': t('editor.personal.fieldName'),
            placeholder: t('editor.personal.fieldPlaceholder'),
            oninput: (e: Event) => {
                item.label = (e.target as HTMLInputElement).value
                refreshPreview()
                persist()
            }
        })
        labelInput.value = item.label

        const valueInput = el('input', {
            'aria-label': t('editor.personal.fieldValue', {
                field: item.label || t('editor.personal.fieldPlaceholder')
            }),
            placeholder: t('editor.personal.valuePlaceholder'),
            oninput: (e: Event) => {
                item.value = (e.target as HTMLInputElement).value
                refreshPreview()
                persist()
            }
        })
        valueInput.value = item.value

        const row = el('div', { class: 'contact-row', 'data-motion-id': item.id })
        row.appendChild(labelInput)
        row.appendChild(valueInput)
        row.appendChild(
            el('div', { class: 'row-actions' }, [
                dragGrip('contact', 'personal', i, row),
                iconBtn(
                    IC.up,
                    t('editor.personal.moveFieldUp'),
                    () => {
                        move(p.contacts, i, i - 1)
                        applyAndRefresh()
                    },
                    { disabled: i === 0 }
                ),
                iconBtn(
                    IC.down,
                    t('editor.personal.moveFieldDown'),
                    () => {
                        move(p.contacts, i, i + 1)
                        applyAndRefresh()
                    },
                    { disabled: i === p.contacts.length - 1 }
                ),
                iconBtn(
                    IC.trash,
                    t('editor.personal.deleteField'),
                    () => {
                        p.contacts = p.contacts.filter(x => x.id !== item.id)
                        applyAndRefresh()
                    },
                    { danger: true }
                )
            ])
        )
        dropTarget(row, 'contact', 'personal', i, p.contacts)
        body.appendChild(row)
    })

    const present = new Set(p.contacts.map(c => c.label.trim().toLowerCase()))
    const quickRow = el('div', { class: 'add-section-row' })

    QUICK_FIELDS.forEach(label => {
        if (present.has(label.toLowerCase())) return
        quickRow.appendChild(
            el('button', {
                class: 'btn small',
                text: `+ ${label}`,
                onclick: () => {
                    p.contacts.push({ id: uid(), label, value: '' })
                    applyAndRefresh()
                }
            })
        )
    })

    quickRow.appendChild(
        el('button', {
            class: 'btn small ghost',
            text: t('editor.personal.customField'),
            onclick: () => {
                p.contacts.push({ id: uid(), label: '', value: '' })
                applyAndRefresh()
            }
        })
    )

    body.appendChild(quickRow)
    body.appendChild(
        el('div', {
            class: 'hint',
            text: t('editor.personal.fieldsHint')
        })
    )

    return el('div', { class: 'card', 'data-nav-id': 'personal' }, [
        el('div', { class: 'card-head' }, [
            el('div', { class: 'card-title-static', text: t('editor.personal.title') })
        ]),
        body
    ])
}
