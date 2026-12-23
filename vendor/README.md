# Vendored packages

## xlsx-0.20.3.tgz (SheetJS Community Edition, Apache-2.0)

- Source: https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz, downloaded 2026-12-23
- SHA-256: `8dc73fc3b00203e72d176e85b50938627c7b086e607c682e8d3c22c02bb99fe8`

The npm registry stops at xlsx 0.18.5, which has two known vulnerabilities:
GHSA-4r6h-8v6p-xvw6 (fixed in 0.19.3) and GHSA-5pgg-2g8v-p4x9 (fixed in 0.20.2).
SheetJS publishes later versions only on its own site and recommends vendoring them.

`npm audit` and Dependabot may not report new versions of this file, so check
https://docs.sheetjs.com/docs/getting-started/installation/nodejs now and then.

To update: put the new tarball here, run `npm rm xlsx`, then
`npm i file:vendor/xlsx-<version>.tgz`, then `npm run build:worker` and `npm test`.
Delete the old tarball and update this file.
