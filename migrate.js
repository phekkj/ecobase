// Migração única: copia os dados da versão antiga (IndexedDB local) para a conta no Firestore.
Fin.legacy = (() => {
  const NAME = 'cofre-financas', STORES = ['accounts', 'categories', 'transactions', 'cards'];

  const openOld = () => new Promise((res, rej) => {
    const r = indexedDB.open(NAME);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const readAll = (d, s) => new Promise((res, rej) => {
    if (!d.objectStoreNames.contains(s)) return res([]);
    const q = d.transaction(s).objectStore(s).getAll();
    q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
  });

  // Retorna os dados locais ou null se não existir banco antigo / estiver vazio.
  async function read() {
    try {
      if (!indexedDB.databases || !(await indexedDB.databases()).some(x => x.name === NAME)) return null;
      const d = await openOld(), out = {};
      for (const s of STORES) out[s] = await readAll(d, s);
      d.close();
      return out.accounts.length || out.transactions.length ? out : null;
    } catch (e) { console.error(e); return null; }
  }

  async function run(data) {
    // As categorias padrão recém-criadas são substituídas pelas do banco antigo (evita duplicadas).
    for (const c of Fin.state.categories) await Fin.DB.del('categories', c.id);
    for (const s of STORES) if (data[s].length) await Fin.DB.batch(s, data[s]);
    await Fin.reload();
    Fin.toast('Dados copiados para a sua conta.');
  }

  return { read, run };
})();
