# Figma Community listing – rappid 1.0.0

Copy the fields below into the publish dialog in Figma Desktop (see PUBLISHING.md).

## Name

rappid

## Tagline (max. 100 characters)

Print-ready PDF/X-4 in CMYK or grayscale, converted on your computer.

## Description

rappid turns Figma frames into print-ready PDFs. It converts colors to CMYK or grayscale with an ICC profile, writes PDF/X-4 with TrimBox and BleedBox, and does all of this inside the plugin window. Nothing is uploaded, and the plugin has no network access.

**Export**
- Presets for print (CMYK Europe FOGRA59, CMYK USA GRACoL 2013, CMYK Japan, grayscale) and for screen
- Text, fine strokes and crop marks become pure black (0/0/0/100); large black areas stay rich black and are listed by layer name in the report
- One PDF for all frames, or one PDF per frame in a ZIP
- Optional downsampling of images, cropping to the TrimBox, scaling back to final size
- Built-in profiles: FOGRA59 (eciCMYK v2), GRACoL 2013, Japan Color 2011, sGray. Other profiles, for example ISO Coated v2 or PSO Coated v3, can be downloaded from their publisher and loaded from an .icc file.

**Create**
- Pages in print size (ISO, ANSI and more) with margins, bleed (outward or inward) and crop marks
- Each page gets a locked “Trimbox” slice for the final size

**Check**
- Final size and bleed in mm, inches and px
- Effective resolution of every image fill
- Print check: low and very high resolution, stacked image fills, heavily cropped images

**Colors**
- Collections of fixed CMYK values for individual RGB colors

Free, no account, no paid features. Open source under AGPL-3.0. Interface in English and German.

Always check the exported PDF before printing and ask your print shop for a proof. rappid is provided without warranty: https://rappid-print.vercel.app/disclaimer

Feedback: use “Feedback” in the plugin, or https://haas-inc.notion.site/424da536af8f8097bb0af678e5bec7de?pvs=105
Roadmap: https://haas-inc.notion.site/rappid-roadmap

## Tags (up to 12)

print, pdf, cmyk, pdf/x-4, prepress, bleed, crop marks, color profile, export, grayscale, print-ready, dpi

## Support contact

haas_de@poke.com

## Links

- Website: https://rappid-print.vercel.app
- Privacy: https://rappid-print.vercel.app/privacy
- Licenses: https://rappid-print.vercel.app/licenses
- Source code: https://github.com/hholding/rappid

## Images (in images/)

| File | Use | Size |
|---|---|---|
| icon-128.png | Icon | 128 × 128 |
| cover-1920x1080.png | Cover / thumbnail as requested | 1920 × 1080 |
| cover-1920x960.png | Cover in the size the Figma publish dialog currently asks for | 1920 × 960 |
| gallery-1-export.png … gallery-5-colors.png | Carousel, from the real interface | 1920 × 1080 |
| ui-*.png | Raw screenshots of the interface (2×) | 1120 × 1360 |

## Category

Design tools / Export (pick the closest category the dialog offers).
