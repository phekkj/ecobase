window.Fin = window.Fin || {};
Fin.views = Fin.views || {};
Fin.U = {
  // Todos os valores monetários são inteiros em centavos.
  fmt(c) { return (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); },
  parse(s) {
    s = String(s).trim().replace(/[R$\s]/g, '');
    if (!s) return NaN;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    const n = Number(s);
    return isNaN(n) ? NaN : Math.round(n * 100);
  },
  iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); },
  today() { return Fin.U.iso(new Date()); },
  br(s) { const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; },
  monthLabel(ym) {
    const [y, m] = ym.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  },
  shiftMonth(ym, n) {
    const [y, m] = ym.split('-').map(Number);
    return Fin.U.iso(new Date(y, m - 1 + n, 1)).slice(0, 7);
  },
  esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  addMonths(s, n) {
    const [y, m, d] = s.split('-').map(Number), last = new Date(y, m - 1 + n + 1, 0).getDate();
    return Fin.U.iso(new Date(y, m - 1 + n, Math.min(d, last)));
  },
  uid() { return (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(16).slice(2)); },
  money(c) { return `<span class="${c < 0 ? 'neg' : 'pos'}">${Fin.U.fmt(c)}</span>`; }
};
