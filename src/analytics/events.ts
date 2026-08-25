/** The four surfaces that report, one per HTML entry point. */
export type AnalyticsPage = 'landing' | 'editor' | 'share' | 'legal'

/**
 * Every event Papertrail is allowed to send. The union is the whole allowlist — `track()`
 * takes nothing else, so a new event has to be added here first and shows up in review.
 */
export type ProductEvent =
    | 'account.sign-in'
    | 'account.sign-out'
    | 'draft.example'
    | 'draft.new'
    | 'export.docx'
    | 'export.json'
    | 'export.json-resume'
    | 'export.pdf'
    | 'export.pdf-preview'
    | 'import.docx'
    | 'import.json'
    | 'import.paste'
    | 'import.pdf'
    | 'share.copy'
    | 'share.create'
    | 'share.download'
    | 'share.print'
    | 'template.change'
    | 'tour.complete'
    | 'tour.start'
