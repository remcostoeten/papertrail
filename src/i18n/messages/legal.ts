import type { Dictionary, Translation } from './types'

export const en = {
    'legal.privacy.title': 'Privacy — Papertrail',
    'legal.privacy.description':
        'What Papertrail stores, where it lives, and the control you keep over it. Local-first by default: your résumé stays on your device unless you sync or share it.',
    'legal.terms.title': 'Terms — Papertrail',
    'legal.terms.description':
        'The terms for using Papertrail: it is free and open source, your résumé stays yours, and share links are public to anyone holding the URL.',
    'legal.changelog.title': 'Changelog — Papertrail',
    'legal.changelog.description':
        'The Papertrail changelog: a running record of new features, improvements, and fixes.',
    'legal.features.title': 'Features of the Papertrail résumé builder',
    'legal.features.description':
        'Everything Papertrail does: import, on-page editing, six templates, real PDF and Word export, versions and share links.',
    'legal.guide.title': 'What recruiters actually read in a résumé — Papertrail',
    'legal.guide.description':
        'A bad résumé and a good one side by side, with six sourced rules for what recruiters and applicant tracking systems actually read.',
    'legal.optOut.turnOff': 'Turn analytics off',
    'legal.optOut.turnOn': 'Turn analytics back on',
    'legal.optOut.isOff':
        'Analytics is off in this browser, and its stored identifiers were deleted.',
    'legal.optOut.isOn': 'Analytics is on in this browser.'
} as const satisfies Dictionary

export const nl: Translation<typeof en> = {
    'legal.privacy.title': 'Privacy — Papertrail',
    'legal.privacy.description':
        'Wat Papertrail opslaat, waar dat staat en welke controle je erover houdt. Standaard local-first: je cv blijft op je apparaat, tenzij je het synchroniseert of deelt.',
    'legal.terms.title': 'Voorwaarden — Papertrail',
    'legal.terms.description':
        'De voorwaarden voor het gebruik van Papertrail: het is gratis en open source, je cv blijft van jou, en deellinks zijn openbaar voor iedereen die de URL heeft.',
    'legal.changelog.title': 'Wijzigingen — Papertrail',
    'legal.changelog.description':
        'Het wijzigingslogboek van Papertrail: een doorlopend overzicht van nieuwe functies, verbeteringen en oplossingen.',
    'legal.features.title': 'Functies van de Papertrail cv-maker',
    'legal.features.description':
        'Alles wat Papertrail doet: importeren, bewerken op de pagina, zes sjablonen, echte pdf- en Word-export, versies en deellinks.',
    'legal.guide.title': 'Wat recruiters echt lezen in een cv — Papertrail',
    'legal.guide.description':
        'Een slecht en een goed cv naast elkaar, met zes onderbouwde regels voor wat recruiters en sollicitatiesystemen echt lezen.',
    'legal.optOut.turnOff': 'Analytics uitzetten',
    'legal.optOut.turnOn': 'Analytics weer aanzetten',
    'legal.optOut.isOff':
        'Analytics staat uit in deze browser, en de opgeslagen identificatiegegevens zijn verwijderd.',
    'legal.optOut.isOn': 'Analytics staat aan in deze browser.'
}
