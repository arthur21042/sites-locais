// Cálculos do painel financeiro. Só lê arquivos; nunca inventa número.
// Usado por servir.mjs (/dados.json) e coletar-tokens.mjs. Node >= 18, sem dependências.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
export const pastaDados = () => resolve(process.env.EMPRESA_DADOS_DIR || join(aqui, '..', 'dados'));
export const limiteUsd = () => (Number(process.env.EMPRESA_LIMITE_USD) > 0 ? Number(process.env.EMPRESA_LIMITE_USD) : 50);

// USD por 1M de tokens [entrada, saída]
const PRECOS = {
  'claude-opus-5-5': [4, 20], 'claude-sonnet-5-5': [2, 10], 'claude-haiku-5-5': [0.1, 0.5], 'claude-fable-5-2': [8, 40],
};
export const precoDe = (modelo) => {
  if (!modelo) return null;
  if (PRECOS[modelo]) return PRECOS[modelo];
  const base = Object.keys(PRECOS).find((k) => modelo.startsWith(k));
  return base ? PRECOS[base] : null;
};
export const custoUsd = (modelo, u) => {
  const p = precoDe(modelo);
  return p ? (u.entrada * p[0] + u.saida * p[1] + u.cacheEscrita * p[0] * 1.25 + u.cacheLeitura * p[0] * 0.1) / 1e6 : null;
};
export const familia = (m) => (/opus/i.test(m) ? 'opus' : /sonnet/i.test(m) ? 'sonnet' : /haiku/i.test(m) ? 'haiku' : 'outros');

const p2 = (n) => String(n).padStart(2, '0');
export const diaLocal = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const utc = (s) => { const [a, m, d] = s.split('-').map(Number); return new Date(Date.UTC(a, m - 1, d)); };
export function semanaIsoDe(s) {
  const t = utc(s);
  const dia = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dia);
  const ano = t.getUTCFullYear();
  return `${ano}-W${p2(Math.ceil(((t - Date.UTC(ano, 0, 1)) / 86400000 + 1) / 7))}`;
}
const somaDias = (s, n) => { const t = utc(s); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

// ---------- CSV ----------
// Devolve [{ n: número da linha no arquivo, c: [campos] }]. Aceita aspas, "" e quebra de linha dentro de aspas.
export function lerCsv(texto) {
  const regs = [];
  let campo = '', c = [], aspas = false, n = 1, ini = null;
  texto = texto.replace(/^﻿/, '');
  const fechar = () => {
    c.push(campo); campo = '';
    if (c.some((x) => x.trim() !== '')) regs.push({ n: ini, c });
    c = []; ini = null;
  };
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (ini === null && ch !== '\n' && ch !== '\r') ini = n;
    if (aspas) {
      if (ch === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else aspas = false; }
      else { if (ch === '\n') n++; campo += ch; }
    } else if (ch === '"') aspas = true;
    else if (ch === ',') { c.push(campo); campo = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && texto[i + 1] === '\n') i++;
      n++; fechar();
    } else campo += ch;
  }
  if (ini !== null) fechar();
  return regs;
}

// Valor em reais -> centavos inteiros, ou null se não for número claro.
export function lerValor(s) {
  let v = String(s ?? '').trim().replace(/^R\$\s*/i, '').replace(/\s/g, '');
  if (!v) return null;
  let neg = false;
  if (v.startsWith('-')) { neg = true; v = v.slice(1); }
  if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(v)) v = v.replace(/\./g, '').replace(',', '.');
  else if (/^\d+,\d{1,2}$/.test(v)) v = v.replace(',', '.');
  else if (/^\d+(\.\d{1,2})?$/.test(v)) { /* 597.00 ou 597 */ }
  else return null; // inclui "1.500" (ambíguo) e lixo
  const cent = Math.round(Number(v) * 100);
  return neg ? -cent : cent;
}
export function lerData(s) {
  s = String(s ?? '').trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  let a, mo, d;
  if (m) [, a, mo, d] = m; else if ((m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s))) { d = m[1]; mo = m[2]; a = m[3]; } else return null;
  const t = new Date(Date.UTC(+a, +mo - 1, +d));
  if (t.getUTCFullYear() !== +a || t.getUTCMonth() !== +mo - 1 || t.getUTCDate() !== +d) return null;
  return `${a}-${mo}-${d}`;
}
const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

// Lê um CSV com colunas obrigatórias. { existe, linhas:[{n, r:{col:valor}}], avisos }
function tabela(arquivo, nome, obrigatorias) {
  const saida = { existe: false, linhas: [], avisos: [] };
  if (!existsSync(arquivo)) return saida;
  saida.existe = true;
  let regs;
  try { regs = lerCsv(readFileSync(arquivo, 'utf8')); } catch (e) { saida.avisos.push({ arquivo: nome, linha: 0, texto: 'não foi possível ler o arquivo' }); return saida; }
  if (!regs.length) return saida;
  const cab = regs[0].c.map((x) => x.trim().toLowerCase());
  const falta = obrigatorias.filter((o) => !cab.includes(o));
  if (falta.length) { saida.avisos.push({ arquivo: nome, linha: regs[0].n, texto: `cabeçalho sem a coluna ${falta.join(', ')}; arquivo ignorado` }); return saida; }
  for (const g of regs.slice(1)) {
    if (g.c.length !== cab.length) { saida.avisos.push({ arquivo: nome, linha: g.n, texto: `linha com ${g.c.length} colunas (esperado ${cab.length}); ignorada` }); continue; }
    saida.linhas.push({ n: g.n, r: Object.fromEntries(cab.map((k, i) => [k, g.c[i].trim()])) });
  }
  return saida;
}

// ---------- janelas de tempo ----------
function janelas(hoje) {
  const [a, m] = hoje.split('-').map(Number);
  const meses = [];
  for (let i = 11; i >= 0; i--) { const t = new Date(Date.UTC(a, m - 1 - i, 1)); meses.push(`${t.getUTCFullYear()}-${p2(t.getUTCMonth() + 1)}`); }
  const dias = []; for (let i = 29; i >= 0; i--) dias.push(somaDias(hoje, -i));
  const semanas = [];
  for (let i = 11; i >= 0; i--) { const w = semanaIsoDe(somaDias(hoje, -7 * i)); if (!semanas.includes(w)) semanas.push(w); }
  return { meses, dias, semanas };
}

const STATUS = { pago: 'pago', paga: 'pago', concluido: 'pago', concluida: 'pago', pendente: 'pendente', aberto: 'pendente', cancelado: 'cancelado', cancelada: 'cancelado' };
const reais = (c) => c / 100;

function calcularVendas(dir, meses, mesAtual) {
  const t = tabela(join(dir, 'vendas.csv'), 'vendas.csv', ['data', 'cliente', 'valor_brl', 'status']);
  const avisos = t.avisos; const vendas = []; let canceladas = 0;
  for (const { n, r } of t.linhas) {
    const data = lerData(r.data), cent = lerValor(r.valor_brl), st = STATUS[semAcento(r.status)];
    const erro = !data ? 'data inválida' : !r.cliente ? 'cliente vazio' : cent === null ? `valor inválido "${r.valor_brl}"` : cent < 0 ? 'valor negativo' : !st ? `status desconhecido "${r.status}"` : null;
    if (erro) { avisos.push({ arquivo: 'vendas.csv', linha: n, texto: `${erro}; linha ignorada` }); continue; }
    if (st === 'cancelado') { canceladas++; continue; }
    vendas.push({ data, cliente: r.cliente, descricao: r.descricao || '', cent, status: st });
  }
  vendas.sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
  const soma = (lista) => {
    const vendido = lista.reduce((s, v) => s + v.cent, 0);
    const recebido = lista.filter((v) => v.status === 'pago').reduce((s, v) => s + v.cent, 0);
    return { qtd: lista.length, vendido: reais(vendido), recebido: reais(recebido), aReceber: reais(vendido - recebido), ticket: lista.length ? reais(Math.round(vendido / lista.length)) : null };
  };
  const porMes = meses.map((mes) => ({ mes, ...soma(vendas.filter((v) => v.data.startsWith(mes))) }));
  // clientes (nome sem diferença de maiúsculas)
  const cl = new Map();
  for (const v of [...vendas].reverse()) {
    const k = v.cliente.toLowerCase();
    const c = cl.get(k) || { nome: v.cliente, primeira: v.data, pago: 0, pendente: 0 };
    if (v.status === 'pago') c.pago += v.cent; else c.pendente += v.cent;
    cl.set(k, c);
  }
  const clientes = [...cl.values()].sort((a, b) => (a.primeira < b.primeira ? 1 : a.primeira > b.primeira ? -1 : a.nome.localeCompare(b.nome)));
  const novosPorMes = meses.map((m) => clientes.filter((c) => c.primeira.startsWith(m)).length);
  const acumuladoPorMes = meses.map((m) => clientes.filter((c) => c.primeira.slice(0, 7) <= m).length);
  return {
    existe: t.existe, avisos, canceladas,
    total: soma(vendas), mes: soma(vendas.filter((v) => v.data.startsWith(mesAtual))), porMes,
    foraDaJanela: vendas.filter((v) => v.data.slice(0, 7) < meses[0] || v.data.slice(0, 7) > meses[11]).length,
    lista: vendas.map((v) => ({ data: v.data, cliente: v.cliente, descricao: v.descricao, valor: reais(v.cent), status: v.status })),
    clientes: {
      total: clientes.length, novosMes: clientes.filter((c) => c.primeira.startsWith(mesAtual)).length, novosPorMes, acumuladoPorMes,
      lista: clientes.map((c) => ({ nome: c.nome, primeira: c.primeira, pago: reais(c.pago), pendente: reais(c.pendente) })),
    },
  };
}

function calcularDespesas(dir, meses) {
  const t = tabela(join(dir, 'despesas.csv'), 'despesas.csv', ['data', 'categoria', 'valor_brl']);
  const avisos = t.avisos; const lista = [];
  for (const { n, r } of t.linhas) {
    const data = lerData(r.data), cent = lerValor(r.valor_brl);
    const erro = !data ? 'data inválida' : cent === null ? `valor inválido "${r.valor_brl}"` : cent < 0 ? 'valor negativo' : null;
    if (erro) { avisos.push({ arquivo: 'despesas.csv', linha: n, texto: `${erro}; linha ignorada` }); continue; }
    lista.push({ data, categoria: r.categoria || '', descricao: r.descricao || '', cent });
  }
  lista.sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
  return {
    existe: t.existe, avisos,
    porMes: meses.map((mes) => reais(lista.filter((d) => d.data.startsWith(mes)).reduce((s, d) => s + d.cent, 0))),
    total: reais(lista.reduce((s, d) => s + d.cent, 0)),
    lista: lista.map((d) => ({ data: d.data, categoria: d.categoria, descricao: d.descricao, valor: reais(d.cent) })),
  };
}

const SITUACOES = ['a_enviar', 'enviado', 'interessado', 'fechou', 'recusou', 'sem_pagina'];
function calcularAbordagens(dir) {
  const t = tabela(join(dir, 'leads', 'acompanhamento.csv'), 'acompanhamento.csv', ['numero', 'nome', 'cidade', 'situacao']);
  const avisos = t.avisos; const contagem = Object.fromEntries(SITUACOES.map((s) => [s, 0])); const lista = [];
  for (const { n, r } of t.linhas) {
    const s = semAcento(r.situacao).replace(/[\s-]+/g, '_');
    if (!SITUACOES.includes(s)) { avisos.push({ arquivo: 'acompanhamento.csv', linha: n, texto: `situação desconhecida "${r.situacao}"; linha ignorada` }); continue; }
    contagem[s]++;
    lista.push({ numero: r.numero, nome: r.nome, cidade: r.cidade, situacao: s }); // sem telefone, de propósito
  }
  const resp = contagem.interessado + contagem.fechou + contagem.recusou;
  const base = contagem.enviado + resp;
  return { existe: t.existe, avisos, contagem, taxaResposta: base ? resp / base : null, enviados: base, lista };
}

// ---------- tokens ----------
const CAMPOS = ['entrada', 'saida', 'cacheEscrita', 'cacheLeitura', 'mensagens'];
export function* linhasHistorico(h) {
  for (const [dia, ms] of Object.entries(h?.local || {})) for (const [modelo, u] of Object.entries(ms)) yield { dia, origem: 'local', modelo, u };
  for (const [arq, dias] of Object.entries(h?.nuvem || {})) for (const [dia, ms] of Object.entries(dias)) for (const [modelo, u] of Object.entries(ms)) yield { dia, origem: 'nuvem', modelo, u };
}
export function lerHistorico(dir) {
  try { return JSON.parse(readFileSync(join(dir, 'tokens-historico.json'), 'utf8')); } catch { return null; }
}
const zero = () => ({ entrada: 0, saida: 0, cacheEscrita: 0, cacheLeitura: 0, total: 0, usd: 0, mensagens: 0, semPreco: 0 });
function acumular(b, u, usd) {
  const t = u.entrada + u.saida + u.cacheEscrita + u.cacheLeitura;
  for (const k of CAMPOS) b[k] += u[k] || 0;
  b.total += t;
  if (usd === null) b.semPreco += t; else b.usd += usd;
}
// Mesmo formato do tokens.json antigo (usado pelo agente financeiro).
export function agregarHistorico(h) {
  const r = { dias: {}, semanas: {}, meses: {}, anos: {}, porModelo: {}, origens: {} };
  for (const { dia, origem, modelo, u } of linhasHistorico(h)) {
    const usd = custoUsd(modelo, u);
    for (const [bucket, chave] of [[r.dias, dia], [r.semanas, semanaIsoDe(dia)], [r.meses, dia.slice(0, 7)], [r.anos, dia.slice(0, 4)], [r.porModelo, modelo], [r.origens, origem]]) acumular((bucket[chave] ||= zero()), u, usd);
  }
  const ordenar = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
  for (const k of Object.keys(r)) { r[k] = ordenar(r[k]); for (const b of Object.values(r[k])) b.usd = Math.round(b.usd * 10000) / 10000; }
  return r;
}

function calcularTokens(dir, jan, hoje) {
  const h = lerHistorico(dir);
  const mkb = () => ({ novos: 0, cache: 0, total: 0, usd: 0, semPreco: 0 });
  const novo = () => ({ ...mkb(), modelos: { opus: mkb(), sonnet: mkb(), haiku: mkb(), outros: mkb() } });
  const chaves = { dia: (d) => d, semana: semanaIsoDe, mes: (d) => d.slice(0, 7), ano: (d) => d.slice(0, 4) };
  const mapa = { dia: {}, semana: {}, mes: {}, ano: {} };
  for (const { dia, modelo, u } of linhasHistorico(h)) {
    const usd = custoUsd(modelo, u), fam = familia(modelo);
    const novos = u.entrada + u.saida + u.cacheEscrita, cache = u.cacheLeitura;
    for (const g of Object.keys(mapa)) {
      const b = (mapa[g][chaves[g](dia)] ||= novo());
      for (const x of [b, b.modelos[fam]]) { x.novos += novos; x.cache += cache; x.total += novos + cache; if (usd === null) x.semPreco += novos + cache; else x.usd += usd; }
    }
  }
  const serie = (g, lista) => lista.map((chave) => ({ chave, ...(mapa[g][chave] || novo()) }));
  const atual = (g, chave) => { const b = mapa[g][chave] || mkb(); const { modelos, ...resto } = b; return resto; };
  return {
    existe: !!h, atualizadoEm: h?.atualizadoEm || null,
    hoje: atual('dia', hoje), semana: atual('semana', semanaIsoDe(hoje)), mes: atual('mes', hoje.slice(0, 7)), ano: atual('ano', hoje.slice(0, 4)),
    dia: serie('dia', jan.dias), semanas: serie('semana', jan.semanas), meses: serie('mes', jan.meses),
    nuvemArquivos: Object.keys(h?.nuvem || {}).length,
  };
}

export function calcularTudo(agora = new Date()) {
  const dir = pastaDados();
  const hoje = diaLocal(agora), mesAtual = hoje.slice(0, 7);
  const jan = janelas(hoje);
  const v = calcularVendas(dir, jan.meses, mesAtual);
  const { clientes: _c, ...vendasSemClientes } = v;
  const d = calcularDespesas(dir, jan.meses);
  const porMesLucro = jan.meses.map((mes, i) => ({ mes, recebido: v.porMes[i].recebido, despesas: d.porMes[i], lucro: Math.round((v.porMes[i].recebido - d.porMes[i]) * 100) / 100 }));
  const totRec = v.total.recebido;
  return {
    geradoEm: agora.toISOString(), hoje, mesAtual, semanaAtual: semanaIsoDe(hoje), limiteUsd: limiteUsd(), meses: jan.meses,
    vendas: vendasSemClientes, clientes: v.clientes,
    despesas: d,
    lucro: { porMes: porMesLucro, mes: porMesLucro[11].lucro, total: Math.round((totRec - d.total) * 100) / 100 },
    tokens: calcularTokens(dir, jan, hoje),
    abordagens: calcularAbordagens(dir),
  };
}
