Fin.views.transactions = (() => {
  const U = Fin.U;
  const TYPES = { expense: 'Despesa', income: 'Receita', transfer: 'Transferência' };
  const filt = { q: '', type: '', account: '' };
  const catName = id => (Fin.state.categories.find(c => c.id === id) || {}).name || '—';
  const cardName = id => (Fin.state.cards.find(c => c.id === id) || {}).name || '—';
  const accName = id => (Fin.state.accounts.find(a => a.id === id) || {}).name || '—';

  function form(tx) {
    if (!Fin.state.accounts.length) { Fin.toast('Cadastre uma conta antes de lançar movimentações.', 'err'); location.hash = '#accounts'; return; }
    const t = tx || { type: 'expense', description: '', amount: 0, date: U.today(), categoryId: '', accountId: Fin.state.accounts[0].id, toAccountId: '', notes: '' };
    const accOpts = sel => Fin.state.accounts.map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${U.esc(a.name)}</option>`).join('');
    Fin.modal(tx ? 'Editar movimentação' : 'Nova movimentação', `
      <label>Tipo</label><select name="type" id="fType">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${t.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <label>Descrição</label><input name="description" value="${U.esc(t.description)}" maxlength="80">
      <div class="two"><div><label>Valor (R$)</label><input name="amount" inputmode="decimal" value="${t.amount ? (t.amount / 100).toFixed(2).replace('.', ',') : ''}" placeholder="0,00"></div>
      <div><label>Data</label><input type="date" name="date" value="${t.date}"></div></div>
      <label id="lAcc">Conta</label><select name="accountId">${accOpts(t.accountId)}</select>
      <div id="toBox"><label>Conta de destino</label><select name="toAccountId">${accOpts(t.toAccountId)}</select></div>
      <div id="catBox"><label>Categoria</label><select name="categoryId" id="fCat"></select>
      <input name="newCat" id="newCat" placeholder="Nome da nova categoria" hidden style="margin-top:8px"></div>
      <label>Observações (opcional)</label><textarea name="notes" rows="2">${U.esc(t.notes)}</textarea>`,
    async fd => {
      const type = fd.get('type'), amount = U.parse(fd.get('amount')), desc = fd.get('description').trim(), date = fd.get('date');
      if (!desc) return 'Informe a descrição.';
      if (isNaN(amount) || amount <= 0) return 'Informe um valor maior que zero.';
      if (!date) return 'Informe a data.';
      const o = { id: t.id || U.uid(), type, description: desc, amount, date, accountId: fd.get('accountId'), notes: fd.get('notes').trim(), categoryId: '', toAccountId: '' };
      if (type === 'transfer') {
        o.toAccountId = fd.get('toAccountId');
        if (o.toAccountId === o.accountId) return 'Origem e destino devem ser contas diferentes.';
      } else {
        let cid = fd.get('categoryId');
        if (cid === '__new') {
          const n = fd.get('newCat').trim();
          if (!n) return 'Informe o nome da nova categoria.';
          const ex = Fin.state.categories.find(c => c.name.toLowerCase() === n.toLowerCase());
          cid = ex ? ex.id : U.uid();
          if (!ex) await Fin.DB.put('categories', { id: cid, name: n, kind: type });
        }
        if (!cid) return 'Selecione uma categoria.';
        o.categoryId = cid;
      }
      await Fin.DB.put('transactions', o);
      await Fin.reload(); Fin.toast('Movimentação salva.');
    });
    const sync = () => {
      const ty = Fin.$('#fType').value, box = Fin.$('#catBox');
      Fin.$('#toBox').hidden = ty !== 'transfer'; box.hidden = ty === 'transfer';
      Fin.$('#lAcc').textContent = ty === 'transfer' ? 'Conta de origem' : 'Conta';
      const cats = Fin.state.categories.filter(c => c.kind === ty || c.kind === 'both');
      Fin.$('#fCat').innerHTML = `<option value="">Selecione…</option>` + cats.map(c => `<option value="${c.id}" ${c.id === t.categoryId ? 'selected' : ''}>${U.esc(c.name)}</option>`).join('') + `<option value="__new">+ Nova categoria…</option>`;
    };
    Fin.$('#fType').onchange = sync; sync();
    Fin.$('#fCat').onchange = e => { Fin.$('#newCat').hidden = e.target.value !== '__new'; };
  }

  function remove(id) {
    const tx = Fin.state.txs.find(t => t.id === id);
    const ids = tx && tx.groupId ? Fin.state.txs.filter(t => t.groupId === tx.groupId).map(t => t.id) : [id];
    const paid = tx && tx.cardId && tx.type === 'expense' && Fin.state.txs.some(p => p.type === 'cardpay' && p.cardId === tx.cardId && ids.some(i => Fin.state.txs.find(x => x.id === i).invoiceKey === p.invoiceKey));
    if (paid) return Fin.toast('Há pagamento registrado em uma fatura desta compra. Exclua o pagamento antes.', 'err');
    Fin.confirm(ids.length > 1 ? `Excluir esta compra e suas ${ids.length} parcelas?` : 'Excluir esta movimentação?', async () => { for (const i of ids) await Fin.DB.del('transactions', i); await Fin.reload(); Fin.toast('Movimentação excluída.'); });
  }

  function render(el) {
    const q = filt.q.toLowerCase();
    const rows = Fin.calc.monthTxs().filter(t =>
      (!filt.type || t.type === filt.type) && (!filt.account || t.accountId === filt.account || t.toAccountId === filt.account) &&
      (!q || t.description.toLowerCase().includes(q) || catName(t.categoryId).toLowerCase().includes(q)))
      .sort((a, b) => b.date.localeCompare(a.date));
    el.innerHTML = `<div class="row between"><h2>Movimentações</h2><button class="btn" id="addTx">+ Nova</button></div>
      <div class="row"><input id="fq" placeholder="Pesquisar descrição ou categoria" value="${U.esc(filt.q)}">
      <select id="ft"><option value="">Todos os tipos</option>${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${filt.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <select id="fa"><option value="">Todas as contas</option>${Fin.state.accounts.map(a => `<option value="${a.id}" ${filt.account === a.id ? 'selected' : ''}>${U.esc(a.name)}</option>`).join('')}</select></div>
      ${rows.length ? `<div class="card tbl"><table><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Conta</th><th class="num">Valor</th><th></th></tr>${rows.map(t => `
        <tr><td>${U.br(t.date)}</td><td>${U.esc(t.description)}</td>
        <td>${t.type === 'transfer' ? 'Transferência' : U.esc(catName(t.categoryId))}</td>
        <td>${t.cardId && t.type === 'expense' ? '💳 ' + U.esc(cardName(t.cardId)) : U.esc(accName(t.accountId))}${t.type === 'transfer' ? ' → ' + U.esc(accName(t.toAccountId)) : ''}</td>
        <td class="num">${t.type === 'transfer' ? U.fmt(t.amount) : `<span class="${t.type === 'income' ? 'pos' : 'neg'}">${t.type === 'income' ? '+' : '−'} ${U.fmt(t.amount)}</span>`}</td>
        <td class="num">${t.cardId ? '' : `<button class="btn ghost sm" data-e="${t.id}">Editar</button> `}<button class="btn danger sm" data-d="${t.id}">Excluir</button></td></tr>`).join('')}</table></div>`
        : `<div class="card empty">Nenhuma movimentação encontrada neste período.</div>`}`;
    el.querySelector('#addTx').onclick = () => form();
    el.querySelector('#fq').oninput = e => { filt.q = e.target.value; render(el); const i = el.querySelector('#fq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); };
    el.querySelector('#ft').onchange = e => { filt.type = e.target.value; render(el); };
    el.querySelector('#fa').onchange = e => { filt.account = e.target.value; render(el); };
    el.querySelectorAll('[data-e]').forEach(b => b.onclick = () => form(Fin.state.txs.find(t => t.id === b.dataset.e)));
    el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => remove(b.dataset.d));
  }
  return { render, form };
})();
