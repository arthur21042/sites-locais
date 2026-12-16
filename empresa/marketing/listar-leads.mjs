#!/usr/bin/env node
// Lista de leads para o usuário: só sem site e com WhatsApp, agrupados por ramo em ordem alfabética.
// Uso: node empresa/marketing/listar-leads.mjs [--arquivo]
// - --arquivo também grava empresa/dados/leads/lista-AAAA-MM-DD.md
// - Só lê/grava dentro de empresa/dados/. Sem dependências.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const gravar = process.argv.slice(2).includes('--arquivo');
const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dados = resolve(raiz, 'empresa', 'dados');
const leads = join(dados, 'leads');
const arqLeads = join(leads, 'leads.csv');
const arqContatados = join(leads, 'contatados.csv');

function garantirDentro(caminho) {
  const r = resolve(caminho);
  if (r !== dados && !r.startsWith(dados + sep)) {
    console.error(`Recusado: caminho fora de empresa/dados/: ${r}`);
    process.exit(1);
  }
  return r;
}

// CSV com campos entre aspas (vírgulas, aspas duplas "" e quebras de linha).
function lerCsv(texto) {
  const linhas = [];
  let campo = '', linha = [], aspas = false;
  texto = texto.replace(/^﻿/, '');
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"') {
        if (texto[i + 1] === '"') { campo += '"'; i++; } else aspas = false;
      } else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === ',') { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      linha.push(campo); campo = '';
      if (linha.some((x) => x !== '')) linhas.push(linha);
      linha = [];
    } else campo += c;
  }
  linha.push(campo);
  if (linha.some((x) => x !== '')) linhas.push(linha);
  return linhas;
}

const norm = (s) => (s ?? '').trim().toLowerCase();
const semSite = (v) => ['nao', 'não', 'false', '0', 'sem'].includes(norm(v));
const chave = (n, c) => `${norm(n)}|${norm(c)}`;

// Celular brasileiro: DDD + 9 dígitos, terceiro dígito 9 (aceita +55 na frente).
function digitos(tel) {
  let d = (tel ?? '').replace(/\D/g, '');
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
  return d;
}
const ehCelular = (tel) => { const d = digitos(tel); return d.length === 11 && d[2] === '9'; };
function formatarTel(tel) {
  const d = digitos(tel);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return (tel ?? '').trim() || 's/ telefone';
}

if (!existsSync(arqLeads)) {
  console.log('Nenhum lead ainda. Rode o expediente para o marketing buscar.');
  process.exit(0);
}

const tabela = lerCsv(readFileSync(garantirDentro(arqLeads), 'utf8'));
const cab = (tabela[0] ?? []).map((c) => c.trim());
const idx = (n) => cab.indexOf(n);
const col = Object.fromEntries(['nome', 'segmento', 'cidade', 'telefone_publico', 'avaliacoes', 'nota', 'tem_site', 'status', 'whatsapp'].map((n) => [n, idx(n)]));
if (col.nome < 0 || col.tem_site < 0) {
  console.error('leads.csv sem as colunas esperadas (nome, tem_site); nada foi listado.');
  process.exit(1);
}
const val = (l, n) => (col[n] >= 0 ? (l[col[n]] ?? '').trim() : '');

const naoContatar = new Set();
if (existsSync(arqContatados)) {
  for (const l of lerCsv(readFileSync(garantirDentro(arqContatados), 'utf8')).slice(1)) {
    if (norm(l[3]) === 'nao_contatar') naoContatar.add(chave(l[0], l[1]));
  }
}

let total = 0, comSite = 0, semZap = 0, bloqueados = 0;
const grupos = new Map();
for (const l of tabela.slice(1)) {
  total++;
  if (!semSite(val(l, 'tem_site'))) { comSite++; continue; }
  if (norm(val(l, 'status')) === 'nao_contatar' || naoContatar.has(chave(val(l, 'nome'), val(l, 'cidade')))) { bloqueados++; continue; }
  let zap = norm(val(l, 'whatsapp'));
  if (zap !== 'confirmado' && zap !== 'provavel' && zap !== 'provável') {
    // coluna ausente ou vazia: inferir pelo telefone
    zap = (col.whatsapp < 0 || zap === '') && ehCelular(val(l, 'telefone_publico')) ? 'provavel' : '';
  }
  if (!zap) { semZap++; continue; }
  let ramo = val(l, 'segmento') || 'Sem ramo';
  ramo = ramo.charAt(0).toLocaleUpperCase('pt-BR') + ramo.slice(1);
  const av = val(l, 'avaliacoes'), nota = val(l, 'nota');
  const aval = `avaliações: ${av || '?'}${nota ? ` (nota ${nota})` : ''}`;
  const rotulo = zap === 'confirmado' ? 'confirmado' : 'provável';
  const linha = { nome: val(l, 'nome'), texto: `${val(l, 'nome')} — ${val(l, 'cidade') || 's/ cidade'} — ${formatarTel(val(l, 'telefone_publico'))} — WhatsApp: ${rotulo} — ${aval} — ${val(l, 'status') || 'sem status'}` };
  if (!grupos.has(ramo)) grupos.set(ramo, []);
  grupos.get(ramo).push(linha);
}

const cmp = (a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' });
const saida = [];
let listados = 0;
for (const ramo of [...grupos.keys()].sort(cmp)) {
  const itens = grupos.get(ramo).sort((a, b) => cmp(a.nome, b.nome));
  listados += itens.length;
  saida.push(`## ${ramo} (${itens.length})`, ...itens.map((i) => `- ${i.texto}`), '');
}
if (!listados) saida.push('Nenhum lead sem site e com WhatsApp no momento.', '');
saida.push(`Total: ${listados} leads em ${grupos.size} ramos (de ${total} no arquivo).`);
saida.push(`Ficaram de fora: ${comSite} com site, ${semZap} sem WhatsApp, ${bloqueados} não contatar.`);
const texto = saida.join('\n') + '\n';
console.log(texto);

if (gravar) {
  const h = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const arq = garantirDentro(join(leads, `lista-${h.getFullYear()}-${p(h.getMonth() + 1)}-${p(h.getDate())}.md`));
  writeFileSync(arq, texto);
  console.log(`Gravado em empresa/dados/leads/${arq.split(sep).pop()}`);
}
