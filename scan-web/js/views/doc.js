// Detailansicht eines Dokuments: Seiten, Angaben, Text, Teilen und Ablegen in Dateien.
import { esc, fmtDate, fmtDateTime, fmtSize, fmtEUR, viewUrl, toast, shareOrDownload } from '../util.js';
import { icon } from '../icons.js';
import { catById } from '../config.js';
import { formDialog, openViewer } from '../ui.js';
import { getDoc, getPdf, getPageImage, updateDoc, deleteDoc, setDocOcr, markSaved } from '../store.js';
import { fileName } from '../scan/classify.js';
import { kv, empty } from './common.js';
import { runOcr, metaFields, readTags } from './scan.js';

export async function render(params) {
  const doc = await getDoc(params.get('id'));
  if (!doc) return { title: 'Dokument', back: '#/home', tab: 'home', html: empty('file', 'Nicht gefunden', 'Dieses Dokument gibt es nicht mehr.') };

  const imgs = [];
  for (let i = 0; i < doc.pages.length; i++) {
    const b = await getPageImage(doc, i);
    if (b) imgs.push(`<button type="button" class="page-view" data-action="view-page" data-i="${i}"><img src="${viewUrl(b)}" alt="Seite ${i + 1}" loading="lazy"></button>`);
  }
  const isNew = params.get('neu') === '1';
  const cat = catById(doc.category);

  return {
    title: doc.title,
    back: '#/home',
    tab: 'home',
    html: `
      ${doc.savedAt
        ? `<div class="notice">${icon('cloud')}<span>In iCloud abgelegt am ${esc(fmtDateTime(doc.savedAt))}.</span></div>`
        : `<div class="notice${isNew ? '' : ' warn'}">${icon(isNew ? 'check' : 'cloud')}<span>${isNew ? 'In der App gespeichert. ' : ''}Noch nicht in iCloud. Tippe auf <b>In iCloud ablegen</b> und wähle deinen Kurzbefehl <b>„In Ablage sichern“</b> (Einrichtung unter <a href="#/icloud">Mehr → iCloud-Ablage</a>).</span></div>`}
      <div class="doc-actions">
        <button type="button" class="btn primary" data-action="share-pdf" data-id="${esc(doc.id)}">${icon('cloud')} In iCloud ablegen</button>
        <button type="button" class="btn" data-action="view-pdf" data-id="${esc(doc.id)}">${icon('eye')} PDF ansehen</button>
      </div>
      <div class="page-strip" data-id="${esc(doc.id)}">${imgs.join('')}</div>
      <section class="card">
        <div class="card-head"><h3>Angaben</h3><button type="button" class="btn-text" data-action="edit-doc" data-id="${esc(doc.id)}">Bearbeiten</button></div>
        ${kv([
          ['Kategorie', esc(cat.label)],
          ['Datum', esc(fmtDate(doc.date))],
          doc.sender && ['Absender', esc(doc.sender)],
          doc.amount != null && ['Betrag', esc(fmtEUR(doc.amount))],
          doc.tags?.length && ['Schlagworte', doc.tags.map((t) => `<span class="pill">${esc(t)}</span>`).join(' ')],
          doc.note && ['Notiz', esc(doc.note)],
          ['Datei', `${esc(fileName(doc))}<br><small class="muted">${doc.pages.length} ${doc.pages.length === 1 ? 'Seite' : 'Seiten'} · ${esc(fmtSize(doc.size))}</small>`],
          ['Abgelegt', esc(fmtDateTime(doc.createdAt))],
        ])}
      </section>
      <section class="card">
        <div class="card-head"><h3>Erkannter Text</h3>
          ${doc.text ? `<button type="button" class="btn-text" data-action="copy-text" data-id="${esc(doc.id)}">${icon('copy', 'inline')} Kopieren</button>` : ''}
        </div>
        ${doc.text ? `<details><summary>${doc.text.length.toLocaleString('de-DE')} Zeichen anzeigen</summary><pre class="ocr-text">${esc(doc.text)}</pre></details>` : `<p class="muted">${doc.ocr ? 'Kein Text gefunden.' : 'Für dieses Dokument wurde noch kein Text erkannt.'}</p>`}
        <button type="button" class="btn full" data-action="redo-ocr" data-id="${esc(doc.id)}">${icon('refresh')} ${doc.ocr ? 'Texterkennung wiederholen' : 'Text erkennen'}</button>
      </section>
      <button type="button" class="btn danger full" data-action="del-doc" data-id="${esc(doc.id)}">${icon('trash')} Dokument löschen</button>`,
  };
}

const currentId = () => new URLSearchParams(location.hash.split('?')[1] || '').get('id');

export const actions = {
  async 'share-pdf'(el) {
    const doc = await getDoc(el.dataset.id);
    const r = await shareOrDownload(await getPdf(doc), fileName(doc));
    if (r !== 'shared') return false;
    await markSaved(doc);
    toast('Abgelegt');
  },
  async 'view-pdf'(el) {
    const doc = await getDoc(el.dataset.id);
    openViewer(await getPdf(doc), fileName(doc));
    return false;
  },
  async 'view-page'(el) {
    const doc = await getDoc(currentId());
    const i = Number(el.dataset.i);
    openViewer(await getPageImage(doc, i), `${doc.title} – Seite ${i + 1}.jpg`);
    return false;
  },
  async 'copy-text'(el) {
    const doc = await getDoc(el.dataset.id);
    try {
      await navigator.clipboard.writeText(doc.text);
      toast('Text kopiert');
    } catch {
      toast('Kopieren nicht möglich');
    }
    return false;
  },
  async 'edit-doc'(el) {
    const doc = await getDoc(el.dataset.id);
    const vals = await formDialog({ title: 'Angaben bearbeiten', fields: metaFields(doc) });
    if (!vals) return false;
    await updateDoc(
      doc,
      {
        title: vals.title,
        category: vals.category,
        date: vals.date,
        sender: vals.sender,
        amount: vals.amount == null || Number.isNaN(vals.amount) ? null : vals.amount,
        tags: readTags(vals.tags),
        note: vals.note,
      },
      { rebuildPdf: vals.title !== doc.title || vals.tags !== (doc.tags || []).join(', ') },
    );
    toast('Gespeichert');
  },
  async 'redo-ocr'(el) {
    const doc = await getDoc(el.dataset.id);
    const blobs = [];
    for (let i = 0; i < doc.pages.length; i++) blobs.push(await getPageImage(doc, i));
    const ocr = await runOcr(blobs);
    if (!ocr.some(Boolean)) return false;
    await setDocOcr(doc, ocr);
    toast('Text aktualisiert');
  },
  async 'del-doc'(el) {
    const doc = await getDoc(el.dataset.id);
    if (!confirm(`„${doc.title}“ endgültig löschen?`)) return false;
    await deleteDoc(doc);
    toast('Gelöscht');
    location.hash = '#/home';
    return false;
  },
};
