/** Triggers a browser download of `blob` as a file named `name`. */
export function downloadBlob(name: string, blob: Blob): void {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
}

/** Triggers a browser download of `text` as a file named `name`. */
export function downloadText(name: string, text: string, mime = 'application/json'): void {
    downloadBlob(name, new Blob([text], { type: mime }))
}
