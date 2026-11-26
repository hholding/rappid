// Prüft, ob eci.org die Profil-ZIPs mit CORS-Freigabe ausliefert. Nur dann könnte das Plugin-Fenster (Ursprung "null")
// sie zur Laufzeit laden, statt sie zu bündeln. Stand 26.11.2026: keine Freigabe (Access-Control-Allow-Origin fehlt),
// der Abruf aus dem Plugin-Fenster endet mit "blocked by CORS policy". Aufruf: node scripts/check-eci-cors.mjs
const FILES = ['eci_cmyk_v2.zip', 'pso-coated_v3.zip', 'pso-uncoated_v3_fogra52.zip', 'eci_offset_2009.zip'];
let allowed = 0;
for (const f of FILES) {
  const url = 'https://eci.org/lib/exe/' + f;
  try {
    const r = await fetch(url, { method: 'HEAD', headers: { Origin: 'null' } });
    const acao = r.headers.get('access-control-allow-origin');
    if (acao === '*' || acao === 'null') allowed++;
    console.log(`${f}: HTTP ${r.status}, ${r.headers.get('content-length')} Byte, Access-Control-Allow-Origin: ${acao ?? '(fehlt)'}`);
  } catch (e) { console.log(`${f}: ${e.message}`); }
}
console.log(allowed === FILES.length ? 'Laden zur Laufzeit möglich.' : 'Laden zur Laufzeit nicht möglich: Profile bleiben gebündelt.');
