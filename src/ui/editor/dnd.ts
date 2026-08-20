import { persist } from '@/app/store'
import { el } from '@/ui/dom/el'
import { IC, icon } from '@/ui/dom/icons'
import { refreshAll } from '@/app/refresh'

type DragState = {
  kind: string
  owner: unknown
  index: number
}

let dragState: DragState | null = null

export function move<T>(arr: T[], from: number, to: number): void {
  if (to < 0 || to >= arr.length) return
  const [item] = arr.splice(from, 1)
  if (item === undefined) return
  arr.splice(to, 0, item)
}

export function clearDropMarks(): void {
  document.querySelectorAll('.drop-before, .drop-after').forEach(node => {
    node.classList.remove('drop-before')
    node.classList.remove('drop-after')
  })
}

export function dragGrip(
  kind: string,
  owner: unknown,
  index: number,
  target: HTMLElement,
): HTMLSpanElement {
  return el(
    'span',
    {
      class: 'drag-grip',
      draggable: 'true',
      'data-tip': 'Drag to reorder',
      'aria-hidden': 'true',
      ondragstart: (e: DragEvent) => {
        dragState = { kind, owner, index }
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', '')
          e.dataTransfer.setDragImage(target, 16, 16)
        }
        target.classList.add('dragging')
      },
      ondragend: () => {
        dragState = null
        target.classList.remove('dragging')
        clearDropMarks()
      },
    },
    [icon(IC.grip)],
  )
}

export function dropTarget<T>(
  node: HTMLElement,
  kind: string,
  owner: unknown,
  index: number,
  list: T[],
): void {
  function accepts(): boolean {
    return dragState !== null && dragState.kind === kind && dragState.owner === owner
  }

  function isAfter(e: DragEvent): boolean {
    const rect = node.getBoundingClientRect()
    return e.clientY > rect.top + rect.height / 2
  }

  node.addEventListener('dragover', e => {
    if (!accepts()) return
    e.preventDefault()
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
    const after = isAfter(e)
    node.classList.toggle('drop-before', !after)
    node.classList.toggle('drop-after', after)
  })

  node.addEventListener('dragleave', () => {
    node.classList.remove('drop-before')
    node.classList.remove('drop-after')
  })

  node.addEventListener('drop', e => {
    if (!dragState || !accepts()) return
    e.preventDefault()
    const from = dragState.index
    let to = index + (isAfter(e) ? 1 : 0)
    if (to > from) to -= 1
    dragState = null
    clearDropMarks()
    if (to !== from) move(list, from, to)
    refreshAll()
    persist()
  })
}
