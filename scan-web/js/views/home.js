// Ablage: alle Dokumente, Suche im Volltext, Filter nach Kategorie.
import { esc, fmtDate, fmtSize, viewUrl, fmtEUR } from '../util.js';
import { icon } from '../icons.js';
import { CATEGORIES, catById } from '../config.js';
import { listDocs, getThumb, draftPages } from '../store.js';
import { empty } from './common.js';

export async function render(params) {
  const [docs, draft] = await Promise.all([listDocs(), draftPages()]);
  const cat = params.get('cat') || 'alle';
  const counts = {};
  for (const d of docs) counts[d.category] = (counts[d.category] || 0) + 1;
  const shown = cat === 'alle' ? docs : docs.filter((d) => d.category === cat);

  const unsaved = docs.filter((d) => !d.savedAt).length;
  const draftNotice = draft.length
    ? `<a class="notice tap" href="#/scan">${icon('scan')}<span>Angefangener Scan mit ${draft.length} ${draft.length === 1 ? 'Seite' : 'Seiten'}. Tippen zum Fortsetzen.</span></a>`
    : '';

  if (!docs.length) {
    return {
      title: 'Ablage',
      fab: { action: 'go-scan', icon: 'camera', label: 'Scannen' },
      html: `${draftNotice}${empty(
        'scan',
        'Noch keine Dokumente',
        'Fotografiere ein Dokument. Die App schneidet es zu, bereitet es auf, erkennt den Text und legt es als PDF ab.',
        `<a class="btn primary" href="#/scan">${icon('camera')} Erstes Dokument scannen</a>`,
      )}`,
    };
  }

  const chipItems = [['alle', `Alle (${docs.length})`], ...CATEGORIES.filter((c) => counts[c.id]).map((c) => [c.id, `${c.label} (${counts[c.id]})`])];
  const rows = [];
  for (const d of shown) {
    const thumb = await getThumb(d);
    const search = [d.title, d.sender, catById(d.category).label, (d.tags || []).join(' '), d.note, d.text].join(' ').toLowerCase();
    rows.push(`<li><a class="row doc-row" href="#/doc?id=${esc(d.id)}" data-search="${esc(search)}">
      <span class="doc-thumb">${thumb ? `<img src="${viewUrl(thumb)}" alt="" loading="lazy">` : icon('file')}</span>
      <span class="grow"><strong>${esc(d.title)}</strong>
        <small>${esc(fmtDate(d.date))} · ${esc(catById(d.category).label)}${d.amount != null ? ` · ${esc(fmtEUR(d.amount))}` : ''}</small>
        <small class="muted">${d.pages.length} ${d.pages.length === 1 ? 'Seite' : 'Seiten'} · ${esc(fmtSize(d.size))}${d.ocr ? '' : ' · ohne Text'}${d.savedAt ? '' : ' · <span class="warn-text">nicht in iCloud</span>'}</small>
      </span>
      ${icon('right', 'chev')}
    </a></li>`);
  }

  return {
    title: 'Ablage',
    fab: { action: 'go-scan', icon: 'camera', label: 'Scannen' },
    html: `${draftNotice}
      ${unsaved ? `<a class="notice warn" href="#/icloud">${icon('cloud')}<span>${unsaved} ${unsaved === 1 ? 'Dokument ist' : 'Dokumente sind'} noch nicht in iCloud abgelegt.</span></a>` : ''}
      <label class="search">${icon('search')}<input type="search" id="search" placeholder="Suchen (auch im Text der Dokumente)" autocomplete="off"></label>
      <div class="chips">${chipItems
        .map(([v, l]) => `<a class="chip${v === cat ? ' active' : ''}" href="#/home${v === 'alle' ? '' : `?cat=${v}`}">${esc(l)}</a>`)
        .join('')}</div>
      <p class="muted small" id="hits" hidden></p>
      <ul class="list doc-list">${rows.join('')}</ul>`,
  };
}

/** Filtert die Liste beim Tippen, ohne die Ansicht neu zu zeichnen. */
export function filterList(q) {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  let n = 0;
  const rows = document.querySelectorAll('.doc-list [data-search]');
  rows.forEach((a) => {
    const ok = terms.every((t) => a.dataset.search.includes(t));
    a.parentElement.hidden = !ok;
    if (ok) n++;
  });
  const hits = document.getElementById('hits');
  if (hits) {
    hits.hidden = !terms.length;
    hits.textContent = `${n} ${n === 1 ? 'Treffer' : 'Treffer'}`;
  }
}

export const actions = {
  'go-scan': () => {
    location.hash = '#/scan';
    return false;
  },
};
