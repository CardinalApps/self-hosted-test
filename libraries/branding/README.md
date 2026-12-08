# @cardinalapps/branding

Generated from a private repo. Do not edit.

This is the compiled distribution of Cardinal's design system. Its source lives in a private
repository, and every file here is produced by a vendoring script that builds a fixed allowlist of
entries from a release tag of that repository. Changes are made upstream and arrive here as a new
vendored release, so an edit made here is overwritten by the next one.

Import a component by its name, and the brand's stylesheets after Tailwind:

```ts
import { Button } from '@cardinalapps/branding/button'
```

```css
@import "tailwindcss";
@import "@cardinalapps/branding/styles.css";
@import "@cardinalapps/branding/tokens.css";
@import "@cardinalapps/branding/fonts.css";
```

`VENDOR.json` records the release, the commit and a hash of every file.

The package is under the Freehold License (`LICENSE`). The fonts in `fonts/` are under the SIL
Open Font License 1.1, and each family's licence is the `OFL.txt` beside its files.
