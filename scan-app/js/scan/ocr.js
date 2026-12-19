// Texterkennung mit Tesseract.js (läuft komplett auf dem Gerät, Dateien liegen in vendor/).

let loader;
let workerPromise;
let idleTimer;
let progressCb = null;

const abs = (p) => new URL(p, document.baseURI).href;

function loadScript() {
  if (!loader) {
    loader = new Promise((resolve, reject) => {
      if (window.Tesseract) return resolve(window.Tesseract);
      const s = document.createElement('script');
      s.src = abs('vendor/tesseract/tesseract.min.js');
      s.onload = () => resolve(window.Tesseract);
      s.onerror = () => {
        loader = null;
        reject(new Error('Texterkennung konnte nicht geladen werden'));
      };
      document.head.appendChild(s);
    });
  }
  return loader;
}

async function getWorker() {
  clearTimeout(idleTimer);
  if (!workerPromise) {
    workerPromise = (async () => {
      const T = await loadScript();
      return T.createWorker('deu', T.OEM ? T.OEM.LSTM_ONLY : 1, {
        workerPath: abs('vendor/tesseract/worker.min.js'),
        corePath: abs('vendor/tesseract/core'),
        langPath: abs('vendor/tesseract/lang'),
        workerBlobURL: false,
        logger: (m) => progressCb?.(m),
      });
    })().catch((e) => {
      workerPromise = null;
      throw e;
    });
  }
  return workerPromise;
}

// Nach zwei Minuten ohne Auftrag Speicher freigeben.
function scheduleIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(async () => {
    const w = workerPromise;
    workerPromise = null;
    if (w) (await w).terminate().catch(() => {});
  }, 120000);
}

/**
 * Erkennt den Text eines Seitenbildes.
 * @returns {Promise<{text: string, words: {t: string, x0: number, y0: number, x1: number, y1: number}[], confidence: number}>}
 */
export async function recognize(blob, onProgress) {
  progressCb = onProgress;
  try {
    const worker = await getWorker();
    const { data } = await worker.recognize(blob, {}, { text: true, blocks: true });
    const words = [];
    for (const b of data.blocks || [])
      for (const p of b.paragraphs || [])
        for (const l of p.lines || [])
          for (const w of l.words || []) {
            const t = (w.text || '').trim();
            if (t && w.confidence > 15) words.push({ t, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 });
          }
    return { text: (data.text || '').trim(), words, confidence: data.confidence || 0 };
  } finally {
    progressCb = null;
    scheduleIdle();
  }
}
