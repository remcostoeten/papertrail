import { getState, persist, replaceState } from '@/app'
import { ENTRY_LABELS, QUICK_FIELDS } from '@/constants'
import { byId, el } from '@/dom/el'
import { IC, iconBtn } from '@/dom/icons'
import { refreshAll, refreshPreview } from '@/refresh'
import { defaultResume } from '@/state'
import { uid } from '@/shared/uid'
import type {
  DetailEntry,
  DetailSection,
  EntryLabels,
  EntrySection,
  LanguageEntry,
  LanguagesSection,
  Resume,
  Section,
  Uid,
} from '@/types'
import { dragGrip, dropTarget, move } from './dnd'
import { fieldInput, richField, setPhotoFromFile } from './fields'

const collapsed: Record<string, boolean> = {}
let confirmingReset = false

function applyAndRefresh(): void {
  refreshAll()
  persist()
}

function personalCard(state: Resume): HTMLDivElement {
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
    'aria-label': 'Choose photo',
    onchange: (e: Event) => {
      const input = e.target as HTMLInputElement
      const file = input.files?.[0]
      input.value = ''
      if (file) setPhotoFromFile(file)
    },
  })

  const photoRow = el('div', { class: 'photo-row' }, [
    photoInput,
    p.photo ? el('img', { class: 'photo-thumb', src: p.photo, alt: 'Photo preview' }) : null,
    el('button', {
      class: 'btn small',
      text: p.photo ? 'Replace photo' : 'Add photo',
      onclick: () => photoInput.click(),
    }),
    p.photo
      ? el('button', {
          class: 'btn small ghost danger-text',
          text: 'Remove',
          onclick: () => {
            delete p.photo
            applyAndRefresh()
          },
        })
      : null,
  ])

  const body = el('div', { class: 'card-body' }, [
    fieldInput('Full name', p.name, bind('name')),
    fieldInput('Job title', p.title, bind('title')),
    el('div', { class: 'field' }, [el('label', { text: 'Photo' }), photoRow]),
    el('div', { class: 'field' }, [el('label', { text: 'Contact & detail fields' })]),
  ])

  p.contacts.forEach((item, i) => {
    const labelInput = el('input', {
      class: 'row-label',
      'aria-label': 'Field name',
      placeholder: 'Field',
      oninput: (e: Event) => {
        item.label = (e.target as HTMLInputElement).value
        refreshPreview()
        persist()
      },
    })
    labelInput.value = item.label

    const valueInput = el('input', {
      'aria-label': `${item.label || 'Field'} value`,
      placeholder: 'Value',
      oninput: (e: Event) => {
        item.value = (e.target as HTMLInputElement).value
        refreshPreview()
        persist()
      },
    })
    valueInput.value = item.value

    const row = el('div', { class: 'contact-row' })
    row.appendChild(labelInput)
    row.appendChild(valueInput)
    row.appendChild(
      el('div', { class: 'row-actions' }, [
        dragGrip('contact', 'personal', i, row),
        iconBtn(
          IC.up,
          'Move field up',
          () => {
            move(p.contacts, i, i - 1)
            applyAndRefresh()
          },
          { disabled: i === 0 },
        ),
        iconBtn(
          IC.down,
          'Move field down',
          () => {
            move(p.contacts, i, i + 1)
            applyAndRefresh()
          },
          { disabled: i === p.contacts.length - 1 },
        ),
        iconBtn(
          IC.trash,
          'Delete field',
          () => {
            p.contacts = p.contacts.filter(x => x.id !== item.id)
            applyAndRefresh()
          },
          { danger: true },
        ),
      ]),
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
        },
      }),
    )
  })

  quickRow.appendChild(
    el('button', {
      class: 'btn small ghost',
      text: '+ Custom field',
      onclick: () => {
        p.contacts.push({ id: uid(), label: '', value: '' })
        applyAndRefresh()
      },
    }),
  )

  body.appendChild(quickRow)
  body.appendChild(
    el('div', {
      class: 'hint',
      text: 'Delete any field you don’t need; re-add it anytime from the buttons above. Fields appear on the resume in this order.',
    }),
  )

  return el('div', { class: 'card' }, [
    el('div', { class: 'card-head' }, [
      el('div', { class: 'card-title-static', text: 'Personal details' }),
    ]),
    body,
  ])
}

function entryToolbar<T extends { id: Uid }>(
  section: EntrySection,
  entries: T[],
  entry: T,
  index: number,
  entryNode: HTMLElement,
): HTMLDivElement {
  return el('div', { class: 'entry-toolbar' }, [
    dragGrip('entry', section.id, index, entryNode),
    iconBtn(
      IC.up,
      'Move entry up',
      () => {
        move(entries, index, index - 1)
        applyAndRefresh()
      },
      { disabled: index === 0 },
    ),
    iconBtn(
      IC.down,
      'Move entry down',
      () => {
        move(entries, index, index + 1)
        applyAndRefresh()
      },
      { disabled: index === entries.length - 1 },
    ),
    iconBtn(
      IC.trash,
      'Delete entry',
      () => {
        const at = entries.findIndex(x => x.id === entry.id)
        if (at !== -1) entries.splice(at, 1)
        applyAndRefresh()
      },
      { danger: true },
    ),
  ])
}

function entryEditor(
  section: DetailSection,
  entry: DetailEntry,
  index: number,
  labels: EntryLabels,
): HTMLDivElement {
  function bind(key: keyof Omit<DetailEntry, 'id' | 'hidden'>) {
    return (v: string) => {
      entry[key] = v
    }
  }

  const node = el('div', { class: 'entry' })
  dropTarget(node, 'entry', section.id, index, section.entries)

  const children = [
    entryToolbar(section, section.entries, entry, index, node),
    fieldInput(labels.role, entry.role, bind('role')),
    el('div', { class: 'field-row' }, [
      fieldInput(labels.org, entry.org, bind('org')),
      fieldInput('Location', entry.loc, bind('loc'), { placeholder: 'City (optional)' }),
    ]),
    el('div', { class: 'field-row' }, [
      fieldInput('Start', entry.start, bind('start'), { placeholder: 'e.g. 2021' }),
      fieldInput('End', entry.end, bind('end'), { placeholder: 'e.g. Present' }),
    ]),
    richField('Description', entry.desc, bind('desc'), {
      hint: 'Use the toolbar for bold, italic, and bullet points.',
    }),
  ]
  children.forEach(child => node.appendChild(child))
  return node
}

function languageEditor(
  section: LanguagesSection,
  entry: LanguageEntry,
  index: number,
): HTMLDivElement {
  const node = el('div', { class: 'entry' })
  dropTarget(node, 'entry', section.id, index, section.entries)

  const children = [
    entryToolbar(section, section.entries, entry, index, node),
    el('div', { class: 'field-row' }, [
      fieldInput('Language', entry.lang, v => {
        entry.lang = v
      }),
      fieldInput(
        'Level',
        entry.level,
        v => {
          entry.level = v
        },
        { placeholder: 'e.g. Fluent, B2' },
      ),
    ]),
  ]
  children.forEach(child => node.appendChild(child))
  return node
}

function sectionCard(state: Resume, section: Section, index: number): HTMLDivElement {
  const isCollapsed = !!collapsed[section.id]
  const card = el('div', {
    class: `card${section.visible ? '' : ' hidden-section'}${isCollapsed ? ' collapsed' : ''}`,
  })

  const titleInput = el('input', {
    class: 'card-title-input',
    'aria-label': 'Section title',
    oninput: (e: Event) => {
      section.title = (e.target as HTMLInputElement).value
      refreshPreview()
      persist()
    },
  })
  titleInput.value = section.title

  dropTarget(card, 'section', 'sections', index, state.sections)

  card.appendChild(
    el('div', { class: 'card-head' }, [
      dragGrip('section', 'sections', index, card),
      iconBtn(IC.chev, isCollapsed ? 'Expand section' : 'Collapse section', () => {
        collapsed[section.id] = !isCollapsed
        renderEditor(getState())
      }),
      titleInput,
      iconBtn(
        IC.up,
        'Move section up',
        () => {
          move(state.sections, index, index - 1)
          applyAndRefresh()
        },
        { disabled: index === 0 },
      ),
      iconBtn(
        IC.down,
        'Move section down',
        () => {
          move(state.sections, index, index + 1)
          applyAndRefresh()
        },
        { disabled: index === state.sections.length - 1 },
      ),
      iconBtn(
        section.visible ? IC.eye : IC.eyeOff,
        section.visible ? 'Hide from resume' : 'Show on resume',
        () => {
          section.visible = !section.visible
          applyAndRefresh()
        },
      ),
      iconBtn(
        IC.trash,
        'Delete section',
        () => {
          state.sections = state.sections.filter(s => s.id !== section.id)
          applyAndRefresh()
        },
        { danger: true },
      ),
    ]),
  )

  const body = el('div', { class: 'card-body' })

  if (section.type === 'summary') {
    body.appendChild(
      richField('Text', section.text, v => {
        section.text = v
      }),
    )
  } else if (section.type === 'skills' || section.type === 'interests') {
    body.appendChild(
      fieldInput(
        section.type === 'skills' ? 'Skills' : 'Items',
        section.skills,
        v => {
          section.skills = v
        },
        { textarea: true, hint: 'Separate items with commas.' },
      ),
    )
  } else if (section.type === 'languages') {
    section.entries.forEach((entry, ei) => {
      body.appendChild(languageEditor(section, entry, ei))
    })
    body.appendChild(
      el('button', {
        class: 'add-entry',
        text: '+ Add language',
        onclick: () => {
          section.entries.push({ id: uid(), lang: '', level: '' })
          applyAndRefresh()
        },
      }),
    )
  } else {
    const labels = ENTRY_LABELS[section.type]
    section.entries.forEach((entry, ei) => {
      body.appendChild(entryEditor(section, entry, ei, labels))
    })
    body.appendChild(
      el('button', {
        class: 'add-entry',
        text: '+ Add entry',
        onclick: () => {
          section.entries.push({
            id: uid(),
            role: '',
            org: '',
            loc: '',
            start: '',
            end: '',
            desc: '',
          })
          applyAndRefresh()
        },
      }),
    )
  }

  card.appendChild(body)
  return card
}

function addSectionCard(state: Resume): HTMLDivElement {
  function addBtn(label: string, factory: () => Section): HTMLButtonElement {
    return el('button', {
      class: 'btn',
      text: `+ ${label}`,
      onclick: () => {
        state.sections.push(factory())
        applyAndRefresh()
      },
    })
  }

  return el('div', { class: 'card' }, [
    el('div', { class: 'card-head' }, [
      el('div', { class: 'card-title-static', text: 'Add a section' }),
    ]),
    el('div', { class: 'card-body' }, [
      el('div', { class: 'add-section-row' }, [
        addBtn('Experience', () => ({
          id: uid(),
          type: 'experience',
          title: 'Experience',
          visible: true,
          entries: [],
        })),
        addBtn('Education', () => ({
          id: uid(),
          type: 'education',
          title: 'Education',
          visible: true,
          entries: [],
        })),
        addBtn('Skills', () => ({
          id: uid(),
          type: 'skills',
          title: 'Skills',
          visible: true,
          skills: '',
        })),
        addBtn('Languages', () => ({
          id: uid(),
          type: 'languages',
          title: 'Languages',
          visible: true,
          entries: [],
        })),
        addBtn('Certifications', () => ({
          id: uid(),
          type: 'custom',
          title: 'Certifications',
          visible: true,
          entries: [],
        })),
        addBtn('Projects', () => ({
          id: uid(),
          type: 'custom',
          title: 'Projects',
          visible: true,
          entries: [],
        })),
        addBtn('Interests', () => ({
          id: uid(),
          type: 'interests',
          title: 'Interests',
          visible: true,
          skills: '',
        })),
        addBtn('References', () => ({
          id: uid(),
          type: 'custom',
          title: 'References',
          visible: true,
          entries: [],
        })),
        addBtn('Text block', () => ({
          id: uid(),
          type: 'summary',
          title: 'About',
          visible: true,
          text: '',
        })),
        addBtn('Custom list', () => ({
          id: uid(),
          type: 'custom',
          title: 'New section',
          visible: true,
          entries: [],
        })),
      ]),
    ]),
  ])
}

export function renderEditor(state: Resume): void {
  const editor = byId('editor')
  editor.innerHTML = ''
  editor.appendChild(personalCard(state))
  state.sections.forEach((section, i) => {
    editor.appendChild(sectionCard(state, section, i))
  })
  editor.appendChild(addSectionCard(state))
  editor.appendChild(
    el('div', { class: 'danger-zone' }, [
      el('button', {
        class: 'btn ghost danger-text',
        text: confirmingReset ? 'Really erase this draft?' : 'Reset this draft',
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
        },
      }),
    ]),
  )
}
