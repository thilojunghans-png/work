// Bildverarbeitung ohne Bibliotheken: Laden, Kanten finden, Entzerren, Filter.

// iOS begrenzt Canvas-Flächen (ca. 16 Megapixel). Darum Quellbilder auf diese Kantenlänge begrenzen.
export const SOURCE_MAX = 3000;

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

const ctx2d = (c) => c.getContext('2d', { willReadFrequently: true });

/** Lädt eine Bilddatei (Kamera, Fotos, Dateien) in ein Canvas. EXIF-Drehung übernimmt der Browser. */
export async function loadToCanvas(blob, maxDim = SOURCE_MAX) {
  let src;
  let w;
  let h;
  let cleanup = () => {};
  try {
    src = await createImageBitmap(blob);
    w = src.width;
    h = src.height;
    cleanup = () => src.close?.();
  } catch {
    const url = URL.createObjectURL(blob);
    src = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Bild konnte nicht gelesen werden'));
      i.src = url;
    });
    w = src.naturalWidth;
    h = src.naturalHeight;
    cleanup = () => URL.revokeObjectURL(url);
  }
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const c = makeCanvas(w * scale, h * scale);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  cleanup();
  return c;
}

export function scaledCopy(canvas, maxDim) {
  const scale = Math.min(1, maxDim / Math.max(canvas.width, canvas.height));
  const c = makeCanvas(canvas.width * scale, canvas.height * scale);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(canvas, 0, 0, c.width, c.height);
  return c;
}

export const toBlob = (canvas, type = 'image/jpeg', q = 0.85) =>
  new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild konnte nicht erzeugt werden'))), type, q));

export function rotate(canvas, quarterTurns) {
  const t = ((quarterTurns % 4) + 4) % 4;
  if (!t) return canvas;
  const swap = t % 2 === 1;
  const c = makeCanvas(swap ? canvas.height : canvas.width, swap ? canvas.width : canvas.height);
  const g = c.getContext('2d');
  g.translate(c.width / 2, c.height / 2);
  g.rotate((t * Math.PI) / 2);
  g.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
  return c;
}

// ---------- Automatische Dokumenterkennung ----------

const DEFAULT_INSET = 0.06;

export function defaultCorners(w, h, inset = DEFAULT_INSET) {
  const dx = w * inset;
  const dy = h * inset;
  return [
    { x: dx, y: dy },
    { x: w - dx, y: dy },
    { x: w - dx, y: h - dy },
    { x: dx, y: h - dy },
  ];
}

export const fullCorners = (w, h) => defaultCorners(w, h, 0);

function otsu(gray) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const total = gray.length;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let threshold = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

function boxBlur(src, w, h, r) {
  // Getrennter Mittelwertfilter (horizontal, dann vertikal).
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let acc = 0;
    const row = y * w;
    for (let x = -r; x <= r; x++) acc += src[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = acc / (2 * r + 1);
      acc += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / (2 * r + 1);
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

function grayOf(canvas) {
  const { width: w, height: h } = canvas;
  const d = ctx2d(canvas).getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  return g;
}

/**
 * Sucht das Blatt Papier im Bild: Annahme ist ein helles Dokument vor dunklerem Hintergrund.
 * Liefert vier Ecken (oben links, oben rechts, unten rechts, unten links) oder null.
 */
export function detectCorners(canvas) {
  const small = scaledCopy(canvas, 320);
  const w = small.width;
  const h = small.height;
  const blurred = boxBlur(grayOf(small), w, h, 2);
  const gray = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) gray[i] = blurred[i];
  const t = otsu(gray);
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) mask[i] = gray[i] > t ? 1 : 0;

  // Größte zusammenhängende helle Fläche finden.
  const label = new Int32Array(w * h);
  const stack = new Int32Array(w * h);
  let bestLabel = 0;
  let bestSize = 0;
  let next = 1;
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || label[start]) continue;
    let sp = 0;
    let size = 0;
    stack[sp++] = start;
    label[start] = next;
    while (sp) {
      const p = stack[--sp];
      size++;
      const x = p % w;
      const y = (p - x) / w;
      if (x > 0 && mask[p - 1] && !label[p - 1]) { label[p - 1] = next; stack[sp++] = p - 1; }
      if (x < w - 1 && mask[p + 1] && !label[p + 1]) { label[p + 1] = next; stack[sp++] = p + 1; }
      if (y > 0 && mask[p - w] && !label[p - w]) { label[p - w] = next; stack[sp++] = p - w; }
      if (y < h - 1 && mask[p + w] && !label[p + w]) { label[p + w] = next; stack[sp++] = p + w; }
    }
    if (size > bestSize) {
      bestSize = size;
      bestLabel = next;
    }
    next++;
  }
  const frac = bestSize / (w * h);
  if (frac < 0.12 || frac > 0.97) return null;

  // Ecken = Extrempunkte entlang der Diagonalen.
  let tl = null, tr = null, br = null, bl = null;
  let minS = Infinity, maxS = -Infinity, minD = Infinity, maxD = -Infinity;
  for (let p = 0; p < label.length; p++) {
    if (label[p] !== bestLabel) continue;
    const x = p % w;
    const y = (p - x) / w;
    const s = x + y;
    const d = x - y;
    if (s < minS) { minS = s; tl = { x, y }; }
    if (s > maxS) { maxS = s; br = { x, y }; }
    if (d > maxD) { maxD = d; tr = { x, y }; }
    if (d < minD) { minD = d; bl = { x, y }; }
  }
  const corners = [tl, tr, br, bl];
  // Plausibilität: Viereck muss eine ordentliche Fläche haben.
  if (quadArea(corners) < 0.1 * w * h) return null;
  const sx = canvas.width / w;
  const sy = canvas.height / h;
  return corners.map((c) => ({ x: (c.x + 0.5) * sx, y: (c.y + 0.5) * sy }));
}

export function quadArea(c) {
  let a = 0;
  for (let i = 0; i < 4; i++) {
    const p = c[i];
    const q = c[(i + 1) % 4];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// ---------- Perspektivische Entzerrung ----------

// Homographie, die das Einheitsquadrat auf das Viereck abbildet (Heckbert).
function squareToQuad(q) {
  const [p0, p1, p2, p3] = q;
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dy1 = p1.y - p2.y, dy2 = p3.y - p2.y;
  const sx = p0.x - p1.x + p2.x - p3.x;
  const sy = p0.y - p1.y + p2.y - p3.y;
  let g = 0, hh = 0;
  if (Math.abs(sx) > 1e-9 || Math.abs(sy) > 1e-9) {
    const den = dx1 * dy2 - dx2 * dy1;
    g = (sx * dy2 - dx2 * sy) / den;
    hh = (dx1 * sy - sx * dy1) / den;
  }
  return {
    a: p1.x - p0.x + g * p1.x,
    b: p3.x - p0.x + hh * p3.x,
    c: p0.x,
    d: p1.y - p0.y + g * p1.y,
    e: p3.y - p0.y + hh * p3.y,
    f: p0.y,
    g,
    h: hh,
  };
}

/** Schneidet das Viereck aus und entzerrt es zu einem Rechteck (bilineare Interpolation). */
export function warp(canvas, corners, maxDim) {
  const [tl, tr, br, bl] = corners;
  let outW = Math.max(dist(tl, tr), dist(bl, br));
  let outH = Math.max(dist(tl, bl), dist(tr, br));
  const scale = Math.min(1, maxDim / Math.max(outW, outH));
  outW = Math.max(16, Math.round(outW * scale));
  outH = Math.max(16, Math.round(outH * scale));

  const sw = canvas.width;
  const sh = canvas.height;
  const src = ctx2d(canvas).getImageData(0, 0, sw, sh).data;
  const out = makeCanvas(outW, outH);
  const og = ctx2d(out);
  const img = og.createImageData(outW, outH);
  const dst = img.data;
  const H = squareToQuad(corners);

  let o = 0;
  for (let y = 0; y < outH; y++) {
    const v = (y + 0.5) / outH;
    for (let x = 0; x < outW; x++) {
      const u = (x + 0.5) / outW;
      const den = H.g * u + H.h * v + 1;
      let sx = (H.a * u + H.b * v + H.c) / den - 0.5;
      let sy = (H.d * u + H.e * v + H.f) / den - 0.5;
      if (sx < 0) sx = 0; else if (sx > sw - 1.001) sx = sw - 1.001;
      if (sy < 0) sy = 0; else if (sy > sh - 1.001) sy = sh - 1.001;
      const x0 = sx | 0;
      const y0 = sy | 0;
      const fx = sx - x0;
      const fy = sy - y0;
      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      dst[o] = src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11;
      dst[o + 1] = src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11;
      dst[o + 2] = src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11;
      dst[o + 3] = 255;
      o += 4;
    }
  }
  og.putImageData(img, 0, 0);
  return out;
}

// ---------- Filter ----------

// Schätzt die Papierhelligkeit je Bildstelle (Schatten, ungleichmäßiges Licht), ohne die Schrift.
function backgroundMap(gray, w, h) {
  const step = Math.max(4, Math.round(Math.max(w, h) / 160));
  const bw = Math.ceil(w / step);
  const bh = Math.ceil(h / step);
  const cell = new Float32Array(bw * bh);
  // Je Zelle: helles Perzentil statt Mittelwert, damit Text die Schätzung nicht abdunkelt.
  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++) {
      let max1 = 0, max2 = 0;
      const y1 = Math.min(h, (by + 1) * step);
      const x1 = Math.min(w, (bx + 1) * step);
      for (let y = by * step; y < y1; y += 2) {
        for (let x = bx * step; x < x1; x += 2) {
          const v = gray[y * w + x];
          if (v > max1) { max2 = max1; max1 = v; } else if (v > max2) max2 = v;
        }
      }
      cell[by * bw + bx] = max2 || max1;
    }
  }
  // Maximumfilter schließt Lücken in Textblöcken, danach glätten.
  const dil = new Float32Array(bw * bh);
  const r = 2;
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      let m = 0;
      for (let yy = Math.max(0, y - r); yy <= Math.min(bh - 1, y + r); yy++)
        for (let xx = Math.max(0, x - r); xx <= Math.min(bw - 1, x + r); xx++) m = Math.max(m, cell[yy * bw + xx]);
      dil[y * bw + x] = m;
    }
  }
  const smooth = boxBlur(dil, bw, bh, 3);
  return { map: smooth, bw, bh, step };
}

function sampleBg(bg, x, y) {
  const fx = Math.min(bg.bw - 1.001, Math.max(0, x / bg.step - 0.5));
  const fy = Math.min(bg.bh - 1.001, Math.max(0, y / bg.step - 0.5));
  const x0 = fx | 0, y0 = fy | 0;
  const ax = fx - x0, ay = fy - y0;
  const m = bg.map, bw = bg.bw;
  const i = y0 * bw + x0;
  return (m[i] * (1 - ax) + m[i + 1] * ax) * (1 - ay) + (m[i + bw] * (1 - ax) + m[i + bw + 1] * ax) * ay;
}

const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** Wendet einen Filter an und liefert ein neues Canvas. */
export function applyFilter(canvas, filter) {
  if (filter === 'original') return canvas;
  const w = canvas.width;
  const h = canvas.height;
  const out = makeCanvas(w, h);
  const og = ctx2d(out);
  const img = ctx2d(canvas).getImageData(0, 0, w, h);
  const d = img.data;
  const n = w * h;
  const gray = new Float32Array(n);
  for (let i = 0, j = 0; j < n; i += 4, j++) gray[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

  if (filter === 'farbe') {
    // Automatischer Weißabgleich und Kontrast (1. und 99. Perzentil).
    const hist = new Uint32Array(256);
    for (let j = 0; j < n; j++) hist[gray[j] | 0]++;
    let lo = 0, hi = 255, acc = 0;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.01) { lo = v; break; } }
    acc = 0;
    for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * 0.01) { hi = v; break; } }
    const k = 255 / Math.max(32, hi - lo);
    for (let i = 0; i < d.length; i += 4) {
      d[i] = clamp((d[i] - lo) * k);
      d[i + 1] = clamp((d[i + 1] - lo) * k);
      d[i + 2] = clamp((d[i + 2] - lo) * k);
    }
    og.putImageData(img, 0, 0);
    return out;
  }

  const bg = backgroundMap(gray, w, h);

  if (filter === 'dokument') {
    // Papier wird weiß, Schatten verschwinden, Farben (Stempel, Logos) bleiben.
    let o = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++, o += 4) {
        const b = Math.max(40, sampleBg(bg, x, y));
        const k = 255 / b;
        for (let c = 0; c < 3; c++) {
          let v = d[o + c] * k;
          v = (v - 30) * (255 / 205); // Schwarzpunkt anheben → kräftigere Schrift
          d[o + c] = clamp(v > 238 ? 255 : v);
        }
      }
    }
    og.putImageData(img, 0, 0);
    return out;
  }

  // Graustufen und Schwarz-Weiß arbeiten auf der normalisierten Helligkeit.
  const norm = new Float32Array(n);
  let j = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++, j++) {
      const b = Math.max(40, sampleBg(bg, x, y));
      norm[j] = Math.min(255, (gray[j] * 255) / b);
    }
  }

  if (filter === 'grau') {
    for (let i = 0, k = 0; k < n; i += 4, k++) {
      let v = (norm[k] - 25) * (255 / 215);
      v = clamp(v > 240 ? 255 : v);
      d[i] = d[i + 1] = d[i + 2] = v;
    }
  } else {
    // Schwarz-Weiß: lokaler Schwellwert (adaptiv), robust gegen Restschatten.
    const r = Math.max(8, Math.round(Math.max(w, h) / 90));
    const local = boxBlur(norm, w, h, r);
    for (let i = 0, k = 0; k < n; i += 4, k++) {
      const v = norm[k] < Math.min(local[k] - 12, 200) ? 0 : 255;
      d[i] = d[i + 1] = d[i + 2] = v;
    }
  }
  og.putImageData(img, 0, 0);
  return out;
}
