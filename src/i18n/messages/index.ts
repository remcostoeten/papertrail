import * as app from './app'
import * as common from './common'
import * as editor from './editor'
import * as landing from './landing'
import * as legal from './legal'
import * as library from './library'
import * as share from './share'
import * as tour from './tour'

const en = {
    ...common.en,
    ...app.en,
    ...editor.en,
    ...tour.en,
    ...library.en,
    ...landing.en,
    ...share.en,
    ...legal.en
}

export type MessageKey = keyof typeof en

export const MESSAGES: Record<'en' | 'nl', Record<MessageKey, string>> = {
    en,
    nl: {
        ...common.nl,
        ...app.nl,
        ...editor.nl,
        ...tour.nl,
        ...library.nl,
        ...landing.nl,
        ...share.nl,
        ...legal.nl
    }
}

/** Narrows a key read from markup, which the type checker cannot see. */
export function isMessageKey(key: string): key is MessageKey {
    return Object.hasOwn(en, key)
}
