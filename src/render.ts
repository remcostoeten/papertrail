import { getState } from '@/app'
import { renderDrawerState } from '@/drawer/render-drawer-state'
import { renderEditor } from '@/editor/render-editor'
import { renderLibrary } from '@/library/render-library'
import { renderPreview } from '@/preview/render-preview'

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
