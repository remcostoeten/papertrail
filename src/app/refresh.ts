type Refresher = () => void

function ignore(): void {}

let allRefresher: Refresher = ignore
let previewRefresher: Refresher = ignore
let editorRefresher: Refresher = ignore

/**
 * Breaks the import cycle between the render orchestrator and the leaf modules
 * that need to trigger a re-render from an event handler.
 */
export function setRefreshers(refreshers: {
    all: Refresher
    preview: Refresher
    editor: Refresher
}): void {
    allRefresher = refreshers.all
    previewRefresher = refreshers.preview
    editorRefresher = refreshers.editor
}

export function refreshAll(): void {
    allRefresher()
}

export function refreshPreview(): void {
    previewRefresher()
}

export function refreshEditor(): void {
    editorRefresher()
}
