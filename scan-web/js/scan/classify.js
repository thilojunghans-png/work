// Automatische Auswertung des erkannten Textes: Kategorie, Datum, Absender, Betrag, Titel.
import { CATEGORIES, catById } from '../config.js';
import { isoDate } from '../util.js';

const MONTHS = {
  januar: 1, jan: 1, februar: 2, feb: 2, märz: 3, maerz: 3, mär: 3, mrz: 3, april: 4, apr: 4, mai: 5, juni: 6, jun: 6,
  juli: 7, jul: 7, august: 8, aug: 8, september: 9, sep: 9, sept: 9, oktober: 10, okt: 10, november: 11, nov: 11, dezember: 12, dez: 12,
};

function validDate(y, m, d) {
  if (y < 100) y += y > 50 ? 1900 : 2000;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  const now = new Date();
  if (y < 1980 || dt > new Date(now.getFullYear() + 1, now.getMonth(), now.getDate())) return null;
  return isoDate(dt);
}

/** Alle Datumsangaben im Text mit Position. */
export function findDates(text) {
  const out = [];
  const add = (iso, index) => iso && out.push({ iso, index });
  let m;
  const numeric = /\b(\d{1,2})\s?[./]\s?(\d{1,2})\s?[./]\s?(\d{4}|\d{2})\b/g;
  while ((m = numeric.exec(text))) add(validDate(+m[3], +m[2], +m[1]), m.index);
  const isoRe = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
  while ((m = isoRe.exec(text))) add(validDate(+m[1], +m[2], +m[3]), m.index);
  const words = /\b(\d{1,2})\.?\s+([A-Za-zÄÖÜäöü]{3,9})\.?\s+(\d{4})\b/g;
  while ((m = words.exec(text))) {
    const mon = MONTHS[m[2].toLowerCase()];
    if (mon) add(validDate(+m[3], mon, +m[1]), m.index);
  }
  return out.sort((a, b) => a.index - b.index);
}

/** Wahrscheinliches Dokumentdatum: bevorzugt nach „Datum“, sonst das erste gefundene. */
export function detectDate(text) {
  const dates = findDates(text);
  if (!dates.length) return null;
  const kw = /(rechnungsdatum|belegdatum|ausstellungsdatum|datum|vom|date)\b[^\n\d]{0,20}/gi;
  let m;
  while ((m = kw.exec(text))) {
    const near = dates.find((d) => d.index >= m.index && d.index - m.index < 40);
    if (near) return near.iso;
  }
  return dates[0].iso;
}

const norm = (s) => s.toLowerCase().replace(/[^a-zäöüß0-9\- ]+/g, ' ');

/** Kategorie per Stichwort-Punkten. Liefert {id, score}. */
export function detectCategory(text) {
  const t = ` ${norm(text)} `;
  let best = { id: 'sonstiges', score: 0 };
  for (const c of CATEGORIES) {
    let score = 0;
    for (const [w, weight] of Object.entries(c.words)) {
      const re = new RegExp(`(^|[^a-zäöüß])${w.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')}`, 'g');
      const hits = (t.match(re) || []).length;
      if (hits) score += weight * Math.min(3, hits);
    }
    if (score > best.score) best = { id: c.id, score };
  }
  return best.score >= 3 ? best : { id: 'sonstiges', score: best.score };
}

const ORG = /\b(gmbh|ag|se|kg|ohg|e\.\s?v\.|mbh|gbr|ug|bank|sparkasse|volksbank|versicherung|finanzamt|stadt|gemeinde|krankenkasse|aok|tk|barmer|praxis|kanzlei|stadtwerke|telekom|vodafone|o2|amazon)\b/i;

/** Absender: erste Zeile im oberen Drittel, die nach Firma oder Behörde aussieht. */
export function detectSender(text) {
  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l.length > 2);
  const head = lines.slice(0, Math.max(8, Math.ceil(lines.length / 3)));
  for (const l of head) {
    if (!ORG.test(l)) continue;
    // Absenderzeilen wie „Muster GmbH · Hauptstr. 1 · 12345 Ort“ am Trenner abschneiden.
    let s = l.split(/\s[·•|,–-]\s|\s{2,}|·|•|\|/)[0].trim();
    s = s.replace(/[^\wÄÖÜäöüß&.+\- ]/g, '').trim();
    if (s.length >= 2 && s.length <= 48) return s;
  }
  return '';
}

/** Gesamt- oder Rechnungsbetrag in Euro. */
export function detectAmount(text) {
  const re = /(gesamtbetrag|rechnungsbetrag|endbetrag|gesamtsumme|zu zahlen|zahlbetrag|summe|total|betrag)[^\d\n]{0,25}(\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+,\d{2})/gi;
  let m;
  let last = null;
  while ((m = re.exec(text))) last = m[2];
  if (!last) return null;
  const n = Number(last.replace(/[.\s]/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Fasst alle Erkennungen zu Vorschlägen für das Speicherformular zusammen. */
export function suggest(text) {
  const t = text || '';
  const category = detectCategory(t).id;
  const date = detectDate(t);
  const sender = detectSender(t);
  const amount = detectAmount(t);
  const cat = catById(category);
  const title = [category === 'sonstiges' ? '' : cat.single, sender].filter(Boolean).join(' ') || 'Scan';
  return { category, date, sender, amount, title };
}

/**
 * Dateiname passend zur Mac-Ablage: „JJJJ-MM-TT_Firma_Betreff.pdf“,
 * z. B. „2026-11-03_Stadtwerke Musterstadt GmbH_Rechnung.pdf“. Ohne Absender: „JJJJ-MM-TT_Titel.pdf“.
 */
export function fileName(doc) {
  const clean = (s) => String(s || '').replace(/[\\/:*?"<>|_]+/g, ' ').replace(/\s+/g, ' ').trim();
  const date = doc.date || isoDate(doc.createdAt || Date.now());
  const sender = clean(doc.sender);
  let subject = clean(doc.title);
  if (sender && subject.toLowerCase().includes(sender.toLowerCase())) {
    subject = clean(subject.replace(new RegExp(sender.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ''));
  }
  const parts = [date, sender, subject || (sender ? '' : 'Scan')].filter(Boolean);
  return `${parts.join('_').slice(0, 110)}.pdf`;
}
