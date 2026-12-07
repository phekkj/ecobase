// Camada de persistência (Cloud Firestore). Mesma API da versão IndexedDB.
// Estrutura: users/{uid}/{store}/{id}  — cada usuário só enxerga os próprios dados (ver regras do Firestore).
Fin.DB = (() => {
  let db, uid = null;

  const col = s => {
    if (!uid) throw new Error('Usuário não autenticado.');
    return db.collection('users').doc(uid).collection(s);
  };

  return {
    // Chamado após o login.
    open(user) {
      if (!db) {
        db = firebase.firestore();
        db.settings({ ignoreUndefinedProperties: true });
      }
      uid = user.uid;
    },
    close() { uid = null; },

    getAll: async s => (await col(s).get()).docs.map(d => d.data()),
    get: async (s, id) => { const d = await col(s).doc(id).get(); return d.exists ? d.data() : undefined; },
    put: (s, o) => col(s).doc(o.id).set(o),
    del: (s, id) => col(s).doc(id).delete(),

    // Gravação em lote. Cada lote do Firestore é atômico e aceita até 500 operações;
    // acima disso (ex.: importação grande) é dividido em vários lotes.
    batch: async (s, items) => {
      for (let i = 0; i < items.length; i += 400) {
        const b = db.batch();
        items.slice(i, i + 400).forEach(o => b.set(col(s).doc(o.id), o));
        await b.commit();
      }
    }
  };
})();
