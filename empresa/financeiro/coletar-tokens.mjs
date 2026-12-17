#!/usr/bin/env node
// Soma o uso de tokens das transcrições do Claude Code e estima o custo.
// Node >= 18, sem dependências.
// Saídas em empresa/dados/ (ou EMPRESA_DADOS_DIR):
//   tokens-historico.json  histórico permanente por dia e modelo (nunca diminui)
//   tokens.json            resumo no formato de sempre (usado pelo agente financeiro)
// Também soma uma única vez cada tokens-nuvem-*.json como origem "nuvem".
import { createReadStream, existsSync, readFileSync, mkdirSync, writeFileSync, renameSync, readdirSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pastaDados, diaLocal, lerHistorico, agregarHistorico } from './dados.mjs';

const t0 = Date.now();
const dir = pastaDados();
const base = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
const CAMPOS = ['entrada', 'saida', 'cacheEscrita', 'cacheLeitura', 'mensagens'];

function* jsonl(d) {
  let itens;
  try { itens = readdirSync(d, { withFileTypes: true }); } catch { return; }
  for (const it of itens) {
    const p = join(d, it.name);
    if (it.isDirectory()) yield* jsonl(p);
    else if (it.name.endsWith('.jsonl')) yield p;
  }
}

// 1) Transcrições: uma entrada por message.id (data da primeira linha; maior valor de cada contador).
const msgs = new Map();
let arquivos = 0;
for (const arq of jsonl(join(base, 'projects'))) {
  arquivos++;
  const rl = createInterface({ input: createReadStream(arq, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const linha of rl) {
    if (!linha.includes('"usage"')) continue;
    let o;
    try { o = JSON.parse(linha); } catch { continue; }
    const m = o && o.message;
    if (!m || !m.usage || !m.id) continue;
    const d = new Date(o.timestamp);
    if (isNaN(d)) continue;
    const us = m.usage;
    const u = { entrada: us.input_tokens || 0, saida: us.output_tokens || 0, cacheEscrita: us.cache_creation_input_tokens || 0, cacheLeitura: us.cache_read_input_tokens || 0 };
    const r = msgs.get(m.id);
    if (!r) { msgs.set(m.id, { dia: diaLocal(d), modelo: m.model || 'desconhecido', u, n: 1, mudou: false }); continue; }
    r.n++;
    for (const k of Object.keys(u)) if (u[k] > r.u[k]) { r.u[k] = u[k]; r.mudou = true; }
  }
}
const novoLocal = {};
let repetidos = 0, crescidos = 0;
for (const r of msgs.values()) {
  if (r.n > 1) repetidos++;
  if (r.mudou) crescidos++;
  const b = ((novoLocal[r.dia] ||= {})[r.modelo] ||= { entrada: 0, saida: 0, cacheEscrita: 0, cacheLeitura: 0, mensagens: 0 });
  for (const k of Object.keys(r.u)) b[k] += r.u[k];
  b.mensagens++;
}

// 2) Histórico: nunca diminui um dia já gravado (as transcrições antigas são apagadas com o tempo).
const antigo = lerHistorico(dir) || {};
const hist = { versao: 1, atualizadoEm: new Date().toISOString(), local: antigo.local || {}, nuvem: antigo.nuvem || {} };
const mesclar = (alvo, novo) => {
  for (const [dia, ms] of Object.entries(novo)) for (const [modelo, u] of Object.entries(ms)) {
    const b = ((alvo[dia] ||= {})[modelo] ||= { entrada: 0, saida: 0, cacheEscrita: 0, cacheLeitura: 0, mensagens: 0 });
    for (const k of CAMPOS) b[k] = Math.max(b[k] || 0, u[k] || 0);
  }
};
mesclar(hist.local, novoLocal);

// 3) Nuvem: cada arquivo vira uma origem própria, gravada pelo nome (reler não duplica).
if (existsSync(dir)) {
  for (const nome of readdirSync(dir).filter((n) => /^tokens-nuvem-.*\.json$/.test(n))) {
    let j;
    try { j = JSON.parse(readFileSync(join(dir, nome), 'utf8')); } catch { console.log(`Aviso: ${nome} ilegível; ignorado.`); continue; }
    const dias = Object.keys(j.dias || {});
    const conv = {};
    const campos = (b) => ({ entrada: b.entrada || 0, saida: b.saida || 0, cacheEscrita: b.cacheEscrita || 0, cacheLeitura: b.cacheLeitura || 0, mensagens: b.mensagens || 0 });
    if (dias.length === 1 && j.porModelo) conv[dias[0]] = Object.fromEntries(Object.entries(j.porModelo).map(([m, b]) => [m, campos(b)]));
    else for (const d of dias) conv[d] = { desconhecido: campos(j.dias[d]) }; // sem divisão por modelo no arquivo
    mesclar((hist.nuvem[nome] ||= {}), conv);
  }
}

// 4) Grava (arquivo temporário + renomear, para o painel nunca ler pela metade).
mkdirSync(dir, { recursive: true });
const grava = (nome, obj) => { const p = join(dir, nome); writeFileSync(p + '.tmp', JSON.stringify(obj, null, 1)); renameSync(p + '.tmp', p); };
grava('tokens-historico.json', hist);

let jarvisUsd = null;
try {
  const j = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'jarvis', 'server', 'usage.json');
  if (existsSync(j)) { const v = Number(JSON.parse(readFileSync(j, 'utf8')).usd); if (Number.isFinite(v)) jarvisUsd = v; }
} catch { /* ignora */ }

const ag = agregarHistorico(hist);
grava('tokens.json', { geradoEm: new Date().toISOString(), aviso: 'custo estimado, não é a fatura', ...ag, jarvisUsd });

const tot = Object.values(ag.anos).reduce((s, b) => ({ t: s.t + b.total, u: s.u + b.usd }), { t: 0, u: 0 });
const kd = diaLocal(new Date());
console.log(`Tokens: ${arquivos} arquivos, ${msgs.size} mensagens únicas (${repetidos} repetidas em várias linhas; ${crescidos} com contador maior depois), ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log(`Total (local + nuvem): ${tot.t.toLocaleString('pt-BR')} tokens, ~US$ ${tot.u.toFixed(2)} (estimado)`);
console.log(`Hoje: ${(ag.dias[kd]?.total || 0).toLocaleString('pt-BR')} tokens, ~US$ ${(ag.dias[kd]?.usd || 0).toFixed(2)}`);
const sp = Object.values(ag.porModelo).reduce((s, b) => s + b.semPreco, 0);
if (sp) console.log(`Aviso: ${sp.toLocaleString('pt-BR')} tokens de modelos sem preço na tabela (custo não estimado).`);
console.log(`Salvo em ${join(dir, 'tokens-historico.json')} e tokens.json`);
