// Mehr: Einstellungen, Speicher, Backup und Anleitung.
import { esc, fmtSize, toast, shareOrDownload, pickFiles, todayISO } from '../util.js';
import { icon } from '../icons.js';
import { FILTERS, QUALITY, APP_NAME } from '../config.js';
import { getSettings, saveSettings, listDocs } from '../store.js';
import { createBackup, restoreBackup } from '../backup.js';

const select = (key, value, options) =>
  `<select data-change="setting" data-key="${key}">${options
    .map(([v, l]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(l)}</option>`)
    .join('')}</select>`;

const toggle = (key, value) => `<input type="checkbox" class="switch" data-change="setting" data-key="${key}"${value ? ' checked' : ''}>`;

export async function render() {
  const [s, docs] = await Promise.all([getSettings(), listDocs()]);
  let storage = '';
  try {
    const est = await navigator.storage?.estimate?.();
    if (est) storage = `${fmtSize(est.usage)} belegt`;
  } catch {}
  const persisted = (await navigator.storage?.persisted?.().catch(() => false)) || false;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;

  return {
    title: 'Mehr',
    html: `
      ${standalone ? '' : `<div class="notice warn">${icon('alert')}<span>Für dauerhaftes Speichern: In Safari <b>Teilen → „Zum Home-Bildschirm“</b> wählen und die App von dort starten.</span></div>`}
      <section class="card">
        <div class="card-head"><h3>Scannen</h3></div>
        <ul class="list compact settings">
          <li class="row"><span class="grow"><strong>Texterkennung</strong><small>Text erkennen, Angaben vorschlagen, PDF durchsuchbar machen</small></span>${toggle('ocr', s.ocr)}</li>
          <li class="row"><span class="grow"><strong>Rand automatisch erkennen</strong><small>Ecken des Blatts beim Zuschneiden vorschlagen</small></span>${toggle('autoDetect', s.autoDetect)}</li>
          <li class="row"><span class="grow"><strong>Nach dem Ablegen teilen</strong><small>Öffnet direkt das Teilen-Menü für die iCloud-Ablage</small></span>${toggle('autoShare', s.autoShare)}</li>
          <li class="row"><span class="grow"><strong>Standardfilter</strong></span>${select('filter', s.filter, FILTERS.map((f) => [f.id, f.label]))}</li>
          <li class="row"><span class="grow"><strong>PDF-Qualität</strong><small>Gilt für neue Scans</small></span>${select('quality', s.quality, Object.entries(QUALITY).map(([k, q]) => [k, q.label]))}</li>
        </ul>
      </section>
      <a class="card tap row-between" href="#/icloud"><span><strong>iCloud-Ablage einrichten</strong><br><small class="muted">Kurzbefehl, der jede PDF direkt in deinen Ordner legt</small></span>${icon('right', 'chev')}</a>
      <section class="card">
        <div class="card-head"><h3>Daten &amp; Backup</h3></div>
        <p class="muted small">${docs.length} ${docs.length === 1 ? 'Dokument' : 'Dokumente'}${storage ? ` · ${esc(storage)}` : ''}${persisted ? ' · dauerhaft gespeichert' : ''}. Alles liegt nur auf diesem Gerät.</p>
        <div class="stack">
          <button type="button" class="btn" data-action="backup">${icon('download')} Backup erstellen</button>
          <button type="button" class="btn" data-action="restore">${icon('upload')} Backup wiederherstellen</button>
        </div>
      </section>
      <section class="card prose">
        <div class="card-head"><h3>So funktioniert's</h3></div>
        <ol>
          <li><b>Scannen</b>: Foto aufnehmen oder aus Fotos/Dateien wählen.</li>
          <li><b>Zuschneiden</b>: Die Ecken werden automatisch gesucht. Mit den Punkten nachjustieren.</li>
          <li><b>Aufbereiten</b>: Filter „Dokument“ macht das Papier weiß und entfernt Schatten. Drehen bei Bedarf.</li>
          <li><b>Ablegen</b>: Die App erkennt Text, Datum, Absender, Betrag und Kategorie und schlägt einen Titel vor.</li>
          <li><b>In Dateien sichern</b>: Im Dokument auf „Teilen“ tippen und „In Dateien sichern“ wählen, z. B. iCloud Drive.</li>
        </ol>
        <p class="muted small">${esc(APP_NAME)} · Version 0.2 · Texterkennung mit Tesseract.js, läuft offline auf dem Gerät.</p>
      </section>`,
  };
}

export const actions = {
  async setting(el) {
    const v = el.type === 'checkbox' ? el.checked : el.value;
    await saveSettings({ [el.dataset.key]: v });
    toast('Gespeichert');
  },
  async backup() {
    toast('Backup wird erstellt …', 0);
    const blob = await createBackup();
    toast('Backup bereit');
    await shareOrDownload(blob, `scan-ablage-backup-${todayISO()}.json`);
    return false;
  },
  async restore() {
    const [file] = await pickFiles({ accept: '.json,.ndjson,application/json', multiple: false });
    if (!file) return false;
    if (!confirm('Alle Dokumente auf diesem Gerät werden durch das Backup ersetzt. Fortfahren?')) return false;
    const n = await restoreBackup(file, (k) => toast(`${k} Einträge …`, 0));
    toast(`Wiederhergestellt (${n} Einträge)`);
  },
};

export function renderIcloud() {
  return {
    title: 'iCloud-Ablage',
    back: '#/mehr',
    tab: 'mehr',
    html: `
      <div class="notice">${icon('info')}<span>Eine Web App darf nicht selbst in iCloud Drive schreiben. Ein Kurzbefehl übernimmt das: Er erscheint im Teilen-Menü und legt die PDF ohne Rückfrage in deinem Ordner ab. Die Einrichtung ist einmalig.</span></div>
      <section class="card prose">
        <div class="card-head"><h3>1. Kurzbefehl anlegen</h3></div>
        <ol>
          <li>App <b>Kurzbefehle</b> öffnen, oben rechts auf <b>+</b> tippen.</li>
          <li>Oben auf den Namen tippen → <b>Umbenennen</b> → „In Ablage sichern“.</li>
          <li><b>Aktion hinzufügen</b> → nach <b>„Datei sichern“</b> suchen und antippen.</li>
          <li>In der Aktion auf den Pfeil <b>›</b> tippen und <b>„Fragen, wo gesichert werden soll“ ausschalten</b>.</li>
          <li>Bei <b>Ziel</b> deinen Ordner wählen, z. B. <i>iCloud Drive › Ablage</i> (der Ordner deiner Mac-Ablage).</li>
          <li><b>„Überschreiben“ ausgeschaltet</b> lassen, dann wird nie eine Datei ersetzt.</li>
          <li>Unten auf das <b>ⓘ</b> tippen → <b>„Im Share-Sheet anzeigen“</b> einschalten. Bei Typen reicht <b>Dateien</b> bzw. <b>PDFs</b>.</li>
          <li>Oben steht nun „Kurzbefehleingabe“ als Eingabe von „Datei sichern“. Fertig.</li>
        </ol>
      </section>
      <section class="card prose">
        <div class="card-head"><h3>2. So legst du ab</h3></div>
        <ol>
          <li>Nach dem Scannen auf <b>Ablegen</b> tippen. Das Teilen-Menü öffnet sich direkt.</li>
          <li><b>„In Ablage sichern“</b> wählen. Die PDF liegt als <i>JJJJ-MM-TT_Firma_Betreff.pdf</i> in deinem Ordner.</li>
          <li>Tipp: Im Teilen-Menü ganz unten <b>Aktionen bearbeiten</b> → den Kurzbefehl zu den Favoriten, dann steht er oben.</li>
        </ol>
        <p class="muted small">Ohne Kurzbefehl geht es auch über „In Dateien sichern“. Dann wählst du den Ordner jedes Mal selbst.</p>
      </section>`,
  };
}
