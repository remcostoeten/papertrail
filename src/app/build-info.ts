import { byId, el, frag } from '@/ui/dom/el'

const REPO = 'https://github.com/remcostoeten/papertrail'

function commitLine(): HTMLElement {
    if (!__APP_COMMIT__) return el('span', { class: 'build-commit', text: 'unversioned build' })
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

export function wireBuildInfo(): void {
    const host = byId('buildInfo')
    host.appendChild(
        frag([
            el('span', { class: 'build-version', text: `Papertrail v${__APP_VERSION__}` }),
            commitLine(),
            el('span', { class: 'build-author' }, [
                document.createTextNode('by '),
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
