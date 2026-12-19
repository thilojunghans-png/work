// Dünne Promise-Hülle um IndexedDB. Alle Daten bleiben lokal auf dem Gerät.

const DB_NAME = 'scan-ablage';
const DB_VERSION = 1;

// meta: Einstellungen · docs: abgelegte Dokumente · blobs: PDFs, Seitenbilder, Vorschaubilder · draft: Seiten des laufenden Scans
export const STORES = ['meta', 'docs', 'blobs', 'draft'];
export const BACKUP_STORES = ['meta', 'docs', 'blobs'];

let dbPromise;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const idb = req.result;
        for (const s of STORES) {
          if (!idb.objectStoreNames.contains(s)) idb.createObjectStore(s, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function run(store, mode, fn) {
  const idb = await open();
  return new Promise((resolve, reject) => {
    const t = idb.transaction(store, mode);
    const req = fn(t.objectStore(store));
    let result;
    if (req) req.onsuccess = () => { result = req.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const db = {
  all: (store) => run(store, 'readonly', (s) => s.getAll()),
  keys: (store) => run(store, 'readonly', (s) => s.getAllKeys()),
  get: (store, id) => run(store, 'readonly', (s) => s.get(id)),
  put: (store, obj) => run(store, 'readwrite', (s) => s.put(obj)),
  del: (store, id) => run(store, 'readwrite', (s) => s.delete(id)),
  clear: (store) => run(store, 'readwrite', (s) => s.clear()),
  async getMeta(key, fallback) {
    const r = await db.get('meta', key);
    return r ? r.value : fallback;
  },
  setMeta: (key, value) => db.put('meta', { id: key, value }),
};

// Binärdaten werden als ArrayBuffer gespeichert (robuster in Safari und im Backup).
export async function putBlob(id, blob) {
  await db.put('blobs', { id, type: blob.type, data: await blob.arrayBuffer() });
  return id;
}

export async function getBlob(id) {
  const r = id && (await db.get('blobs', id));
  return r ? new Blob([r.data], { type: r.type }) : null;
}

export const delBlob = (id) => (id ? db.del('blobs', id) : Promise.resolve());
