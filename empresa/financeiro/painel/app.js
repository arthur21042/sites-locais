'use strict';
// Painel financeiro: busca /dados.json e desenha a página atual. Todo texto vindo de arquivo entra por textContent.
const NS = 'http://www.w3.org/2000/svg';
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const brl = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (n) => Math.round(n).toLocaleString('pt-BR');
const usd = (n) => 'US$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (x) => (x * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%';
const dec = (n, max) => n.toLocaleString('pt-BR', { maximumFractionDigits: max });
const curto = (n) => { const a = Math.abs(n); return a >= 1e6 ? dec(n / 1e6, 1) + ' mi' : a >= 1e4 ? dec(n / 1e3, 1) + ' mil' : a >= 100 ? num(n) : dec(n, 2); };
const rotMes = (m) => MES[+m.slice(5) - 1] + '/' + m.slice(2, 4);
const nomeMes = (m) => MES_LONGO[+m.slice(5) - 1] + ' de ' + m.slice(0, 4);
const rotDia = (d) => d.slice(8) + '/' + d.slice(5, 7);
const dataBr = (d) => d.slice(8) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);

function h(tag, cls, texto, filhos) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (texto !== undefined && texto !== null) e.textContent = texto;
  for (const f of filhos || []) e.append(f);
  return e;
}
function sv(tag, attrs, texto) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
  if (texto !== undefined) e.textContent = texto;
  return e;
}

// ---------- estado que sobrevive às atualizações ----------
const guardado = (k, p) => { try { return sessionStorage.getItem(k) || p; } catch { return p; } };
const guardar = (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* ignora */ } };
const estado = { gran: guardado('tokGran', 'dia'), ver: guardado('tokVer', 'novos') };
const abertos = new Set();
let dados = null, ultimoTexto = '';

// ---------- gráfico de torres em SVG ----------
function escala(min, max, inteiro) {
  if (max === min) max = min + 1;
  const bruto = (max - min) / 4, p = 10 ** Math.floor(Math.log10(bruto)), f = bruto / p;
  let passo = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
  if (inteiro && passo < 1) passo = 1;
  const lo = Math.floor(min / passo + 1e-9) * passo, hi = Math.ceil(max / passo - 1e-9) * passo;
  const t = [];
  for (let v = lo; v <= hi + passo / 2; v += passo) t.push(Math.round(v * 1e6) / 1e6);
  return t;
}
function barra(x, y0, w, alt, cima) {
  const r = Math.min(4, w / 2, alt), s = cima ? -1 : 1, yt = y0 + s * alt;
  return `M${x} ${y0}V${yt - s * r}A${r} ${r} 0 0 ${cima ? 1 : 0} ${x + r} ${yt}H${x + w - r}A${r} ${r} 0 0 ${cima ? 1 : 0} ${x + w} ${yt - s * r}V${y0}Z`;
}

// cfg: id, titulo, desc, cats:[{rotulo, titulo, extras:[texto]}], series:[{nome, cls, valores}], fmt, altura
function torres(cfg) {
  const fig = h('figure');
  fig.append(h('figcaption', '', null, [h('h2', '', cfg.titulo), h('div', 'd', cfg.desc || '')]));
  if (cfg.series.length > 1) fig.append(h('div', 'legenda', null, cfg.series.map((s) => h('span', '', null, [h('i', s.cls), document.createTextNode(s.nome)]))));
  const cx = h('div', 'cx'), dica = h('div', 'dica'); dica.hidden = true;
  cx.append(dica);
  fig.append(cx);
  // tabela: o mesmo conteúdo, sem depender do mouse
  const det = h('details', 'tab'); det.dataset.k = cfg.id;
  det.open = abertos.has(cfg.id);
  det.addEventListener('toggle', () => { det.open ? abertos.add(cfg.id) : abertos.delete(cfg.id); });
  const tb = h('table');
  tb.append(h('thead', '', null, [h('tr', '', null, [h('th', '', cfg.colunaCat || 'Período'), ...cfg.series.map((s) => h('th', 'n', s.nome))])]));
  tb.append(h('tbody', '', null, cfg.cats.map((c, i) => h('tr', '', null, [h('td', '', c.titulo || c.rotulo), ...cfg.series.map((s) => h('td', 'n', cfg.fmt(s.valores[i])))]))));
  det.append(h('summary', '', 'Ver como tabela'), h('div', 'tabela', null, [tb]));
  fig.append(det);

  fig._id = cfg.id; fig._vals = cfg.series.map((s) => s.valores); fig._ncats = cfg.cats.length; fig._fmtLab = cfg.inteiro ? (x) => curto(Math.round(x)) : curto; fig._barras = [];
  fig._desenhar = () => {
    cx.querySelector('svg')?.remove();
    fig._barras = [];
    const W = Math.max(260, Math.floor(cx.clientWidth) || 600), H = cfg.altura || 250;
    const todos = cfg.series.flatMap((s) => s.valores);
    const tk = escala(Math.min(0, ...todos), Math.max(0, ...todos), cfg.inteiro);
    const dmin = tk[0], dmax = tk[tk.length - 1], neg = dmin < 0;
    const esq = 12 + Math.max(...tk.map((t) => curto(t).length)) * 6.6, dir = 6, top = 22, base = neg ? 46 : 28;
    const pw = W - esq - dir, ph = H - top - base, n = cfg.cats.length, slot = pw / n;
    const y = (v) => top + ((dmax - v) / (dmax - dmin)) * ph;
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': cfg.titulo });
    const idP = `cp-${cfg.id}-p`, idN = `cp-${cfg.id}-n`;
    const cpP = sv('clipPath', { id: idP }), cpN = sv('clipPath', { id: idN });
    cpP.append(sv('rect', { x: esq, y: top, width: pw, height: y(0) - top }));
    cpN.append(sv('rect', { x: esq, y: y(0), width: pw, height: top + ph - y(0) }));
    svg.append(cpP, cpN);
    for (const t of tk) {
      svg.append(sv('line', { class: t === 0 ? 'zero' : 'grade', x1: esq, x2: W - dir, y1: y(t), y2: y(t) }));
      svg.append(sv('text', { x: esq - 6, y: y(t) + 4, 'text-anchor': 'end' }, curto(t)));
    }
    const k = cfg.todos ? 1 : Math.max(1, Math.ceil((Math.max(...cfg.cats.map((c) => c.rotulo.length)) * 6 + 6) / slot));
    const ns = cfg.series.length, bw = Math.max(2, Math.min(ns === 1 ? 36 : 24, (slot * 0.72 - (ns - 1) * 2) / ns)), larg = ns * bw + (ns - 1) * 2;
    cfg.cats.forEach((c, i) => {
      const x0 = esq + i * slot, cxm = x0 + slot / 2;
      const rot = c.titulo + ': ' + cfg.series.map((s) => `${s.nome} ${cfg.fmt(s.valores[i])}`).join('; ');
      const g = sv('g', { class: 'col', tabindex: '0', role: 'img', 'aria-label': rot });
      g.dataset.k = cfg.id + ':' + i;
      g.append(sv('rect', { class: 'hit', x: x0, y: top - 14, width: slot, height: ph + 14 + base - 6 }));
      cfg.series.forEach((s, j) => {
        const v = s.valores[i];
        if (!v) return;
        const bx = cxm - larg / 2 + j * (bw + 2), alt = Math.max(2, (Math.abs(v) / (dmax - dmin)) * ph);
        const clip = sv('g', { 'clip-path': `url(#${v > 0 ? idP : idN})` });
        const p = sv('path', { class: 'barra ' + s.cls + (v < 0 ? ' neg' : ''), d: barra(bx, y(0), bw, alt, v > 0) });
        clip.append(p); g.append(clip);
        const onda = sv('line', { class: 'onda', x1: bx - 10, x2: bx + bw + 10, y1: y(0), y2: y(0) });
        g.append(onda);
        const o = { p, onda, lab: null, v, i, j, alt, cima: v > 0, y0: y(0), top };
        fig._barras.push(o);
        const txt = curto(v);
        if (txt === '0' || txt === '-0') return;
        if (txt.length * 6.8 <= (ns === 1 ? slot - 2 : bw + 4)) { o.lab = sv('text', { class: 'val', x: bx + bw / 2, y: v > 0 ? y(0) - alt - 5 : y(0) + alt + 14, 'text-anchor': 'middle', 'aria-hidden': 'true' }, txt); g.append(o.lab); }
      });
      if (i % k === 0) svg.append(sv('text', { x: cxm, y: H - 6, 'text-anchor': 'middle', 'aria-hidden': 'true' }, c.rotulo));
      const mostrar = () => {
        dica.replaceChildren(h('b', '', c.titulo));
        cfg.series.forEach((s) => dica.append(h('div', 'li', null, [h('span', 'chave ' + s.cls), h('strong', '', cfg.fmt(s.valores[i])), h('span', '', s.nome)])));
        for (const e of c.extras || []) dica.append(h('div', '', e));
        dica.hidden = false;
        const topo = Math.min(...cfg.series.map((s) => y(Math.max(0, s.valores[i]))));
        dica.style.left = Math.max(0, Math.min(W - dica.offsetWidth, cxm - dica.offsetWidth / 2)) + 'px';
        dica.style.top = Math.max(0, topo - dica.offsetHeight - 8) + 'px';
      };
      g.addEventListener('pointerenter', mostrar);
      g.addEventListener('focus', mostrar);
      g.addEventListener('pointerleave', () => { dica.hidden = true; });
      g.addEventListener('blur', () => { dica.hidden = true; });
      svg.append(g);
    });
    cx.append(svg);
  };
  return fig;
}

// ---------- peças de página ----------
const kpi = (r, v, n, neg) => h('div', 'kpi' + (neg ? ' neg' : ''), null, [h('div', 'r', r), h('div', 'v', v), ...(n ? [h('div', 'n', n)] : [])]);
const kpis = (l) => h('div', 'kpis', null, l);
const vazio = (t) => h('div', 'vazio', t);
const nota = (t) => h('p', 'nota', t);
const grafs = (l) => h('div', 'graficos', null, l);
function tabela(titulo, cols, linhas, limite) {
  const t = h('table');
  t.append(h('caption', '', titulo));
  t.append(h('thead', '', null, [h('tr', '', null, cols.map((c) => h('th', c.n ? 'n' : '', c.t)))]));
  t.append(h('tbody', '', null, linhas.slice(0, limite || 200).map((l) => h('tr', '', null, l.map((v, i) => { const td = h('td', cols[i].n ? 'n' : '', v); td.dataset.rotulo = cols[i].t; return td; })))));
  const wrap = h('div', 'tabela ls', null, [t]);
  return linhas.length > (limite || 200) ? h('div', '', null, [wrap, nota(`Mostrando as ${limite || 200} mais recentes de ${linhas.length}.`)]) : wrap;
}
const statusPt = { pago: 'Pago', pendente: 'Pendente' };
const cmesCats = (d) => d.meses.map((m) => ({ rotulo: rotMes(m), titulo: nomeMes(m) }));
function avisos(lista) {
  if (!lista.length) return null;
  const ul = h('ul', '', null, lista.slice(0, 10).map((a) => h('li', '', `${a.arquivo}, linha ${a.linha}: ${a.texto}`)));
  if (lista.length > 10) ul.append(h('li', '', `e mais ${lista.length - 10} avisos`));
  return h('div', 'aviso', null, [h('strong', '', lista.length === 1 ? 'Atenção: 1 linha com problema (nada foi corrigido sozinho)' : `Atenção: ${lista.length} linhas com problema (nada foi corrigido sozinho)`), ul]);
}
const SEM_VENDAS = 'Nenhuma venda registrada ainda. Crie empresa/dados/vendas.csv (modelo: empresa/financeiro/vendas.exemplo.csv). Os números abaixo são zero de verdade, não estimativa.';
const semVendas = (d) => d.vendas.total.qtd === 0;
function alertaTokens(d) {
  const t = d.tokens;
  return t.existe && t.mes.usd > d.limiteUsd ? h('div', 'aviso alerta', `Gasto estimado de tokens no mês (${usd(t.mes.usd)}) passou do limite de ${usd(d.limiteUsd)}. É estimativa, não a fatura.`) : null;
}

// ---------- páginas ----------
const PAGINAS = {
  '/': { titulo: 'Visão geral', sub: 'O essencial da empresa em um olhar.', desenhar(d) {
    const v = d.vendas, t = d.tokens;
    const o = [kpis([
      kpi('Total de clientes', num(d.clientes.total), `${num(d.clientes.novosMes)} novos neste mês`),
      kpi('Vendas do mês', brl(v.mes.vendido), `${num(v.mes.qtd)} vendas`),
      kpi('Recebido no mês', brl(v.mes.recebido), 'só pago ou concluído'),
      kpi('Lucro do mês', brl(d.lucro.mes), 'recebido menos despesas', d.lucro.mes < 0),
      kpi('Tokens novos hoje', num(t.hoje.novos), `${num(t.hoje.cache)} de cache relido · ${usd(t.hoje.usd)} (estimativa)`),
    ])];
    o.push(semVendas(d) ? vazio(SEM_VENDAS) : grafs([torres({ id: 'geral-vendas', titulo: 'Vendas por mês', desc: 'Valor vendido em R$, últimos 12 meses', cats: cmesCats(d), series: [{ nome: 'Vendido', cls: 's1', valores: v.porMes.map((m) => m.vendido) }], fmt: brl })]));
    return o;
  }, avisos: (d) => [...d.vendas.avisos, ...d.despesas.avisos, ...d.abordagens.avisos] },

  '/clientes': { titulo: 'Clientes', sub: 'Cliente é um nome distinto em vendas.csv com ao menos uma venda não cancelada.', desenhar(d) {
    const c = d.clientes;
    const o = [kpis([kpi('Total de clientes', num(c.total)), kpi('Novos neste mês', num(c.novosMes), 'primeira compra no mês')])];
    if (!c.total) { o.push(vazio('Nenhum cliente ainda: ' + SEM_VENDAS)); return o; }
    o.push(grafs([
      torres({ id: 'cli-novos', titulo: 'Novos clientes por mês', desc: 'Primeira compra em cada mês', cats: cmesCats(d), series: [{ nome: 'Novos clientes', cls: 's1', valores: c.novosPorMes }], fmt: num, inteiro: true }),
      torres({ id: 'cli-acum', titulo: 'Total de clientes ao fim de cada mês', desc: 'Acumulado, incluindo clientes mais antigos', cats: cmesCats(d), series: [{ nome: 'Clientes', cls: 's1', valores: c.acumuladoPorMes }], fmt: num, inteiro: true }),
    ]));
    o.push(tabela('Clientes', [{ t: 'Cliente' }, { t: 'Primeira compra' }, { t: 'Total pago', n: 1 }, { t: 'Pendente', n: 1 }], c.lista.map((x) => [x.nome, dataBr(x.primeira), brl(x.pago), brl(x.pendente)])));
    return o;
  }, avisos: (d) => d.vendas.avisos },

  '/vendas': { titulo: 'Vendas', sub: 'Valor vendido = pago + pendente. Vendas canceladas não entram nas contas.', desenhar(d) {
    const v = d.vendas, T = v.total, M = v.mes;
    const o = [kpis([
      kpi('Vendas', num(T.qtd), `${num(M.qtd)} no mês`), kpi('Valor vendido', brl(T.vendido), `${brl(M.vendido)} no mês`),
      kpi('Recebido', brl(T.recebido), `${brl(M.recebido)} no mês`), kpi('A receber', brl(T.aReceber), `${brl(M.aReceber)} no mês`),
      kpi('Ticket médio', T.ticket === null ? '—' : brl(T.ticket), M.ticket === null ? 'sem vendas no mês' : `${brl(M.ticket)} no mês`),
    ])];
    if (semVendas(d)) { o.push(vazio(SEM_VENDAS)); return o; }
    o.push(grafs([
      torres({ id: 'ven-valor', titulo: 'Valor vendido por mês', desc: 'R$, últimos 12 meses', cats: cmesCats(d), series: [{ nome: 'Vendido', cls: 's1', valores: v.porMes.map((m) => m.vendido) }], fmt: brl }),
      torres({ id: 'ven-qtd', titulo: 'Quantidade de vendas por mês', desc: 'Vendas não canceladas', cats: cmesCats(d), series: [{ nome: 'Vendas', cls: 's1', valores: v.porMes.map((m) => m.qtd) }], fmt: num, inteiro: true }),
    ]));
    if (v.foraDaJanela) o.push(nota(`${v.foraDaJanela} venda(s) fora dos últimos 12 meses entram nos totais, mas não nos gráficos.`));
    if (v.canceladas) o.push(nota(`${v.canceladas} venda(s) cancelada(s) ficaram de fora.`));
    o.push(tabela('Vendas', [{ t: 'Data' }, { t: 'Cliente' }, { t: 'Descrição' }, { t: 'Valor', n: 1 }, { t: 'Situação' }], v.lista.map((x) => [dataBr(x.data), x.cliente, x.descricao, brl(x.valor), statusPt[x.status] || x.status])));
    return o;
  }, avisos: (d) => d.vendas.avisos },

  '/lucro': { titulo: 'Lucro', sub: 'Lucro = recebido (pago ou concluído, pela data da venda) menos as despesas reais de despesas.csv.', desenhar(d) {
    const L = d.lucro, p = L.porMes[11], dp = d.despesas;
    const o = [kpis([
      kpi('Recebido no mês', brl(p.recebido)), kpi('Despesas no mês', brl(p.despesas)),
      kpi('Lucro do mês', brl(p.lucro), null, p.lucro < 0), kpi('Lucro acumulado', brl(L.total), 'todo o período', L.total < 0),
    ]), h('div', 'aviso', 'O custo estimado de tokens é só estimativa, não é a fatura, e não foi descontado do lucro. O que se paga de verdade (assinatura do Claude, domínio etc.) entra em despesas.csv (modelo: empresa/financeiro/despesas.exemplo.csv).')];
    if (!dp.existe) o.push(vazio('Nenhuma despesa registrada ainda. Sem despesas, o lucro mostrado é igual ao recebido.'));
    if (semVendas(d) && !dp.lista.length) { o.push(vazio(SEM_VENDAS)); return o; }
    o.push(grafs([
      torres({ id: 'luc-rd', titulo: 'Recebido e despesas por mês', desc: 'R$, últimos 12 meses', cats: cmesCats(d), series: [{ nome: 'Recebido', cls: 's1', valores: L.porMes.map((m) => m.recebido) }, { nome: 'Despesas', cls: 's2', valores: L.porMes.map((m) => m.despesas) }], fmt: brl }),
      torres({ id: 'luc-luc', titulo: 'Lucro por mês', desc: 'Recebido menos despesas. Abaixo da linha zero é prejuízo.', cats: cmesCats(d), series: [{ nome: 'Lucro', cls: 's1', valores: L.porMes.map((m) => m.lucro) }], fmt: brl }),
    ]));
    if (dp.lista.length) o.push(tabela('Despesas', [{ t: 'Data' }, { t: 'Categoria' }, { t: 'Descrição' }, { t: 'Valor', n: 1 }], dp.lista.map((x) => [dataBr(x.data), x.categoria, x.descricao, brl(x.valor)])));
    return o;
  }, avisos: (d) => [...d.despesas.avisos, ...d.vendas.avisos] },

  '/tokens': { titulo: 'Tokens', sub: 'Uso do Claude Code. Custo em US$ é estimativa pela tabela de preços, não é a fatura.', desenhar(d) {
    const t = d.tokens, o = [];
    const al = alertaTokens(d); if (al) o.push(al);
    if (!t.existe) { o.push(vazio('Ainda não há coleta de tokens. Rode node empresa/financeiro/coletar-tokens.mjs (o painel também coleta sozinho a cada 5 minutos).')); return o; }
    const card = (r, b) => kpi(r, num(b.novos), `${num(b.cache)} de cache relido · ${usd(b.usd)} (estimativa)`);
    o.push(kpis([card('Hoje', t.hoje), card('Esta semana', t.semana), card('Este mês', t.mes), card('Este ano', t.ano)]));
    const GR = { dia: ['Dia', 'dia', t.dia, 'Últimos 30 dias', (c) => rotDia(c), (c) => dataBr(c)], semana: ['Semana', 'semanas', t.semanas, 'Últimas 12 semanas (ISO)', (c) => 'S' + c.slice(6), (c) => `Semana ${+c.slice(6)} de ${c.slice(0, 4)}`], mes: ['Mês', 'meses', t.meses, 'Últimos 12 meses', rotMes, nomeMes] };
    const [, , serie, rotulo, rot, tit] = GR[estado.gran];
    const campo = estado.ver === 'novos' ? 'novos' : 'total';
    const botoes = (par, atual, itens, fn) => h('div', 'seg', null, itens.map(([k, tx]) => { const b = h('button', '', tx); b.type = 'button'; b.dataset.k = par + k; b.setAttribute('aria-pressed', String(atual === k)); b.addEventListener('click', () => fn(k)); return b; }));
    o.push(h('div', 'controles', null, [
      botoes('gran-', estado.gran, [['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês']], (k) => { estado.gran = k; guardar('tokGran', k); trocar(false); }),
      botoes('ver-', estado.ver, [['novos', 'Tokens novos'], ['total', 'Total com cache relido']], (k) => { estado.ver = k; guardar('tokVer', k); trocar(false); }),
    ]));
    const cats = serie.map((b) => ({ rotulo: rot(b.chave), titulo: tit(b.chave), extras: [`Cache relido: ${num(b.cache)}`, `Total com cache: ${num(b.total)}`, `Custo: ${usd(b.usd)} (estimativa)`] }));
    const nomeVer = estado.ver === 'novos' ? 'Tokens novos' : 'Total com cache relido';
    const modelos = [['opus', 'Opus'], ['sonnet', 'Sonnet'], ['haiku', 'Haiku']];
    if (serie.some((b) => b.modelos.outros.total)) modelos.push(['outros', 'Outros']);
    const somaM = (f) => serie.reduce((s, b) => { const m = b.modelos[f]; return { novos: s.novos + m.novos, cache: s.cache + m.cache, total: s.total + m.total, usd: s.usd + m.usd }; }, { novos: 0, cache: 0, total: 0, usd: 0 });
    const sm = modelos.map(([f]) => somaM(f));
    o.push(grafs([
      torres({ id: 'tok-' + estado.gran + '-' + campo, titulo: `${nomeVer} por ${GR[estado.gran][0].toLowerCase()}`, desc: rotulo + (estado.ver === 'novos' ? ': entrada + saída + escrita de cache' : ': inclui o cache relido'), cats, series: [{ nome: nomeVer, cls: 's1', valores: serie.map((b) => b[campo]) }], fmt: num }),
      torres({ id: 'tok-custo-' + estado.gran, titulo: 'Custo estimado em US$ (estimativa)', desc: rotulo + '. Não é a fatura.', cats, series: [{ nome: 'Custo estimado', cls: 's1', valores: serie.map((b) => b.usd) }], fmt: usd }),
      torres({ id: 'tok-modelo-' + estado.gran + '-' + campo, titulo: `${nomeVer} por modelo`, desc: rotulo, colunaCat: 'Modelo', todos: true, cats: modelos.map(([, n], i) => ({ rotulo: n, titulo: n, extras: [`Cache relido: ${num(sm[i].cache)}`, `Custo: ${usd(sm[i].usd)} (estimativa)`] })), series: [{ nome: nomeVer, cls: 's1', valores: sm.map((m) => m[campo]) }], fmt: num }),
    ]));
    const cachePct = t.ano.total ? t.ano.cache / t.ano.total : 0;
    o.push(nota(`Tokens novos = entrada + saída + escrita de cache. Cache relido é contexto já salvo que o Claude lê de novo a cada mensagem: no ano ele é ${pct(cachePct)} do total e deixa o gráfico enorme, por isso o padrão mostra só os novos.`));
    o.push(nota(`O histórico fica salvo em empresa/dados/tokens-historico.json e não diminui quando as transcrições são apagadas.${t.nuvemArquivos ? ` Inclui ${t.nuvemArquivos} arquivo(s) de uso na nuvem, somado(s) uma vez.` : ''} Semana ISO começa na segunda.`));
    if (t.ano.semPreco) o.push(nota(`${num(t.ano.semPreco)} tokens de modelos sem preço na tabela ficaram sem custo estimado.`));
    return o;
  }, avisos: () => [] },

  '/abordagens': { titulo: 'Abordagens', sub: 'Acompanhamento dos contatos (sem telefones). Atualizado conforme o arquivo acompanhamento.csv.', desenhar(d) {
    const a = d.abordagens, c = a.contagem;
    const NOMES = [['a_enviar', 'A enviar'], ['enviado', 'Enviado'], ['interessado', 'Interessado'], ['fechou', 'Fechou'], ['recusou', 'Recusou'], ['sem_pagina', 'Sem página']];
    const resp = c.interessado + c.fechou + c.recusou;
    const o = [kpis([kpi('Taxa de resposta', a.taxaResposta === null ? '—' : pct(a.taxaResposta), a.taxaResposta === null ? 'ninguém foi contatado ainda' : `${num(resp)} responderam de ${num(a.enviados)} enviados`), kpi('Contatos acompanhados', num(a.lista.length))])];
    if (!a.existe) { o.push(vazio('Nenhum acompanhamento registrado ainda (empresa/dados/leads/acompanhamento.csv não existe).')); return o; }
    o.push(nota('Taxa de resposta = (interessado + fechou + recusou) dividido por (enviado + interessado + fechou + recusou).'));
    o.push(grafs([torres({ id: 'abo-sit', titulo: 'Contatos por situação', desc: 'Quantidade em cada etapa', colunaCat: 'Situação', cats: NOMES.map(([, n]) => ({ rotulo: n, titulo: n })), series: [{ nome: 'Contatos', cls: 's1', valores: NOMES.map(([k]) => c[k]) }], fmt: num, inteiro: true, todos: true })]));
    const nome = Object.fromEntries(NOMES);
    o.push(tabela('Contatos', [{ t: 'Número' }, { t: 'Nome' }, { t: 'Cidade' }, { t: 'Situação' }], a.lista.map((x) => [x.numero, x.nome, x.cidade, nome[x.situacao]])));
    return o;
  }, avisos: (d) => d.abordagens.avisos },
};

// ---------- movimento (Web Animations API; só transform, opacity, filter) ----------
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const anims = new Set(), finais = new Set();
function anim(el, kf, opt) {
  if (RM || !el || !el.animate) return null;
  const a = el.animate(kf, { fill: 'backwards', easing: EASE, ...opt });
  anims.add(a);
  if (!opt || opt.fill !== 'forwards') { const fim = () => anims.delete(a); a.finished.then(fim, fim); } // as de saída ficam até o pararTudo()
  return a;
}
// Cancelar devolve tudo ao estado final (o conteúdo é visível por padrão).
function pararTudo() {
  for (const a of [...anims]) a.cancel();
  anims.clear();
  for (const f of [...finais]) f();
}
// Contagem do valor; termina sempre no valor final (também se a aba ficar oculta).
function contar(el, de, ate, dur, atraso, fmt) {
  if (RM || !el) return;
  let vivo = true;
  const fim = () => { if (!vivo) return; vivo = false; finais.delete(fim); el.textContent = fmt(ate); };
  finais.add(fim);
  el.textContent = fmt(de);
  const t0 = performance.now() + atraso;
  const passo = (t) => {
    if (!vivo) return;
    const p = Math.min(1, Math.max(0, (t - t0) / dur));
    el.textContent = fmt(de + (ate - de) * (1 - (1 - p) ** 3));
    if (p < 1) requestAnimationFrame(passo); else fim();
  };
  requestAnimationFrame(passo);
  setTimeout(fim, atraso + dur + 150);
}
const queda = (el, atraso, dur = 420, dist = 28) => anim(el, [{ opacity: 0, transform: `translateY(${-dist}px)` }, { opacity: 1, transform: 'none' }], { delay: atraso, duration: dur });

// A torre despenca do topo até a linha zero, assenta com um único amortecimento e abre uma onda na base.
function quedaTorres(fig, base) {
  const n = fig._ncats, passo = Math.min(45, 330 / Math.max(1, n - 1)), dur = 360;
  for (const o of fig._barras) {
    const ini = base + o.i * passo, d = o.cima ? o.y0 - o.top : o.alt;
    anim(o.p, [
      { transform: `translateY(${-d}px) scaleY(1)`, offset: 0, easing: 'cubic-bezier(0.55, 0, 0.9, 0.55)' },
      { transform: 'translateY(0) scaleY(1)', offset: 0.7 },
      { transform: 'translateY(0) scaleY(0.94)', offset: 0.82, easing: 'ease-out' },
      { transform: 'translateY(0) scaleY(1)', offset: 1 },
    ], { delay: ini, duration: dur, easing: 'linear' });
    anim(o.onda, [{ transform: 'scaleX(0.2)', opacity: 0.55 }, { transform: 'scaleX(1.4)', opacity: 0 }], { delay: ini + dur * 0.7, duration: 320, fill: 'none', easing: 'ease-out' });
    if (o.lab) {
      anim(o.lab, [{ opacity: 0 }, { opacity: 1 }], { delay: ini + dur * 0.7, duration: 240 });
      contar(o.lab, 0, o.v, 380, ini + dur * 0.7, fig._fmtLab);
    }
  }
}
// Só o que mudou desliza do valor antigo ao novo.
function mudancas(fig, antigos) {
  for (const o of fig._barras) {
    const v0 = antigos && antigos[o.j] ? antigos[o.j][o.i] || 0 : 0;
    if (v0 === o.v) continue;
    const r = v0 && Math.sign(v0) === Math.sign(o.v) ? Math.abs(v0) / Math.abs(o.v) : 0;
    anim(o.p, [{ transform: `scaleY(${r})` }, { transform: 'scaleY(1)' }], { duration: 520, fill: 'none' });
    if (o.lab) contar(o.lab, v0, o.v, 520, 0, fig._fmtLab);
  }
}

function entrada(comTitulo) {
  if (RM) return;
  const T = document.getElementById('titulo'), P = document.getElementById('pagina');
  if (comTitulo) {
    T.querySelectorAll('.pal').forEach((w, i) => anim(w, [{ opacity: 0, transform: 'translateY(-34px)', filter: 'blur(5px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], { delay: i * 70, duration: 420 }));
    queda(document.getElementById('sub'), 160, 380, 16);
  }
  queda(document.getElementById('avisos'), 140, 380, 20);
  let f = 0;
  for (const el of P.children) {
    if (el.classList.contains('kpis')) {
      const tops = [];
      [...el.children].forEach((k, i) => {
        if (!tops.includes(k.offsetTop)) tops.push(k.offsetTop);
        const col = [...el.children].filter((x) => x.offsetTop === k.offsetTop).indexOf(k);
        queda(k, 120 + (tops.indexOf(k.offsetTop) + col) * 70, 380, 26);
      });
    } else if (el.classList.contains('graficos')) {
      for (const fig of el.children) { const at = 200 + f * 70; f++; queda(fig, at, 380, 30); if (fig._barras) quedaTorres(fig, at + 100); }
    } else if (!el.querySelector('.tabela.ls') && !el.classList.contains('tabela')) queda(el, 260, 380, 22);
  }
  P.querySelectorAll('.tabela.ls').forEach((t) => {
    t.querySelectorAll('tbody tr').forEach((r, i) => anim(r, [{ opacity: 0, transform: 'translateY(-14px)' }, { opacity: 1, transform: 'none' }], { delay: 420 + Math.min(i, 11) * 28, duration: 320 }));
    queda(t.parentElement !== P ? t.parentElement.querySelector('.nota') : null, 600, 300, 12);
  });
}
function saida(comTitulo) {
  if (RM) return Promise.resolve();
  pararTudo();
  const alvos = [...(comTitulo ? [document.getElementById('titulo'), document.getElementById('sub')] : []), document.getElementById('avisos'), ...document.getElementById('pagina').children];
  const ps = alvos.map((el, i) => anim(el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(36px)' }], { delay: Math.min(i, 6) * 25, duration: 200, fill: 'forwards', easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' }).finished.catch(() => {}));
  return Promise.race([Promise.all(ps), new Promise((ok) => setTimeout(ok, 700))]);
}

// ---------- rota, montagem e atualização ----------
const norm = (p) => p.replace(/\/+$/, '') || '/';
let rotaAtual = norm(location.pathname), trocando = false, pendTitulo = false, ultimaChave = '';
const $ = (id) => document.getElementById(id);
const marcarMenu = () => document.querySelectorAll('nav a').forEach((a) => { if (norm(new URL(a.href).pathname) === rotaAtual) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
function definirRota(p) {
  rotaAtual = norm(p);
  document.title = (PAGINAS[rotaAtual] || PAGINAS['/']).titulo + ' | Painel Tolentino Digital';
  marcarMenu();
}
function cabecalho() {
  const pag = PAGINAS[rotaAtual] || PAGINAS['/'];
  const T = $('titulo');
  const pal = pag.titulo.split(' ');
  T.replaceChildren(...pal.flatMap((w, i) => [...(i ? [document.createTextNode(' ')] : []), h('span', 'pal', w)]));
  $('sub').textContent = pag.sub;
}
function renderizar() {
  const pag = PAGINAS[rotaAtual] || PAGINAS['/'];
  const foco = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
  const alvo = $('pagina');
  const frag = document.createDocumentFragment();
  for (const n of pag.desenhar(dados)) if (n) frag.append(n);
  alvo.replaceChildren(frag);
  const av = avisos(pag.avisos(dados));
  $('avisos').replaceChildren(...(av ? [av] : []));
  alvo.querySelectorAll('figure').forEach((f) => f._desenhar());
  if (foco) { const e = [...alvo.querySelectorAll('[data-k]')].find((x) => x.dataset.k === foco); if (e && e.focus) e.focus({ preventScroll: true }); }
}
// Troca de página ou de Dia/Semana/Mês: o antigo escoa para baixo e o novo cai de cima. Cliques rápidos se juntam.
async function trocar(comTitulo) {
  pendTitulo = pendTitulo || comTitulo;
  if (trocando || !dados) return;
  trocando = true;
  try {
    await saida(pendTitulo);
    const ct = pendTitulo; pendTitulo = false;
    const focoBotao = !ct && document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
    if (ct) cabecalho();
    renderizar();
    pararTudo();
    if (ct) { window.scrollTo(0, 0); $('titulo').tabIndex = -1; $('titulo').focus({ preventScroll: true }); }
    else if (focoBotao) { const e = document.querySelector(`[data-k="${focoBotao}"]`); if (e) e.focus({ preventScroll: true }); }
    entrada(ct);
  } finally { trocando = false; }
}
document.querySelector('nav').addEventListener('click', (e) => {
  const a = e.target.closest('a');
  if (!a || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  const p = norm(new URL(a.href).pathname);
  if (p === rotaAtual) return;
  history.pushState(null, '', p);
  definirRota(p);
  trocar(true);
});
addEventListener('popstate', () => { definirRota(location.pathname); trocar(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pararTudo(); });

function aplicarMudancas() {
  pararTudo();
  const antigos = new Map([...document.querySelectorAll('#pagina figure')].map((f) => [f._id, f._vals]));
  const kv = new Map([...document.querySelectorAll('#pagina .kpi')].map((k) => [k.querySelector('.r').textContent, k.querySelector('.v').textContent]));
  renderizar();
  document.querySelectorAll('#pagina figure').forEach((f) => mudancas(f, antigos.get(f._id)));
  document.querySelectorAll('#pagina .kpi').forEach((k) => {
    const v = k.querySelector('.v'), antes = kv.get(k.querySelector('.r').textContent);
    if (antes !== undefined && antes !== v.textContent) anim(v, [{ opacity: 0.3, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 420, fill: 'none' });
  });
}

async function atualizar() {
  const rel = $('atualizado');
  try {
    const r = await fetch('/dados.json', { cache: 'no-store' });
    if (!r.ok) throw new Error('http ' + r.status);
    const bruto = JSON.parse(await r.text());
    const c = structuredClone(bruto); delete c.geradoEm; if (c.tokens) delete c.tokens.atualizadoEm;
    const chave = JSON.stringify(c);
    if (chave !== ultimaChave) {
      const primeira = !dados;
      ultimaChave = chave; dados = bruto;
      if (primeira) { cabecalho(); renderizar(); entrada(true); }
      else if (!trocando) aplicarMudancas();
    }
    rel.textContent = 'Atualizado às ' + new Date().toLocaleTimeString('pt-BR') + '; renova sozinho a cada 30 segundos.';
  } catch {
    rel.textContent = 'Não consegui atualizar agora; mostrando os últimos dados. Tentando de novo em 30 segundos.';
  }
}
definirRota(location.pathname);
atualizar();
setInterval(atualizar, 30000);
let largura = 0;
new ResizeObserver(() => {
  const w = $('pagina').clientWidth;
  if (w !== largura) { largura = w; if (!anims.size) document.querySelectorAll('figure').forEach((f) => f._desenhar && f._desenhar()); }
}).observe($('pagina'));
