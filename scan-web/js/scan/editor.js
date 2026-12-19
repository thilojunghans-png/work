// Vollbild-Editor für eine Seite: 1. Ecken setzen (Zuschnitt), 2. Filter und Drehung wählen.
import { esc, toast } from '../util.js';
import { icon } from '../icons.js';
import { FILTERS } from '../config.js';
import { scaledCopy, detectCorners, defaultCorners, fullCorners, warp, applyFilter, rotate } from './image.js';

const PREVIEW_MAX = 1400;
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

/**
 * Öffnet den Editor.
 * @param {HTMLCanvasElement} source Quellbild
 * @param {{corners?, rotation?, filter?, autoDetect?, maxDim}} opts
 * @returns {Promise<null | {corners, rotation, filter, canvas}>}
 */
export function editPage(source, opts) {
  return new Promise((resolve) => {
    const preview = scaledCopy(source, PREVIEW_MAX);
    const ps = preview.width / source.width; // Quelle → Vorschau
    let detected = null;
    let corners;
    if (opts.corners) corners = opts.corners.map((c) => ({ x: c.x * ps, y: c.y * ps }));
    else {
      detected = opts.autoDetect === false ? null : detectCorners(preview);
      corners = detected || defaultCorners(preview.width, preview.height);
    }
    let rotation = opts.rotation || 0;
    let filter = opts.filter || 'dokument';
    let warped = null; // entzerrtes Bild in voller Auflösung (ohne Filter/Drehung)
    let warpedKey = '';
    let stage = 'crop';

    const dlg = document.createElement('dialog');
    dlg.className = 'editor';
    dlg.innerHTML = `
      <header class="editor-head">
        <button type="button" class="btn-text" data-e="cancel">Abbrechen</button>
        <h2 data-e="title">Zuschneiden</h2>
        <button type="button" class="btn-text strong" data-e="next">Weiter</button>
      </header>
      <div class="editor-stage">
        <div class="crop-wrap" data-e="cropwrap">
          <svg class="crop-svg" data-e="svg"></svg>
        </div>
        <div class="result-wrap" data-e="resultwrap" hidden></div>
        <canvas class="loupe" width="120" height="120" data-e="loupe" hidden></canvas>
        <div class="busy" data-e="busy" hidden><span class="spinner"></span><span data-e="busytext">Wird bearbeitet …</span></div>
      </div>
      <footer class="editor-tools" data-e="tools-crop">
        <button type="button" class="tool" data-e="auto">${icon('magic')}<span>Automatisch</span></button>
        <button type="button" class="tool" data-e="full">${icon('maximize')}<span>Ganzes Bild</span></button>
      </footer>
      <footer class="editor-tools col" data-e="tools-result" hidden>
        <div class="chips filter-chips">${FILTERS.map((f) => `<button type="button" class="chip" data-filter="${f.id}">${esc(f.label)}</button>`).join('')}</div>
        <div class="tool-row">
          <button type="button" class="tool" data-e="back">${icon('crop')}<span>Zuschnitt</span></button>
          <button type="button" class="tool" data-e="rotl">${icon('rotl')}<span>Links drehen</span></button>
          <button type="button" class="tool" data-e="rotr">${icon('rotr')}<span>Rechts drehen</span></button>
        </div>
      </footer>`;
    document.body.appendChild(dlg);
    const $ = (k) => dlg.querySelector(`[data-e="${k}"]`);
    const cropWrap = $('cropwrap');
    const svg = $('svg');
    preview.className = 'crop-canvas';
    cropWrap.insertBefore(preview, svg);
    svg.setAttribute('viewBox', `0 0 ${preview.width} ${preview.height}`);
    const loupe = $('loupe');

    const setBusy = (on, text) => {
      $('busy').hidden = !on;
      if (text) $('busytext').textContent = text;
    };

    // ---- Zuschnitt ----
    function drawOverlay() {
      const pts = corners.map((c) => `${c.x},${c.y}`).join(' ');
      const r = Math.max(preview.width, preview.height) / 45;
      svg.innerHTML = `
        <path class="crop-shade" fill-rule="evenodd" d="M0 0H${preview.width}V${preview.height}H0Z M${corners.map((c) => `${c.x} ${c.y}`).join(' L')}Z"/>
        <polygon class="crop-line" points="${pts}" style="stroke-width:${r / 4}"/>
        ${corners
          .map(
            (c, i) => `<circle class="crop-hit" data-i="${i}" cx="${c.x}" cy="${c.y}" r="${r * 2.4}"/>
                       <circle class="crop-handle" cx="${c.x}" cy="${c.y}" r="${r}" style="stroke-width:${r / 3}"/>`,
          )
          .join('')}`;
    }

    function toImage(e) {
      const rect = preview.getBoundingClientRect();
      return {
        x: Math.min(preview.width, Math.max(0, ((e.clientX - rect.left) / rect.width) * preview.width)),
        y: Math.min(preview.height, Math.max(0, ((e.clientY - rect.top) / rect.height) * preview.height)),
      };
    }

    function drawLoupe(p, e) {
      const g = loupe.getContext('2d');
      const z = 2.5;
      const rect = preview.getBoundingClientRect();
      const perCss = preview.width / rect.width; // Bildpixel je CSS-Pixel
      const srcSize = (120 / z) * perCss;
      g.fillStyle = '#000';
      g.fillRect(0, 0, 120, 120);
      g.drawImage(preview, p.x - srcSize / 2, p.y - srcSize / 2, srcSize, srcSize, 0, 0, 120, 120);
      g.strokeStyle = '#2f9be0';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(60, 48); g.lineTo(60, 72); g.moveTo(48, 60); g.lineTo(72, 60);
      g.stroke();
      // Lupe auf die andere Seite des Fingers legen.
      const stageRect = dlg.querySelector('.editor-stage').getBoundingClientRect();
      const left = e.clientX - stageRect.left < stageRect.width / 2;
      loupe.style.left = left ? 'auto' : '12px';
      loupe.style.right = left ? '12px' : 'auto';
      loupe.hidden = false;
    }

    let dragIdx = -1;
    svg.addEventListener('pointerdown', (e) => {
      const hit = e.target.closest('.crop-hit');
      if (!hit) return;
      dragIdx = Number(hit.dataset.i);
      svg.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    svg.addEventListener('pointermove', (e) => {
      if (dragIdx < 0) return;
      const p = toImage(e);
      corners[dragIdx] = p;
      drawOverlay();
      drawLoupe(p, e);
    });
    const endDrag = () => {
      dragIdx = -1;
      loupe.hidden = true;
    };
    svg.addEventListener('pointerup', endDrag);
    svg.addEventListener('pointercancel', endDrag);

    // ---- Ergebnis ----
    async function ensureWarped() {
      const key = corners.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(';');
      if (warped && key === warpedKey) return;
      setBusy(true, 'Wird entzerrt …');
      await nextFrame();
      const full = corners.map((c) => ({ x: c.x / ps, y: c.y / ps }));
      warped = warp(source, full, opts.maxDim);
      warpedKey = key;
    }

    let resultCanvas = null;
    async function renderResult() {
      setBusy(true, 'Filter wird angewendet …');
      await nextFrame();
      resultCanvas = rotate(applyFilter(warped, filter), rotation);
      const wrap = $('resultwrap');
      wrap.innerHTML = '';
      resultCanvas.className = 'result-canvas';
      wrap.appendChild(resultCanvas);
      dlg.querySelectorAll('[data-filter]').forEach((b) => b.classList.toggle('active', b.dataset.filter === filter));
      setBusy(false);
    }

    async function showStage(s) {
      stage = s;
      const crop = s === 'crop';
      cropWrap.hidden = !crop;
      $('resultwrap').hidden = crop;
      $('tools-crop').hidden = !crop;
      $('tools-result').hidden = crop;
      $('title').textContent = crop ? 'Zuschneiden' : 'Aufbereiten';
      $('next').textContent = crop ? 'Weiter' : 'Übernehmen';
      if (!crop) {
        await ensureWarped();
        await renderResult();
      }
    }

    const finish = (val) => {
      dlg.close();
      dlg.remove();
      resolve(val);
    };

    dlg.addEventListener('click', async (e) => {
      const f = e.target.closest('[data-filter]');
      if (f) {
        filter = f.dataset.filter;
        await renderResult();
        return;
      }
      const k = e.target.closest('[data-e]')?.dataset.e;
      try {
        if (k === 'cancel') finish(null);
        else if (k === 'auto') {
          detected = detected || detectCorners(preview);
          corners = detected ? detected.map((c) => ({ ...c })) : defaultCorners(preview.width, preview.height);
          drawOverlay();
          if (!detected) dlg.querySelector('[data-e="title"]').textContent = 'Kein Rand erkannt';
        } else if (k === 'full') {
          corners = fullCorners(preview.width, preview.height);
          drawOverlay();
        } else if (k === 'back') await showStage('crop');
        else if (k === 'rotl' || k === 'rotr') {
          rotation = (rotation + (k === 'rotl' ? 3 : 1)) % 4;
          await renderResult();
        } else if (k === 'next') {
          if (stage === 'crop') await showStage('result');
          else finish({ corners: corners.map((c) => ({ x: c.x / ps, y: c.y / ps })), rotation, filter, canvas: resultCanvas });
        }
      } catch (err) {
        console.error(err);
        setBusy(false);
        toast(`Fehler bei der Bildbearbeitung: ${err.message}`);
      }
    });
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      finish(null);
    });

    drawOverlay();
    dlg.showModal();
    // Bei bereits bearbeiteten Seiten direkt die Aufbereitung zeigen.
    if (opts.startWithResult) showStage('result');
  });
}
