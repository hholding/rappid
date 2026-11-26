# Publishing rappid 1.0.0 in the Figma Community – click list

Do these steps yourself in Figma Desktop. Nothing here is automated.

## Before you start

1. Open items in `src/config.js` are done or consciously left open:
   - `WEBSITE_URL` points to the deployed website (see `site/DEPLOY.md`)
   - `SOURCE_URL` points to the public repository (AGPL-3.0 requires offering the source)
   - `COMMUNITY_URL` can only be filled after publishing (step 15)
2. ECI profiles: **decided** – only eciCMYK_v2 (FOGRA59) is built in; PSO Coated v3, PSO Uncoated v3 and ISO Coated v2 are no longer bundled because of Figma’s 15 MB size limit and are loaded from a file. The publisher accepts the risk for eciCMYK_v2; a request for written permission has been sent to ECI. The Licenses page names only source and terms and claims no permission.
3. Build: `npm install`, `npm run profiles`, `npm test`, `npm run build`. The plugin is in `dist/rappid/`.

## Get a plugin ID from Figma

4. Figma Desktop → main menu → **Plugins → Development → New plugin…**
5. Choose **Figma design**, any name, then **Save as** into an empty folder. Open the generated `manifest.json` and copy the `"id"` value.
6. Enter it in `src/config.js` as `PLUGIN_ID`, run `npm run build` again. Delete the generated sample folder.
7. **Plugins → Development → Import plugin from manifest…** → `dist/rappid/manifest.json` (remove older development versions of the plugin first).
8. Run it once in a test file: open it, accept the notice, export a frame with **CMYK Europe (FOGRA59)**, check the PDF.

## Publish

9. **Plugins → Development → Manage plugins in development** → at rappid click **⋯ → Publish**.
10. Fill in from `publishing/LISTING.md`: name, tagline, description, tags, support contact (haas_de@poke.com).
11. Images from `publishing/images/`: icon `icon-128.png`, cover `cover-1920x960.png` (or `cover-1920x1080.png` if the dialog accepts it), carousel `gallery-1-export.png` … `gallery-5-colors.png`.
12. Data security: answer with `publishing/DATA-SECURITY.md`. Network access is “none”, as in the manifest.
13. Publish as **Haas Holding UG (haftungsbeschränkt)** or your personal profile, as you prefer; price: **free**.
14. Submit for review. Figma reviews new plugins before they appear (usually a few working days).

## After approval

15. Copy the Community URL into `src/config.js` as `COMMUNITY_URL`, then `npm run site` and redeploy the website.
16. Tag the release in the repository (`v1.0.0`) so the published version and its source match.
17. For later versions: raise `version` in `package.json`, `npm run build`, then **⋯ → Publish new version** with a short changelog.
