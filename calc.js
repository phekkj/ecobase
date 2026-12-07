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
