import type { Resume } from '@/core/types'
import { inSidebar } from '@/shared/columns'
import { drawHeading } from './build-blocks'
import { createBuildContext } from './build-context'
import { contactLines, drawContacts, drawHeader } from './build-header'
import { drawSection } from './build-section'
import { mixWhite } from './color'
import {
    beginContent,
    closeElem,
    discardIfEmpty,
    endContent,
    ensure,
    fillRect,
    openElem
} from './doc'
import type { Column, PdfDoc } from './doc'
import type { FontSet } from './fonts'
import { drawImageCover } from './graphics'
import type { PdfPhoto } from './photo'

export function buildPdfDoc(state: Resume, photo: PdfPhoto | null, fonts: FontSet): PdfDoc {
    const ctx = createBuildContext(state, fonts)
    const { doc, geo, st, em, sp, accentHex, paints } = ctx
    const p = state.personal
    const contacts = contactLines(p)
    const displayName = p.name || 'Your Name'
    const headerCol = drawHeader(ctx, state, photo, contacts, displayName)

    const visible = state.sections.filter(sec => sec.visible)

    if (st.headerRule !== 'none') {
        headerCol.y -= em * st.headerRuleGap * (st.headerRuleSpaced ? sp : 1)
        fillRect(
            doc.page(headerCol.page).ops,
            headerCol.x,
            headerCol.y,
            geo.contentW,
            st.headerRuleWeight,
            paints[st.headerRule]
        )
    }

    if (st.layout === 'sidebar') {
        const top = headerCol.y - em * st.sectionGap * sp
        const sideW = geo.contentW * 0.31
        const padX = em
        const padY = em * 1.1
        const side: Column = {
            x: geo.ml + padX,
            w: sideW - padX * 2,
            y: top - padY,
            page: headerCol.page
        }
        const sideStartPage = side.page
        const sideStartY = top
        let first = true

        const aside = openElem(doc, 'Sect', { title: 'Sidebar' })
        if (photo) {
            const size = em * 6
            ensure(doc, side, size + em * 1.2)
            const figure = openElem(doc, 'Figure', { alt: `Photograph of ${displayName}` })
            beginContent(doc, figure, side.page)
            drawImageCover(
                doc.page(side.page),
                photo,
                side.x + (side.w - size) / 2,
                side.y - size,
                size,
                size,
                true
            )
            endContent(doc)
            closeElem(doc)
            side.y -= size + em * 1.2
        }
        if (contacts.length) {
            drawHeading(ctx, side, 'Contact', false, 'H2')
            drawContacts(ctx, side, contacts, true)
            first = false
        }
        visible.filter(inSidebar).forEach(sec => {
            drawSection(ctx, side, sec, { first, plainHeading: true })
            first = false
        })
        closeElem(doc)
        discardIfEmpty(doc, aside)

        for (let pi = sideStartPage; pi <= side.page; pi++) {
            const boxTop = pi === sideStartPage ? sideStartY : geo.topY + padY
            const boxBottom = pi === side.page ? side.y - padY : geo.mb - padY
            fillRect(
                doc.page(pi).bg,
                geo.ml,
                boxBottom,
                sideW,
                boxTop - boxBottom,
                mixWhite(accentHex, 0.06)
            )
        }

        const main: Column = {
            x: geo.ml + sideW + em * 2.2,
            w: geo.contentW - sideW - em * 2.2,
            y: top,
            page: headerCol.page
        }
        let firstMain = true
        visible
            .filter(sec => !inSidebar(sec))
            .forEach(sec => {
                drawSection(ctx, main, sec, { first: firstMain })
                firstMain = false
            })
    } else {
        visible.forEach(sec => drawSection(ctx, headerCol, sec, {}))
    }

    endContent(doc)
    return doc
}
