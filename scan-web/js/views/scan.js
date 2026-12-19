// Scannen: Seiten aufnehmen, bearbeiten, sortieren und als Dokument ablegen.
import { esc, toast, pickFiles, viewUrl, todayISO } from '../util.js';
import { icon } from '../icons.js';
import { CATEGORIES } from '../config.js';
import { formDialog, progressDialog } from '../ui.js';
import { draftPages, addPage, editDraftPage, removeDraftPage, moveDraftPage, clearDraft, getSettings, saveDraftAsDoc, pageImage } from '../store.js';
import { saveToIcloud } from '../icloud.js';
import { recognize } from '../scan/ocr.js';
import { suggest } from '../scan/classify.js';

export async function render() {
  const pages = await draftPages();
  const addButtons = `<div class="scan-actions">
      <button type="button" class="btn primary big" data-action="capture">${icon('camera')} Foto aufnehmen</button>
      <button type="button" class="btn big" data-action="pick">${icon('image')} Aus Fotos oder Dateien</button>
    </div>`;

  if (!pages.length) {
    return {
      title: 'Scannen',
      html: `<div class="scan-intro">
          ${icon('scan', 'big')}
          <h3>Dokument scannen</h3>
          <p>Lege das Dokument auf einen dunklen Untergrund und fotografiere es von oben, möglichst ohne Schatten. Mehrseitige Dokumente: einfach weitere Seiten hinzufügen.</p>
        </div>${addButtons}`,
    };
  }

  const items = [];
  for (const [i, p] of pages.entries()) {
    const thumb = pageImage({ out: p.thumb });
    items.push(`<li class="page-card">
      <button type="button" class="page-img" data-action="edit-page" data-id="${esc(p.id)}" aria-label="Seite ${i + 1} bearbeiten">
        <img src="${viewUrl(thumb)}" alt="Seite ${i + 1}"><em>${i + 1}</em>
      </button>
      <div class="page-tools">
        <button type="button" class="icon-btn small" data-action="move-page" data-id="${esc(p.id)}" data-dir="-1" aria-label="Nach vorne"${i === 0 ? ' disabled' : ''}>${icon('left')}</button>
        <button type="button" class="icon-btn small" data-action="edit-page" data-id="${esc(p.id)}" aria-label="Bearbeiten">${icon('edit')}</button>
        <button type="button" class="icon-btn small" data-action="del-page" data-id="${esc(p.id)}" aria-label="Löschen">${icon('trash')}</button>
        <button type="button" class="icon-btn small" data-action="move-page" data-id="${esc(p.id)}" data-dir="1" aria-label="Nach hinten"${i === pages.length - 1 ? ' disabled' : ''}>${icon('right')}</button>
      </div>
    </li>`);
  }

  return {
    title: `Scan · ${pages.length} ${pages.length === 1 ? 'Seite' : 'Seiten'}`,
    html: `<ul class="page-grid">${items.join('')}</ul>
      ${addButtons}
      <button type="button" class="btn primary full big finish" data-action="finish">${icon('check')} Fertig und ablegen</button>
      <button type="button" class="btn danger full" data-action="discard">${icon('trash')} Scan verwerfen</button>`,
  };
}

async function addFiles(files) {
  let added = 0;
  for (const f of files) {
    if (!f.type.startsWith('image/') && !/\.(heic|heif|jpe?g|png|webp)$/i.test(f.name)) {
      toast(`${f.name}: kein Bild`);
      continue;
    }
    try {
      if (await addPage(f)) added++;
    } catch (e) {
      console.error(e);
      toast(`Bild konnte nicht verarbeitet werden: ${e.message}`);
    }
  }
  return added;
}

// Texterkennung für alle Seiten mit Fortschritt. Liefert je Seite {text, words} oder null.
export async function runOcr(blobs) {
  const dlg = progressDialog('Texterkennung');
  const skip = new Promise((resolve) => dlg.onSkip(() => resolve('skip')));
  const results = [];
  try {
    for (const [i, blob] of blobs.entries()) {
      const label = blobs.length > 1 ? `Seite ${i + 1} von ${blobs.length}: ` : '';
      const base = (i / blobs.length) * 100;
      const r = await Promise.race([
        recognize(blob, (m) => {
          const phase = m.status === 'recognizing text' ? 'Text wird erkannt' : 'Texterkennung wird geladen';
          const pct = m.status === 'recognizing text' ? base + (m.progress * 100) / blobs.length : base;
          dlg.update(`${label}${phase} …`, pct);
        }),
        skip,
      ]);
      if (r === 'skip') break;
      results.push(r);
    }
  } catch (e) {
    console.error(e);
    toast(`Texterkennung fehlgeschlagen: ${e.message}`, 4000);
  } finally {
    dlg.close();
  }
  while (results.length < blobs.length) results.push(null);
  return results;
}

export function metaFields(v) {
  return [
    { name: 'title', label: 'Titel', value: v.title, required: true },
    { name: 'category', label: 'Kategorie', type: 'select', value: v.category, options: CATEGORIES.map((c) => ({ value: c.id, label: c.label })), half: true },
    { name: 'date', label: 'Datum', type: 'date', value: v.date || todayISO(), half: true },
    { name: 'sender', label: 'Absender', value: v.sender, half: true },
    { name: 'amount', label: 'Betrag (€)', type: 'money', value: v.amount, half: true },
    { name: 'tags', label: 'Schlagworte', value: (v.tags || []).join(', '), placeholder: 'z. B. Steuer 2026, Auto', hint: 'Mit Komma trennen' },
    { name: 'note', label: 'Notiz', type: 'textarea', value: v.note },
  ];
}

export const readTags = (s) => [...new Set(String(s || '').split(',').map((t) => t.trim()).filter(Boolean))];

export const actions = {
  async capture() {
    const files = await pickFiles({ accept: 'image/*', multiple: false, capture: 'environment' });
    if (!files.length) return false;
    await addFiles(files);
  },
  async pick() {
    const files = await pickFiles({ accept: 'image/*', multiple: true });
    if (!files.length) return false;
    await addFiles(files);
  },
  async 'edit-page'(el) {
    if (!(await editDraftPage(el.dataset.id))) return false;
  },
  async 'del-page'(el) {
    if (!confirm('Seite löschen?')) return false;
    await removeDraftPage(el.dataset.id);
  },
  async 'move-page'(el) {
    await moveDraftPage(el.dataset.id, Number(el.dataset.dir));
  },
  async discard() {
    if (!confirm('Alle Seiten dieses Scans verwerfen?')) return false;
    await clearDraft();
  },
  async finish() {
    const pages = await draftPages();
    if (!pages.length) return false;
    const settings = await getSettings();
    const ocr = settings.ocr ? await runOcr(pages.map(pageImage)) : [];
    const text = ocr.map((o) => o?.text || '').join('\n\n');
    const s = suggest(text);
    const found = [s.date && 'Datum', s.sender && 'Absender', s.amount != null && 'Betrag', s.category !== 'sonstiges' && 'Kategorie'].filter(Boolean);
    const intro = !settings.ocr
      ? 'Texterkennung ist ausgeschaltet (Mehr → Einstellungen).'
      : !text.trim()
        ? 'Es wurde kein Text erkannt. Bitte die Angaben selbst eintragen.'
        : found.length
          ? `Automatisch erkannt: ${found.join(', ')}. Bitte prüfen.`
          : 'Text erkannt, aber keine eindeutigen Angaben gefunden. Bitte ergänzen.';
    const vals = await formDialog({ title: 'Ablegen', fields: metaFields(s), submitLabel: 'Ablegen', intro: esc(intro) });
    if (!vals) {
      toast('Der Scan bleibt erhalten.');
      return false;
    }
    const meta = {
      title: vals.title,
      category: vals.category,
      date: vals.date,
      sender: vals.sender,
      amount: vals.amount == null || Number.isNaN(vals.amount) ? null : vals.amount,
      tags: readTags(vals.tags),
      note: vals.note,
    };
    if (settings.saveMode === 'app') {
      const doc = await saveDraftAsDoc(meta, ocr);
      location.hash = `#/doc?id=${doc.id}&neu=1`;
      toast('In der App gespeichert');
      return false;
    }
    // Noch im Tipp auf „Ablegen“: Zwischenablage beschreiben und Kurzbefehl starten.
    const { doc, result } = await saveToIcloud(() => saveDraftAsDoc(meta, ocr), settings);
    location.hash = `#/doc?id=${doc.id}&neu=1`;
    toast(result === 'shortcut' ? 'Wird in iCloud abgelegt …' : result === 'shared' ? 'Abgelegt' : 'In der App gespeichert');
    return false;
  },
};
