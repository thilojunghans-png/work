// Ablage in iCloud Drive über einen iOS-Kurzbefehl, ohne Teilen-Menü.
// Ablauf: Die PDF kommt als Base64-Text in die Zwischenablage, dann startet die App den
// Kurzbefehl per shortcuts://-Link. Der Kurzbefehl decodiert sie und sichert sie im Ordner.
// Wichtig: Die Zwischenablage muss noch im Tipp (Nutzergeste) beschrieben werden. Safari erlaubt
// dafür ein ClipboardItem mit Promise, so dass die PDF erst danach erzeugt werden darf.
import { settingsNow, getPdf, markSaved } from './store.js';
import { fileName } from './scan/classify.js';
import { shareOrDownload } from './util.js';

export const DEFAULT_SHORTCUT = 'Scan ablegen';

async function toBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export const shortcutUrl = (name, file) =>
  `shortcuts://run-shortcut?name=${encodeURIComponent(name)}&input=text&text=${encodeURIComponent(file)}`;

/**
 * Legt ein Dokument in iCloud ab. MUSS synchron aus einem Tipp heraus aufgerufen werden.
 * @param {() => Promise<object>} getDocument liefert das (ggf. gerade gespeicherte) Dokument
 * @returns {Promise<{doc: object, result: 'shortcut' | 'shared' | 'cancel' | 'blocked' | 'download'}>}
 */
export function saveToIcloud(getDocument, s = settingsNow()) {
  let doc;
  const docPromise = getDocument().then((d) => (doc = d));
  const canClipboard = !!(window.ClipboardItem && navigator.clipboard?.write);

  if (s.saveMode === 'shortcut' && canClipboard) {
    // Gleich im Tipp starten, Inhalt folgt asynchron.
    const textPromise = docPromise.then(async (d) => new Blob([await toBase64(await getPdf(d))], { type: 'text/plain' }));
    const write = navigator.clipboard.write([new ClipboardItem({ 'text/plain': textPromise })]);
    return write.then(
      async () => {
        await markSaved(doc);
        location.href = shortcutUrl(s.shortcutName || DEFAULT_SHORTCUT, fileName(doc).replace(/\.pdf$/, ''));
        return { doc, result: 'shortcut' };
      },
      async () => {
        await docPromise;
        return fallbackShare(doc);
      },
    );
  }
  return docPromise.then(fallbackShare);
}

async function fallbackShare(doc) {
  const result = await shareOrDownload(await getPdf(doc), fileName(doc), { fallback: false });
  if (result === 'shared') await markSaved(doc);
  return { doc, result };
}
