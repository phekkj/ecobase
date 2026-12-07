// Cálculos derivados dos dados cadastrados (sem valores fictícios).
Fin.calc = {
  // Saldo = saldo inicial + movimentações. Transferência sai de uma conta e entra em outra.
  balance(acc) {
    let b = acc.initial || 0;
    for (const t of Fin.state.txs) {
      if (t.accountId === acc.id) b += t.type === 'income' ? t.amount : -t.amount;
      if (t.type === 'transfer' && t.toAccountId === acc.id) b += t.amount;
    }
    return b;
  },
  totalBalance() {
    return Fin.state.accounts.reduce((s, a) => s + Fin.calc.balance(a), 0);
  },
  monthTxs(ym = Fin.state.month) {
    return Fin.state.txs.filter(t => t.date.startsWith(ym));
  },
  // Transferências não entram em receitas nem despesas.
  totals(ym = Fin.state.month) {
    let income = 0, expense = 0;
    for (const t of Fin.calc.monthTxs(ym)) {
      if (t.type === 'income') income += t.amount;
      else if (t.type === 'expense') expense += t.amount;
    }
    return { income, expense, result: income - expense };
  },
  byCategory(ym = Fin.state.month) {
    const m = {};
    for (const t of Fin.calc.monthTxs(ym)) if (t.type === 'expense') m[t.categoryId] = (m[t.categoryId] || 0) + t.amount;
    return Object.entries(m).map(([id, v]) => ({ id, v })).sort((a, b) => b.v - a.v);
  }
};

// ---- Cartões e faturas ----
// Compra no cartão = despesa (type 'expense' com cardId, sem conta). Pagamento da fatura = 'cardpay':
// reduz o saldo da conta, mas NÃO é receita/despesa, então nada é contado duas vezes.
Object.assign(Fin.calc, {
  invoiceKey(card, date) {
    const [y, m, d] = date.split('-').map(Number);
    return Fin.U.iso(new Date(y, m - 1 + (d > card.closingDay ? 1 : 0), 1)).slice(0, 7);
  },
  invoiceDates(card, key) {
    const [y, m] = key.split('-').map(Number), dim = (yy, mm) => new Date(yy, mm, 0).getDate();
    const close = new Date(y, m - 1, Math.min(card.closingDay, dim(y, m)));
    const base = new Date(y, (card.dueDay > card.closingDay ? m : m + 1) - 1, 1);
    const due = new Date(base.getFullYear(), base.getMonth(), Math.min(card.dueDay, dim(base.getFullYear(), base.getMonth() + 1)));
    return { close: Fin.U.iso(close), due: Fin.U.iso(due) };
  },
  invoiceKeys(card) {
    return [...new Set(Fin.state.txs.filter(t => t.cardId === card.id).map(t => t.invoiceKey))].sort();
  },
  invoice(card, key) {
    const own = Fin.state.txs.filter(t => t.cardId === card.id && t.invoiceKey === key);
    const items = own.filter(t => t.type === 'expense').sort((a, b) => a.date.localeCompare(b.date));
    const total = items.reduce((s, t) => s + t.amount, 0);
    const paid = own.filter(t => t.type === 'cardpay').reduce((s, t) => s + t.amount, 0);
    return { items, total, paid, status: total > 0 && paid >= total ? 'paid' : paid > 0 ? 'partial' : 'open' };
  },
  cardUsed(card) {
    return Fin.state.txs.filter(t => t.cardId === card.id).reduce((s, t) => s + (t.type === 'expense' ? t.amount : -t.amount), 0);
  },
  cardAvailable(card) { return card.limit - Fin.calc.cardUsed(card); },
  // Saldo a pagar das faturas, agrupado pelo mês de vencimento.
  commitments() {
    const m = {};
    for (const c of Fin.state.cards) for (const k of Fin.calc.invoiceKeys(c)) {
      const inv = Fin.calc.invoice(c, k), left = inv.total - inv.paid;
      if (left > 0) { const mo = Fin.calc.invoiceDates(c, k).due.slice(0, 7); m[mo] = (m[mo] || 0) + left; }
    }
    return Object.entries(m).sort().map(([month, v]) => ({ month, v }));
  }
});
