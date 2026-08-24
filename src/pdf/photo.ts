export type PdfPhoto = {
    bytes: Uint8Array
    w: number
    h: number
}

function base64ToBytes(base64: string): Uint8Array {
    const binary = atob(base64)
    const out = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
    return out
}

/** Re-encodes whatever the user picked to JPEG, the one image format the writer embeds. */
export function loadPhoto(dataUrl: string | undefined): Promise<PdfPhoto | null> {
    return new Promise(resolve => {
        if (!dataUrl) {
            resolve(null)
            return
        }
        const img = new Image()
        img.onload = () => {
            const canvas = document.createElement('canvas')
            canvas.width = img.naturalWidth || img.width
            canvas.height = img.naturalHeight || img.height
            const ctx = canvas.getContext('2d')
            if (!ctx) {
                resolve(null)
                return
            }
            ctx.fillStyle = '#ffffff'
            ctx.fillRect(0, 0, canvas.width, canvas.height)
            ctx.drawImage(img, 0, 0)
            try {
                const base64 = canvas.toDataURL('image/jpeg', 0.86).split(',')[1] ?? ''
                resolve({ bytes: base64ToBytes(base64), w: canvas.width, h: canvas.height })
            } catch {
                resolve(null)
            }
        }
        img.onerror = () => resolve(null)
        img.src = dataUrl
    })
}

export function fileNameFor(name: string): string {
    const slug = String(name || 'resume')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
    return `${slug || 'resume'}.pdf`
}
