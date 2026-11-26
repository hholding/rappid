# Deploying the {{NAME}} website on Vercel

The folder `site/` is the complete, static website (HTML, CSS, a font, images). It has no build step and no dependencies. It is generated from `site-src/` with `npm run site`; edit the sources there, not the files in `site/`.

## First deployment

1. In Vercel: **Add New… → Project**, import the repository.
2. **Root Directory:** `site`
3. **Framework Preset:** Other
4. **Build Command:** leave empty (override it with an empty value if Vercel suggests one)
5. **Output Directory:** `.` (the root directory itself)
6. **Install Command:** leave empty
7. Deploy. `site/vercel.json` is picked up automatically: clean URLs (`/quick-start` instead of `/quick-start.html`), security headers, a strict Content Security Policy (no scripts at all).

Alternative without Git (this is how the site is deployed now: Vercel project `rappid-print`, team scope `lucas-projects-28a371bb`, production address https://rappid-print.vercel.app):

```sh
npm run site
npx vercel deploy site --prod --yes --scope lucas-projects-28a371bb --project rappid-print
```

`site/.vercelignore` keeps this file out of the deployment. Web Analytics and Speed Insights are off for the project.

## After the first deployment

1. Note the address (for example `https://{{NAME}}.vercel.app`) or connect your own domain under **Settings → Domains**.
2. Enter it in `src/config.js` as `WEBSITE_URL` (no trailing slash).
3. Rebuild and redeploy:
   - `npm run build` – the plugin links to the new address (Settings → About: Website, Licenses, Disclaimer).
   - `npm run site` – regenerates `site/`.
4. Still open in `src/config.js`, reported by `npm run site` until set (meanwhile the site shows “Coming soon to Figma Community” and leaves out the source code link):
   - `COMMUNITY_URL` – the plugin page in the Figma Community, after publishing.
   - `SOURCE_URL` – the public source code repository (required by the AGPL-3.0).
5. Check the legal pages once more: Legal notice, Privacy, Disclaimer and terms, Licenses.

## Privacy notes for Vercel

- Do not enable Vercel Web Analytics or Speed Insights; the privacy page says the site uses no analytics.
- No cookies are set by the site. Vercel keeps server logs (IP address, time, page), which the privacy page mentions.
