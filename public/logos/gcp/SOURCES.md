# GCP icon sources

Written 2026-12-14 from the npm package simple-icons@16.40.0 (CC0-1.0, github.com/simple-icons/simple-icons),
which is already a dependency of the Stack grid. Each file is the package's own 24x24 path with the fill set
to a literal colour, as the AWS files carry theirs. The marks remain Google's trademarks and are used only to
name the Google Cloud services used in the work (kb/skills.md, Cloud and infrastructure).

Colour rule (DESIGN.md: brand colour only inside a mark, where it holds 2:1 on that theme's page ground, else
the --fg role): every brand colour below holds 2:1 on both grounds except Cloud Storage's AECBFA on the light
page (1.59:1). Cloud Storage therefore ships a light file in the light --fg (161B21) and a Dark file in the
brand colour.

| File | Mark | Brand hex | kb/skills.md row |
|---|---|---|---|
| GoogleCloud.svg | Google Cloud (group logo, both themes) | 4285F4 | |
| GoogleBigQuery.svg | Google BigQuery | 669DF6 | BigQuery |
| GoogleCloudStorage.svg | Google Cloud Storage, light theme | 161B21 (--fg light) | Google Cloud Storage |
| GoogleCloudStorageDark.svg | Google Cloud Storage, dark theme | AECBFA | Google Cloud Storage |
| GoogleAnalytics.svg | Google Analytics | E37400 | Google Analytics |
| GoogleSearchConsole.svg | Google Search Console | 458CF5 | Google Search Console |

Checked: plain SVG, no script, event handlers or foreignObject.
