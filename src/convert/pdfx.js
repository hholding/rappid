// Hilfen für PDF/X-4: Datumsformate und XMP-Metadaten.

export function pdfDate(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
}

/** 'D:20261125094830Z' -> '2026-11-25T09:48:30Z' (Info und XMP müssen übereinstimmen). */
export function pdfDateToXmp(s) {
  const m = /^D:(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?(\d\d)?(Z|[+-]\d\d'?\d\d'?)?/.exec(s || '');
  if (!m) return null;
  const tz = !m[7] || m[7] === 'Z' ? 'Z' : m[7].replace(/'/g, '').replace(/^([+-]\d\d)(\d\d)$/, '$1:$2');
  return `${m[1]}-${m[2] || '01'}-${m[3] || '01'}T${m[4] || '00'}:${m[5] || '00'}:${m[6] || '00'}${tz}`;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function uuid() {
  const b = new Uint8Array(16);
  globalThis.crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function buildXmp({ title, creator, producer, created, modified, lang, pdfuaPart }) {
  const c = pdfDateToXmp(created) || pdfDateToXmp(modified);
  const m = pdfDateToXmp(modified);
  return `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about=""
    xmlns:xmp="http://ns.adobe.com/xap/1.0/"
    xmlns:pdf="http://ns.adobe.com/pdf/1.3/"
    xmlns:dc="http://purl.org/dc/elements/1.1/"
    xmlns:pdfuaid="http://www.aiim.org/pdfua/ns/id/"
    xmlns:pdfxid="http://www.npes.org/pdfx/ns/id/"
    xmlns:xmpMM="http://ns.adobe.com/xap/1.0/mm/">
   <xmp:CreatorTool>${esc(creator || 'Figma')}</xmp:CreatorTool>
   <xmp:CreateDate>${c}</xmp:CreateDate>
   <xmp:ModifyDate>${m}</xmp:ModifyDate>
   <xmp:MetadataDate>${m}</xmp:MetadataDate>
   <pdf:Producer>${esc(producer || 'Figma')}</pdf:Producer>
   <pdf:Trapped>False</pdf:Trapped>
${lang ? `   <dc:language><rdf:Bag><rdf:li>${esc(lang)}</rdf:li></rdf:Bag></dc:language>\n` : ''}${title ? `   <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${esc(title)}</rdf:li></rdf:Alt></dc:title>\n` : ''}${pdfuaPart ? `   <pdfuaid:part>${pdfuaPart}</pdfuaid:part>\n` : ''}   <pdfxid:GTS_PDFXVersion>PDF/X-4</pdfxid:GTS_PDFXVersion>
   <xmpMM:DocumentID>uuid:${uuid()}</xmpMM:DocumentID>
   <xmpMM:InstanceID>uuid:${uuid()}</xmpMM:InstanceID>
   <xmpMM:VersionID>0</xmpMM:VersionID>
   <xmpMM:RenditionClass>Default</xmpMM:RenditionClass>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
${' '.repeat(2000)}
<?xpacket end="w"?>`;
}
