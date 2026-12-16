#!/usr/bin/env node
// Soma o uso de tokens das transcrições do Claude Code e estima o custo.
// Node >= 18, sem dependências. Saída: empresa/dados/tokens.json
import { createReadStream, existsSync, readFileSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const t0 = Date.now();
const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, '..', '..');
const saida = join(raiz, 'empresa', 'dados', 'tokens.json');

// USD por 1M de tokens [entrada, saída]
const PRECOS = {
  'claude-opus-5-5': [4, 20],
  'claude-sonnet-5-5': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
  'claude-fable-5-2': [8, 40],
};
const precoDe = (modelo) => {
  if (!modelo) return null;
  if (PRECOS[modelo]) return PRECOS[modelo];
  const base = Object.keys(PRECOS).find((k) => modelo.startsWith(k));
  return base ? PRECOS[base] : null;
};

const base = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
const projetos = join(base, 'projects');

function* jsonl(dir) {
  let itens;
  try { itens = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const it of itens) {
    const p = join(dir, it.name);
    if (it.isDirectory()) yield* jsonl(p);
    else if (it.name.endsWith('.jsonl')) yield p;
  }
}

const zero = () => ({ entrada: 0, saida: 0, cacheEscrita: 0, cacheLeitura: 0, total: 0, usd: 0, mensagens: 0, semPreco: 0 });
const dias = {}, semanas = {}, meses = {}, anos = {}, porModelo = {};
const p2 = (n) => String(n).padStart(2, '0');

function semanaIso(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dia = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dia);
  const ano = t.getUTCFullYear();
  const n = Math.ceil(((t - Date.UTC(ano, 0, 1)) / 86400000 + 1) / 7);
  return `${ano}-W${p2(n)}`;
}

function somar(bucket, chave, u, custo) {
  const b = (bucket[chave] ||= zero());
  b.entrada += u.i; b.saida += u.o; b.cacheEscrita += u.cw; b.cacheLeitura += u.cr;
  b.total += u.i + u.o + u.cw + u.cr;
  b.mensagens += 1;
  if (custo === null) b.semPreco += u.i + u.o + u.cw + u.cr; else b.usd += custo;
}

const vistos = new Set();
let arquivos = 0, linhas = 0;

for (const arq of jsonl(projetos)) {
  arquivos++;
  const rl = createInterface({ input: createReadStream(arq, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const linha of rl) {
    if (!linha.includes('"usage"')) continue; // atalho rápido
    let o;
    try { o = JSON.parse(linha); } catch { continue; }
    const m = o && o.message;
    if (!m || !m.usage || !m.id) continue;
    if (vistos.has(m.id)) continue;
    vistos.add(m.id);
    const d = new Date(o.timestamp);
    if (isNaN(d)) continue;
    linhas++;
    const us = m.usage;
    const u = { i: us.input_tokens || 0, o: us.output_tokens || 0, cw: us.cache_creation_input_tokens || 0, cr: us.cache_read_input_tokens || 0 };
    const pr = precoDe(m.model);
    const custo = pr ? (u.i * pr[0] + u.o * pr[1] + u.cw * pr[0] * 1.25 + u.cr * pr[0] * 0.1) / 1e6 : null;
    const dia = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
    somar(dias, dia, u, custo);
    somar(semanas, semanaIso(d), u, custo);
    somar(meses, dia.slice(0, 7), u, custo);
    somar(anos, dia.slice(0, 4), u, custo);
    somar(porModelo, m.model || 'desconhecido', u, custo);
  }
}

let jarvisUsd = null;
try {
  const j = join(raiz, 'jarvis', 'server', 'usage.json');
  if (existsSync(j)) {
    const v = Number(JSON.parse(readFileSync(j, 'utf8')).usd);
    if (Number.isFinite(v)) jarvisUsd = v;
  }
} catch { /* ignora */ }

const ordenar = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
const arred = (o) => { for (const b of Object.values(o)) b.usd = Math.round(b.usd * 10000) / 10000; return o; };

const resultado = {
  geradoEm: new Date().toISOString(),
  aviso: 'custo estimado, não é a fatura',
  dias: arred(ordenar(dias)), semanas: arred(ordenar(semanas)), meses: arred(ordenar(meses)),
  anos: arred(ordenar(anos)), porModelo: arred(porModelo), jarvisUsd,
};
mkdirSync(dirname(saida), { recursive: true });
writeFileSync(saida, JSON.stringify(resultado, null, 1));

const soma = (o, k) => Object.values(o).reduce((s, b) => s + b[k], 0);
const hoje = new Date();
const kd = `${hoje.getFullYear()}-${p2(hoje.getMonth() + 1)}-${p2(hoje.getDate())}`;
console.log(`Tokens: ${arquivos} arquivos, ${linhas} mensagens únicas, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log(`Total: ${soma(anos, 'total').toLocaleString('pt-BR')} tokens, ~US$ ${soma(anos, 'usd').toFixed(2)} (estimado)`);
console.log(`Hoje: ${(dias[kd]?.total || 0).toLocaleString('pt-BR')} tokens, ~US$ ${(dias[kd]?.usd || 0).toFixed(2)}`);
const sp = soma(porModelo, 'semPreco');
if (sp) console.log(`Aviso: ${sp.toLocaleString('pt-BR')} tokens de modelos sem preço na tabela (custo não estimado).`);
console.log(`Salvo em ${saida}`);
