import type { Dictionary, Translation } from './types'

export const en = {
    'library.template.classic.title': 'Classic',
    'library.template.classic.use': 'Recommended · Most roles',
    'library.template.classic.description':
        'A balanced single-column resume with familiar, dependable hierarchy.',
    'library.template.split.title': 'Sidebar',
    'library.template.split.use': 'Direct sharing',
    'library.template.split.description':
        'A distinctive two-column layout for resumes sent straight to a person.',
    'library.template.ledger.title': 'Modern',
    'library.template.ledger.use': 'Contemporary roles',
    'library.template.ledger.description':
        'An editorial layout with a strong masthead and structured section gutter.',
    'library.template.latex.title': 'Academic',
    'library.template.latex.use': 'Research & education',
    'library.template.latex.description':
        'A scholarly layout for credentials, publications, grants and detailed work.',
    'library.template.compact.title': 'Compact',
    'library.template.compact.use': 'Long work histories',
    'library.template.compact.description':
        'A dense single-column format that fits extensive experience efficiently.',
    'library.template.plain.title': 'Simple',
    'library.template.plain.use': 'Application portals · ATS-friendly',
    'library.template.plain.description':
        'A parser-first layout without a photo, columns, chips or colour dependence.',
    'library.useTemplateNamed': 'Start a new draft with the {name} layout',

    'library.updatedJustNow': 'Updated just now',
    'library.updatedMinutes': 'Updated {count} min ago',
    'library.updatedHours': 'Updated {count} h ago',
    'library.updatedDays': 'Updated {count} d ago',
    'library.updatedOn': 'Updated {date}',

    'library.untitled': 'Untitled',
    'library.draftName': 'Draft name',
    'library.delete': 'Delete',
    'library.confirmDelete': 'Click again to delete',
    'library.sampleChip': 'Example — safe to clear',
    'library.rename': 'Rename',
    'library.duplicate': 'Duplicate',
    'library.backTo': 'Back to {name}',
    'library.open': 'Open {name}',
    'library.openDraft': 'Open this draft',
    'library.editing': 'Editing',
    'library.example': 'Example',
    'library.nextExample': 'Next example',
    'library.count.one': '{count} draft',
    'library.count.other': '{count} drafts',

    'library.automaticCheckpoint': 'Automatic checkpoint',
    'library.restore': 'Restore',
    'library.history': 'History — {name}',
    'library.noCheckpoints':
        'No checkpoints yet. One is saved automatically as you continue editing.',
    'library.recentlyDeleted': 'Recently deleted',
    'library.recentlyDeletedCount': 'Recently deleted ({count})',
    'library.deletedAt': 'Deleted {date}',
    'library.recover': 'Recover',
    'library.trashEmpty': 'Deleted drafts will be recoverable here.',
    'library.checkpointName': 'Checkpoint name',

    'library.fileNotJson': 'That file is not valid JSON.',
    'library.notBackup': 'That file is not a complete Papertrail library backup.',
    'library.confirmReplace': 'Replace this library with the selected backup?',
    'library.backupTooLarge': 'The backup is too large to store in this browser.',
    'library.restored.one': 'Restored {count} draft.',
    'library.restored.other': 'Restored {count} drafts.',
    'library.copied': 'Copied',

    'library.importedCheck': 'Imported. Check these:',
    'library.importedCheckCount': 'Imported. {count} things to check',
    'library.notDraftJson':
        'This JSON is not a Papertrail draft or a JSON Resume document: it needs either "personal" and "sections", or "basics".',
    'library.pasteInvalid':
        'That doesn’t look like valid JSON. Paste the full export, including the braces.',
    'library.reading': 'Reading…',
    'library.docxFailed': 'That Word file could not be read.',
    'library.pdfFailed': 'That PDF could not be read.',

    'library.import.notDocx': 'This file is not a Word document. Export it as .docx and try again.',
    'library.import.noBody': 'This .docx has no document body — it may be an older .doc renamed.',
    'library.import.empty': 'This document appears to be empty.',
    'library.import.malformedXml': 'This Word document could not be read: its XML is malformed.',
    'library.import.encrypted':
        'This PDF is encrypted, so its text cannot be read. Open it in a PDF viewer and re-save or print it to a new PDF, then import that.',
    'library.import.noPages': 'This file has no readable pages — it may not be a PDF.',
    'library.import.noText':
        'No text could be read from this PDF. If it is a scan or an image export, it holds pictures of words rather than words.',
    'library.import.notZip': 'This file is not a zip archive.',
    'library.import.zipDirectoryTruncated':
        'This zip archive is truncated: its directory runs past the end of the file.',
    'library.import.zipDirectoryDamaged':
        'This zip archive is damaged: its directory entries are unreadable.',
    'library.import.zipNameTruncated':
        'This zip archive is truncated: an entry name runs past the end of the file.',
    'library.import.zipNoLocalHeader':
        'This zip archive is damaged: the entry "{name}" has no local header.',
    'library.import.zipEntryTruncated':
        'This zip archive is truncated: the entry "{name}" is incomplete.',
    'library.import.zipCompression':
        'The entry "{name}" uses an unsupported compression method ({method}).',
    'library.import.zipInflate': 'The entry "{name}" could not be decompressed.',
    'library.import.zipOffset':
        'This zip archive is damaged: its directory offset is out of range.',
    'library.import.pageLimit': 'Only the first 20 of {count} pages were read.',
    'library.import.noCmap':
        'Some of this PDF’s fonts carry no character map, so parts of the text could not be recovered.',
    'library.import.noHeadings':
        'No section headings stood out, so the text came in with little structure.',
    'library.import.fromPdf':
        'Imported from a PDF: layout and styling are not recoverable, only the wording.',
    'library.import.noEntries':
        'No entries were recognised in “{title}”, so it came in as plain text.',
    'library.import.leadFolded': 'Text above the first entry in “{title}” was folded into it.',
    'library.import.wideTables':
        '“{title}” held {count} table(s), which came in as their own sections.',
    'library.import.manyColumns': '“{title}” had more than two columns, so it came in as a table.',
    'library.import.noTable': '“{title}” had no table, so it came in as plain text.',
    'library.import.noName': 'No name was found at the top of the document.',
    'library.import.customSection':
        '“{title}” was not recognised, so it came in as a custom section.',
    'library.import.leadProfile': 'Text above the first heading came in as a Profile section.',
    'library.import.noSections':
        'No sections were recognised — the text came in as a single summary.',
    'library.import.profileSkipped': 'A profile with no URL or username was skipped.',
    'library.import.noContacts': 'No contact details were found in "basics".',
    'library.import.referencesDropped': '"references" has no equivalent field and was dropped.',
    'library.import.noJsonSections':
        'No recognised sections were found in the JSON Resume document.',
    'library.import.notObject': 'The input was not a JSON object.',

    'library.share.openedOnce': 'Opened once',
    'library.share.openedTimes': 'Opened {count} times',
    'library.share.notOpened': 'Not opened yet',
    'library.share.lastOpened': '{opened}, last on {date}',
    'library.share.newerEdits': 'draft has newer edits',
    'library.share.labelPlaceholder': 'Label, e.g. Bol.com, 3 Sept',
    'library.share.labelAria': 'Label for this link',
    'library.share.labelSaved': 'Share label saved.',
    'library.share.labelFailed':
        'That label could not be saved. Check your connection and try again.',
    'library.share.linkAria': 'Shareable link',
    'library.share.copyLink': 'Copy link',
    'library.share.making': 'Making a link…',
    'library.share.start': 'Share a link',
    'library.share.created': 'Share link created.',
    'library.share.createFailed':
        'That link could not be made. Check your connection and try again.',
    'library.share.working': 'Working…',
    'library.share.update': 'Update to current version',
    'library.share.staleTip': 'The draft changed since this link was made',
    'library.share.currentTip': 'This link already shows the current version',
    'library.share.updated': 'Shared résumé updated.',
    'library.share.updateFailed':
        'That link could not be updated. Check your connection and try again.',
    'library.share.hideActivity': 'Hide activity',
    'library.share.showActivity': 'Show activity',
    'library.share.confirmOff': 'Really turn off?',
    'library.share.turnOff': 'Turn off',
    'library.share.turnedOff': 'Share link turned off.',

    'library.activity.open': 'Opened',
    'library.activity.download': 'Downloaded the PDF',
    'library.activity.copy': 'Took a copy',
    'library.activity.print': 'Printed',
    'library.activity.opens.one': '{count} open',
    'library.activity.opens.other': '{count} opens',
    'library.activity.downloads.one': '{count} download',
    'library.activity.downloads.other': '{count} downloads',
    'library.activity.copies.one': '{count} copy',
    'library.activity.copies.other': '{count} copies',
    'library.activity.empty': 'Nothing yet — nobody has opened this link.',
    'library.activity.loading': 'Loading…',

    'library.pdf.exportFailed': 'PDF export failed: {message}',
    'library.pdf.previewBlocked': 'The preview tab was blocked — allow pop-ups for this site.',
    'library.pdf.previewFailed': 'PDF preview failed: {message}'
} as const satisfies Dictionary

export const nl: Translation<typeof en> = {
    'library.template.classic.title': 'Klassiek',
    'library.template.classic.use': 'Aanbevolen · De meeste functies',
    'library.template.classic.description':
        'Een evenwichtig cv in één kolom met een vertrouwde, betrouwbare opbouw.',
    'library.template.split.title': 'Zijbalk',
    'library.template.split.use': 'Direct delen',
    'library.template.split.description':
        'Een opvallende indeling in twee kolommen voor cv’s die je rechtstreeks naar iemand stuurt.',
    'library.template.ledger.title': 'Modern',
    'library.template.ledger.use': 'Hedendaagse functies',
    'library.template.ledger.description':
        'Een redactionele indeling met een sterke kop en een gestructureerde sectiemarge.',
    'library.template.latex.title': 'Academisch',
    'library.template.latex.use': 'Onderzoek & onderwijs',
    'library.template.latex.description':
        'Een wetenschappelijke indeling voor diploma’s, publicaties, beurzen en gedetailleerd werk.',
    'library.template.compact.title': 'Compact',
    'library.template.compact.use': 'Lange werkervaring',
    'library.template.compact.description':
        'Een compacte opmaak in één kolom waar veel ervaring efficiënt in past.',
    'library.template.plain.title': 'Eenvoudig',
    'library.template.plain.use': 'Sollicitatieportalen · ATS-vriendelijk',
    'library.template.plain.description':
        'Een indeling die eerst aan parsers denkt: geen foto, kolommen, labels of afhankelijkheid van kleur.',
    'library.useTemplateNamed': 'Begin een nieuw concept met de opmaak {name}',

    'library.updatedJustNow': 'Zojuist bijgewerkt',
    'library.updatedMinutes': '{count} min geleden bijgewerkt',
    'library.updatedHours': '{count} u geleden bijgewerkt',
    'library.updatedDays': '{count} d geleden bijgewerkt',
    'library.updatedOn': 'Bijgewerkt op {date}',

    'library.untitled': 'Naamloos',
    'library.draftName': 'Naam van concept',
    'library.delete': 'Verwijderen',
    'library.confirmDelete': 'Klik nogmaals om te verwijderen',
    'library.sampleChip': 'Voorbeeld — veilig te wissen',
    'library.rename': 'Naam wijzigen',
    'library.duplicate': 'Dupliceren',
    'library.backTo': 'Terug naar {name}',
    'library.open': '{name} openen',
    'library.openDraft': 'Dit concept openen',
    'library.editing': 'Bezig',
    'library.example': 'Voorbeeld',
    'library.nextExample': 'Volgend voorbeeld',
    'library.count.one': '{count} concept',
    'library.count.other': '{count} concepten',

    'library.automaticCheckpoint': 'Automatisch herstelpunt',
    'library.restore': 'Terugzetten',
    'library.history': 'Geschiedenis — {name}',
    'library.noCheckpoints':
        'Nog geen herstelpunten. Terwijl je verder bewerkt, wordt er automatisch een opgeslagen.',
    'library.recentlyDeleted': 'Onlangs verwijderd',
    'library.recentlyDeletedCount': 'Onlangs verwijderd ({count})',
    'library.deletedAt': 'Verwijderd op {date}',
    'library.recover': 'Herstellen',
    'library.trashEmpty': 'Verwijderde concepten kun je hier terughalen.',
    'library.checkpointName': 'Naam van herstelpunt',

    'library.fileNotJson': 'Dat bestand is geen geldige JSON.',
    'library.notBackup': 'Dat bestand is geen volledige back-up van een Papertrail-bibliotheek.',
    'library.confirmReplace': 'Deze bibliotheek vervangen door de gekozen back-up?',
    'library.backupTooLarge': 'De back-up is te groot om in deze browser op te slaan.',
    'library.restored.one': '{count} concept teruggezet.',
    'library.restored.other': '{count} concepten teruggezet.',
    'library.copied': 'Gekopieerd',

    'library.importedCheck': 'Geïmporteerd. Controleer dit:',
    'library.importedCheckCount': 'Geïmporteerd. {count} punten om te controleren',
    'library.notDraftJson':
        'Deze JSON is geen Papertrail-concept of JSON Resume-document: er is "personal" en "sections" nodig, of "basics".',
    'library.pasteInvalid':
        'Dat lijkt geen geldige JSON. Plak de volledige export, inclusief de accolades.',
    'library.reading': 'Lezen…',
    'library.docxFailed': 'Dat Word-bestand kon niet worden gelezen.',
    'library.pdfFailed': 'Die PDF kon niet worden gelezen.',

    'library.import.notDocx':
        'Dit is geen Word-document. Exporteer het als .docx en probeer het opnieuw.',
    'library.import.noBody':
        'Deze .docx heeft geen documentinhoud — misschien is het een hernoemd, ouder .doc-bestand.',
    'library.import.empty': 'Dit document lijkt leeg te zijn.',
    'library.import.malformedXml': 'Dit Word-document kon niet worden gelezen: de XML is ongeldig.',
    'library.import.encrypted':
        'Deze PDF is versleuteld, dus de tekst kan niet worden gelezen. Open hem in een PDF-viewer, sla hem opnieuw op of druk hem af naar een nieuwe PDF en importeer die.',
    'library.import.noPages':
        'Dit bestand heeft geen leesbare pagina’s — misschien is het geen PDF.',
    'library.import.noText':
        'Er kon geen tekst uit deze PDF worden gelezen. Is het een scan of een afbeelding, dan bevat hij plaatjes van woorden in plaats van woorden.',
    'library.import.notZip': 'Dit bestand is geen zip-archief.',
    'library.import.zipDirectoryTruncated':
        'Dit zip-archief is afgekapt: de inhoudsopgave loopt door tot voorbij het einde van het bestand.',
    'library.import.zipDirectoryDamaged':
        'Dit zip-archief is beschadigd: de inhoudsopgave is onleesbaar.',
    'library.import.zipNameTruncated':
        'Dit zip-archief is afgekapt: een bestandsnaam loopt door tot voorbij het einde van het bestand.',
    'library.import.zipNoLocalHeader':
        'Dit zip-archief is beschadigd: het onderdeel "{name}" heeft geen lokale header.',
    'library.import.zipEntryTruncated':
        'Dit zip-archief is afgekapt: het onderdeel "{name}" is onvolledig.',
    'library.import.zipCompression':
        'Het onderdeel "{name}" gebruikt een niet-ondersteunde compressiemethode ({method}).',
    'library.import.zipInflate': 'Het onderdeel "{name}" kon niet worden uitgepakt.',
    'library.import.zipOffset':
        'Dit zip-archief is beschadigd: de positie van de inhoudsopgave is ongeldig.',
    'library.import.pageLimit': 'Alleen de eerste 20 van {count} pagina’s zijn gelezen.',
    'library.import.noCmap':
        'Sommige lettertypen in deze PDF hebben geen tekentabel, dus delen van de tekst konden niet worden teruggehaald.',
    'library.import.noHeadings':
        'Er vielen geen sectiekoppen op, dus de tekst is met weinig structuur binnengekomen.',
    'library.import.fromPdf':
        'Geïmporteerd uit een PDF: opmaak en stijl zijn niet terug te halen, alleen de tekst.',
    'library.import.noEntries':
        'In “{title}” zijn geen items herkend, dus het is als platte tekst binnengekomen.',
    'library.import.leadFolded': 'Tekst boven het eerste item in “{title}” is daarin samengevoegd.',
    'library.import.wideTables':
        '“{title}” bevatte {count} tabel(len), die als eigen secties zijn binnengekomen.',
    'library.import.manyColumns':
        '“{title}” had meer dan twee kolommen, dus het is als tabel binnengekomen.',
    'library.import.noTable':
        '“{title}” had geen tabel, dus het is als platte tekst binnengekomen.',
    'library.import.noName': 'Bovenaan het document is geen naam gevonden.',
    'library.import.customSection':
        '“{title}” is niet herkend, dus het is als eigen sectie binnengekomen.',
    'library.import.leadProfile': 'Tekst boven de eerste kop is als profielsectie binnengekomen.',
    'library.import.noSections':
        'Er zijn geen secties herkend — de tekst is als één samenvatting binnengekomen.',
    'library.import.profileSkipped': 'Een profiel zonder URL of gebruikersnaam is overgeslagen.',
    'library.import.noContacts': 'Er zijn geen contactgegevens gevonden in "basics".',
    'library.import.referencesDropped':
        '"references" heeft geen overeenkomend veld en is weggelaten.',
    'library.import.noJsonSections':
        'Er zijn geen herkende secties gevonden in het JSON Resume-document.',
    'library.import.notObject': 'De invoer was geen JSON-object.',

    'library.share.openedOnce': 'Eén keer geopend',
    'library.share.openedTimes': '{count} keer geopend',
    'library.share.notOpened': 'Nog niet geopend',
    'library.share.lastOpened': '{opened}, laatst op {date}',
    'library.share.newerEdits': 'concept heeft nieuwere wijzigingen',
    'library.share.labelPlaceholder': 'Label, bijv. Bol.com, 3 sept',
    'library.share.labelAria': 'Label voor deze link',
    'library.share.labelSaved': 'Label opgeslagen.',
    'library.share.labelFailed':
        'Dat label kon niet worden opgeslagen. Controleer je verbinding en probeer het opnieuw.',
    'library.share.linkAria': 'Deelbare link',
    'library.share.copyLink': 'Link kopiëren',
    'library.share.making': 'Link maken…',
    'library.share.start': 'Link delen',
    'library.share.created': 'Deellink gemaakt.',
    'library.share.createFailed':
        'Die link kon niet worden gemaakt. Controleer je verbinding en probeer het opnieuw.',
    'library.share.working': 'Bezig…',
    'library.share.update': 'Bijwerken naar huidige versie',
    'library.share.staleTip': 'Het concept is gewijzigd sinds deze link is gemaakt',
    'library.share.currentTip': 'Deze link toont al de huidige versie',
    'library.share.updated': 'Gedeeld cv bijgewerkt.',
    'library.share.updateFailed':
        'Die link kon niet worden bijgewerkt. Controleer je verbinding en probeer het opnieuw.',
    'library.share.hideActivity': 'Activiteit verbergen',
    'library.share.showActivity': 'Activiteit tonen',
    'library.share.confirmOff': 'Echt uitzetten?',
    'library.share.turnOff': 'Uitzetten',
    'library.share.turnedOff': 'Deellink uitgezet.',

    'library.activity.open': 'Geopend',
    'library.activity.download': 'PDF gedownload',
    'library.activity.copy': 'Kopie gemaakt',
    'library.activity.print': 'Afgedrukt',
    'library.activity.opens.one': '{count} keer geopend',
    'library.activity.opens.other': '{count} keer geopend',
    'library.activity.downloads.one': '{count} download',
    'library.activity.downloads.other': '{count} downloads',
    'library.activity.copies.one': '{count} kopie',
    'library.activity.copies.other': '{count} kopieën',
    'library.activity.empty': 'Nog niets — niemand heeft deze link geopend.',
    'library.activity.loading': 'Laden…',

    'library.pdf.exportFailed': 'PDF-export mislukt: {message}',
    'library.pdf.previewBlocked':
        'Het voorbeeldtabblad is geblokkeerd — sta pop-ups toe voor deze site.',
    'library.pdf.previewFailed': 'PDF-voorbeeld mislukt: {message}'
}
