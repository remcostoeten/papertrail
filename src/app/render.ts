import { getState } from '@/app/store'
import { renderDrawerState } from '@/ui/drawer/render-drawer-state'
import { renderEditor } from '@/ui/editor/render-editor'
import { renderLibrary } from '@/ui/library/render-library'
import { renderPreview } from '@/ui/preview/render-preview'

export function renderAll(): void {
  const state = getState()
  renderEditor(state)
  renderPreview(state)
  renderDrawerState(state)
  renderLibrary()
}

export function renderPreviewOnly(): void {
  renderPreview(getState())
}

export function renderEditorOnly(): void {
  renderEditor(getState())
}
