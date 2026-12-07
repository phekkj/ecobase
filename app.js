(() => {
  const U = Fin.U;
  const $ = (s, r = document) => r.querySelector(s);
  Fin.$ = $;
  Fin.views = Fin.views || {};
  Fin.state = Fin.state || { month: U.today().slice(0, 7), accounts: [], categories: [], txs: [], cards: [] };

  Fin.toast = (msg, type = 'ok') => {
    const t = document.createElement('div');
    t.className = 'toast ' + (type === 'err' ? 'err' : '');
    t.textContent = msg; $('#toasts').append(t);
    setTimeout(() => t.remove(), 3200);
  };

  Fin.close = () => { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; };
  Fin.modal = (title, body, onSubmit, okLabel = 'Salvar') => {
    const m = $('#modal');
    m.innerHTML = `<form class="box" novalidate><h3>${title}</h3>${body}<p class="err" id="mErr"></p>
      <div class="actions"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn">${okLabel}</button></div></form>`;
    m.hidden = false;
    m.querySelector('[data-close]').onclick = Fin.close;
    m.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      try { const err = await onSubmit(new FormData(e.target)); if (err) $('#mErr').textContent = err; else Fin.close(); }
      catch (x) { console.error(x); $('#mErr').textContent = 'Erro ao salvar. Tente novamente.'; }
    };
  };
  Fin.confirm = (msg, fn) => Fin.modal('Confirmar', `<p>${msg}</p>`, async () => { await fn(); }, 'Confirmar');

  const DEFAULT_CATS = [
    ['Alimentação', 'expense'], ['Transporte', 'expense'], ['Moradia', 'expense'], ['Saúde', 'expense'], ['Educação', 'expense'],
    ['Lazer', 'expense'], ['Compras', 'expense'], ['Assinaturas', 'expense'], ['Salário', 'income'], ['Freelance', 'income'], ['Outros', 'both']
  ];
  async function seed() {
    const flag = (await Fin.DB.getAll('settings')).find(s => s.id === 'seeded');
    if (flag) return;
    await Fin.DB.batch('categories', DEFAULT_CATS.map(([name, kind]) => ({ id: U.uid(), name, kind })));
    await Fin.DB.put('settings', { id: 'seeded', value: true });
  }

  function route() {
    const key = (location.hash || '#dashboard').slice(1);
    const v = Fin.views[key] || Fin.views.dashboard;
    document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + key));
    $('#sidebar').classList.remove('open');
    $('#monthLabel').textContent = U.monthLabel(Fin.state.month);
    v.render($('#view'));
  }

  Fin.reload = async () => {
    const [accounts, categories, txs, cards] = await Promise.all(['accounts', 'categories', 'transactions', 'cards'].map(s => Fin.DB.getAll(s)));
    Object.assign(Fin.state, { cards, accounts: accounts.sort((a, b) => a.name.localeCompare(b.name)), categories: categories.sort((a, b) => a.name.localeCompare(b.name)), txs });
    route();
  };

  let bound = false;
  function bind() {
    if (bound) return; bound = true;
    $('#prevM').onclick = () => { Fin.state.month = U.shiftMonth(Fin.state.month, -1); route(); };
    $('#nextM').onclick = () => { Fin.state.month = U.shiftMonth(Fin.state.month, 1); route(); };
    $('#menuBtn').onclick = () => $('#sidebar').classList.toggle('open');
    $('#quickAdd').onclick = () => Fin.views.transactions.form();
    $('#modal').onclick = e => { if (e.target.id === 'modal') Fin.close(); };
    $('#logout').onclick = () => Fin.Auth.signOut();
    window.addEventListener('hashchange', route);
  }

  async function enter(user) {
    $('#userEmail').textContent = user.email || '';
    try {
      Fin.DB.open(user);
      await seed();
      bind();
      await Fin.reload();
    } catch (e) {
      console.error(e);
      $('#view').innerHTML = '<div class="card empty">Não foi possível acessar seus dados. Verifique a conexão e as regras do Firestore.</div>';
      return;
    }
    // Conta nova e vazia + dados da versão antiga neste navegador: oferece copiar.
    if (!Fin.state.accounts.length && !Fin.state.txs.length) {
      const old = await Fin.legacy.read();
      if (old) Fin.confirm('Encontramos dados salvos neste navegador (versão anterior do app). Copiar para a sua conta?', () => Fin.legacy.run(old));
    }
  }

  Fin.Auth.onChange(user => { if (user) enter(user); else Fin.DB.close(); });
})();
