import type { Dictionary, Translation } from './types'

export const en = {
    'legal.privacy.title': 'Privacy | Papertrail',
    'legal.privacy.description':
        'What Papertrail stores, where it lives, and the control you keep over it. Local-first by default: your résumé stays on your device unless you sync or share it.',
    'legal.terms.title': 'Terms | Papertrail',
    'legal.terms.description':
        'The terms for using Papertrail: it is free and open source, your résumé stays yours, and share links are public to anyone holding the URL.',
    'legal.changelog.title': 'Changelog | Papertrail',
    'legal.changelog.description':
        'The Papertrail changelog: a running record of new features, improvements, and fixes.',
    'legal.features.title': 'Résumé builder features: import, templates, PDF | Papertrail',
    'legal.features.description':
        'Everything Papertrail does: import, on-page editing, six templates, real PDF and Word export, versions and share links.',
    'legal.guide.title': 'What recruiters actually read in a résumé | Papertrail',
    'legal.guide.description':
        'A bad résumé and a good one side by side, with six sourced rules for what recruiters and applicant tracking systems actually read.',
    'legal.notFound.title': 'Page not found | Papertrail',
    'legal.notFound.heading': 'This page does not exist',
    'legal.notFound.text':
        'The link may be old or mistyped. Your résumés are not affected: they are saved in the editor.',
    'legal.optOut.turnOff': 'Turn analytics off',
    'legal.optOut.turnOn': 'Turn analytics back on',
    'legal.optOut.isOff':
        'Analytics is off in this browser, and its stored identifiers were deleted.',
    'legal.optOut.isOn': 'Analytics is on in this browser.'
} as const satisfies Dictionary

export const nl: Translation<typeof en> = {
    'legal.privacy.title': 'Privacy | Papertrail',
    'legal.privacy.description':
        'Wat Papertrail opslaat, waar dat staat en wat je er zelf over te zeggen hebt. Je cv blijft op je apparaat, tenzij je het synchroniseert of deelt.',
    'legal.terms.title': 'Voorwaarden | Papertrail',
    'legal.terms.description':
        'De voorwaarden voor het gebruik van Papertrail: het is gratis en open source, je cv blijft van jou, en deellinks zijn openbaar voor iedereen die de URL heeft.',
    'legal.changelog.title': 'Wijzigingen | Papertrail',
    'legal.changelog.description':
        'Het wijzigingslogboek van Papertrail: een doorlopend overzicht van nieuwe functies, verbeteringen en oplossingen.',
    'legal.features.title': 'Functies: cv importeren, sjablonen en pdf-export | Papertrail',
    'legal.features.description':
        'Alles wat Papertrail doet: importeren, bewerken op de pagina, zes sjablonen, echte pdf- en Word-export, versies en deellinks.',
    'legal.guide.title': 'Wat recruiters echt lezen in een cv | Papertrail',
    'legal.guide.description':
        'Een slecht en een goed cv naast elkaar, met zes onderbouwde regels voor wat recruiters en sollicitatiesystemen echt lezen.',
    'legal.notFound.title': 'Pagina niet gevonden | Papertrail',
    'legal.notFound.heading': 'Deze pagina bestaat niet',
    'legal.notFound.text':
        'De link is misschien oud of verkeerd getypt. Met je cv’s is niets aan de hand: die staan in de editor.',
    'legal.optOut.turnOff': 'Statistieken uitzetten',
    'legal.optOut.turnOn': 'Statistieken weer aanzetten',
    'legal.optOut.isOff':
        'De statistieken staan uit in deze browser en de opgeslagen nummers zijn gewist.',
    'legal.optOut.isOn': 'De statistieken staan aan in deze browser.'
}
