import type { Dictionary, Translation } from './types'

export const en = {
    'common.language': 'Language',
    'common.skipToContent': 'Skip to content',
    'common.home': 'Home',
    'common.homeLabel': 'Papertrail home',
    'common.openApp': 'Open app',
    'common.source': 'Source',
    'common.features': 'Features',
    'common.guide': 'Résumé guide',
    'common.changelog': 'Changelog',
    'common.privacy': 'Privacy',
    'common.terms': 'Terms',
    'common.primaryNav': 'Primary',
    'common.footerNav': 'Footer',
    'common.github': 'Papertrail on GitHub',
    'common.madeBy':
        'made by <a href="https://www.remcostoeten.nl" rel="noopener">Remco Stoeten</a>'
} as const satisfies Dictionary

export const nl: Translation<typeof en> = {
    'common.language': 'Taal',
    'common.skipToContent': 'Naar de inhoud',
    'common.home': 'Home',
    'common.homeLabel': 'Papertrail-startpagina',
    'common.openApp': 'App openen',
    'common.source': 'Broncode',
    'common.features': 'Functies',
    'common.guide': 'Cv-gids',
    'common.changelog': 'Wijzigingen',
    'common.privacy': 'Privacy',
    'common.terms': 'Voorwaarden',
    'common.primaryNav': 'Hoofdnavigatie',
    'common.footerNav': 'Voettekst',
    'common.github': 'Papertrail op GitHub',
    'common.madeBy':
        'gemaakt door <a href="https://www.remcostoeten.nl" rel="noopener">Remco Stoeten</a>'
}
