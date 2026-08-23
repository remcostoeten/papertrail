# Résumé output validation

Validated on 23 August 2026 with 17 public résumé documents. Source files stay outside the
repository because several contain public personal information. The manual runner is
`tests/manual-resume-corpus.test.ts`.

## Corpus

| Coverage                       | Documents                                                                                                                              |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| PDF layouts                    | Markdown Resume, ATS Safe Resume, two published CVs, three Europass documents, two ModernCV layouts, and two Hüseyin Kozan CV variants |
| Microsoft Word-compatible DOCX | Markdown Resume and the GARY Word template                                                                                             |
| Google Docs DOCX exports       | Long academic CV, accented Portuguese CV, and sidebar CV with embedded images                                                          |
| LibreOffice DOCX               | Hüseyin Kozan's FODT source saved as DOCX by LibreOffice 26.2                                                                          |
| Stress cases                   | 31-page CV, 17-page sidebar CV, 5.3 MB photo export, tables, links, private-use source glyphs, and Latin Extended characters           |

Public sources:

- [Markdown Resume](https://github.com/sdsawtelle/markdown-resume)
- [ATS Safe Resume](https://github.com/denniyahh/ats_safe_resume)
- [GARY Word template](https://github.com/praneethravuri/gary)
- [Hüseyin Kozan CV](https://github.com/huseyinkozan/cv)
- [Europass legacy example](https://enlargement.ec.europa.eu/system/files/2018-12/cv_eu_en.pdf)
- [Europass template](https://www.eeas.europa.eu/sites/default/files/documents/2025/Europass-cv-en%20template_0.pdf)
- [Europass guidance](https://www.cedefop.europa.eu/files/cv_gd.pdf)
- [Yixi Cai CV](https://raw.githubusercontent.com/Ecstasy-EC/Ecstasy-EC.github.io/main/pdf/CV_YixiCAI.pdf)
- [James Meyer résumé](https://raw.githubusercontent.com/nebulr/nebulr.github.io/master/static/media/JamesMeyerResume.4S32Df3D2d.pdf)
- [Rodolfo Mendoza-Denton Google Docs CV](https://docs.google.com/document/d/1WNqofgvs_uWlzkbt8aXxXoEOcUaOfkcc8ERmNKTEeEg/mobilebasic)
- [Manuel Menezes de Sequeira Google Docs CV](https://docs.google.com/document/d/1s62v_uIkqGegXa_z4BOu3O3iwvGV4QvyHojIfajIlls/mobilebasic)
- [Jan Pool Google Docs CV](https://docs.google.com/document/d/19BZ3x1yypE3QYH85zVMCBlbAt5Exqz3NnpHW5BohkLg/mobilebasic)

## Results

- All 17 documents imported and exported without an exception.
- All 17 exported PDFs and all 11 golden PDFs pass veraPDF 1.30.2's PDF/UA-1 profile with zero failed rules and zero failed checks.
- Poppler identifies every export as tagged and extracts text from every page.
- Ghostscript renders every page of every export without an interpreter error.
- Visual review covered a plain one-page résumé, page 16 of the 31-page CV, accented text and long links, and the sidebar/photo layout. No clipping, overlap, missing photo, or broken accent was found.
- Orca 50.2 with Firefox 152 entered browse mode, exposed PDF headings by level, and announced the accented CV's “WEB PRESENCE” heading as heading level 2.

The first veraPDF run exposed nested artifact markup in underlines and skill chips, plus `.notdef`
glyphs for unsupported private-use characters. The writer now paints those decorations outside
tagged content and displays unsupported characters as `?` while tagged `ActualText` retains the
authored wording for assistive technology.

Complex imports still produce warnings where Papertrail cannot confidently infer a name or map a
source heading to its domain model. That is expected for PDF imports, but the warning volume is a
useful future import-quality corpus; it is not an output-conformance failure.

## Reproducing

Set `RESUME_CORPUS_DIR` to a directory containing the paths listed in the manual test and
`RESUME_OUTPUT_DIR` to an empty output directory, then run:

```sh
RESUME_CORPUS_DIR=/path/to/corpus \
RESUME_OUTPUT_DIR=/path/to/output \
RESUME_PHOTO_PATH=/path/to/large-photo.jpg \
pnpm vitest run tests/manual-resume-corpus.test.ts
```

Validate the resulting PDFs with:

```sh
verapdf --flavour ua1 --format json --recurse /path/to/output
pdftotext -enc UTF-8 -nopgbrk /path/to/output/example.pdf -
gs -q -dNOPAUSE -dBATCH -sDEVICE=nullpage /path/to/output/example.pdf
```

Before making a formal procurement or legal conformance claim, repeat the screen-reader pass with
NVDA and Acrobat on Windows and have the result reviewed by an accessibility specialist.
