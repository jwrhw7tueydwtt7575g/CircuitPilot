# CircuitPilot website

[Live website](https://circuitpilot.vercel.app/) · [Product tour](https://circuitpilot.vercel.app/#tour) · [Blink video](https://circuitpilot.vercel.app/#how-it-works) · [Project README](../README.md)

[![CircuitPilot landing page with the illustrated Arduino IDE and an Agent approval dialog](../docs/media/website.png)](https://circuitpilot.vercel.app/)

The implementation paths and commands below refer to the full development workspace.

## How the site works

| File | Purpose |
| --- | --- |
| `index.html` | Semantic sections, native video controls, transcript, FAQ and two download links. |
| `styles.css` | Light and dark palettes, responsive layout and reduced motion. |
| `app.js` | Keyboard tabs, navigation, clipboard feedback, theme choice and video resume. |
| `assets` | Local illustrations, icons, poster and the illustrated Blink walkthrough. |
| `serve.mjs` | Loopback server with HTTP range support for seeking. |
| `verify.mjs` · `browser-check.cjs` | Static assertions and optional Chromium integration checks. |

Run from the CircuitPilot repository root. The static site has no build, package install, remote fonts or runtime dependencies. The model address is text for the extension setup guide. The site never calls it. The theme preference is saved locally. The silent 30-second Blink walkthrough uses a local WebM video and JPEG poster. Its playback position is kept in session storage for this tab and cleared on completion. The native controls and transcript work without JavaScript.

## Restore the public download

Git excludes VSIX files. If the file is missing from a fresh checkout, run this from the repository root. The command checks the downloaded bytes before installing the local copy.

```sh
(
  set -eu
  mkdir -p website/downloads
  file=website/downloads/circuitpilot-0.1.0-alpha.1.vsix
  test ! -e "$file"
  temp=$(mktemp website/downloads/preview.XXXXXX)
  trap 'rm -f "$temp"' EXIT
  curl -fsSL https://circuitpilot.vercel.app/downloads/circuitpilot-0.1.0-alpha.1.vsix -o "$temp"
  echo "9b1271174fc2c312d71bfd10f230dc333fba213b5d5204fe8f679082956e7223  $temp" | sha256sum -c -
  mv "$temp" "$file"
)
```

## Local preview

```sh
node website/serve.mjs
```

Open http://127.0.0.1:4173/ and stop the server with Ctrl+C when finished. The loopback binding keeps the local evaluation archive private.

The Node preview supports byte ranges for seeking and resume. For a basic preview, `python3 -m http.server 4173 -d website --bind 127.0.0.1` also serves the files, but seeking may fail without HTTP range support. Use the Node preview for browser checks.

## Verify

Use Node 24. The first two commands work offline once the VSIX is present. With the server running, the optional third command uses an existing local Playwright installation with matching Chromium. If needed set NODE_PATH to the directory containing the installed playwright package. No Playwright code runs on the page.

```sh
node --check website/app.js
node website/verify.mjs
node website/browser-check.cjs
```

The verifier checks section IDs, links, local assets, network references, unfinished copy, script syntax, download metadata and commands. The browser check compares ten local HTTP responses with disk, exercises video playback and resume, navigation, themes, keyboard tabs, FAQ, clipboard and both downloads, checks reduced motion, console errors and layout widths, and repeats reading and download flows without JavaScript. Screenshots go to `artifacts/website/`. It uses an isolated browser clipboard for the copy checks. These checks do not establish full accessibility compliance or performance scores.

## Change the archive

This site intentionally uses the approved archived maintenance build in `artifacts/panel/previous/circuitpilot.vsix`. The newer root artifact uses the same version with different contents. Never identify the package by version alone.

- Version 0.1.0-alpha.1, 149,867 bytes
- SHA-256 `9b1271174fc2c312d71bfd10f230dc333fba213b5d5204fe8f679082956e7223`

For a replacement, verify the owner-approved source with `stat -c %s` and `sha256sum` before copying it into downloads. Check the copied bytes with cmp. Update both download links, sizes, version, hash, shell snippets, footer, test results and archive-specific claims in index.html. Keep two spaces between the checksum and filename. Update the version in assets/og-image.svg, the expected constants in verify.mjs, the filename in browser-check.cjs and these instructions. Retest the exact archive and repeat the website checks. Remove superseded files from the distribution set.

## Owner-only publication notes

The [Vercel site](https://circuitpilot.vercel.app/) serves the approved evaluation archive. The formal release remains blocked pending license, publisher and wider acceptance decisions. The site uses a manual deploy from a separate staging directory. Keep the staging set limited to `index.html`, `styles.css`, `app.js`, `assets/` and the verified preview download. Never deploy the repository root, test logs or local profiles.

After a deployment, check both download links in a signed-out browser, compare the served digest with the approved original and seek through the video. Confirm a permanent canonical URL with the owner before adding it and a sitemap. Use absolute image URLs for social cards when the domain is finalized.
