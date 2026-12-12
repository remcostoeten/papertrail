import type { Dictionary, Translation } from './types'

export const en = {
    'share.pageTitle': 'Shared resume — Papertrail',
    'share.documentTitle': '{name} · Papertrail',
    'share.resume': 'Resume',
    'share.fileName': 'resume',
    'share.loading': 'Loading…',
    'share.missingToken': 'This link is missing its token.',
    'share.notFound': 'This link has been turned off, or it never existed.',
    'share.loadFailed': 'Could not load this resume.',
    'share.exportFailed': 'PDF export failed: {message}',
    'share.sharedOn': 'Shared {date}',
    'share.openCopy': 'Open a copy in Papertrail',
    'share.downloadPdf': 'Download PDF',
    'share.generating': 'Generating…',
    'share.downloaded': 'Downloaded',
    'share.failed': 'Failed',
    'share.viewingControls': 'Viewing controls',
    'share.contactDetails': 'Contact details',
    'share.zoomOut': 'Zoom out (-)',
    'share.zoomIn': 'Zoom in (+)',
    'share.previousPage': 'Previous page (k)',
    'share.nextPage': 'Next page (j)',
    'share.print': 'Print (p)',
    'share.pageOf': 'Page {current} of {pages}'
} as const satisfies Dictionary

export const nl: Translation<typeof en> = {
    'share.pageTitle': 'Gedeeld cv — Papertrail',
    'share.documentTitle': '{name} · Papertrail',
    'share.resume': 'Cv',
    'share.fileName': 'cv',
    'share.loading': 'Laden…',
    'share.missingToken':
        'Deze link is niet compleet. Kopieer de hele link en probeer het opnieuw.',
    'share.notFound': 'Deze link is uitgezet of bestaat niet.',
    'share.loadFailed': 'Dit cv kon niet worden geladen.',
    'share.exportFailed': 'De pdf kon niet worden gemaakt: {message}',
    'share.sharedOn': 'Gedeeld op {date}',
    'share.openCopy': 'Open een kopie in Papertrail',
    'share.downloadPdf': 'Download pdf',
    'share.generating': 'Bezig…',
    'share.downloaded': 'Gedownload',
    'share.failed': 'Mislukt',
    'share.viewingControls': 'Weergave-instellingen',
    'share.contactDetails': 'Contactgegevens',
    'share.zoomOut': 'Uitzoomen (-)',
    'share.zoomIn': 'Inzoomen (+)',
    'share.previousPage': 'Vorige pagina (k)',
    'share.nextPage': 'Volgende pagina (j)',
    'share.print': 'Afdrukken (p)',
    'share.pageOf': 'Pagina {current} van {pages}'
}
