Fin.views.dashboard = (() => {
  const U = Fin.U;
  function render(el) {
    const t = Fin.calc.totals(), cats = Fin.calc.byCategory();
    const name = id => (Fin.state.categories.find(c => c.id === id) || {}).name || '—';
    const max = cats.length ? cats[0].v : 1;
    const recent = Fin.calc.monthTxs().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
    el.innerHTML = `<h2>Dashboard</h2>
      <div class="grid">
        <div class="card"><small>Saldo total das contas</small><div class="v">${U.money(Fin.calc.totalBalance())}</div></div>
        <div class="card"><small>Receitas do mês</small><div class="v pos">${U.fmt(t.income)}</div></div>
        <div class="card"><small>Despesas do mês</small><div class="v neg">${U.fmt(t.expense)}</div></div>
        <div class="card"><small>Resultado mensal</small><div class="v">${U.money(t.result)}</div></div>
      </div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
        <div class="card"><h3 style="margin-bottom:14px">Despesas por categoria</h3>${cats.length ? cats.map(c => `
          <div class="cat"><div><span>${U.esc(name(c.id))}</span><span>${U.fmt(c.v)}</span></div><div class="bar"><i style="width:${Math.max(3, c.v / max * 100)}%"></i></div></div>`).join('') : '<div class="empty">Sem despesas neste mês.</div>'}</div>
        <div class="card"><h3 style="margin-bottom:10px">Últimas movimentações</h3>${recent.length ? `<table>${recent.map(x => `
          <tr><td>${U.br(x.date)}</td><td>${U.esc(x.description)}</td><td class="num">${x.type === 'transfer' ? U.fmt(x.amount) : `<span class="${x.type === 'income' ? 'pos' : 'neg'}">${x.type === 'income' ? '+' : '−'} ${U.fmt(x.amount)}</span>`}</td></tr>`).join('')}</table>` : '<div class="empty">Nenhuma movimentação neste mês.</div>'}</div>
      </div>`;
  }
  return { render };
})();
