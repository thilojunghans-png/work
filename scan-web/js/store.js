// Laufender Scan (Entwurf) und abgelegte Dokumente.
import { db, putBlob, getBlob, delBlob } from './db.js';
import { uid } from './util.js';
import { SETTINGS_DEFAULTS, QUALITY, catById } from './config.js';
import { loadToCanvas, toBlob, scaledCopy } from './scan/image.js';
import { editPage } from './scan/editor.js';
import { buildPdf } from './scan/pdf.js';

// ---------- Einstellungen ----------

let cached = { ...SETTINGS_DEFAULTS };
export async function getSettings() {
  cached = { ...SETTINGS_DEFAULTS, ...(await db.getMeta('settings', {})) };
  return cached;
}
/** Zuletzt geladene Einstellungen ohne Warten (wichtig, um eine Nutzergeste nicht zu verlieren). */
export const settingsNow = () => cached;
export async function saveSettings(patch) {
  const s = { ...(await getSettings()), ...patch };
  await db.setMeta('settings', s);
  cached = s;
  return s;
}
getSettings().catch(() => {});

const quality = (s) => QUALITY[s.quality] || QUALITY.standard;
const bin = async (blob) => ({ type: blob.type, data: await blob.arrayBuffer() });
const unbin = (r) => (r ? new Blob([r.data], { type: r.type }) : null);

// ---------- Entwurf (Seiten des laufenden Scans) ----------
// Die Seiten liegen sofort in IndexedDB. So gehen sie nicht verloren, wenn iOS die App
// beim Öffnen der Kamera aus dem Speicher wirft.

export async function draftPages() {
  return (await db.all('draft')).sort((a, b) => a.order - b.order);
}

export const pageImage = (page) => unbin(page.out);

async function storeEdited(page, result, s) {
  const q = quality(s);
  const out = await toBlob(result.canvas, 'image/jpeg', q.q);
  const thumb = await toBlob(scaledCopy(result.canvas, 360), 'image/jpeg', 0.7);
  Object.assign(page, {
    corners: result.corners,
    rotation: result.rotation,
    filter: result.filter,
    w: result.canvas.width,
    h: result.canvas.height,
    out: await bin(out),
    thumb: await bin(thumb),
  });
  await db.put('draft', page);
  return page;
}

/** Bild laden, Editor zeigen, Seite speichern. Liefert die Seite oder null bei Abbruch. */
export async function addPage(file) {
  const s = await getSettings();
  const source = await loadToCanvas(file);
  const result = await editPage(source, { filter: s.filter, autoDetect: s.autoDetect, maxDim: quality(s).maxDim });
  if (!result) return null;
  const pages = await draftPages();
  const src = await toBlob(source, 'image/jpeg', 0.9);
  const page = { id: uid(), order: (pages.at(-1)?.order ?? 0) + 1, createdAt: Date.now(), src: await bin(src) };
  return storeEdited(page, result, s);
}

export async function editDraftPage(id) {
  const page = await db.get('draft', id);
  if (!page) return null;
  const s = await getSettings();
  const source = await loadToCanvas(unbin(page.src));
  const result = await editPage(source, {
    corners: page.corners,
    rotation: page.rotation,
    filter: page.filter,
    maxDim: quality(s).maxDim,
    startWithResult: true,
  });
  if (!result) return null;
  return storeEdited(page, result, s);
}

export const removeDraftPage = (id) => db.del('draft', id);
export const clearDraft = () => db.clear('draft');

export async function moveDraftPage(id, dir) {
  const pages = await draftPages();
  const i = pages.findIndex((p) => p.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= pages.length) return;
  const a = pages[i].order;
  pages[i].order = pages[j].order;
  pages[j].order = a;
  await db.put('draft', pages[i]);
  await db.put('draft', pages[j]);
}

// ---------- Abgelegte Dokumente ----------

export async function listDocs() {
  return (await db.all('docs')).sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt);
}

export const getDoc = (id) => db.get('docs', id);
export const getPdf = (doc) => getBlob(doc.pdfId);
export const getThumb = (doc) => getBlob(doc.thumbId);
export const getPageImage = (doc, i) => getBlob(doc.pages[i]?.blobId);

async function writePdf(doc) {
  const pages = [];
  for (const p of doc.pages) {
    const img = await getBlob(p.blobId);
    pages.push({ jpeg: new Uint8Array(await img.arrayBuffer()), width: p.w, height: p.h, words: p.words });
  }
  const pdf = buildPdf(pages, { title: doc.title, subject: catById(doc.category).label, keywords: (doc.tags || []).join(', ') });
  await putBlob(doc.pdfId, pdf);
  doc.size = pdf.size;
  return pdf;
}

/**
 * Legt den Entwurf als Dokument ab.
 * @param {object} meta title, category, date, tags, note, sender, amount
 * @param {{text, words}[]} ocr Ergebnis der Texterkennung je Seite (darf leer sein)
 */
export async function saveDraftAsDoc(meta, ocr = []) {
  const draft = await draftPages();
  if (!draft.length) throw new Error('Keine Seiten vorhanden');
  const id = uid();
  const doc = {
    id,
    ...meta,
    pdfId: `${id}-pdf`,
    thumbId: `${id}-thumb`,
    text: ocr.map((o) => o?.text || '').join('\n\n').trim(),
    ocr: ocr.some(Boolean),
    pages: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  for (const [i, p] of draft.entries()) {
    const blobId = `${id}-p${i + 1}`;
    await putBlob(blobId, unbin(p.out));
    doc.pages.push({ blobId, w: p.w, h: p.h, words: ocr[i]?.words || [] });
  }
  await putBlob(doc.thumbId, unbin(draft[0].thumb));
  await writePdf(doc);
  await db.put('docs', doc);
  await clearDraft();
  return doc;
}

export async function updateDoc(doc, patch, { rebuildPdf = false } = {}) {
  Object.assign(doc, patch, { updatedAt: Date.now() });
  if (rebuildPdf) await writePdf(doc);
  await db.put('docs', doc);
  return doc;
}

/** Texterkennung für ein vorhandenes Dokument wiederholen. */
export async function setDocOcr(doc, ocr) {
  doc.pages.forEach((p, i) => (p.words = ocr[i]?.words || []));
  return updateDoc(doc, { text: ocr.map((o) => o?.text || '').join('\n\n').trim(), ocr: true }, { rebuildPdf: true });
}

export const markSaved = (doc) => updateDoc(doc, { savedAt: Date.now() });

export async function deleteDoc(doc) {
  for (const p of doc.pages) await delBlob(p.blobId);
  await delBlob(doc.pdfId);
  await delBlob(doc.thumbId);
  await db.del('docs', doc.id);
}
