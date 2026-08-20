import { getState } from '@/app/store'
import { renderDrawerState } from '@/ui/drawer/render-drawer-state'
import { renderEditor } from '@/ui/editor/render-editor'
import { renderLibrary } from '@/ui/library/render-library'
import { renderPreview } from '@/ui/preview/render-preview'
import { renderTailor } from '@/ui/tailor/render-tailor'
import { renderToolbarState } from '@/ui/toolbar/render-toolbar'

export function renderAll(): void {
  const state = getState()
  renderEditor(state)
  renderPreview(state)
  renderDrawerState(state)
  renderToolbarState(state)
  renderLibrary()
  renderTailor()
}

export function renderPreviewOnly(): void {
  const state = getState()
  renderPreview(state)
  renderToolbarState(state)
}

export function renderEditorOnly(): void {
  renderEditor(getState())
}
