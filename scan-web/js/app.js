// App-Shell: Routing, Aktionen, Tab-Leiste.
import { takeViewUrls, toast } from './util.js';
import { icon } from './icons.js';
import { APP_NAME } from './config.js';
import * as home from './views/home.js';
import * as scan from './views/scan.js';
import * as doc from './views/doc.js';
import * as mehr from './views/mehr.js';

const routes = {
  home: home.render,
  scan: scan.render,
  doc: doc.render,
  mehr: mehr.render,
  icloud: mehr.renderIcloud,
};

const actions = { ...home.actions, ...scan.actions, ...doc.actions, ...mehr.actions };

const $ = (id) => document.getElementById(id);
let rendering = Promise.resolve();
let busy = false;

export function refresh() {
  rendering = rendering.then(render).catch((e) => {
    console.error(e);
    toast(`Fehler: ${e.message}`);
  });
  return rendering;
}

async function render() {
  const hash = location.hash.replace(/^#\/?/, '') || 'home';
  const [path, query] = hash.split('?');
  const route = routes[path] || routes.home;
  const revokeOld = takeViewUrls();
  const view = await route(new URLSearchParams(query || ''));
  $('view').innerHTML = view.html;
  revokeOld();
  $('title').textContent = view.title;
  document.title = view.title === 'Ablage' ? APP_NAME : `${view.title} · ${APP_NAME}`;
  const back = $('back');
  back.hidden = !view.back;
  back.dataset.href = view.back || '';
  const fab = $('fab');
  fab.hidden = !view.fab;
  if (view.fab) {
    fab.dataset.action = view.fab.action;
    fab.innerHTML = icon(view.fab.icon || 'plus');
    fab.setAttribute('aria-label', view.fab.label);
  }
  const tab = view.tab || path.split('/')[0];
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
}

window.addEventListener('hashchange', () => {
  window.scrollTo(0, 0);
  refresh();
});

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.action];
  if (!fn) return;
  e.preventDefault();
  if (busy) return; // Bildbearbeitung läuft noch
  busy = true;
  try {
    const changed = await fn(el, e);
    if (changed !== false) await refresh();
  } catch (err) {
    console.error(err);
    toast(`Fehler: ${err.message}`);
  } finally {
    busy = false;
  }
});

document.addEventListener('change', async (e) => {
  const el = e.target.closest('[data-change]');
  if (!el) return;
  const fn = actions[el.dataset.change];
  if (fn) {
    await fn(el, e);
    await refresh();
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'search') home.filterList(e.target.value);
});

$('back').addEventListener('click', () => {
  location.hash = $('back').dataset.href || '#/home';
});

if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

refresh();
