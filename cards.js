Fin.views.cards = (() => {
  const U = Fin.U, K = () => Fin.calc;
  const STAT = { open: 'Aberta', partial: 'Parcial', paid: 'Paga' };
  const card = id => Fin.state.cards.find(c => c.id === id);

  function cardForm(c) {
    const x = c || { name: '', institution: '', limit: 0, closingDay: 1, dueDay: 10 };
    Fin.modal(c ? 'Editar cartão' : 'Novo cartão', `
      <label>Nome do cartão</label><input name="name" value="${U.esc(x.name)}" maxlength="40">
      <label>Instituição</label><input name="institution" value="${U.esc(x.institution)}" maxlength="40">
      <label>Limite total (R$)</label><input name="limit" inputmode="decimal" value="${x.limit ? (x.limit / 100).toFixed(2).replace('.', ',') : ''}">
      <div class="two"><div><label>Dia de fechamento</label><input name="closingDay" type="number" min="1" max="31" value="${x.closingDay}"></div>
      <div><label>Dia de vencimento</label><input name="dueDay" type="number" min="1" max="31" value="${x.dueDay}"></div></div>`,
    async fd => {
      const name = fd.get('name').trim(), limit = U.parse(fd.get('limit')), cd = +fd.get('closingDay'), dd = +fd.get('dueDay');
      if (!name) return 'Informe o nome do cartão.';
      if (isNaN(limit) || limit <= 0) return 'Informe um limite válido.';
      if (!(cd >= 1 && cd <= 31) || !(dd >= 1 && dd <= 31)) return 'Dias devem estar entre 1 e 31.';
      if (cd === dd) return 'Fechamento e vencimento não podem ser no mesmo dia.';
      await Fin.DB.put('cards', { id: x.id || U.uid(), name, institution: fd.get('institution').trim(), limit, closingDay: cd, dueDay: dd });
      await Fin.reload(); Fin.toast('Cartão salvo.');
    });
  }

  function purchaseForm(cardId) {
    const cats = Fin.state.categories.filter(c => c.kind === 'expense' || c.kind === 'both');
    Fin.modal('Compra no cartão', `
      <label>Cartão</label><select name="cardId">${Fin.state.cards.map(c => `<option value="${c.id}" ${c.id === cardId ? 'selected' : ''}>${U.esc(c.name)}</option>`).join('')}</select>
      <label>Descrição</label><input name="description" maxlength="80">
      <div class="two"><div><label>Valor total (R$)</label><input name="amount" inputmode="decimal" placeholder="0,00"></div>
      <div><label>Data da compra</label><input type="date" name="date" value="${U.today()}"></div></div>
      <div class="two"><div><label>Parcelas</label><input name="n" type="number" min="1" max="48" value="1"></div>
      <div><label>Categoria</label><select name="categoryId"><option value="">Selecione…</option>${cats.map(c => `<option value="${c.id}">${U.esc(c.name)}</option>`).join('')}</select></div></div>
      <label>Observações (opcional)</label><textarea name="notes" rows="2"></textarea>`,
    async fd => {
      const c = card(fd.get('cardId')), desc = fd.get('description').trim(), total = U.parse(fd.get('amount')), date = fd.get('date'), n = +fd.get('n');
      if (!desc) return 'Informe a descrição.';
      if (isNaN(total) || total <= 0) return 'Informe um valor maior que zero.';
      if (!date) return 'Informe a data.';
      if (!fd.get('categoryId')) return 'Selecione uma categoria.';
      if (!Number.isInteger(n) || n < 1 || n > 48) return 'Parcelas: de 1 a 48.';
      if (total > K().cardAvailable(c)) return `Limite insuficiente. Disponível: ${U.fmt(Math.max(0, K().cardAvailable(c)))}.`;
      const base = Math.floor(total / n), rest = total - base * n, group = U.uid(), k0 = K().invoiceKey(c, date);
      // Resto dos centavos vai para as primeiras parcelas; a soma sempre fecha o total.
      const items = Array.from({ length: n }, (_, i) => ({
        id: U.uid(), type: 'expense', cardId: c.id, accountId: '', groupId: group, installment: i + 1, installments: n,
        description: n > 1 ? `${desc} (${i + 1}/${n})` : desc, amount: base + (i < rest ? 1 : 0), date: U.addMonths(date, i),
        categoryId: fd.get('categoryId'), invoiceKey: U.shiftMonth(k0, i), notes: fd.get('notes').trim()
      }));
      await Fin.DB.batch('transactions', items);
      await Fin.reload(); Fin.toast(n > 1 ? `Compra parcelada em ${n}x registrada.` : 'Compra registrada.');
    });
  }

  function payForm(c, key) {
    const inv = K().invoice(c, key), left = inv.total - inv.paid;
    if (!Fin.state.accounts.length) return Fin.toast('Cadastre uma conta para pagar a fatura.', 'err');
    Fin.modal(`Pagar fatura — ${U.esc(c.name)}`, `<p style="color:var(--mut)">Restante: ${U.fmt(left)}. O pagamento quita a fatura e não gera nova despesa.</p>
      <label>Conta de pagamento</label><select name="accountId">${Fin.state.accounts.map(a => `<option value="${a.id}">${U.esc(a.name)}</option>`).join('')}</select>
      <div class="two"><div><label>Valor (R$)</label><input name="amount" inputmode="decimal" value="${(left / 100).toFixed(2).replace('.', ',')}"></div>
      <div><label>Data</label><input type="date" name="date" value="${U.today()}"></div></div>`,
    async fd => {
      const amount = U.parse(fd.get('amount')), date = fd.get('date');
      if (isNaN(amount) || amount <= 0) return 'Informe um valor válido.';
      if (amount > left) return 'O valor excede o restante da fatura.';
      if (!date) return 'Informe a data.';
      await Fin.DB.put('transactions', { id: U.uid(), type: 'cardpay', cardId: c.id, invoiceKey: key, accountId: fd.get('accountId'), amount, date, categoryId: '', description: `Pagamento fatura ${c.name} ${key.slice(5)}/${key.slice(0, 4)}`, notes: '' });
      await Fin.reload(); Fin.toast('Pagamento da fatura registrado.');
    }, 'Pagar');
  }

  function invoiceView(c, key) {
    const inv = K().invoice(c, key);
    Fin.modal(`Fatura ${U.monthLabel(key)} — ${U.esc(c.name)}`, `<div class="tbl"><table><tr><th>Data</th><th>Compra</th><th class="num">Valor</th></tr>${inv.items.map(t => `
      <tr><td>${U.br(t.date)}</td><td>${U.esc(t.description)}</td><td class="num">${U.fmt(t.amount)}</td></tr>`).join('')}</table></div>
      <p style="margin-top:12px">Total: <b>${U.fmt(inv.total)}</b> · Pago: <b>${U.fmt(inv.paid)}</b> · ${STAT[inv.status]}</p>`, async () => {}, 'Fechar');
  }

  function render(el) {
    const cards = Fin.state.cards;
    el.innerHTML = `<div class="row between"><h2>Cartões e faturas</h2><button class="btn" id="addCard">+ Novo cartão</button></div>` +
      (cards.length ? cards.map(c => {
        const used = K().cardUsed(c), pct = Math.min(100, Math.max(0, used / c.limit * 100)), keys = K().invoiceKeys(c);
        return `<div class="card" style="margin-bottom:16px"><div class="row between"><div><b>${U.esc(c.name)}</b> <span style="color:var(--mut)">${U.esc(c.institution)} · fecha dia ${c.closingDay}, vence dia ${c.dueDay}</span></div>
          <div><button class="btn sm" data-buy="${c.id}">+ Compra</button> <button class="btn ghost sm" data-e="${c.id}">Editar</button> <button class="btn danger sm" data-d="${c.id}">Excluir</button></div></div>
          <div class="row between" style="margin:0"><span>Utilizado <b class="neg">${U.fmt(used)}</b></span><span>Disponível <b class="pos">${U.fmt(c.limit - used)}</b></span><span style="color:var(--mut)">Limite ${U.fmt(c.limit)}</span></div>
          <div class="bar"><i style="width:${pct}%"></i></div>
          ${keys.length ? `<div class="tbl"><table><tr><th>Fatura</th><th>Fecha</th><th>Vence</th><th class="num">Total</th><th>Status</th><th></th></tr>${keys.map(k => {
            const inv = K().invoice(c, k), d = K().invoiceDates(c, k);
            return `<tr><td style="text-transform:capitalize">${U.monthLabel(k)}</td><td>${U.br(d.close)}</td><td>${U.br(d.due)}</td><td class="num">${U.fmt(inv.total)}</td><td>${STAT[inv.status]}</td>
              <td class="num"><button class="btn ghost sm" data-v="${c.id}|${k}">Ver</button> ${inv.status !== 'paid' && inv.total > 0 ? `<button class="btn sm" data-p="${c.id}|${k}">Pagar</button>` : ''}</td></tr>`;
          }).join('')}</table></div>` : '<div class="empty">Nenhuma compra neste cartão.</div>'}</div>`;
      }).join('') : `<div class="card empty">Nenhum cartão cadastrado.</div>`);
    const fut = K().commitments();
    if (fut.length) el.innerHTML += `<div class="card"><h3 style="margin-bottom:10px">Comprometimento dos próximos meses</h3><table>${fut.map(f => `
      <tr><td style="text-transform:capitalize">${U.monthLabel(f.month)}</td><td class="num neg">${U.fmt(f.v)}</td></tr>`).join('')}</table></div>`;
    el.querySelector('#addCard').onclick = () => cardForm();
    const on = (a, fn) => el.querySelectorAll(`[data-${a}]`).forEach(b => b.onclick = () => fn(b.dataset[a]));
    on('buy', id => purchaseForm(id));
    on('e', id => cardForm(card(id)));
    on('d', id => {
      if (Fin.state.txs.some(t => t.cardId === id)) return Fin.toast('Este cartão possui lançamentos e não pode ser excluído.', 'err');
      Fin.confirm('Excluir este cartão?', async () => { await Fin.DB.del('cards', id); await Fin.reload(); Fin.toast('Cartão excluído.'); });
    });
    on('v', s => { const [i, k] = s.split('|'); invoiceView(card(i), k); });
    on('p', s => { const [i, k] = s.split('|'); payForm(card(i), k); });
  }
  return { render, purchaseForm };
})();
