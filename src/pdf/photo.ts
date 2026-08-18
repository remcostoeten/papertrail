export type PdfPhoto = {
  bytes: string
  w: number
  h: number
}

/** Ports `loadPhoto` — snapshot.html lines 2371-2388. Re-encodes to JPEG for embedding. */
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
        resolve({ bytes: atob(base64), w: canvas.width, h: canvas.height })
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
