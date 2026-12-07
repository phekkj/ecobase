Fin.views.accounts = (() => {
  const U = Fin.U;
  const TYPES = { checking: 'Conta corrente', digital: 'Conta digital', cash: 'Dinheiro em espécie', savings: 'Poupança', other: 'Outra' };

  function form(acc) {
    const a = acc || { name: '', type: 'checking', initial: 0 };
    Fin.modal(acc ? 'Editar conta' : 'Nova conta', `
      <label>Nome</label><input name="name" value="${U.esc(a.name)}" maxlength="40">
      <label>Tipo</label><select name="type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${a.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <label>Saldo inicial (R$)</label><input name="initial" inputmode="decimal" value="${(a.initial / 100).toFixed(2).replace('.', ',')}">`,
    async fd => {
      const name = fd.get('name').trim(), initial = U.parse(fd.get('initial') || '0');
      if (!name) return 'Informe o nome da conta.';
      if (isNaN(initial)) return 'Saldo inicial inválido.';
      if (Fin.state.accounts.some(x => x.id !== a.id && x.name.toLowerCase() === name.toLowerCase())) return 'Já existe uma conta com esse nome.';
      await Fin.DB.put('accounts', { id: a.id || U.uid(), name, type: fd.get('type'), initial });
      await Fin.reload(); Fin.toast('Conta salva.');
    });
  }

  async function remove(id) {
    if (Fin.state.txs.some(t => t.accountId === id || t.toAccountId === id)) return Fin.toast('Esta conta tem movimentações e não pode ser excluída.', 'err');
    Fin.confirm('Excluir esta conta?', async () => { await Fin.DB.del('accounts', id); await Fin.reload(); Fin.toast('Conta excluída.'); });
  }

  function render(el) {
    const list = Fin.state.accounts;
    el.innerHTML = `<div class="row between"><h2>Contas</h2><button class="btn" id="addAcc">+ Nova conta</button></div>` +
      (list.length ? `<div class="card tbl"><table><tr><th>Nome</th><th>Tipo</th><th class="num">Saldo</th><th></th></tr>${list.map(a => `
        <tr><td>${U.esc(a.name)}</td><td>${TYPES[a.type]}</td><td class="num">${U.money(Fin.calc.balance(a))}</td>
        <td class="num"><button class="btn ghost sm" data-e="${a.id}">Editar</button> <button class="btn danger sm" data-d="${a.id}">Excluir</button></td></tr>`).join('')}</table></div>`
        : `<div class="card empty">Nenhuma conta cadastrada. Crie sua primeira conta para começar.</div>`);
    el.querySelector('#addAcc').onclick = () => form();
    el.querySelectorAll('[data-e]').forEach(b => b.onclick = () => form(list.find(a => a.id === b.dataset.e)));
    el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => remove(b.dataset.d));
  }
  return { render, form };
})();
