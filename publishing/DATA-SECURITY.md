# Data security answers – rappid 1.0.0

Answers for the data security section of the Figma Community publish dialog. Figma’s exact wording may differ; the facts below apply to every question. Basis: the shipped `manifest.json` and the source code.

## Facts

| Topic | Answer |
|---|---|
| Network access | None. `manifest.json` declares `"networkAccess": { "allowedDomains": ["none"] }`, so Figma blocks every request from the plugin. |
| Where processing happens | Locally, in the plugin window on the user’s device (WebAssembly: MuPDF, Little CMS). |
| Data leaving the device | None. Exported PDFs are saved through the normal download dialog to a place the user chooses. |
| Data collected by the developer | None. No analytics, no telemetry, no crash reporting, no accounts. |
| Data stored | Settings, presets, color collections and export history in Figma’s `clientStorage` on the user’s device. Frames created by the plugin carry plugin data (size, bleed, scale) so the plugin can recognize them. Nothing is stored on any server. |
| Document content | Read only to export the selected frames and to check sizes and images when the user asks. Not stored outside the file, not transmitted. |
| Third parties | None receive data. External links (website, roadmap, feedback form) open in the user’s browser only when clicked, via `figma.openExternal`. |
| Feedback | The Feedback button copies a diagnostic line to the clipboard (plugin version, Figma Desktop or browser, interface language, last export settings; no names or content from the document) and opens the feedback form. Nothing is sent unless the user pastes and submits it. |
| AI / model training | No. |
| Authentication, payments | None. The plugin is free and has no paid features. |
| Source code | Public under AGPL-3.0: https://github.com/hholding/rappid |
| Privacy policy | https://rappid-print.vercel.app/privacy |
| Contact | haas_de@poke.com |

## Short answers for typical yes/no questions

- Does the plugin make network requests? **No.**
- Does the plugin collect or store user data? **Only locally on the device** (settings and history in Figma’s clientStorage); **nothing is sent to the developer or third parties.**
- Does the plugin read document content? **Yes, the selected frames, to create the PDF locally.**
- Is data shared with third parties? **No.**
- Is data used to train AI models? **No.**
- Does the plugin require sign-in? **No.**
