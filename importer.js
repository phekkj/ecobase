Fin.views['import'] = (() => {
  const U = Fin.U;
  const fresh = () => ({ step: 'pick', rows: [], hasHeader: true, map: { d: 0, s: 1, h: -1, a: 2 }, accountId: '', invert: false, items: [], skipped: 0, last: (S && S.last) || '' });
  let S;
  S = fresh();

  function parseCSV(t, d) {
    const rows = []; let r = [], f = '', q = false;
    const push = () => { r.push(f); f = ''; };
    const endRow = () => { push(); if (r.some(x => x.trim() !== '')) rows.push(r); r = []; };
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === d) push();
      else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; endRow(); }
      else f += c;
    }
    endRow();
    return rows;
  }

  function parseDate(s) {
    s = String(s).trim().split(' ')[0];
    let m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2}|\d{4})$/), y, mo, d;
    if (m) { d = +m[1]; mo = +m[2]; y = +m[3]; if (y < 100) y += 2000; }
    else if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else return null;
    const dt = new Date(y, mo - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? U.iso(dt) : null;
  }

  function parseAmount(s) {
    s = String(s).trim();
    let neg = /^\(.*\)$/.test(s) || /-\s*$/.test(s);
    s = s.replace(/[()]/g, '').replace(/-\s*$/, '');
    const c = U.parse(s);
    if (isNaN(c) || c === 0) return NaN;
    return neg ? -Math.abs(c) : c;
  }

  // Testa cada separador; vence o que dá linhas mais consistentes com 3+ colunas. Ignora o texto antes do cabeçalho.
  function detect(text) {
    let best = null;
    for (const d of [';', '\t', ',']) {
      const rows = parseCSV(text, d), cnt = {};
      rows.forEach(r => cnt[r.length] = (cnt[r.length] || 0) + 1);
      const top = Object.entries(cnt).sort((x, y) => y[1] - x[1])[0];
      if (!top) continue;
      const n = +top[0], score = (n >= 3 ? n : 0) * top[1] / rows.length;
      if (!best || score > best.score) best = { rows, n, score };
    }
    if (!best || best.n < 3) return null;
    const i = best.rows.findIndex(r => r.length === best.n);
    return best.rows.slice(i).filter(r => r.length === best.n);
  }

  async function readFile(file) {
    let text = await file.text();
    if (text.includes('\uFFFD')) text = new TextDecoder('windows-1252').decode(await file.arrayBuffer());
    const rows = detect(text.replace(/^\uFEFF/, ''));
    if (!rows || rows.length < 2) return Fin.toast('Não foi possível identificar as colunas (data, descrição e valor) neste arquivo.', 'err');
    S.rows = rows; S.step = 'map'; S.accountId = Fin.state.accounts[0].id;
    const h = rows[0].map(x => x.toLowerCase());
    const find = (re, fb) => { const i = h.findIndex(x => re.test(x)); return i >= 0 ? i : fb; };
    S.map = { d: find(/data|date/, 0), s: find(/descri|estab|memo|title|lan[cç]amento$/, 1), h: find(/hist/, -1), a: find(/valor|amount|quant/, 2) };
    S.hasHeader = isNaN(parseAmount(rows[0][S.map.a])) && !parseDate(rows[0][S.map.d]);
    draw();
  }

  function buildItems() {
    const body = S.hasHeader ? S.rows.slice(1) : S.rows;
    const known = {}; Fin.state.txs.forEach(t => { if (t.description && t.categoryId) known[t.description.toLowerCase()] = t.categoryId; });
    const outros = (Fin.state.categories.find(c => c.name === 'Outros') || {}).id || '';
    S.items = []; S.skipped = 0;
    for (const r of body) {
      const date = parseDate(r[S.map.d] || ''), desc = [S.map.h >= 0 ? r[S.map.h] : '', r[S.map.s]].map(x => (x || '').trim()).filter(Boolean).join(' — ');
      let v = parseAmount(r[S.map.a] || '');
      if (!date || !desc || isNaN(v)) { S.skipped++; continue; }
      if (S.invert) v = -v;
      const type = v < 0 ? 'expense' : 'income', amount = Math.abs(v);
      const dup = Fin.state.txs.some(t => t.accountId === S.accountId && t.date === date && t.amount === amount && t.type === type);
      S.items.push({ date, desc, type, amount, dup, include: !dup, categoryId: known[desc.toLowerCase()] || outros });
    }
    S.step = 'review'; draw();
  }

  async function confirmImport() {
    const sel = S.items.filter(i => i.include);
    if (!sel.length) return Fin.toast('Nenhuma movimentação selecionada.', 'err');
    if (sel.some(i => !i.categoryId)) return Fin.toast('Escolha a categoria de todas as movimentações selecionadas.', 'err');
    Fin.confirm(`Importar ${sel.length} movimentações para a conta "${U.esc(Fin.state.accounts.find(a => a.id === S.accountId).name)}"?`, async () => {
      await Fin.DB.batch('transactions', sel.map(i => ({ id: U.uid(), type: i.type, description: i.desc, amount: i.amount, date: i.date, categoryId: i.categoryId, accountId: S.accountId, toAccountId: '', notes: 'Importado de CSV' })));
      const ign = S.items.length - sel.length + S.skipped;
      S = fresh(); S.last = `Importação concluída: ${sel.length} importadas, ${ign} ignoradas (duplicadas, desmarcadas ou inválidas).`;
      await Fin.reload(); Fin.toast('Importação concluída.');
    });
  }

  const colSel = (k, label, opt) => `<div><label>${label}</label><select data-m="${k}">${opt ? `<option value="-1" ${S.map[k] === -1 ? 'selected' : ''}>— nenhuma —</option>` : ''}${S.rows[0].map((h, i) => `<option value="${i}" ${S.map[k] === i ? 'selected' : ''}>${i + 1} — ${U.esc(String(h).slice(0, 24))}</option>`).join('')}</select></div>`;

  function draw() {
    const el = Fin.$('#view');
    if (S.step === 'pick') {
      el.innerHTML = `<h2>Importar extrato CSV</h2>${S.last ? `<div class="card" style="margin-bottom:14px">${U.esc(S.last)}</div>` : ''}
        <div class="card">${Fin.state.accounts.length ? `<p style="color:var(--mut);margin-bottom:12px">Selecione o arquivo do extrato. Nada é importado antes da sua confirmação.</p><input type="file" id="csv" accept=".csv,.txt,text/csv">` : '<div class="empty">Cadastre uma conta antes de importar.</div>'}</div>`;
      const f = el.querySelector('#csv'); if (f) f.onchange = e => e.target.files[0] && readFile(e.target.files[0]);
    } else if (S.step === 'map') {
      const body = S.rows.slice(S.hasHeader ? 1 : 0, (S.hasHeader ? 1 : 0) + 5);
      el.innerHTML = `<h2>Mapear colunas</h2><div class="card">
        <label><input type="checkbox" id="hh" ${S.hasHeader ? 'checked' : ''} style="width:auto"> A primeira linha é cabeçalho</label>
        <div class="two" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">${colSel('d', 'Data')}${colSel('h', 'Histórico (opcional)', true)}${colSel('s', 'Descrição')}${colSel('a', 'Valor')}</div>
        <label>Conta de destino</label><select id="acc">${Fin.state.accounts.map(a => `<option value="${a.id}" ${a.id === S.accountId ? 'selected' : ''}>${U.esc(a.name)}</option>`).join('')}</select>
        <label><input type="checkbox" id="inv" ${S.invert ? 'checked' : ''} style="width:auto"> Inverter sinais (use se as despesas vierem positivas)</label>
        <p style="margin:14px 0 6px;color:var(--mut)">Prévia</p><div class="tbl"><table>${body.map(r => `<tr>${r.slice(0, 6).map(c => `<td>${U.esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>
        <div class="actions"><button class="btn ghost" id="cancel">Cancelar</button><button class="btn" id="next">Revisar</button></div></div>`;
      el.querySelectorAll('[data-m]').forEach(s => s.onchange = () => { S.map[s.dataset.m] = +s.value; draw(); });
      el.querySelector('#hh').onchange = e => { S.hasHeader = e.target.checked; draw(); };
      el.querySelector('#acc').onchange = e => { S.accountId = e.target.value; };
      el.querySelector('#inv').onchange = e => { S.invert = e.target.checked; };
      el.querySelector('#cancel').onclick = () => { S = fresh(); draw(); };
      el.querySelector('#next').onclick = () => {
        const used = [S.map.d, S.map.s, S.map.a].concat(S.map.h >= 0 ? [S.map.h] : []);
        if (new Set(used).size < used.length) return Fin.toast('Escolha colunas diferentes para cada campo.', 'err');
        buildItems(); if (!S.items.length) { Fin.toast('Nenhuma linha válida encontrada. Confira o mapeamento.', 'err'); S.step = 'map'; draw(); }
      };
    } else {
      const catOpts = (i, sel) => `<option value="">Selecione…</option>` + Fin.state.categories.filter(c => c.kind === i.type || c.kind === 'both').map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${U.esc(c.name)}</option>`).join('');
      el.innerHTML = `<h2>Revisar movimentações</h2><p style="color:var(--mut);margin-bottom:12px">${S.items.length} linhas válidas${S.skipped ? `, ${S.skipped} ignoradas por dados inválidos` : ''}. Possíveis duplicidades vêm desmarcadas.</p>
        <div class="card tbl"><table><tr><th></th><th>Data</th><th>Descrição</th><th class="num">Valor</th><th>Categoria</th><th></th></tr>${S.items.map((i, n) => `
          <tr><td><input type="checkbox" data-c="${n}" ${i.include ? 'checked' : ''} style="width:auto"></td><td>${U.br(i.date)}</td><td>${U.esc(i.desc)}</td>
          <td class="num"><span class="${i.type === 'income' ? 'pos' : 'neg'}">${i.type === 'income' ? '+' : '−'} ${U.fmt(i.amount)}</span></td>
          <td><select data-k="${n}">${catOpts(i, i.categoryId)}</select></td><td>${i.dup ? '<span class="neg">Possível duplicidade</span>' : ''}</td></tr>`).join('')}</table></div>
        <div class="actions"><button class="btn ghost" id="cancel">Cancelar</button><button class="btn ghost" id="back">Voltar</button><button class="btn" id="go">Importar</button></div>`;
      el.querySelectorAll('[data-c]').forEach(c => c.onchange = () => { S.items[c.dataset.c].include = c.checked; });
      el.querySelectorAll('[data-k]').forEach(c => c.onchange = () => { S.items[c.dataset.k].categoryId = c.value; });
      el.querySelector('#cancel').onclick = () => { S = fresh(); draw(); };
      el.querySelector('#back').onclick = () => { S.step = 'map'; draw(); };
      el.querySelector('#go').onclick = confirmImport;
    }
  }
  return { _t: { detect, parseDate, parseAmount }, render: () => { if (S.step !== 'pick' && !Fin.state.accounts.length) S = fresh(); draw(); } };
})();
