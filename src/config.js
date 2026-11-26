// Zentrale Konfiguration: Name, Adressen und Angaben, die Plugin, manifest, Website (scripts/build-site.mjs) und
// Veröffentlichungspaket (scripts/build-publishing.mjs) gemeinsam nutzen. Eine Umbenennung geschieht nur hier
// (dazu die Wortmarke in assets/ austauschen). Die Speicherschlüssel in src/shared/brand.js bleiben dabei gleich.
export const CONFIG = {
  /** Produktname, klein geschrieben. */
  NAME: 'rappid',
  /** Kennung des Plugins, von Figma vergeben. */
  PLUGIN_ID: '1707751492407126669',
  /** Website (Ordner site/). Vercel-Projekt rappid-print (siehe site/DEPLOY.md). */
  WEBSITE_URL: 'https://rappid-print.vercel.app',
  /** Feedback-Formular (Notion). Felder: Short summary, Message, Plugin version, Email (optional), Type. */
  FEEDBACK_URL: 'https://haas-inc.notion.site/424da536af8f8097bb0af678e5bec7de?pvs=105',
  /** Roadmap (Notion). */
  ROADMAP_URL: 'https://haas-inc.notion.site/rappid-roadmap',
  /** Seite in der Figma Community. Platzhalter, bis das Plugin veröffentlicht ist. */
  COMMUNITY_URL: '[TODO: Figma Community URL after publishing]',
  /** Öffentliches Quellcode-Repository (AGPL-3.0 verlangt, den Quellcode anzubieten). */
  SOURCE_URL: 'https://github.com/hholding/rappid',
  /** Kontakt und Support. */
  SUPPORT_EMAIL: 'haas_de@poke.com',
  /** Anbieter (Impressum, Lizenzen, Listing). */
  COMPANY: {
    name: 'Haas Holding UG (haftungsbeschränkt)',
    street: 'Altenburger Straße 44',
    city: '04552 Borna',
    country: 'Germany',
    director: 'Lucas Haas',
    register: 'Amtsgericht Leipzig, HRB 40930',
    vatId: 'DE409857465',
    email: 'haas_de@poke.com',
  },
};

/** Unterseiten der Website. */
export const pageUrl = (page) => `${CONFIG.WEBSITE_URL.replace(/\/$/, '')}/${page}`;
