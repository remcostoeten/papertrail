# Font notices

The `.woff` files in the parent directory are **modified versions** of the upstream
releases: each has been subsetted to the code points listed in `scripts/build-fonts.mjs`
and rewrapped in a WOFF 1.0 container. No outline, metric, or name was altered otherwise.

All four families are licensed under the SIL Open Font License, Version 1.1, reproduced in
[`OFL-1.1.txt`](./OFL-1.1.txt). Each subsetted face carries its own copyright, license
description, and license URL in its `name` table (ids 0, 13 and 14), so the notice travels
with the file even when it is copied out of this repository.

| Family         | Copyright                                                                             | Upstream                                                                       | License file                                               |
| -------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Source Serif 4 | © 2014–2023 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'.          | [adobe-fonts/source-serif](https://github.com/adobe-fonts/source-serif) 4.005R | [`source-serif-4-LICENSE.md`](./source-serif-4-LICENSE.md) |
| Source Sans 3  | © 2023 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'                | [adobe-fonts/source-sans](https://github.com/adobe-fonts/source-sans) 3.052R   | [`OFL-1.1.txt`](./OFL-1.1.txt)                             |
| Public Sans    | Copyright 2015 The Public Sans Project Authors (https://github.com/uswds/public-sans) | [uswds/public-sans](https://github.com/uswds/public-sans) v2.001               | [`public-sans-LICENSE.md`](./public-sans-LICENSE.md)       |
| Fraunces       | Copyright 2020 The Fraunces Project Authors (github.com/undercasetype/Fraunces)       | [undercasetype/Fraunces](https://github.com/undercasetype/Fraunces) 1.000      | [`OFL-1.1.txt`](./OFL-1.1.txt)                             |

The Source Sans 3 and Fraunces desktop archives ship no separate license file; their
`name` table records name the OFL 1.1 as the license, which is why the shared copy above
is the reference for those two.

## Reserved Font Names

Source Serif 4 and Source Sans 3 are released with the Reserved Font Name "Source". OFL
1.1 §3 bars a Modified Version from using a Reserved Font Name, and subsetting produces a
Modified Version. The faces here keep the upstream family names, which is the widespread
convention for subsetting but is not what a strict reading of §3 allows. Renaming them
resolves it; see the note in [`docs/ARCHITECTURE.md`](../../../../docs/ARCHITECTURE.md).

## Embedding in exported PDFs

Papertrail embeds these faces into the PDFs it exports. The OFL permits this — a document
with an embedded font is not itself subject to the license (OFL FAQ 1.8) — and the embedded
subsets are further reduced to only the glyphs a given document uses.
