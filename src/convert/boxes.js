// Seitenboxen aus der Figma-Geometrie: Frame-Größe und Slice "Trimbox" (Koordinaten relativ zum Frame,
// y nach unten) -> PDF-Koordinaten (y nach oben, 1 px = 1 pt). Figma exportiert einen Frame als Seite in Frame-Größe.

/** Slice {x,y,width,height} im Frame der Höhe frameH -> [x0,y0,x1,y1] in PDF-Koordinaten. */
export function sliceToPdfRect(frameH, s) {
  return [s.x, frameH - s.y - s.height, s.x + s.width, frameH - s.y];
}

/** Umkehrung (für Tests): PDF-Rechteck -> Slice im Frame. */
export function pdfRectToSlice(frameH, r) {
  return { x: r[0], y: frameH - r[3], width: r[2] - r[0], height: r[3] - r[1] };
}

/**
 * Seitenangaben für die Umwandlung aus der Frame-Geometrie.
 * @param frame  { width, height, slice?: {x,y,width,height}, bleed?: {top,right,bottom,left} (pt, beim Anlegen gespeichert), scale?: Faktor }
 * @param rescale  Schalter "Auf Endformat zurückrechnen"
 */
export function pageFromFrame(frame, { rescale = true } = {}) {
  const trim = frame.slice ? sliceToPdfRect(frame.height, frame.slice) : null;
  let bleed = null;
  if (trim && frame.bleed) {
    const b = frame.bleed;
    bleed = [Math.max(0, trim[0] - b.left), Math.max(0, trim[1] - b.bottom), Math.min(frame.width, trim[2] + b.right), Math.min(frame.height, trim[3] + b.top)];
  }
  const scale = frame.scale && frame.scale > 0 ? frame.scale : 1;
  return { trim, bleed, scale, rescale: rescale && scale !== 1 };
}
