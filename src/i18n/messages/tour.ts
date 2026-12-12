import type { Dictionary, Translation } from './types'

export const en = {
    'tour.welcome.title': 'Welcome to Papertrail',
    'tour.welcome.body':
        'Write on the left and see the finished resume on the right. Your drafts, history and job details stay in this browser unless you choose to sync or share them. Take a minute and I’ll show you around.',
    'tour.nav.title': 'Your sections',
    'tour.nav.body':
        'Every part of the resume lives here. Click one to jump to it, drag to reorder, and add the ones you need — skills, projects, languages, a table of anything.',
    'tour.editor.title': 'Write here',
    'tour.editor.body':
        'Plain fields, no formatting to fight. Everything you type is saved to this browser as you go — there is no save button to forget.',
    'tour.preview.title': 'Edit the finished page',
    'tour.preview.body':
        'This is the real page at real size, updating as you type. Click any value to edit it in place, then select text to add bold, italic, underline or a link. The page badge warns you when the content spills over.',
    'tour.customize.title': 'Make it yours',
    'tour.customize.body':
        'Choose from six purpose-led templates, including an ATS-friendly Simple layout for application portals, then tune the accent, typeface, density, page size and margins. Every change re-typesets the page.',
    'tour.drafts.title': 'Start from wherever you are',
    'tour.drafts.body':
        'Create a blank draft or choose a starting template. You can also bring in an existing PDF, Word file, Papertrail backup or JSON Resume, then keep a separate version for every job.',
    'tour.recovery.title': 'A trail back to every draft',
    'tour.recovery.body':
        'Papertrail saves ongoing checkpoints. Open History & recovery to name a checkpoint, restore an earlier version, recover a deleted draft, or download a backup of the whole library.',
    'tour.pdf.title': 'Take it with you',
    'tour.pdf.body':
        'Download PDF writes a real tagged document with selectable text and the exact fonts you see. You can also export Word and JSON formats or publish a read-only link from Drafts.',
    'tour.done.title': 'That’s the whole thing',
    'tour.done.body':
        'Press <kbd>?</kbd> at any time for the shortcuts, and start the tour again from that panel whenever you like. Go and write something good.',

    'tour.label': 'Product tour',
    'tour.step': 'Step {number}: {title}',
    'tour.count': '{number} of {total}',
    'tour.skip': 'Skip',
    'tour.back': 'Back',
    'tour.next': 'Next',
    'tour.finish': 'Start writing',

    'tour.start.title': 'How do you want to start?',
    'tour.start.body': 'No account needed. Your draft is saved in this browser.',
    'tour.start.import': 'Import a résumé',
    'tour.start.importHint': 'PDF or Word',
    'tour.start.example': 'Open an example',
    'tour.start.exampleHint': 'Edit a filled-in draft',
    'tour.start.blank': 'Start blank',
    'tour.start.blankHint': 'An empty page',
    'tour.start.showAround': 'Show me around',
    'tour.start.skip': 'Skip'
} as const satisfies Dictionary

export const nl: Translation<typeof en> = {
    'tour.welcome.title': 'Welkom bij Papertrail',
    'tour.welcome.body':
        'Links vul je je gegevens in, rechts zie je meteen hoe je cv eruitziet. Alles blijft in deze browser, tenzij je het zelf synchroniseert of deelt. In een minuutje laat ik je zien hoe het werkt.',
    'tour.nav.title': 'Je secties',
    'tour.nav.body':
        'Hier staan alle secties van je cv. Klik op een sectie om erheen te gaan, of sleep om de volgorde te veranderen. Je kunt ook secties toevoegen, zoals vaardigheden, projecten, talen of een tabel.',
    'tour.editor.title': 'Hier schrijf je',
    'tour.editor.body':
        'Vul de velden in, de opmaak gaat vanzelf. Alles wat je typt wordt meteen in deze browser bewaard, dus je hoeft niet op te slaan.',
    'tour.preview.title': 'Pas je cv hier direct aan',
    'tour.preview.body':
        'Zo ziet je cv er straks echt uit. Klik op een tekst om die meteen aan te passen. Selecteer tekst om die vet, cursief of onderstreept te maken, of om een link toe te voegen. Bovenaan zie je hoeveel pagina’s je cv telt.',
    'tour.customize.title': 'Maak het van jou',
    'tour.customize.body':
        'Kies uit zes sjablonen. Upload je je cv op een sollicitatiesite, dan is Eenvoudig de beste keuze. Daarna kies je zelf de kleur, het lettertype, de witruimte, het paginaformaat en de marges. Je ziet elke aanpassing meteen.',
    'tour.drafts.title': 'Al een cv? Begin daarmee',
    'tour.drafts.body':
        'Importeer je cv als PDF of Word-bestand, kies een sjabloon of begin leeg. Je kunt voor elke vacature een eigen versie bewaren.',
    'tour.recovery.title': 'Je raakt niets kwijt',
    'tour.recovery.body':
        'Papertrail bewaart automatisch eerdere versies van je cv. Onder Eerdere versies & herstel zet je een oude versie terug, haal je een verwijderd concept terug of download je een back-up van al je cv’s.',
    'tour.pdf.title': 'Download of deel je cv',
    'tour.pdf.body':
        'De PDF ziet er precies zo uit als het voorbeeld. Je kunt je cv ook als Word-bestand downloaden, of via Concepten een link delen. Wie de link heeft, kan je cv bekijken maar niet aanpassen.',
    'tour.done.title': 'Dat was het',
    'tour.done.body':
        'Druk op <kbd>?</kbd> om alle sneltoetsen te zien. Daar kun je deze rondleiding ook opnieuw starten. Succes met je cv!',

    'tour.label': 'Rondleiding',
    'tour.step': 'Stap {number}: {title}',
    'tour.count': '{number} van {total}',
    'tour.skip': 'Overslaan',
    'tour.back': 'Terug',
    'tour.next': 'Volgende',
    'tour.finish': 'Aan de slag',

    'tour.start.title': 'Hoe wil je beginnen?',
    'tour.start.body': 'Geen account nodig. Je concept wordt in deze browser bewaard.',
    'tour.start.import': 'Een cv importeren',
    'tour.start.importHint': 'PDF of Word',
    'tour.start.example': 'Een voorbeeld openen',
    'tour.start.exampleHint': 'Een ingevuld cv dat je kunt aanpassen',
    'tour.start.blank': 'Leeg beginnen',
    'tour.start.blankHint': 'Een lege pagina',
    'tour.start.showAround': 'Geef me een rondleiding',
    'tour.start.skip': 'Overslaan'
}
