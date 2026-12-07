// Camada de persistência (IndexedDB). Cada operação roda em uma transação própria.
Fin.DB = (() => {
  const NAME = 'cofre-financas', VERSION = 2;
  const STORES = ['accounts', 'categories', 'transactions', 'settings', 'cards'];
  let db;

  function open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(NAME, VERSION);
      r.onupgradeneeded = () => {
        const d = r.result;
        STORES.forEach(s => {
          if (d.objectStoreNames.contains(s)) return;
          const st = d.createObjectStore(s, { keyPath: 'id' });
          if (s === 'transactions') st.createIndex('date', 'date');
        });
      };
      r.onsuccess = () => { db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  }

  function run(stores, mode, fn) {
    return new Promise((res, rej) => {
      const t = db.transaction(stores, mode);
      const out = fn(t);
      t.oncomplete = () => res(out && out.result);
      t.onerror = t.onabort = () => rej(t.error);
    });
  }

  return {
    open,
    getAll: s => run(s, 'readonly', t => t.objectStore(s).getAll()),
    put: (s, o) => run(s, 'readwrite', t => t.objectStore(s).put(o)),
    del: (s, id) => run(s, 'readwrite', t => t.objectStore(s).delete(id)),
    // Várias gravações atômicas (tudo ou nada), base para parcelas, backup etc.
    batch: (s, items) => run(s, 'readwrite', t => { items.forEach(o => t.objectStore(s).put(o)); }),
    get: (s, id) => run(s, 'readonly', t => t.objectStore(s).get(id))
  };
})();
