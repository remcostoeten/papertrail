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
        'This is the real page at real size, updating as you type. Double-click any value to edit it in place, then select text to add bold, italic, underline or a link. The page badge warns you when the content spills over.',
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

    'tour.start.label': 'Get started',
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
        'Schrijf links en zie rechts meteen je cv zoals het wordt. Je concepten, geschiedenis en vacaturegegevens blijven in deze browser, tenzij je ze zelf synchroniseert of deelt. Neem even een minuut, dan laat ik je alles zien.',
    'tour.nav.title': 'Je secties',
    'tour.nav.body':
        'Elk onderdeel van je cv staat hier. Klik erop om erheen te springen, sleep om de volgorde te veranderen en voeg toe wat je nodig hebt: vaardigheden, projecten, talen of een tabel met wat dan ook.',
    'tour.editor.title': 'Hier schrijf je',
    'tour.editor.body':
        'Gewone velden, geen opmaak om mee te worstelen. Alles wat je typt wordt meteen in deze browser bewaard, dus er is geen opslaanknop om te vergeten.',
    'tour.preview.title': 'Bewerk de echte pagina',
    'tour.preview.body':
        'Dit is de echte pagina op ware grootte, die meebeweegt terwijl je typt. Dubbelklik op een waarde om die ter plekke te bewerken en selecteer tekst voor vet, cursief, onderstrepen of een link. Het paginalabel waarschuwt je als de inhoud niet meer past.',
    'tour.customize.title': 'Maak het van jou',
    'tour.customize.body':
        'Kies uit zes doelgerichte templates, waaronder een ATS-vriendelijke Simple-layout voor sollicitatieportalen, en stem daarna accentkleur, lettertype, dichtheid, paginaformaat en marges af. Elke wijziging zet de pagina opnieuw.',
    'tour.drafts.title': 'Begin waar je nu bent',
    'tour.drafts.body':
        'Maak een leeg concept of kies een starttemplate. Je kunt ook een bestaande PDF, Word-bestand, Papertrail-back-up of JSON Resume importeren en per vacature een eigen versie bijhouden.',
    'tour.recovery.title': 'Een spoor terug naar elk concept',
    'tour.recovery.body':
        'Papertrail bewaart doorlopend checkpoints. Open Geschiedenis & herstel om een checkpoint een naam te geven, een eerdere versie terug te zetten, een verwijderd concept te herstellen of een back-up van je hele bibliotheek te downloaden.',
    'tour.pdf.title': 'Neem het mee',
    'tour.pdf.body':
        'PDF downloaden maakt een echt getagd document met selecteerbare tekst en precies de lettertypen die je ziet. Je kunt ook exporteren naar Word en JSON, of vanuit Concepten een alleen-lezen link publiceren.',
    'tour.done.title': 'Dat was het',
    'tour.done.body':
        'Druk op elk moment op <kbd>?</kbd> voor de sneltoetsen, en start de rondleiding vanuit dat paneel opnieuw wanneer je wilt. Ga iets moois schrijven.',

    'tour.label': 'Rondleiding',
    'tour.step': 'Stap {number}: {title}',
    'tour.count': '{number} van {total}',
    'tour.skip': 'Overslaan',
    'tour.back': 'Terug',
    'tour.next': 'Volgende',
    'tour.finish': 'Aan de slag',

    'tour.start.label': 'Aan de slag',
    'tour.start.title': 'Hoe wil je beginnen?',
    'tour.start.body': 'Geen account nodig. Je concept wordt in deze browser bewaard.',
    'tour.start.import': 'Een cv importeren',
    'tour.start.importHint': 'PDF of Word',
    'tour.start.example': 'Een voorbeeld openen',
    'tour.start.exampleHint': 'Bewerk een ingevuld concept',
    'tour.start.blank': 'Leeg beginnen',
    'tour.start.blankHint': 'Een lege pagina',
    'tour.start.showAround': 'Laat me rondkijken',
    'tour.start.skip': 'Overslaan'
}
