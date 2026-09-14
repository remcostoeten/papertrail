import { t } from '@/i18n/locale'
import { byId, el, frag } from './el'

const REPO = 'https://github.com/remcostoeten/papertrail'

function commitLine(): HTMLElement {
    if (!__APP_COMMIT__)
        return el('span', {
            class: 'build-commit',
            'data-i18n': 'app.unversionedBuild',
            text: t('app.unversionedBuild')
        })
    const link = el('a', {
        class: 'build-commit',
        href: `${REPO}/commit/${__APP_COMMIT__}`,
        target: '_blank',
        rel: 'noreferrer',
        title: __APP_COMMIT_SUBJECT__ || __APP_COMMIT__,
        text: __APP_COMMIT__
    })
    if (!__APP_COMMIT_DATE__) return link
    return el('span', { class: 'build-commit-row' }, [
        link,
        el('span', { class: 'build-date', text: __APP_COMMIT_DATE__ })
    ])
}

/** The one-line form for the app bar: version and deployed commit, no author. */
export function buildStamp(): DocumentFragment {
    return frag([el('span', { class: 'build-version', text: `v${__APP_VERSION__}` }), commitLine()])
}

/** Fills the element with the given id with the version, deployed commit and author. */
export function wireBuildInfo(hostId: string): void {
    byId(hostId).appendChild(
        frag([
            el('span', { class: 'build-version', text: `Papertrail v${__APP_VERSION__}` }),
            commitLine(),
            el('span', { class: 'build-author' }, [
                el('span', { 'data-i18n': 'app.buildBy', text: t('app.buildBy') }),
                el('a', {
                    href: 'https://github.com/remcostoeten',
                    target: '_blank',
                    rel: 'noreferrer',
                    text: 'Remco Stoeten'
                })
            ])
        ])
    )
}
