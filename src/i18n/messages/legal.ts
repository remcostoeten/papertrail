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
    'legal.optOut.turnOff': 'Analytics uitzetten',
    'legal.optOut.turnOn': 'Analytics weer aanzetten',
    'legal.optOut.isOff':
        'Analytics staat uit in deze browser, en de opgeslagen identificatiegegevens zijn verwijderd.',
    'legal.optOut.isOn': 'Analytics staat aan in deze browser.'
}
