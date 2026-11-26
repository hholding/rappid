// Nachgestelltes Figma-Hauptprogramm für die Browser-Tests der Oberfläche.
window.store = {};
window.mainLog = [];
window.mainState = {
  exportFrames: [{ id: '1:1', name: '1 | Custom | 210x297 mm', x: 0, y: 0, w: 612.28347, h: 858.8976, hasTrim: true, scale: 1, created: false }],
  layout: [], counts: { layers: 1, images: 0 },
};
window.mainHandlers = {}; // weitere Teile hängen Antworten an (create, review)
window.start = async () => {
  const html = await (await fetch('/ui.html')).text();
  const pdf = new Uint8Array(await (await fetch('/00.pdf')).arrayBuffer());
  const f = document.createElement('iframe');
  f.setAttribute('sandbox', 'allow-scripts');
  f.style.cssText = 'width:560px;height:680px;border:0;display:block';
  const send = (m) => f.contentWindow.postMessage({ pluginMessage: m }, '*');
  window.sendToUi = send;
  window.postSelection = () => send({ type: 'selection', exportFrames: window.mainState.exportFrames, layout: window.mainState.layout, counts: window.mainState.counts });
  window.addEventListener('message', (e) => {
    const m = e.data && e.data.pluginMessage;
    if (!m) return;
    window.mainLog.push(m);
    if (m.type === 'init') { send({ type: 'init', store: window.store }); window.postSelection(); }
    else if (m.type === 'store') window.store[m.key] = JSON.parse(JSON.stringify(m.value));
    else if (m.type === 'export') {
      send({ type: 'export-progress', id: m.id, i: 1, n: 1 });
      const o = window.mockExport || {}; // Bildschirmfotos setzen eigene Namen
      send({ type: 'frames', id: m.id, frames: [{ name: o.name || '1 | Custom | 210x297 mm', pdf, width: 612.28347, height: 858.8976, slice: { x: 8.504, y: 8.504, width: 595.27947, height: 841.8896 }, scale: 1, bleed: null, created: false, marker: null, richBlack: o.richBlack || [{ name: 'Schwarze Fläche', kind: 'Fläche' }] }] });
    } else if (window.mainHandlers[m.type]) window.mainHandlers[m.type](m, send);
  });
  f.srcdoc = html;
  document.body.appendChild(f);
};
