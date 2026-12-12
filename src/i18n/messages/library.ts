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
    'library.template.classic.description': 'Een rustig cv in één kolom met een vertrouwde opbouw.',
    'library.template.split.title': 'Zijbalk',
    'library.template.split.use': 'Rechtstreeks versturen',
    'library.template.split.description':
        'Een opvallend cv met twee kolommen, voor als je het rechtstreeks naar iemand stuurt.',
    'library.template.ledger.title': 'Modern',
    'library.template.ledger.use': 'Eigentijdse uitstraling',
    'library.template.ledger.description':
        'Een grote kop bovenaan, met de titels van de secties in de kantlijn.',
    'library.template.latex.title': 'Academisch',
    'library.template.latex.use': 'Onderzoek & onderwijs',
    'library.template.latex.description': 'Voor diploma’s, publicaties, beurzen en onderzoek.',
    'library.template.compact.title': 'Compact',
    'library.template.compact.use': 'Lange werkervaring',
    'library.template.compact.description':
        'Eén kolom met weinig witruimte, zodat er veel werkervaring op past.',
    'library.template.plain.title': 'Eenvoudig',
    'library.template.plain.use': 'Sollicitatiesites',
    'library.template.plain.description':
        'Zonder foto, kolommen of kleur, zodat de software van werkgevers je cv makkelijk kan lezen.',
    'library.useTemplateNamed': 'Begin een nieuw concept met het sjabloon {name}',

    'library.updatedJustNow': 'Zojuist bijgewerkt',
    'library.updatedMinutes': '{count} min geleden bijgewerkt',
    'library.updatedHours': '{count} u geleden bijgewerkt',
    'library.updatedDays': '{count} d geleden bijgewerkt',
    'library.updatedOn': 'Bijgewerkt op {date}',

    'library.untitled': 'Naamloos',
    'library.draftName': 'Naam van concept',
    'library.delete': 'Verwijderen',
    'library.confirmDelete': 'Klik nogmaals om te verwijderen',
    'library.sampleChip': 'Voorbeeld, mag je weggooien',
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

    'library.automaticCheckpoint': 'Automatisch bewaard',
    'library.restore': 'Terugzetten',
    'library.history': 'Eerdere versies van {name}',
    'library.noCheckpoints':
        'Nog geen eerdere versies. Terwijl je aan je cv werkt, worden ze hier automatisch bewaard.',
    'library.recentlyDeleted': 'Onlangs verwijderd',
    'library.recentlyDeletedCount': 'Onlangs verwijderd ({count})',
    'library.deletedAt': 'Verwijderd op {date}',
    'library.recover': 'Herstellen',
    'library.trashEmpty': 'Verwijderde concepten kun je hier terughalen.',
    'library.checkpointName': 'Naam van deze versie',

    'library.fileNotJson':
        'Dit bestand kan niet worden gelezen. Kies een .json-bestand dat je uit Papertrail hebt gedownload.',
    'library.notBackup': 'Dit is geen back-up van Papertrail.',
    'library.confirmReplace': 'Al je huidige cv’s vervangen door deze back-up?',
    'library.backupTooLarge': 'De back-up is te groot om in deze browser op te slaan.',
    'library.restored.one': '{count} concept teruggezet.',
    'library.restored.other': '{count} concepten teruggezet.',
    'library.copied': 'Gekopieerd',

    'library.importedCheck': 'Geïmporteerd. Controleer dit:',
    'library.importedCheckCount': 'Geïmporteerd. {count} punten om te controleren',
    'library.notDraftJson':
        'Hier staat geen cv in dat Papertrail kan lezen. Gebruik een bestand uit Papertrail of een JSON Resume-bestand.',
    'library.pasteInvalid':
        'Deze tekst kan niet worden gelezen. Kopieer de volledige tekst, van de eerste { tot en met de laatste }.',
    'library.reading': 'Lezen…',
    'library.docxFailed': 'Dit Word-bestand kon niet worden gelezen.',
    'library.pdfFailed': 'Deze PDF kon niet worden gelezen.',

    'library.import.notDocx':
        'Dit is geen Word-bestand dat we kunnen lezen. Sla het in Word op als .docx en probeer het opnieuw.',
    'library.import.noBody':
        'In dit Word-bestand is geen tekst gevonden. Misschien is het een ouder .doc-bestand. Sla het in Word op als .docx en probeer het opnieuw.',
    'library.import.empty': 'Dit document lijkt leeg te zijn.',
    'library.import.malformedXml': 'Dit Word-bestand is beschadigd en kon niet worden gelezen.',
    'library.import.encrypted':
        'Deze PDF is beveiligd, dus de tekst kan niet worden gelezen. Open de PDF, kies Afdrukken en dan Opslaan als PDF. Importeer daarna dat nieuwe bestand.',
    'library.import.noPages':
        'In dit bestand zijn geen leesbare pagina’s gevonden. Weet je zeker dat het een PDF is?',
    'library.import.noText':
        'In deze PDF is geen tekst gevonden. Waarschijnlijk is het een scan of foto, en die kunnen we niet lezen.',
    'library.import.notZip': 'Dit bestand is beschadigd of geen Word-bestand.',
    'library.import.zipDirectoryTruncated':
        'Dit Word-bestand is niet compleet. Download of kopieer het opnieuw.',
    'library.import.zipDirectoryDamaged':
        'Dit Word-bestand is beschadigd en kan niet worden geopend.',
    'library.import.zipNameTruncated':
        'Dit Word-bestand is niet compleet. Download of kopieer het opnieuw.',
    'library.import.zipNoLocalHeader':
        'Dit Word-bestand is beschadigd en kan niet worden geopend ({name}).',
    'library.import.zipEntryTruncated':
        'Dit Word-bestand is niet compleet ({name}). Download of kopieer het opnieuw.',
    'library.import.zipCompression':
        'Dit Word-bestand kan niet worden gelezen. Sla het in Word opnieuw op als .docx ({name}, {method}).',
    'library.import.zipInflate': 'Een deel van dit Word-bestand kon niet worden gelezen ({name}).',
    'library.import.zipOffset': 'Dit Word-bestand is beschadigd en kan niet worden geopend.',
    'library.import.pageLimit': 'Alleen de eerste 20 van {count} pagina’s zijn gelezen.',
    'library.import.noCmap':
        'Een deel van de tekst in deze PDF was niet te lezen. Controleer of er niets ontbreekt.',
    'library.import.noHeadings':
        'Er zijn geen kopjes gevonden, dus de tekst is nog niet goed ingedeeld.',
    'library.import.fromPdf': 'Alleen de tekst is overgenomen uit je PDF, niet de opmaak.',
    'library.import.noEntries':
        '“{title}” kon niet in losse onderdelen worden verdeeld en staat nu als gewone tekst op je cv.',
    'library.import.leadFolded':
        'In “{title}” is de tekst boven het eerste onderdeel bij dat onderdeel gezet.',
    'library.import.wideTables':
        'Tabellen uit “{title}” staan nu in een eigen sectie (aantal: {count}).',
    'library.import.manyColumns':
        '“{title}” had meer dan twee kolommen en is daarom een tabel geworden.',
    'library.import.noTable':
        'In “{title}” is geen tabel gevonden, dus het staat nu als gewone tekst op je cv.',
    'library.import.noName': 'We konden je naam niet vinden. Vul die zelf nog in.',
    'library.import.customSection': '“{title}” herkenden we niet en is een eigen sectie geworden.',
    'library.import.leadProfile': 'De tekst boven het eerste kopje staat nu in je profiel.',
    'library.import.noSections':
        'Er zijn geen secties herkend. Alle tekst staat nu in één samenvatting.',
    'library.import.profileSkipped':
        'Een online profiel zonder link of gebruikersnaam is overgeslagen.',
    'library.import.noContacts': 'Er zijn geen contactgegevens gevonden. Vul die zelf nog in.',
    'library.import.referencesDropped':
        'Je referenties zijn niet overgenomen. Voeg ze zelf toe als je ze nodig hebt.',
    'library.import.noJsonSections': 'In dit bestand zijn geen secties gevonden die we herkennen.',
    'library.import.notObject': 'Deze tekst of dit bestand kan niet worden gelezen als cv.',

    'library.share.openedOnce': 'Eén keer geopend',
    'library.share.openedTimes': '{count} keer geopend',
    'library.share.notOpened': 'Nog niet geopend',
    'library.share.lastOpened': '{opened}, laatst op {date}',
    'library.share.newerEdits': 'je hebt dit cv daarna nog aangepast',
    'library.share.labelPlaceholder': 'Naam, bijv. Bol.com, 3 sept',
    'library.share.labelAria': 'Naam voor deze link',
    'library.share.labelSaved': 'Naam opgeslagen.',
    'library.share.labelFailed':
        'De naam kon niet worden opgeslagen. Controleer je verbinding en probeer het opnieuw.',
    'library.share.linkAria': 'Deelbare link',
    'library.share.copyLink': 'Link kopiëren',
    'library.share.making': 'Link maken…',
    'library.share.start': 'Link delen',
    'library.share.created': 'Deellink gemaakt.',
    'library.share.createFailed':
        'Die link kon niet worden gemaakt. Controleer je verbinding en probeer het opnieuw.',
    'library.share.working': 'Bezig…',
    'library.share.update': 'Bijwerken naar huidige versie',
    'library.share.staleTip': 'Je hebt je cv aangepast nadat je deze link maakte',
    'library.share.currentTip': 'Deze link toont al de nieuwste versie',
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
    'library.activity.empty': 'Nog niemand heeft deze link geopend.',
    'library.activity.loading': 'Laden…',

    'library.pdf.exportFailed': 'De PDF kon niet worden gemaakt: {message}',
    'library.pdf.previewBlocked':
        'Je browser blokkeerde het nieuwe tabblad. Sta pop-ups toe voor deze site en probeer het opnieuw.',
    'library.pdf.previewFailed': 'De PDF kon niet worden getoond: {message}'
}
