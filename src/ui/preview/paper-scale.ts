let scale = 1

/**
 * @name paperScale
 * @description The factor the sheet is currently drawn at: the width its wrapper offers over
 * the paper width it is laid out at.
 * @example
 * const onScreen = pageHeight * paperScale()
 */
export function paperScale(): number {
    return scale
}

/**
 * @name wirePaperScale
 * @description Keeps the sheet laid out at its real paper size and scales its stack to the
 * width of the surrounding `.sheet-wrap`, so the preview keeps the exported page's line
 * breaks at any stage width. The stack's margins hand the scaled size to the layout around it.
 * @example
 * wirePaperScale(byId('sheet'))
 */
export function wirePaperScale(sheet: HTMLElement): void {
    const stack = sheet.closest<HTMLElement>('.sheet-stack')
    const wrap = stack?.closest<HTMLElement>('.sheet-wrap')
    if (!stack || !wrap || typeof ResizeObserver === 'undefined') return
    const target = stack

    let room = 0
    let width = 0
    let height = 0
    let applied = ''
    let frame = 0

    function apply(): void {
        frame = 0
        if (!room || !width) return
        const next = room / width
        const key = `${next} ${width} ${height}`
        if (key === applied) return
        applied = key
        scale = next
        target.style.setProperty('--sheet-scale', String(next))
        target.style.setProperty('--sheet-w', `${width}px`)
        target.style.setProperty('--sheet-h', `${height}px`)
    }

    const observer = new ResizeObserver(entries => {
        entries.forEach(entry => {
            const box = entry.borderBoxSize[0]
            if (!box) return
            if (entry.target === wrap) {
                room = entry.contentRect.width
            } else {
                width = box.inlineSize
                height = box.blockSize
            }
        })
        // Deferred a frame: the margins resize the wrapper, which inside this callback trips the resize loop guard.
        if (!frame) frame = requestAnimationFrame(apply)
    })
    observer.observe(wrap)
    observer.observe(sheet)
}
